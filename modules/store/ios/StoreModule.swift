import ExpoModulesCore
import StoreKit

// Kestrel Pro with StoreKit 2 (and its app icons, below). StoreKit checks each transaction's signature on the phone, so there's no server:
// `active` lists the products the App Store says this Apple ID owns right now (renewed, not refunded or expired).
public class StoreModule: Module {
  private var updates: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("Store")
    Events("change")

    OnCreate { [weak self] in
      // Renewals, Ask to Buy approvals and purchases on other devices arrive here; they must be finished.
      self?.updates = Task { [weak self] in
        for await result in Transaction.updates {
          if case let .verified(transaction) = result { await transaction.finish() }
          self?.sendEvent("change")
        }
      }
    }
    OnDestroy { updates?.cancel() }

    AsyncFunction("products") { (ids: [String]) async throws -> [[String: Any]] in
      var plans: [[String: Any]] = []
      for product in try await Product.products(for: ids) {
        var info: [String: Any] = ["id": product.id, "price": product.displayPrice, "title": product.displayName]
        if let sub = product.subscription {
          info["period"] = sub.subscriptionPeriod.unit == .year ? "year" : "month"
          // Only an Apple ID that never had the trial in this subscription group gets it.
          let eligible = await sub.isEligibleForIntroOffer
          info["trial"] = eligible && sub.introductoryOffer?.paymentMode == .freeTrial
        }
        plans.append(info)
      }
      return plans
    }

    /** Buys `id`; true once it's paid for, false if cancelled or waiting for approval (Ask to Buy). */
    AsyncFunction("buy") { (id: String) async throws -> Bool in
      guard let product = try await Product.products(for: [id]).first else { throw Exception(name: "NotFound", description: "This plan isn't available.") }
      switch try await product.purchase() {
      case let .success(.verified(transaction)):
        await transaction.finish()
        return true
      case .success(.unverified):
        throw Exception(name: "Unverified", description: "The App Store couldn't verify this purchase.")
      default:
        return false
      }
    }

    AsyncFunction("active") { () async -> [String] in
      var ids: [String] = []
      for await result in Transaction.currentEntitlements {
        if case let .verified(transaction) = result, transaction.revocationDate == nil { ids.append(transaction.productID) }
      }
      return ids
    }

    /** Restore: asks the App Store for this Apple ID's purchases (it may ask to sign in). */
    AsyncFunction("restore") { () async throws in try await AppStore.sync() }

    // Pro's other app icons (plugins/with-app-icons.js); nil is the normal one. iOS shows its own "icon changed" alert.
    AsyncFunction("icon") { () -> String? in UIApplication.shared.alternateIconName }.runOnQueue(.main)
    AsyncFunction("setIcon") { (name: String?, promise: Promise) in
      UIApplication.shared.setAlternateIconName(name) { error in
        if let error { promise.reject("ICON", error.localizedDescription) } else { promise.resolve() }
      }
    }.runOnQueue(.main)

    // Apple's rating sheet. iOS decides whether it actually shows (at most 3 times in 365 days) and doesn't say.
    AsyncFunction("requestReview") { () async in
      await MainActor.run {
        let active = UIApplication.shared.connectedScenes.first { $0.activationState == .foregroundActive }
        if let scene = active as? UIWindowScene { AppStore.requestReview(in: scene) }
      }
    }

    AsyncFunction("manage") { () async throws in
      guard let scene = await UIApplication.shared.connectedScenes.first(where: { $0 is UIWindowScene }) as? UIWindowScene else { return }
      try await AppStore.showManageSubscriptions(in: scene)
    }
  }
}
