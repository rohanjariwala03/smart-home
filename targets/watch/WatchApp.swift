import SwiftUI
import WatchKit
import WidgetKit

// Apple Watch app: camera snapshots (doorbell first), lights and switches, scenes. Talks to Home Assistant's
// REST API directly with the URL + token the iPhone app hands over (_shared/WatchSync.swift).
// ponytail: refreshes when opened and on pull-down; no live updates while it's open.

struct WState: Decodable, Identifiable {
  let entity_id: String
  let state: String
  let attributes: Attributes

  struct Attributes: Decodable {
    let friendly_name: String?
    let entity_picture: String?
    let snapshot_of: String?
    let proxy_slug: String?
    let camera_type: String?
  }

  var id: String { entity_id }
  var domain: String { String(entity_id.split(separator: ".")[0]) }
  var name: String { attributes.friendly_name ?? entity_id }
  var isOn: Bool { state == "on" }
  var unavailable: Bool { state == "unavailable" || state == "unknown" }

  var symbol: String {
    switch domain {
    case "light": "lightbulb.fill"
    case "fan": "fan.fill"
    case "scene": "sparkles"
    case "script": "play.fill"
    default: "power"
    }
  }
}

/// A made-up home for App Review and screenshots, like the phone's demo house. Taps change it on the watch only.
/// `-KestrelDemo YES` at launch opens it without tapping.
enum WDemo {
  // Camera stills (Unsplash, free licence) ship with the watch app, so the demo works offline and for App Review.
  private static func still(_ name: String) -> String? { Bundle.main.url(forResource: "demo-\(name)", withExtension: "jpg")?.absoluteString }
  private static func s(_ id: String, _ state: String, _ name: String, picture: String? = nil, doorbell: Bool = false) -> WState {
    let slug = picture == nil ? nil : "demo_" + id.split(separator: ".")[1]
    return WState(entity_id: id, state: state, attributes: .init(
      friendly_name: name, entity_picture: picture, snapshot_of: slug, proxy_slug: slug, camera_type: doorbell ? "doorbell" : nil))
  }

  static let states = [
    s("camera.front_door", "idle", "Front Door", picture: still("front-door"), doorbell: true),
    s("camera.living_room", "idle", "Living Room", picture: still("living-room")),
    s("camera.backyard", "idle", "Backyard", picture: still("backyard")),
    s("light.ceiling_lights", "on", "Ceiling Lights"),
    s("light.tv_backlight", "on", "TV Backlight"),
    s("light.kitchen_pendants", "on", "Kitchen Pendants"),
    s("light.floor_lamp", "off", "Floor Lamp"),
    s("fan.bedroom_fan", "off", "Bedroom Fan"),
    s("switch.coffee_maker", "off", "Coffee Maker"),
    s("scene.movie_night", "", "Movie Night"),
    s("scene.good_morning", "", "Good Morning"),
    s("scene.bedtime", "", "Bedtime"),
  ].sorted { $0.name.localizedCompare($1.name) == .orderedAscending }
}

/// The scene the watch face complication runs with one tap, kept in the keychain group the complication reads.
struct OneTap: Codable, Equatable {
  let id: String
  let name: String

  private static let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: "one-tap-scene"]

  static func load() -> OneTap? {
    var out: CFTypeRef?
    let query = base.merging([kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]) { $1 }
    guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
    return try? JSONDecoder().decode(OneTap.self, from: data)
  }

  static func save(_ scene: OneTap?) {
    SecItemDelete(base as CFDictionary)
    if let scene, let data = try? JSONEncoder().encode(scene) {
      SecItemAdd(base.merging([kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock]) { $1 } as CFDictionary, nil)
    }
    WidgetCenter.shared.reloadAllTimelines()
  }
}

@MainActor
final class Home: ObservableObject {
  @Published var creds = Keychain.load()
  @Published var demo = UserDefaults.standard.bool(forKey: "KestrelDemo") || UserDefaults.standard.bool(forKey: "demo")
  @Published var states: [WState] = []
  @Published var error: String?
  @Published var loading = false
  @Published var oneTap = OneTap.load()
  /// What the last one-tap run did, shown for a moment: "Movie Night" or an error.
  @Published var ran: (ok: Bool, text: String)?

  func pin(_ scene: WState) {
    let next = oneTap?.id == scene.entity_id ? nil : OneTap(id: scene.entity_id, name: scene.name)
    OneTap.save(next)
    oneTap = next
  }

