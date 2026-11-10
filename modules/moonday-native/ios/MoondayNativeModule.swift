import ExpoModulesCore
import HealthKit
import WatchConnectivity

/// The app group shared with the widget and the Siri shortcuts.
let moondayGroup = "group.com.quickquotegroup.moonday"
let glanceKey = "moonday.glance"
let pendingKey = "moonday.pending"

/**
 Jobs the app's JavaScript can't do by itself:
 - keep a short summary of her cycle where Siri and the Watch can read it
 - hand taps made on the Watch to the app
 - read and write her period days in Apple Health, when she turns that on
 */
public class MoondayNativeModule: Module {
  private let bridge = WatchBridge()
  private let health = HKHealthStore()
  private let flowType = HKObjectType.categoryType(forIdentifier: .menstrualFlow)!

  public func definition() -> ModuleDefinition {
    Name("MoondayNative")

    Events("onWatchAction")

    OnCreate {
      bridge.start()
    }

    OnStartObserving {
      self.bridge.listen { [weak self] action in
        self?.sendEvent("onWatchAction", action)
      }
    }

    OnStopObserving {
      self.bridge.listen(nil)
    }

    Function("setGlance") { (json: String) in
      UserDefaults(suiteName: moondayGroup)?.set(json, forKey: glanceKey)
      self.bridge.send(json)
    }

    Function("takePendingActions") { () -> [[String: Any]] in
      // taps on the Watch, and what Siri was asked to do while the app was not running
      var out = self.bridge.takePending()
      if let shared = UserDefaults(suiteName: moondayGroup), let waiting = shared.array(forKey: pendingKey) as? [[String: Any]], !waiting.isEmpty {
        shared.removeObject(forKey: pendingKey)
        out.append(contentsOf: waiting)
      }
      return out
    }

    Function("healthAvailable") { () -> Bool in
      return HKHealthStore.isHealthDataAvailable()
    }

    /// Asks once for permission to read and write Menstrual Flow. Resolves when she has answered, with whether
    /// Moonday may write: the request itself succeeds even when she says no.
    AsyncFunction("requestHealth") { (promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable() else { return promise.resolve(false) }
      self.health.requestAuthorization(toShare: [self.flowType], read: [self.flowType]) { _, _ in
        promise.resolve(self.health.authorizationStatus(for: self.flowType) == .sharingAuthorized)
      }
    }

    /// Replaces what Moonday wrote for one day ("2026-11-10") with this flow, or removes it when flow is null.
    AsyncFunction("saveFlow") { (day: String, flow: String?, firstDay: Bool, promise: Promise) in
      guard let start = Self.dayStart(day) else { return promise.resolve(false) }
      let end = Calendar.current.date(byAdding: .day, value: 1, to: start)!
      let mine = HKQuery.predicateForObjects(from: HKSource.default())
      let within = HKQuery.predicateForSamples(withStart: start, end: end, options: .strictStartDate)
      let predicate = NSCompoundPredicate(andPredicateWithSubpredicates: [mine, within])
      self.health.deleteObjects(of: self.flowType, predicate: predicate) { _, _, _ in
        guard let flow = flow, let value = Self.flowValue(flow) else { return promise.resolve(true) }
        let sample = HKCategorySample(type: self.flowType, value: value, start: start, end: end,
                                      metadata: [HKMetadataKeyMenstrualCycleStart: firstDay])
        self.health.save(sample) { ok, _ in promise.resolve(ok) }
      }
    }

    /// Menstrual Flow logged in Apple Health by any app since a day, as [{date, flow}].
    AsyncFunction("readFlows") { (since: String, promise: Promise) in
      guard let start = Self.dayStart(since) else { return promise.resolve([]) }
      let predicate = HKQuery.predicateForSamples(withStart: start, end: nil, options: [])
      let query = HKSampleQuery(sampleType: self.flowType, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
        let out: [[String: String]] = (samples as? [HKCategorySample] ?? []).compactMap { s in
          guard let flow = Self.flowName(s.value) else { return nil }
          return ["date": Self.dayKey(s.startDate), "flow": flow, "source": s.sourceRevision.source.bundleIdentifier]
        }
        promise.resolve(out)
      }
      self.health.execute(query)
    }
  }

  static func dayStart(_ key: String) -> Date? {
    let parts = key.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3 else { return nil }
    return Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  static func dayKey(_ date: Date) -> String {
    let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
  }

  // Health's flow values (the same on every iOS version): 1 unspecified, 2 light, 3 medium, 4 heavy, 5 none.
  /// Spotting is light flow in Health's terms, so it is written as light and read back as light.
  static func flowValue(_ flow: String) -> Int? {
    switch flow {
    case "spotting", "light": return 2
    case "medium": return 3
    case "heavy": return 4
    default: return nil
    }
  }

  static func flowName(_ value: Int) -> String? {
    switch value {
    case 2: return "light"
    case 1, 3: return "medium"
    case 4: return "heavy"
    default: return nil
    }
  }
}

final class WatchBridge: NSObject, WCSessionDelegate {
  private var onAction: (([String: Any]) -> Void)?
  private var pending: [[String: Any]] = []
  private var lastSent = ""
  private let lock = NSLock()

  func listen(_ handler: (([String: Any]) -> Void)?) {
    lock.lock(); defer { lock.unlock() }
    onAction = handler
  }

  func start() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  /// `again` offers it even when it is what was sent last: the Watch may not have been there to take it.
  func send(_ json: String, again: Bool = false) {
    guard WCSession.isSupported() else { return }
    let session = WCSession.default
    guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
    lock.lock()
    let same = !again && json == lastSent
    if !same { lastSent = json }
    lock.unlock()
    if same { return }
    try? session.updateApplicationContext(["glance": json])
  }

  func takePending() -> [[String: Any]] {
    lock.lock(); defer { lock.unlock() }
    let out = pending
    pending = []
    return out
  }

  private func handle(_ message: [String: Any]) {
    guard let action = message["action"] as? String else { return }
    let at = (message["at"] as? Double) ?? Date().timeIntervalSince1970 * 1000
    let event: [String: Any] = ["action": action, "at": at]
    lock.lock()
    let handler = onAction
    if handler == nil { pending.append(event) }
    lock.unlock()
    handler?(event)
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    if let json = UserDefaults(suiteName: moondayGroup)?.string(forKey: glanceKey) {
      send(json, again: true)
    }
  }

  /// The Watch app was installed, or the Watch paired, after the summary was last offered: offer it again.
  func sessionWatchStateDidChange(_ session: WCSession) {
    if let json = UserDefaults(suiteName: moondayGroup)?.string(forKey: glanceKey) {
      send(json, again: true)
    }
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    WCSession.default.activate()
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    handle(message)
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
    handle(message)
    replyHandler(["ok": true])
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    handle(userInfo)
  }
}
