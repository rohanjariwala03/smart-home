import ExpoModulesCore
import CoreLocation
import Network
import WeatherKit
import WidgetKit

// Home Assistant advertises _home-assistant._tcp over Bonjour (its zeroconf integration, on by default), with its
// name and address in the TXT record. The app's Info.plist lists the service type (NSBonjourServices), or iOS
// refuses to browse.
public class HaDiscoveryModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HaDiscovery")

    // The home-screen widgets and Control Center controls fetch their states again now, not at their next refresh.
    Function("reloadWidgets") {
      WidgetCenter.shared.reloadAllTimelines()
      if #available(iOS 18.0, *) { ControlCenter.shared.reloadAllControls() }
    }

    AsyncFunction("find") { (seconds: Double) async -> [[String: String]] in
      await Finder().run(seconds: seconds)
    }

    // Apple Weather for the home's location (from Home Assistant), shaped like Home Assistant's weather entity and
    // forecasts so the weather card shows either. Used only when Home Assistant has no weather entity.
    AsyncFunction("weather") { (lat: Double, lon: Double, imperial: Bool) async throws -> [String: Any] in
      let service = WeatherService.shared
      let w = try await service.weather(for: CLLocation(latitude: lat, longitude: lon))
      let mark = try await service.attribution
      let temp = { (t: Measurement<UnitTemperature>) in t.converted(to: imperial ? .fahrenheit : .celsius).value }
      let speed = { (s: Measurement<UnitSpeed>) in s.converted(to: imperial ? .milesPerHour : .kilometersPerHour).value }
      let iso = ISO8601DateFormatter()
      let now = w.currentWeather
      let hourly = w.hourlyForecast.forecast.filter { $0.date > Date().addingTimeInterval(-3600) }.prefix(25).map { h -> [String: Any] in
        ["datetime": iso.string(from: h.date), "condition": condition(h.condition, day: h.isDaylight), "temperature": temp(h.temperature),
         "precipitation_probability": (h.precipitationChance * 100).rounded(), "wind_speed": speed(h.wind.speed)]
      }
      let daily = w.dailyForecast.forecast.prefix(10).map { d -> [String: Any] in
        ["datetime": iso.string(from: d.date), "condition": condition(d.condition, day: true), "temperature": temp(d.highTemperature),
         "templow": temp(d.lowTemperature), "precipitation_probability": (d.precipitationChance * 100).rounded(),
         "precipitation": (d.precipitationAmount.converted(to: imperial ? .inches : .millimeters).value * 10).rounded() / 10]
      }
      return [
        "state": condition(now.condition, day: now.isDaylight),
        "updated": iso.string(from: now.date),
        "attributes": [
          "temperature": temp(now.temperature), "apparent_temperature": temp(now.apparentTemperature),
          "dew_point": temp(now.dewPoint), "humidity": (now.humidity * 100).rounded(), "uv_index": now.uvIndex.value,
          "wind_speed": speed(now.wind.speed), "wind_speed_unit": imperial ? "mph" : "km/h",
          "wind_bearing": now.wind.direction.converted(to: .degrees).value,
          "pressure": now.pressure.converted(to: imperial ? .inchesOfMercury : .hectopascals).value, "pressure_unit": imperial ? "inHg" : "hPa",
          "precipitation_unit": imperial ? "in" : "mm",
        ],
        "hourly": Array(hourly), "daily": Array(daily),
        "legal": mark.legalPageURL.absoluteString,
        "markDark": mark.combinedMarkDarkURL.absoluteString, "markLight": mark.combinedMarkLightURL.absoluteString,
      ]
    }

    // True when iOS blocks this app from the home network (Settings › Apps › Kestrel › Local Network is off, or
    // "Don't Allow" was chosen). Sign-in still works then, in Safari's login sheet, so this is easy to miss.
    AsyncFunction("localNetworkDenied") { (host: String, port: Int) async -> Bool in
      await withCheckedContinuation { done in
        guard let port = NWEndpoint.Port(rawValue: UInt16(clamping: port)) else { return done.resume(returning: false) }
        let connection = NWConnection(host: NWEndpoint.Host(host), port: port, using: .tcp)
        let queue = DispatchQueue(label: "ha-discovery.reach")
        var answered = false
        let finish = { (denied: Bool) in
          guard !answered else { return }
          answered = true
          connection.cancel()
          done.resume(returning: denied)
        }
        connection.stateUpdateHandler = { state in
          switch state {
          case .waiting, .failed: finish(connection.currentPath?.unsatisfiedReason == .localNetworkDenied)
          case .ready: finish(false)
          default: break
          }
        }
        connection.start(queue: queue)
        queue.asyncAfter(deadline: .now() + 3) { finish(false) }
      }
    }
  }
}

private final class Finder: @unchecked Sendable {
  // Everything below runs on this queue.
  private let queue = DispatchQueue(label: "ha-discovery")
  private var found: [String: [String: String]] = [:]

  func run(seconds: Double) async -> [[String: String]] {
    await withCheckedContinuation { done in
      let browser = NWBrowser(for: .bonjourWithTXTRecord(type: "_home-assistant._tcp", domain: nil), using: .tcp)
      browser.browseResultsChangedHandler = { results, _ in
        for result in results {
          guard case let .service(name, _, _, _) = result.endpoint,
                case let .bonjour(record) = result.metadata else { continue }
          let txt = record.dictionary
          // ponytail: an HA that can't work out its own address sends none; resolve the service's host if that shows up.
          guard let url = [txt["internal_url"], txt["base_url"]].compactMap({ $0 }).first(where: { !$0.isEmpty }) else { continue }
          self.found[txt["uuid"] ?? name] = ["name": txt["location_name"] ?? name, "url": url, "version": txt["version"] ?? ""]
        }
      }
      browser.start(queue: queue)
      queue.asyncAfter(deadline: .now() + seconds) {
        browser.cancel()
        done.resume(returning: Array(self.found.values))
      }
    }
  }
}

/// Apple's condition as one of Home Assistant's weather conditions (what the card's icons and words are keyed by).
private func condition(_ c: WeatherCondition, day: Bool) -> String {
  switch c.rawValue {
  case "clear", "mostlyClear", "hot": return day ? "sunny" : "clear-night"
  case "partlyCloudy": return "partlycloudy"
  case "mostlyCloudy", "cloudy": return "cloudy"
  case "foggy", "haze", "smoky": return "fog"
  case "drizzle", "rain", "sunShowers", "freezingDrizzle", "freezingRain": return "rainy"
  case "heavyRain": return "pouring"
  case "snow", "heavySnow", "flurries", "sunFlurries", "blowingSnow", "blizzard", "frigid": return "snowy"
  case "sleet", "wintryMix": return "snowy-rainy"
  case "hail": return "hail"
  case "thunderstorms", "isolatedThunderstorms", "scatteredThunderstorms", "strongStorms", "tropicalStorm", "hurricane": return "lightning-rainy"
  case "windy", "breezy", "blowingDust": return "windy"
  default: return "cloudy"
  }
}
