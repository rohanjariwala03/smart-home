import Foundation
import Network
import Observation
import Security

struct Entity: Decodable, Identifiable {
  let entity_id: String
  let state: String
  let attributes: [String: JSON]
  var id: String { entity_id }
  var domain: String { String(entity_id.prefix { $0 != "." }) }
  var name: String { attributes["friendly_name"]?.string ?? entity_id }
  var unavailable: Bool { state == "unavailable" || state == "unknown" }
}

enum JSON: Decodable {
  case string(String), number(Double), other
  init(from decoder: Decoder) throws {
    let c = try decoder.singleValueContainer()
    if let s = try? c.decode(String.self) { self = .string(s) } else if let n = try? c.decode(Double.self) { self = .number(n) } else { self = .other }
  }
  var string: String? { if case let .string(s) = self { return s }; return nil }
  var number: Double? { if case let .number(n) = self { return n }; return nil }
}

struct Event: Decodable, Identifiable {
  struct When: Decodable { let dateTime: String?; let date: String? }
  let summary: String
  let start: When
  let end: When?
  let uid: String?
  /// Set after decoding: the same event can be in two calendars.
  var calendar = ""
  var id: String { [calendar, uid ?? summary, start.dateTime ?? start.date ?? "", end?.dateTime ?? end?.date ?? ""].joined(separator: "|") }
  private enum CodingKeys: String, CodingKey { case summary, start, end, uid }
  /// nil for an all-day event.
  var time: Date? { start.dateTime.flatMap { try? Date($0, strategy: .iso8601) } }
}

/// The Home Assistant connection: address in UserDefaults, token in the Keychain, states polled over REST.
@MainActor @Observable final class Home {
  private(set) var url = UserDefaults.standard.string(forKey: "url") ?? ""
  private(set) var token = Keychain.get("token") ?? ""
  var entities: [String: Entity] = [:]
  var events: [Event] = []
  var error: String?
  /// The made-up home in Demo.swift instead of a Home Assistant.
  private(set) var demo = UserDefaults.standard.bool(forKey: "demo")
  var signedIn: Bool { demo || (!url.isEmpty && !token.isEmpty) }

  func tryDemo() {
    UserDefaults.standard.set(true, forKey: "demo")
    demo = true
  }

  func list(_ domains: String...) -> [Entity] {
    entities.values.filter { domains.contains($0.domain) && !$0.unavailable }.sorted { $0.name < $1.name }
  }

  /// Checks the address and token against Home Assistant before keeping them.
  func signIn(url: String, token: String) async -> String? {
    var url = url.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "/+$", with: "", options: .regularExpression)
    if !url.lowercased().hasPrefix("http://"), !url.lowercased().hasPrefix("https://") { url = "http://" + url }
    let token = token.trimmingCharacters(in: .whitespacesAndNewlines)
    do {
      _ = try await request("/api/", base: url, token: token)
    } catch {
      return error.localizedDescription
    }
    guard Keychain.set("token", token) else { return "Couldn't save the token on this Apple TV." }
    UserDefaults.standard.set(url, forKey: "url")
    self.url = url
    self.token = token
    return nil
  }

  func signOut() {
    UserDefaults.standard.removeObject(forKey: "demo")
    demo = false
    Keychain.set("token", nil)
    token = ""
    entities = [:]
    events = []
    error = nil
  }

  /// Polls while the dashboard is on screen.
  // ponytail: polling /api/states every 5 s; subscribe over the websocket if big homes make it slow.
  func run() async {
    if demo {
      // Only the first time: the dashboard's task restarts after a camera is shown full screen, and taps should stick.
      if entities.isEmpty {
        entities = Demo.entities
        events = Demo.events
      }
      error = nil
      return
    }
    var eventsLoaded = Date.distantPast
    while !Task.isCancelled {
      do {
        let list = try JSONDecoder().decode([Entity].self, from: try await request("/api/states"))
        entities = Dictionary(list.map { ($0.entity_id, $0) }, uniquingKeysWith: { a, _ in a })
        error = nil
        // Every 5 minutes, counted from the last load that happened (not from start-up, which may have failed).
        if eventsLoaded.timeIntervalSinceNow < -300 {
          await loadEvents()
          eventsLoaded = .now
        }
      } catch {
        self.error = error.localizedDescription
      }
      try? await Task.sleep(for: .seconds(5))
    }
  }

  func call(_ domain: String, _ service: String, _ entity: String) {
    if demo {
      entities[entity] = entities[entity].map { Demo.after(service, $0) }
      return
    }
    Task {
      do {
        _ = try await request("/api/services/\(domain)/\(service)", body: ["entity_id": entity])
        try? await Task.sleep(for: .milliseconds(400))
        let e = try JSONDecoder().decode(Entity.self, from: try await request("/api/states/\(entity)"))
        entities[e.entity_id] = e
      } catch {
        self.error = error.localizedDescription
      }
    }
  }

  /// A camera's latest picture; `entity_picture` carries its own access token, so a plain image request works.
  func picture(_ camera: Entity, tick: Int) -> URL? {
    guard let path = camera.attributes["entity_picture"]?.string else { return nil }
    if demo { return URL(string: path) }
    return URL(string: url + path + "&t=\(tick)")
  }

  private func loadEvents() async {
    let f = ISO8601DateFormatter()
    let start = Calendar.current.startOfDay(for: .now)
    let end = start.addingTimeInterval(86_400)
    var all: [Event] = []
    for cal in list("calendar") {
      let path = "/api/calendars/\(cal.entity_id)?start=\(f.string(from: start))&end=\(f.string(from: end))"
      if let data = try? await request(path.replacingOccurrences(of: "+", with: "%2B")), let list = try? JSONDecoder().decode([Event].self, from: data) {
        all += list.map { var e = $0; e.calendar = cal.entity_id; return e }
      }
    }
    events = all.sorted { ($0.time ?? .distantPast) < ($1.time ?? .distantPast) }
  }

  private func request(_ path: String, body: [String: Any]? = nil, base: String? = nil, token: String? = nil) async throws -> Data {
    guard let u = URL(string: (base ?? url) + path) else { throw URLError(.badURL) }
    var r = URLRequest(url: u, timeoutInterval: 10)
    r.setValue("Bearer \(token ?? self.token)", forHTTPHeaderField: "Authorization")
    if let body {
      r.httpMethod = "POST"
      r.setValue("application/json", forHTTPHeaderField: "Content-Type")
      r.httpBody = try JSONSerialization.data(withJSONObject: body)
    }
    let (data, res) = try await URLSession.shared.data(for: r)
    let code = (res as? HTTPURLResponse)?.statusCode ?? 0
    if code == 401 { throw Failure("Home Assistant didn't accept the token") }
    if code >= 400 { throw Failure("Home Assistant answered \(code)") }
    return data
  }
}

