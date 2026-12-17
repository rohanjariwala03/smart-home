import AVKit
import SwiftUI

struct Dashboard: View {
  @Environment(Home.self) private var home
  @State private var fullScreen: Entity?

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 48) {
        Header()
        if let error = home.error { Text(error).foregroundStyle(.red) }

        let cameras = home.list("camera")
        if !cameras.isEmpty {
          Section("Cameras") {
            ScrollView(.horizontal) {
              LazyHStack(spacing: 40) {
                ForEach(cameras) { cam in
                  VStack(spacing: 20) {
                    Button { fullScreen = cam } label: {
                      Snapshot(camera: cam, every: 5, fill: true).frame(width: 560, height: 315).clipped()
                    }
                    .buttonStyle(.card)
                    Text(cam.name)
                  }
                }
              }
              .padding(.vertical, 30)
            }
          }
        }

        let scenes = home.list("scene")
        if !scenes.isEmpty {
          Section("Scenes") {
            ScrollView(.horizontal) {
              HStack(spacing: 30) {
                ForEach(scenes) { s in
                  Button { home.call("scene", "turn_on", s.entity_id) } label: { Label(s.name, systemImage: "sparkles") }
                }
              }
              .padding(.vertical, 20)
            }
          }
        }

        if !home.events.isEmpty {
          Section("Today") {
            ForEach(home.events) { e in
              HStack(spacing: 24) {
                Text(e.time?.formatted(date: .omitted, time: .shortened) ?? "All day").foregroundStyle(.secondary).frame(width: 200, alignment: .leading)
                Text(e.summary)
              }
            }
          }
        }

        let sensors = (home.list("binary_sensor") + home.list("sensor")).filter { SensorTile.kind($0) != nil }
          .sorted { SensorTile.alert($0) && !SensorTile.alert($1) }
        if !sensors.isEmpty {
          Section("Sensors") {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 40), count: 4), spacing: 40) {
              ForEach(sensors) { SensorTile(entity: $0) }
            }
          }
        }

        let devices = home.list("light", "fan", "switch", "cover", "lock")
        if !devices.isEmpty {
          Section("Devices") {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 40), count: 4), spacing: 40) {
              ForEach(devices) { DeviceButton(entity: $0) }
            }
          }
        }

        Button(home.demo ? "Leave the demo" : "Sign out", role: .destructive) { home.signOut() }
      }
      .padding(80)
    }
    .task { await home.run() }
    .fullScreenCover(item: $fullScreen) { cam in
      Live(camera: cam).ignoresSafeArea()
    }
  }
}

private struct Section<Content: View>: View {
  let title: String
  @ViewBuilder let content: Content
  init(_ title: String, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }
  var body: some View {
    VStack(alignment: .leading, spacing: 20) {
      Text(title).font(.title3).foregroundStyle(.secondary)
      content
    }
  }
}

private struct Header: View {
  @Environment(Home.self) private var home

  var body: some View {
    TimelineView(.everyMinute) { ctx in
      HStack(alignment: .firstTextBaseline, spacing: 60) {
        VStack(alignment: .leading) {
          Text(ctx.date.formatted(date: .omitted, time: .shortened)).font(.system(size: 120, weight: .thin))
          Text("\(greeting(ctx.date)) · \(ctx.date.formatted(.dateTime.weekday(.wide).month().day()))").foregroundStyle(.secondary)
        }
        Spacer()
        if let w = home.list("weather").first, let t = w.attributes["temperature"]?.number {
          VStack(alignment: .trailing) {
            Text("\(Int(t.rounded()))°").font(.system(size: 80, weight: .light))
            Text(w.state.replacingOccurrences(of: "partlycloudy", with: "partly cloudy").replacingOccurrences(of: "-", with: " ").capitalized).foregroundStyle(.secondary)
          }
        }
        if let c = home.list("climate").first, let t = c.attributes["current_temperature"]?.number {
          VStack(alignment: .trailing) {
            Text("\(Int(t.rounded()))°").font(.system(size: 80, weight: .light))
            Text("Inside").foregroundStyle(.secondary)
          }
        }
      }
    }
  }

  private func greeting(_ d: Date) -> String {
    switch Calendar.current.component(.hour, from: d) {
    case 5..<12: "Good morning"
    case 12..<17: "Good afternoon"
    case 17..<22: "Good evening"
    default: "Good night"
    }
  }
}

/// Live video when the camera streams (HLS through Home Assistant), else its picture every second.
private struct Live: View {
  @Environment(Home.self) private var home
  let camera: Entity
  @State private var player: AVPlayer?
  @State private var tried = false

  var body: some View {
    Group {
      if let player {
        VideoPlayer(player: player).onAppear { player.play() }
      } else if tried {
        Snapshot(camera: camera, every: 1)
      } else {
        ZStack { Color.black; ProgressView() }
      }
    }
    .task {
      if let u = await home.stream(camera) { player = AVPlayer(url: u) }
      tried = true
    }
    .onDisappear { player?.pause() }
  }
}

