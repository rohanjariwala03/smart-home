import SwiftUI

@main
struct KestrelTVApp: App {
  @State private var home = Home()

  var body: some Scene {
    WindowGroup {
      Group {
        if home.signedIn { Dashboard() } else { SignIn() }
      }
      .environment(home)
    }
  }
}
