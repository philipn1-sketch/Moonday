import SwiftUI
import WatchConnectivity
import WidgetKit

// Moonday on the Apple Watch: today's headline, cycle day and phase, and a button to log a period day.
// The iPhone keeps everything; the Watch shows the latest summary it was sent and passes the tap back.
// A tap made while the iPhone is out of reach is shown as logged straight away and queued; the iPhone
// saves it when they meet, then sends the new summary back. The complication and Smart Stack widget
// (targets/watch-widget) read the same summary from the app group.

/// The shared app group: the summary the watch face complication reads.
let moondayGroup = "group.com.quickquotegroup.moonday"
let glanceKey = "moonday.glance"

struct Glance: Codable, Equatable {
  var headline: String
  var detail: String
  var phase: String
  var tone: String
  var next: String
  var short: String?
  var plus: Bool?

  static var empty: Glance { Glance(headline: Words.get(.openOnPhone), detail: "", phase: "", tone: "calm", next: "", short: nil, plus: nil) }
}

/// The Watch's own fixed words, in every language the iPhone app ships. Everything else on the Watch
/// (the headline, phase and next period) arrives already in her language from the iPhone.
enum Words: String {
  case openOnPhone, plusOnly, logPeriod, loggedHere

  private static let table: [String: [Words: String]] = [
    "en": [.openOnPhone: "Open Moonday on your iPhone", .plusOnly: "The Watch app is part of Moonday Plus.", .logPeriod: "Log period", .loggedHere: "Logged on your watch. Your iPhone adds it when it is nearby."],
    "de": [.openOnPhone: "Öffne Moonday auf deinem iPhone", .plusOnly: "Die App für die Apple Watch gehört zu Moonday Plus.", .logPeriod: "Periode eintragen", .loggedHere: "Auf der Watch eingetragen. Dein iPhone übernimmt es, sobald es in der Nähe ist."],
    "es": [.openOnPhone: "Abre Moonday en tu iPhone", .plusOnly: "La app del Apple Watch es parte de Moonday Plus.", .logPeriod: "Registrar regla", .loggedHere: "Registrado en tu reloj. Tu iPhone lo añade cuando esté cerca."],
    "fr": [.openOnPhone: "Ouvre Moonday sur ton iPhone", .plusOnly: "L'app Apple Watch fait partie de Moonday Plus.", .logPeriod: "Noter mes règles", .loggedHere: "Noté sur ta montre. Ton iPhone l'ajoute dès qu'il est à proximité."],
    "it": [.openOnPhone: "Apri Moonday sul tuo iPhone", .plusOnly: "L'app per Apple Watch fa parte di Moonday Plus.", .logPeriod: "Segna le mestruazioni", .loggedHere: "Segnato sull'orologio. Il tuo iPhone lo aggiunge quando è vicino."],
    "pt": [.openOnPhone: "Abra o Moonday no seu iPhone", .plusOnly: "O app do Apple Watch faz parte do Moonday Plus.", .logPeriod: "Registrar menstruação", .loggedHere: "Registrado no relógio. Seu iPhone adiciona quando estiver por perto."],
    "nl": [.openOnPhone: "Open Moonday op je iPhone", .plusOnly: "De app voor de Apple Watch hoort bij Moonday Plus.", .logPeriod: "Menstruatie invoeren", .loggedHere: "Ingevoerd op je horloge. Je iPhone neemt het over zodra hij in de buurt is."],
    "ja": [.openOnPhone: "iPhoneでMoondayを開いてください", .plusOnly: "Apple WatchアプリはMoonday Plusの機能です。", .logPeriod: "生理を記録", .loggedHere: "Watchで記録しました。iPhoneが近くにあるときに追加されます。"],
    "ko": [.openOnPhone: "iPhone에서 Moonday를 여세요", .plusOnly: "Apple Watch 앱은 Moonday Plus에 포함됩니다.", .logPeriod: "생리 기록", .loggedHere: "워치에 기록했어요. iPhone이 가까이 있으면 추가됩니다."],
    "zh": [.openOnPhone: "在 iPhone 上打开 Moonday", .plusOnly: "Apple Watch App 属于 Moonday Plus。", .logPeriod: "记录月经", .loggedHere: "已在手表上记录。iPhone 在附近时会添加。"],
  ]

  /// Same rule as the iPhone app: the first language she reads that Moonday has; Traditional Chinese reads English.
  static var language: String {
    for tag in Locale.preferredLanguages {
      let parts = tag.lowercased().split(separator: "-").map(String.init)
      guard let lang = parts.first else { continue }
      if lang == "zh" {
        return parts.contains(where: { ["hant", "tw", "hk", "mo"].contains($0) }) ? "en" : "zh"
      }
      if table[lang] != nil { return lang }
    }
    return "en"
  }

  static func get(_ w: Words) -> String { table[language]?[w] ?? table["en"]![w]! }
}

