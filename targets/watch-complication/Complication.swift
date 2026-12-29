import Security
import SwiftUI
import WidgetKit

// Watch face complication (and Smart Stack widget): one tap runs the scene picked in the watch app. The tap opens
// the watch app with kestrel-watch://run, which runs it straight away and shows a check (targets/watch/WatchApp.swift).

/// The scene the watch app saved; same keychain item as `OneTap` in WatchApp.swift.
private func pinnedName() -> String? {
  let query: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrAccount as String: "one-tap-scene",
    kSecReturnData as String: true,
    kSecMatchLimit as String: kSecMatchLimitOne,
  ]
  var out: CFTypeRef?
  guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let data = out as? Data,
    let scene = try? JSONDecoder().decode([String: String].self, from: data)
  else { return nil }
  return scene["name"]
}

struct OneTapEntry: TimelineEntry {
  let date: Date
  let name: String?
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> OneTapEntry { OneTapEntry(date: .now, name: "Movie Night") }
  func getSnapshot(in context: Context, completion: @escaping (OneTapEntry) -> Void) {
    completion(OneTapEntry(date: .now, name: pinnedName() ?? "Movie Night"))
  }
  // Changes only when the watch app pins another scene, and it reloads the timeline then.
  func getTimeline(in context: Context, completion: @escaping (Timeline<OneTapEntry>) -> Void) {
    completion(Timeline(entries: [OneTapEntry(date: .now, name: pinnedName())], policy: .never))
  }
}

struct OneTapView: View {
  @Environment(\.widgetFamily) private var family
  let entry: OneTapEntry

  private var title: String { entry.name ?? "Pick a scene" }

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular:
        ZStack {
          AccessoryWidgetBackground()
          Image(systemName: "sparkles").font(.title3)
        }
        .accessibilityLabel("Run \(title)")
      case .accessoryCorner:
        Image(systemName: "sparkles").font(.title3).widgetLabel(title)
      case .accessoryInline:
        Label(title, systemImage: "sparkles")
      default:
        VStack(alignment: .leading, spacing: 2) {
          Label("Kestrel", systemImage: "sparkles").font(.caption2).foregroundStyle(.yellow)
          Text(title).font(.headline).lineLimit(2)
          Text(entry.name == nil ? "Swipe a scene in the app" : "Tap to run").font(.caption2).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .widgetURL(URL(string: "kestrel-watch://run"))
    .containerBackground(for: .widget) { Color.clear }
  }
}

@main
struct KestrelComplication: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "one-tap-scene", provider: Provider()) { OneTapView(entry: $0) }
      .configurationDisplayName("One-tap scene")
      .description("Runs your pinned scene with one tap.")
      .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryCorner, .accessoryInline])
  }
}
