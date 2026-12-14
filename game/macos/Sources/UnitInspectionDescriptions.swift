import Foundation
import JavaScriptCore

enum GameLocalization {
    /// The app's languages besides English, by language code, with their strings tables (`*.lproj`).
    static let folders = ["ru": "ru", "zh": "zh-Hans"]
    private static let tables = folders.compactMapValues {
        Bundle.main.url(forResource: $0, withExtension: "lproj").flatMap(Bundle.init(url:))
    }

    /// The SwiftUI locale for a language preference ("zh" reads its Simplified Chinese table).
    static func locale(for language: String) -> Locale {
        Locale(identifier: language == "zh" ? "zh-Hans" : language)
    }

    /// "ru", "zh" or "en": the language whose text a view shows.
    static func code(_ locale: Locale) -> String {
        let code = locale.language.languageCode?.identifier ?? "en"
        return folders[code] == nil ? "en" : code
    }

    static func text(_ key: String, locale: Locale) -> String {
        guard let table = tables[code(locale)] else { return key }
        return table.localizedString(forKey: key, value: key, table: nil)
    }

    static func format(_ key: String, locale: Locale, _ arguments: CVarArg...) -> String {
        String(format: text(key, locale: locale), locale: locale, arguments: arguments)
    }

    /// Russian text agrees a noun with the number before it through `{one|few|many}`, as the web's translate.ts does:
    /// "{} {круг|круга|кругов}" filled with 3 reads "3 круга". Other languages never write the group.
    static func plurals(_ text: String) -> String {
        guard text.contains("|") else { return text }
        let pattern = /([0-9]+(?:[.,][0-9]+)?)(\s*)\{([^|{}]*)\|([^|{}]*)\|([^|{}]*)\}/
        return text.replacing(pattern) { match in
            let value = String(match.output.1)
            let form: Substring
            if value.contains(".") || value.contains(",") {
                form = match.output.4
            } else {
                let count = abs(Int(value) ?? 0)
                let mod10 = count % 10, mod100 = count % 100
                if mod10 == 1 && mod100 != 11 {
                    form = match.output.3
                } else if (2...4).contains(mod10) && !(12...14).contains(mod100) {
                    form = match.output.4
                } else {
                    form = match.output.5
                }
            }
            return value + match.output.2 + form
        }
    }
}

struct UnitInspectionDescription: Equatable {
    let title: String
    let description: String
    var note: String? = nil

    var accessibilityHint: String {
        [description.isEmpty ? nil : description, note].compactMap { $0 }.joined(separator: " ")
    }
}

enum UnitInspectionDescriptions {
    private struct Catalog: Decodable, Sendable {
        struct Ability: Decodable, Sendable {
            let description: String
            /// The card in each app language, by language code.
            let translations: [String: String]?
            let stackPowered: Bool
        }

        struct Spell: Decodable, Sendable {
            let description: String
            let translations: [String: String]?
            let applied: String
            let stackPower: Int
        }

        let abilities: [String: Ability]
        let spells: [String: Spell]
        let effects: [String: String]
        let auras: [String: String]
        let wholeBattle: Double
    }

    private static let catalog: Catalog? = {
        guard let url = Bundle.main.url(forResource: "unit-inspection", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Catalog.self, from: data)
    }()

    /// `live` is the stack's own card from ``UnitAbilityCards``, with its real numbers; without one the catalogue's
    /// card shows the ability's base power.
    static func ability(_ name: String, locale: Locale = Locale(identifier: "en"),
                        live: String? = nil) -> UnitInspectionDescription {
        let definition = catalog?.abilities[name]
        let translated = definition?.translations?[GameLocalization.code(locale)]
        return UnitInspectionDescription(title: name, description: live ?? translated ?? definition?.description ?? "",
                                         note: definition?.stackPowered == true
                                            ? GameLocalization.text("Scales with stack power.", locale: locale) : nil)
    }

    /// Whether the ability's power grows with stack power, as the browser's pips under its icon show.
    static func isStackPowered(_ name: String) -> Bool { catalog?.abilities[name]?.stackPowered == true }

    static func spell(_ spell: StackSpell, locale: Locale = Locale(identifier: "en")) -> UnitInspectionDescription {
        let definition = catalog?.spells[spell.name]
        let translated = definition?.translations?[GameLocalization.code(locale)]
        let scrolls = GameLocalization.format(spell.charges == 1 ? "%lld scroll left." : "%lld scrolls left.",
                                               locale: locale, spell.charges)
        let requirement = definition.map { GameLocalization.format("Requires stack power %lld.", locale: locale, $0.stackPower) }
        return UnitInspectionDescription(title: spell.name, description: translated ?? definition?.description ?? "",
                                         note: [scrolls, requirement].compactMap { $0 }.joined(separator: " "))
    }