/// A camera picture that refreshes in place, keeping the last frame while the next loads.
private struct Snapshot: View {
  @Environment(Home.self) private var home
  let camera: Entity
  let every: Double
  var fill = false
  @State private var image: UIImage?

  var body: some View {
    ZStack {
      Color.black
      if let image { Image(uiImage: image).resizable().aspectRatio(contentMode: fill ? .fill : .fit) } else { ProgressView() }
    }
    .task(id: camera.id) {
      var tick = 0
      while !Task.isCancelled {
        // The current entity each time: its entity_picture token changes every few minutes.
        if let u = home.picture(home.entities[camera.id] ?? camera, tick: tick), let (data, _) = try? await URLSession.shared.data(from: u), let img = UIImage(data: data) {
          image = img
          if home.demo { break }  // demo pictures don't change
        }
        tick += 1
        try? await Task.sleep(for: .seconds(every))
      }
    }
  }
}

/// One tap does the obvious thing. Locks and garage doors only lock and close from here: opening the house stays on the phone.
/// A cover that doesn't say it's a blind could be a garage door, and a switch named like a garage or gate opener could
/// open one, so both are treated the same way.
private struct DeviceButton: View {
  @Environment(Home.self) private var home
  let entity: Entity

  private var guarded: Bool {
    switch entity.domain {
    case "lock": true
    case "cover": !["blind", "shade", "shutter", "curtain", "awning", "window"].contains(entity.attributes["device_class"]?.string ?? "")
    case "switch": entity.name.range(of: #"\b(garage|gate|door|opener)\b"#, options: [.regularExpression, .caseInsensitive]) != nil
    default: false
    }
  }
  private var on: Bool { ["on", "open", "opening", "unlocked"].contains(entity.state) }
  private var action: (String, String)? {
    switch entity.domain {
    case "lock": entity.state == "unlocked" ? ("lock", "lock") : nil
    case "cover": on ? ("cover", "close_cover") : guarded ? nil : ("cover", "open_cover")
    case "switch" where guarded: nil
    default: (entity.domain, "toggle")
    }
  }
  private var icon: String {
    switch entity.domain {
    case "light": on ? "lightbulb.fill" : "lightbulb"
    case "fan": "fan"
    case "lock": on ? "lock.open.fill" : "lock.fill"
    case "cover": guarded ? (on ? "door.garage.open" : "door.garage.closed") : (on ? "blinds.horizontal.open" : "blinds.horizontal.closed")
    default: "power"
    }
  }

  var body: some View {
    Button {
      if let (domain, service) = action { home.call(domain, service, entity.entity_id) }
    } label: {
      VStack(alignment: .leading, spacing: 12) {
        Image(systemName: icon).font(.title).foregroundStyle(on ? .yellow : .secondary).frame(height: 90)
        Text(entity.name).lineLimit(1)
        Text(entity.state.capitalized).font(.caption).foregroundStyle(.secondary)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(12)
    }
    .disabled(action == nil)
  }
}

/// What the household glances at: doors and windows left open, leaks, smoke, and each room's temperature and humidity.
/// Read-only; anything needing attention comes first, in orange.
private struct SensorTile: View {
  let entity: Entity

  // (icon, label when on, label when off) for binary sensors; nil label = a measurement.
  static func kind(_ e: Entity) -> (String, String?, String?)? {
    switch (e.domain, e.attributes["device_class"]?.string ?? "") {
    case ("binary_sensor", "door"), ("binary_sensor", "opening"): ("door.left.hand.open", "Open", "Closed")
    case ("binary_sensor", "garage_door"): ("door.garage.open", "Open", "Closed")
    case ("binary_sensor", "window"): ("window.casement", "Open", "Closed")
    case ("binary_sensor", "moisture"): ("drop.fill", "Wet", "Dry")
    case ("binary_sensor", "smoke"): ("smoke.fill", "Smoke", "Clear")
    case ("binary_sensor", "gas"), ("binary_sensor", "carbon_monoxide"): ("aqi.high", "Detected", "Clear")
    case ("sensor", "temperature"): ("thermometer.medium", nil, nil)
    case ("sensor", "humidity"): ("humidity", nil, nil)
    default: nil
    }
  }
  static func alert(_ e: Entity) -> Bool { e.domain == "binary_sensor" && e.state == "on" }

  var body: some View {
    let (icon, on, off) = Self.kind(entity) ?? ("sensor", nil, nil)
    let value = on.map { entity.state == "on" ? $0 : off ?? "" }
      ?? "\(entity.state) \(entity.attributes["unit_of_measurement"]?.string ?? "")"
    VStack(alignment: .leading, spacing: 12) {
      Image(systemName: icon).font(.title).foregroundStyle(Self.alert(entity) ? .orange : .secondary).frame(height: 90)
      Text(entity.name).lineLimit(1)
      Text(value).font(.caption).foregroundStyle(Self.alert(entity) ? .orange : .secondary)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .padding(12)
  }
}
