import Foundation

/// A made-up home for App Review and for trying Kestrel without Home Assistant. Taps change it on this TV only.
enum Demo {
  // ponytail: camera stills are hotlinked from Unsplash (free licence), as in the phone app's demo house.
  private static func still(_ id: String) -> JSON { .string("https://images.unsplash.com/photo-\(id)?w=1200&q=70&auto=format&fit=crop") }

  private static func e(_ id: String, _ state: String, _ name: String, _ more: [String: JSON] = [:]) -> Entity {
    Entity(entity_id: id, state: state, attributes: more.merging(["friendly_name": .string(name)]) { a, _ in a })
  }

  static let entities: [String: Entity] = Dictionary(uniqueKeysWithValues: [
    e("weather.home", "partlycloudy", "Home", ["temperature": .number(4)]),
    e("climate.thermostat", "heat_cool", "Thermostat", ["current_temperature": .number(22)]),
    e("camera.front_door", "idle", "Front Door", ["entity_picture": still("1790465221331-c1fa6f9c64fb")]),
    e("camera.living_room", "idle", "Living Room", ["entity_picture": still("1671966550483-bed07f4c93b4")]),
    e("scene.movie_night", "", "Movie Night"),
    e("scene.good_morning", "", "Good Morning"),
    e("scene.bedtime", "", "Bedtime"),
    e("light.ceiling_lights", "on", "Ceiling Lights"),
    e("light.tv_backlight", "on", "TV Backlight"),
    e("light.floor_lamp", "off", "Floor Lamp"),
    e("light.kitchen_pendants", "on", "Kitchen Pendants"),
    e("fan.bedroom_fan", "off", "Bedroom Fan"),
    e("switch.coffee_maker", "off", "Coffee Maker"),
    e("lock.front_door", "unlocked", "Front Door"),
    e("cover.garage_door", "open", "Garage Door", ["device_class": .string("garage")]),
    e("cover.living_room_blinds", "closed", "Living Room Blinds", ["device_class": .string("blind")]),
    e("binary_sensor.back_door", "off", "Back Door", ["device_class": .string("door")]),
    e("binary_sensor.kitchen_window", "on", "Kitchen Window", ["device_class": .string("window")]),
    e("binary_sensor.basement_leak", "off", "Basement Leak", ["device_class": .string("moisture")]),
    e("sensor.bedroom_temperature", "20.5", "Bedroom Temperature", ["device_class": .string("temperature"), "unit_of_measurement": .string("°C")]),
    e("sensor.bedroom_humidity", "41", "Bedroom Humidity", ["device_class": .string("humidity"), "unit_of_measurement": .string("%")]),
  ].map { ($0.entity_id, $0) })

  static var events: [Event] {
    let day = Calendar.current.startOfDay(for: .now)
    func at(_ hour: Int, _ minute: Int = 0) -> Event.When {
      .init(dateTime: day.addingTimeInterval(Double(hour * 3600 + minute * 60)).formatted(.iso8601), date: nil)
    }
    return [
      Event(summary: "Recycling day", start: .init(dateTime: nil, date: day.formatted(.iso8601.year().month().day())), end: nil, uid: "1"),
      Event(summary: "Grocery delivery", start: at(17, 30), end: nil, uid: "2"),
      Event(summary: "Movie night", start: at(20), end: nil, uid: "3"),
    ]
  }

  /// What a service call would leave behind.
  static func after(_ service: String, _ e: Entity) -> Entity {
    let state = switch service {
    case "lock": "locked"
    case "close_cover": "closed"
    case "open_cover": "open"
    case "toggle": e.state == "on" ? "off" : "on"
    default: e.state
    }
    return Entity(entity_id: e.entity_id, state: state, attributes: e.attributes)
  }
}
