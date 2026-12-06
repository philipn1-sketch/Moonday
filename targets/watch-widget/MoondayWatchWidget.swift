import SwiftUI
import WidgetKit

// Moonday on the watch face and in the Smart Stack: the cycle day or days to the next period, and the
// phase. It reads the summary the Watch app last got from the iPhone (app group), so it works with the
// iPhone out of reach. Free for everyone. With the Moonday lock on, the iPhone sends no cycle details.

private let moondayGroup = "group.com.quickquotegroup.moonday"
private let glanceKey = "moonday.glance"

struct Glance: Codable {
  var headline: String
  var detail: String
  var phase: String
  var tone: String
  var next: String
  var short: String?
}

/// The few fixed words, in every language the iPhone app ships (the rest comes from the iPhone already translated).
private enum Words {
  static let table: [String: (open: String, about: String)] = [
    "en": ("Open Moonday on your iPhone", "Your cycle day and next period."),
    "de": ("Öffne Moonday auf deinem iPhone", "Dein Zyklustag und deine nächste Periode."),
    "es": ("Abre Moonday en tu iPhone", "Tu día del ciclo y tu próxima regla."),
    "fr": ("Ouvre Moonday sur ton iPhone", "Ton jour de cycle et tes prochaines règles."),
    "it": ("Apri Moonday sul tuo iPhone", "Il giorno del ciclo e le prossime mestruazioni."),
    "pt": ("Abra o Moonday no seu iPhone", "Seu dia do ciclo e sua próxima menstruação."),
    "nl": ("Open Moonday op je iPhone", "Je cyclusdag en je volgende menstruatie."),
    "ja": ("iPhoneでMoondayを開いてください", "周期の日数と次の生理。"),
    "ko": ("iPhone에서 Moonday를 여세요", "주기 일수와 다음 생리."),
    "zh": ("在 iPhone 上打开 Moonday", "你的周期天数和下次月经。"),
  ]

  static var current: (open: String, about: String) {
    for tag in Locale.preferredLanguages {
      let parts = tag.lowercased().split(separator: "-").map(String.init)
      guard let lang = parts.first else { continue }
      if lang == "zh" {
        return table[parts.contains(where: { ["hant", "tw", "hk", "mo"].contains($0) }) ? "en" : "zh"]!
      }
      if let w = table[lang] { return w }
    }
    return table["en"]!
  }
}

private func tone(_ t: String) -> Color {
  switch t {
  case "period": return Color(red: 0xF2 / 255, green: 0x73 / 255, blue: 0x8C / 255)
  case "fertile": return Color(red: 0x5F / 255, green: 0xD3 / 255, blue: 0xC4 / 255)
  case "ovulation": return Color(red: 0xC9 / 255, green: 0xA2 / 255, blue: 0xFF / 255)
  default: return Color(red: 0xB9 / 255, green: 0xA6 / 255, blue: 0xFF / 255)
  }
}

struct Entry: TimelineEntry {
  let date: Date
  let glance: Glance?
}

struct Provider: TimelineProvider {
  func load() -> Glance? {
    guard let data = UserDefaults(suiteName: moondayGroup)?.data(forKey: glanceKey) else { return nil }
    return try? JSONDecoder().decode(Glance.self, from: data)
  }

  func placeholder(in context: Context) -> Entry {
    // her own summary when there is one, so nothing shows in a language she doesn't read
    Entry(date: Date(), glance: load())
  }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(Entry(date: Date(), glance: load()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    // the Watch app reloads this whenever the iPhone sends a new summary; otherwise look again after midnight
    let tomorrow = Calendar.current.startOfDay(for: Date().addingTimeInterval(86_400)).addingTimeInterval(60)
    completion(Timeline(entries: [Entry(date: Date(), glance: load())], policy: .after(tomorrow)))
  }
}

struct MoondayWatchWidgetView: View {
  @Environment(\.widgetFamily) var family
  let entry: Entry

  var body: some View {
    let g = entry.glance
    let short = (g?.short ?? "").isEmpty ? nil : g?.short
    switch family {
    case .accessoryCircular:
      ZStack {
        AccessoryWidgetBackground()
        if let short {
          Text(short)
            .font(.system(size: 18, weight: .bold, design: .rounded))
            .minimumScaleFactor(0.5)
            .foregroundStyle(tone(g?.tone ?? "calm"))
        } else {
          Image(systemName: "moon.fill").font(.system(size: 18))
        }
      }
      .widgetAccentable()
    case .accessoryCorner:
      Image(systemName: "moon.fill")
        .font(.system(size: 20))
        .widgetLabel(short ?? "")
    case .accessoryInline:
      if let g, !g.headline.isEmpty {
        Text(g.headline)
      } else {
        Text(Words.current.open)
      }
    default:
      // accessoryRectangular: the watch face and the Smart Stack
      VStack(alignment: .leading, spacing: 1) {
        HStack(spacing: 4) {
          Image(systemName: "moon.fill").font(.system(size: 12)).foregroundStyle(tone(g?.tone ?? "calm"))
          Text("Moonday").font(.system(size: 13, weight: .semibold, design: .rounded))
        }
        Text(g?.headline ?? Words.current.open)
          .font(.system(size: 16, weight: .bold, design: .rounded))
          .minimumScaleFactor(0.6)
          .lineLimit(2)
        if let g, !g.phase.isEmpty {
          Text(g.phase)
            .font(.system(size: 13, weight: .medium, design: .rounded))
            .foregroundStyle(tone(g.tone))
            .lineLimit(1)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

@main
struct MoondayWatchWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MoondayWatchWidget", provider: Provider()) { entry in
      MoondayWatchWidgetView(entry: entry)
        .containerBackground(.fill.tertiary, for: .widget)
    }
    .configurationDisplayName("Moonday")
    .description(Text(Words.current.about))
    .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
  }
}
