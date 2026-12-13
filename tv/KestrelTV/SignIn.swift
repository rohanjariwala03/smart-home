import SwiftUI

struct SignIn: View {
  @Environment(Home.self) private var home
  @State private var url = UserDefaults.standard.string(forKey: "url") ?? ""
  @State private var token = ""
  @State private var found: [(name: String, url: String)]?
  @State private var message: String?
  @State private var busy = false

  var body: some View {
    VStack(alignment: .leading, spacing: 32) {
      Text("Kestrel").font(.largeTitle.bold())
      Text("Connect this Apple TV to your Home Assistant.").foregroundStyle(.secondary)

      HStack {
        ForEach(found ?? [], id: \.url) { h in
          Button("\(h.name) · \(h.url)") { url = h.url }
        }
        if found?.isEmpty ?? true { ProgressView(); Text("Looking on this network…").foregroundStyle(.secondary) }
      }

      TextField("Address, e.g. http://192.168.1.20:8123", text: $url)
        .keyboardType(.URL)
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
      SecureField("Long-lived access token", text: $token)

      Button(busy ? "Connecting…" : "Connect") {
        busy = true
        Task {
          message = await home.signIn(url: url, token: token)
          busy = false
        }
      }
      .disabled(busy || url.isEmpty || token.isEmpty)

      if let message { Text(message).foregroundStyle(.red) }

      Button("No Home Assistant? Try a demo home") { home.tryDemo() }

      Text("The easy way to get a token: on your iPhone open Kestrel › Settings › Apple TV › Copy a token for Apple TV, then select the token field here and paste it with the keyboard that appears on your iPhone. Or create one in Home Assistant under your profile › Security › Long-lived access tokens.")
        .font(.callout)
        .foregroundStyle(.secondary)
    }
    .padding(80)
    .frame(maxWidth: 1400)
    // Keeps looking until it finds one: the first look often runs while the Local Network prompt is still up.
    .task {
      while !Task.isCancelled, found?.isEmpty ?? true {
        found = await findHomeAssistant()
      }
    }
  }
}