enum Palette {
  static let bg = Color(red: 0x14 / 255, green: 0x13 / 255, blue: 0x2B / 255)
  static let surface = Color(red: 0x22 / 255, green: 0x20 / 255, blue: 0x42 / 255)
  static let ink = Color(red: 0xF1 / 255, green: 0xEE / 255, blue: 0xFB / 255)
  static let muted = Color(red: 0xA9 / 255, green: 0xA4 / 255, blue: 0xC9 / 255)
  static let period = Color(red: 0xF2 / 255, green: 0x73 / 255, blue: 0x8C / 255)
  static let fertile = Color(red: 0x5F / 255, green: 0xD3 / 255, blue: 0xC4 / 255)
  static let ovulation = Color(red: 0xC9 / 255, green: 0xA2 / 255, blue: 0xFF / 255)
  static let calm = Color(red: 0xB9 / 255, green: 0xA6 / 255, blue: 0xFF / 255)

  static func tone(_ t: String) -> Color {
    switch t {
    case "period": return period
    case "fertile": return fertile
    case "ovulation": return ovulation
    default: return calm
    }
  }
}

final class PhoneLink: NSObject, ObservableObject, WCSessionDelegate {
  @Published var glance: Glance
  /// When she last logged on the Watch, until the iPhone has answered with a newer summary.
  @Published var loggedAt: Date?
  private static let saved = glanceKey
  private static let loggedKey = "moonday.loggedAt"
  private let shared = UserDefaults(suiteName: moondayGroup) ?? .standard

  override init() {
    if let data = shared.data(forKey: PhoneLink.saved) ?? UserDefaults.standard.data(forKey: PhoneLink.saved),
       let g = try? JSONDecoder().decode(Glance.self, from: data) {
      glance = g
    } else {
      glance = .empty
    }
    let at = shared.double(forKey: PhoneLink.loggedKey)
    // a tap from an earlier day no longer says "logged today"
    loggedAt = at > 0 && Calendar.current.isDateInToday(Date(timeIntervalSince1970: at)) ? Date(timeIntervalSince1970: at) : nil
    super.init()
    if WCSession.isSupported() {
      WCSession.default.delegate = self
      WCSession.default.activate()
    }
  }

  /// Logs today on the wrist. Sent at once when the iPhone is in reach, otherwise queued by the system and
  /// delivered when they meet, even if neither app is open then. The iPhone saves it for the day it was tapped.
  func logPeriod() {
    let now = Date()
    let message: [String: Any] = ["action": "period", "at": now.timeIntervalSince1970 * 1000]
    let session = WCSession.default
    if session.activationState == .activated && session.isReachable {
      session.sendMessage(message, replyHandler: nil) { _ in session.transferUserInfo(message) }
    } else {
      session.transferUserInfo(message)
    }
    loggedAt = now
    shared.set(now.timeIntervalSince1970, forKey: PhoneLink.loggedKey)
  }

  private func apply(_ context: [String: Any]) {
    guard let json = context["glance"] as? String, let g = try? JSONDecoder().decode(Glance.self, from: Data(json.utf8)) else { return }
    DispatchQueue.main.async {
      // a summary that arrives after her tap already counts it, so the iPhone's words take over
      if self.loggedAt != nil, g != self.glance {
        self.loggedAt = nil
        self.shared.removeObject(forKey: PhoneLink.loggedKey)
      }
      self.glance = g
      if let data = try? JSONEncoder().encode(g) {
        self.shared.set(data, forKey: PhoneLink.saved)
        WidgetCenter.shared.reloadAllTimelines()
      }
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    apply(session.receivedApplicationContext)
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    apply(applicationContext)
  }
}

struct ContentView: View {
  @EnvironmentObject var link: PhoneLink

  var body: some View {
    let g = link.glance
    ScrollView {
      VStack(alignment: .leading, spacing: 8) {
        if g.plus == false {
          Text(Words.get(.plusOnly))
            .font(.system(size: 15, weight: .medium, design: .rounded))
            .foregroundStyle(Palette.muted)
        } else {
          if !g.detail.isEmpty {
            Text(g.detail)
              .font(.system(size: 13, weight: .medium, design: .rounded))
              .foregroundStyle(Palette.muted)
          }
          Text(g.headline)
            .font(.system(size: 24, weight: .bold, design: .rounded))
            .foregroundStyle(Palette.ink)
            .minimumScaleFactor(0.6)
          if !g.phase.isEmpty {
            Text(g.phase)
              .font(.system(size: 14, weight: .semibold, design: .rounded))
              .foregroundStyle(Palette.tone(g.tone))
          }
          if !g.next.isEmpty {
            Text(g.next)
              .font(.system(size: 12, weight: .medium, design: .rounded))
              .foregroundStyle(Palette.muted)
          }
          if link.loggedAt != nil {
            Text(Words.get(.loggedHere))
              .font(.system(size: 14, weight: .semibold, design: .rounded))
              .foregroundStyle(Palette.period)
              .fixedSize(horizontal: false, vertical: true)
              .padding(.top, 6)
          } else {
            Button { link.logPeriod() } label: {
              Text(Words.get(.logPeriod))
                .font(.system(size: 17, weight: .bold, design: .rounded))
                .minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 44)
                .foregroundStyle(Palette.bg)
                .background(RoundedRectangle(cornerRadius: 14).fill(Palette.period))
            }
            .buttonStyle(.plain)
            .padding(.top, 6)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .background(Palette.bg)
  }
}

@main
struct MoondayWatchApp: App {
  @StateObject private var link = PhoneLink()

  var body: some Scene {
    WindowGroup {
      ContentView().environmentObject(link)
    }
  }
}