  /// The complication's tap: run the pinned scene now, with a tap on the wrist when it's done.
  func runOneTap() async {
    guard let scene = oneTap else { return }
    do {
      if !demo {
        _ = try await request("/api/services/\(scene.id.split(separator: ".")[0])/turn_on", body: ["entity_id": scene.id])
      }
      ran = (true, scene.name)
      WKInterfaceDevice.current().play(.success)
    } catch {
      ran = (false, "Couldn't run \(scene.name)")
      WKInterfaceDevice.current().play(.failure)
    }
    try? await Task.sleep(for: .seconds(2.5))
    ran = nil
  }

  init() {
    NotificationCenter.default.addObserver(forName: .watchCreds, object: nil, queue: .main) { [weak self] note in
      MainActor.assumeIsolated {
        self?.creds = note.object as? WatchCreds
        self?.setDemo(false)  // a real sign-in from the phone replaces the demo
        Task { await self?.refresh() }
      }
    }
  }

  private func request(_ path: String, body: [String: Any]? = nil) async throws -> Data {
    guard let c = creds, let url = URL(string: c.url + path) else { throw URLError(.userAuthenticationRequired) }
    var req = URLRequest(url: url, timeoutInterval: 10)
    req.setValue("Bearer \(c.token)", forHTTPHeaderField: "Authorization")
    if let body {
      req.httpMethod = "POST"
      req.setValue("application/json", forHTTPHeaderField: "Content-Type")
      req.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let (data, res) = try await URLSession.shared.data(for: req)
    guard (res as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
    return data
  }

  func setDemo(_ on: Bool) {
    UserDefaults.standard.set(on, forKey: "demo")
    demo = on
    states = on ? WDemo.states : []
  }

  func refresh() async {
    if demo {
      if states.isEmpty { states = WDemo.states }
      return
    }
    guard creds != nil else { return WatchSync.shared.ask() }
    loading = true
    defer { loading = false }
    do {
      states = try JSONDecoder().decode([WState].self, from: await request("/api/states"))
        .sorted { $0.name.localizedCompare($1.name) == .orderedAscending }
      error = nil
    } catch {
      self.error = "Can't reach Home Assistant. The watch needs your iPhone nearby, on home Wi-Fi."
    }
  }

  func call(_ domain: String, _ service: String, _ entity: String) async {
    if demo {
      if service == "toggle", let i = states.firstIndex(where: { $0.entity_id == entity }) {
        let e = states[i]
        states[i] = WState(entity_id: e.entity_id, state: e.isOn ? "off" : "on", attributes: e.attributes)
      }
      return
    }
    _ = try? await request("/api/services/\(domain)/\(service)", body: ["entity_id": entity])
    await refresh()
  }

  /// The phone's Home favourites. When there are any, each section shows only those, in that order.
  private func pinned(_ list: [WState]) -> [WState] {
    let favs = UserDefaults.standard.stringArray(forKey: "favourites") ?? []
    let mine = favs.compactMap { id in list.first { $0.entity_id == id } }
    return favs.isEmpty ? list : mine
  }

  var cameras: [WState] {
    let doorbells = Set(states.filter { $0.attributes.camera_type == "doorbell" }.compactMap(\.attributes.proxy_slug))
    // Skips Blink Live View Proxy's cameras while it's still installed next to Blink Instant Events.
    return pinned(states.filter { $0.attributes.snapshot_of != nil && !$0.entity_id.hasPrefix("camera.blink_proxy_") }
      .sorted { doorbells.contains($0.attributes.snapshot_of!) && !doorbells.contains($1.attributes.snapshot_of!) })
  }

  var devices: [WState] {
    pinned(states.filter { s in
      ["light", "switch", "fan", "input_boolean"].contains(s.domain)
        && !s.entity_id.hasSuffix("_motion_detection")
        // Settings of another device (an Echo's, a Govee light's), not devices.
        && !["_do_not_disturb", "_shuffle", "_repeat", "_amazon_kids", "_music_mode", "_dreamview"].contains { s.entity_id.hasSuffix($0) }
    })
  }

  var scenes: [WState] { pinned(states.filter { $0.domain == "scene" || $0.domain == "script" }) }

  func picture(_ camera: WState) -> URL? {
    guard let p = camera.attributes.entity_picture else { return nil }
    if demo { return URL(string: p) }
    guard let c = creds else { return nil }
    return URL(string: c.url + p)
  }
}

@main
struct SmartHomeWatchApp: App {
  @StateObject private var home = Home()

  init() { WatchSync.shared.start() }

  var body: some Scene {
    WindowGroup { ContentView().environmentObject(home) }
  }
}

struct ContentView: View {
  @EnvironmentObject private var home: Home
  @Environment(\.scenePhase) private var phase

  var body: some View {
    NavigationStack {
      List {
        if home.creds == nil && !home.demo {
          Text("Open Kestrel on your iPhone to connect the watch.").font(.footnote)
          Button("Try the demo house") { home.setDemo(true) }
        }
        if let error = home.error {
          Label(error, systemImage: "house.slash").font(.footnote).foregroundStyle(.secondary)
        }
        if let pinned = home.oneTap {
          Button {
            Task { await home.runOneTap() }
          } label: {
            Label(pinned.name, systemImage: "sparkles").font(.headline)
          }
          .listItemTint(.yellow)
        }
        if !home.cameras.isEmpty {
          Section("Cameras") {
            ForEach(home.cameras) { c in
              NavigationLink { CameraView(camera: c) } label: { Snapshot(camera: c) }
            }
          }
        }
        if !home.devices.isEmpty {
          Section("Devices") {
            ForEach(home.devices) { d in
              Button {
                Task { await home.call(d.domain, "toggle", d.entity_id) }
              } label: {
                HStack {
                  Image(systemName: d.symbol).foregroundStyle(d.isOn ? .yellow : .secondary)
                  VStack(alignment: .leading) {
                    Text(d.name).lineLimit(1)
                    Text(d.unavailable ? "Unavailable" : d.isOn ? "On" : "Off").font(.caption2).foregroundStyle(.secondary)
                  }
                }
              }
              .disabled(d.unavailable)
            }
          }
        }
        if !home.scenes.isEmpty {
          Section {
            ForEach(home.scenes) { s in
              let pinned = home.oneTap?.id == s.entity_id
              Button {
                Task { await home.call(s.domain, "turn_on", s.entity_id) }
              } label: {
                Label(s.name, systemImage: pinned ? "star.fill" : s.symbol)
              }
              .swipeActions {
                Button {
                  home.pin(s)
                } label: {
                  Label(pinned ? "Unpin" : "Watch face", systemImage: pinned ? "star.slash" : "star")
                }
                .tint(.yellow)
              }
            }
          } header: {
            Text("Scenes")
          } footer: {
            if home.oneTap == nil {
              Text("Swipe a scene left to put it on your watch face: then it's one tap.")
            }
          }
        }
      }
      .navigationTitle("Home")
      .refreshable { await home.refresh() }
      .overlay { if home.loading && home.states.isEmpty { ProgressView() } }
      .overlay {
        if let ran = home.ran {
          VStack(spacing: 6) {
            Image(systemName: ran.ok ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
              .font(.system(size: 44)).foregroundStyle(ran.ok ? .green : .orange)
            Text(ran.text).font(.headline).multilineTextAlignment(.center)
          }
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .background(.black)
        }
      }
    }
    .onOpenURL { url in
      if url.host == "run" { Task { await home.runOneTap() } }
    }
    .task(id: phase) { if phase == .active { await home.refresh() } }
  }
}

struct Snapshot: View {
  @EnvironmentObject private var home: Home
  let camera: WState

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      AsyncImage(url: home.picture(camera)) { image in
        image.resizable().aspectRatio(16 / 9, contentMode: .fit)
      } placeholder: {
        Color.gray.opacity(0.2).aspectRatio(16 / 9, contentMode: .fit)
      }
      .clipShape(RoundedRectangle(cornerRadius: 8))
      Text(camera.name).font(.caption).lineLimit(1)
    }
  }
}

struct CameraView: View {
  @EnvironmentObject private var home: Home
  let camera: WState
  @State private var busy = false

  var body: some View {
    let current = home.states.first { $0.entity_id == camera.entity_id } ?? camera
    ScrollView {
      VStack(spacing: 8) {
        Snapshot(camera: current)
        Button(busy ? "Taking snapshot…" : "New snapshot") {
          busy = true
          Task {
            // camera.<slug> → button.<slug>_refresh_snapshot
            await home.call("button", "press", "button.\(camera.entity_id.split(separator: ".")[1])_refresh_snapshot")
            try? await Task.sleep(for: .seconds(6))
            await home.refresh()
            busy = false
          }
        }
        .disabled(busy)
        Text("Live view is on your iPhone.").font(.caption2).foregroundStyle(.secondary)
      }
    }
    .navigationTitle(camera.name)
  }
}