struct Failure: LocalizedError {
  let errorDescription: String?
  init(_ message: String) { errorDescription = message }
}

/// Home Assistants on this network, from their Bonjour record (as the phone app finds them).
func findHomeAssistant(seconds: Double = 3) async -> [(name: String, url: String)] {
  final class Box: @unchecked Sendable { var found: [String: (name: String, url: String)] = [:] }
  let box = Box()
  let queue = DispatchQueue(label: "discovery")
  return await withCheckedContinuation { done in
    let browser = NWBrowser(for: .bonjourWithTXTRecord(type: "_home-assistant._tcp", domain: nil), using: .tcp)
    browser.browseResultsChangedHandler = { results, _ in
      for result in results {
        guard case let .service(name, _, _, _) = result.endpoint, case let .bonjour(record) = result.metadata else { continue }
        let txt = record.dictionary
        guard let url = [txt["internal_url"], txt["base_url"]].compactMap({ $0 }).first(where: { !$0.isEmpty }) else { continue }
        box.found[txt["uuid"] ?? name] = (txt["location_name"] ?? name, url)
      }
    }
    browser.start(queue: queue)
    queue.asyncAfter(deadline: .now() + seconds) {
      browser.cancel()
      done.resume(returning: Array(box.found.values))
    }
  }
}

enum Keychain {
  private static func query(_ key: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrAccount as String: key]
  }
  static func get(_ key: String) -> String? {
    var q = query(key)
    q[kSecReturnData as String] = true
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
    return String(data: data, encoding: .utf8)
  }
  @discardableResult
  static func set(_ key: String, _ value: String?) -> Bool {
    SecItemDelete(query(key) as CFDictionary)
    guard let value else { return true }
    var q = query(key)
    q[kSecValueData as String] = Data(value.utf8)
    return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
  }
}

extension Home {
  /// The camera's HLS stream address from Home Assistant (`camera/stream` over the websocket), or nil if it has none.
  func stream(_ camera: Entity) async -> URL? {
    if demo { return nil }
    guard var parts = URLComponents(string: url + "/api/websocket") else { return nil }
    parts.scheme = parts.scheme == "https" ? "wss" : "ws"
    guard let ws = parts.url else { return nil }
    let task = URLSession.shared.webSocketTask(with: ws)
    task.resume()
    defer { task.cancel(with: .normalClosure, reason: nil) }
    func receive() async throws -> [String: Any] {
      guard case let .string(text) = try await task.receive(),
            let json = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { return [:] }
      return json
    }
    func send(_ message: [String: Any]) async throws {
      let data = try JSONSerialization.data(withJSONObject: message)
      try await task.send(.string(String(decoding: data, as: UTF8.self)))
    }
    do {
      _ = try await receive() // auth_required
      try await send(["type": "auth", "access_token": token])
      guard try await receive()["type"] as? String == "auth_ok" else { return nil }
      try await send(["id": 1, "type": "camera/stream", "entity_id": camera.entity_id, "format": "hls"])
      let reply = try await receive()
      guard let path = (reply["result"] as? [String: Any])?["url"] as? String else { return nil }
      return URL(string: path.hasPrefix("http") ? path : url + path)
    } catch {
      return nil
    }
  }
}