    static func status(_ status: StackStatus, locale: Locale = Locale(identifier: "en")) -> UnitInspectionDescription {
        let auraName = status.name.hasSuffix(" Aura") ? String(status.name.dropLast(" Aura".count)) : status.name
        let aura = catalog?.auras[status.name] ?? catalog?.auras[auraName]
        let unlimited = status.laps >= Double(9_007_199_254_740_991)
        let isAura = unlimited && aura != nil
        let template: String?
        if status.kind == .effect {
            template = catalog?.effects[status.name] ?? catalog?.spells[status.name]?.applied
        } else if isAura {
            template = aura
        } else {
            template = catalog?.spells[status.name]?.applied ?? aura ?? catalog?.effects[status.name]
        }

        var power = status.power
        var second = status.second.map(Double.init) ?? status.first.map(Double.init) ?? power
        if status.name == "Sniper Augment" {
            // Unlike weapon buffs, the Sniper Augment stores both percentages as separate properties.
            power = status.first.map(Double.init) ?? power
        } else if status.name == "Crown of Command" {
            second = status.first.map(Double.init) ?? 0
        }
        var description = GameLocalization.text(template ?? "", locale: locale)
        if status.name == "Armor Augment" || status.name == "Sniper Augment",
           let first = description.range(of: "{}") {
            description.replaceSubrange(first, with: statusNumber(power, locale: locale))
            if let remaining = description.range(of: "{}") {
                description.replaceSubrange(remaining, with: statusNumber(second, locale: locale))
            }
        }
        description = description.replacingOccurrences(of: "{}", with: statusNumber(power, locale: locale))
            .replacingOccurrences(of: "[]", with: statusNumber(second, locale: locale))
            .replacingOccurrences(of: "<>", with: statusNumber(status.second.map(Double.init) ?? power, locale: locale))
        description = GameLocalization.plurals(description)
        let note: String?
        if unlimited {
            note = isAura ? GameLocalization.text("While in aura range.", locale: locale) : nil
        } else if status.laps == catalog?.wholeBattle {
            note = GameLocalization.text("Lasts for the battle.", locale: locale)
        } else if status.laps > 0 {
            note = GameLocalization.format(status.laps == 1 ? "%@ lap remaining." : "%@ laps remaining.",
                                           locale: locale, statusNumber(status.laps, locale: locale))
        } else {
            note = nil
        }
        return UnitInspectionDescription(title: status.name, description: description, note: note)
    }

    static func statusBadge(_ status: StackStatus, locale: Locale) -> String? {
        guard status.power.isFinite, status.power > 0 else { return nil }
        switch (status.kind, status.name) {
        case (.buff, "Triumphant Roar"):
            return Int(exactly: status.power)?.formatted(.number.locale(locale))
        case (.debuff, "Dulling Defense") where status.laps > 0:
            return "−" + statusNumber(status.power, locale: locale)
        default:
            return nil
        }
    }

    private static func statusNumber(_ value: Double, locale: Locale) -> String {
        value.formatted(.number.locale(locale).precision(.fractionLength(0...4)))
    }
}

/// The browser's live ability cards: each {} filled from the stack's stack power, luck, its team's synergy ability
/// power and its buffs, by the same TypeScript the web's sidebar runs (`scripts/ability-descriptions.ts`, bundled as
/// `ability-descriptions.js`). The Zig battle keeps abilities as ids, so the text is rebuilt from what the view knows.
@MainActor
enum UnitAbilityCards {
    private struct Status: Encodable {
        let name: String
        let power: Double
        let laps: Double
        let first: Int?
        let second: Int?
    }

    private struct Input: Encodable {
        let name: String
        let faction: String
        let team: Int
        let amount: Int
        let stackPower: Double
        let luck: Double
        let abilityPower: Double
        let abilities: [String]
        let buffs: [Status]
        let debuffs: [Status]
        let language: String
    }

    private static let describe: JSValue? = {
        guard let url = Bundle.main.url(forResource: "ability-descriptions", withExtension: "js"),
              let code = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.evaluateScript(code)
        guard context.exception == nil, let function = context.objectForKeyedSubscript("hocAbilityDescriptions"),
              function.isObject else { return nil }
        return function
    }()
    private static var cache: [String: [String: String]] = [:]

    /// Card text by ability name; empty when the script is missing or does not know the creature.
    static func cards(for stack: Stack, locale: Locale) -> [String: String] {
        guard !stack.abilities.isEmpty else { return [:] }
        let status = { (status: StackStatus) in
            Status(name: status.name, power: status.power, laps: status.laps, first: status.first, second: status.second)
        }
        let input = Input(name: stack.name, faction: stack.faction.title, team: stack.team.rawValue,
                          amount: stack.amount, stackPower: stack.stackPower, luck: stack.luck,
                          abilityPower: stack.abilityPower ?? 0, abilities: stack.abilities,
                          buffs: stack.statuses.filter { $0.kind == .buff }.map(status),
                          debuffs: stack.statuses.filter { $0.kind == .debuff }.map(status),
                          language: GameLocalization.code(locale))
        guard let data = try? JSONEncoder().encode(input) else { return [:] }
        let key = String(decoding: data, as: UTF8.self)
        if let cached = cache[key] { return cached }
        var cards: [String: String] = [:]
        if let result = describe?.call(withArguments: [key]), result.isString, let json = result.toString(),
           let decoded = try? JSONDecoder().decode([String: String].self, from: Data(json.utf8)) {
            cards = decoded
        }
        if cache.count >= 256 { cache.removeAll(keepingCapacity: true) }
        cache[key] = cards
        return cards
    }
}
