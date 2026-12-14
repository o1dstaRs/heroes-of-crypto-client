import AppKit
import AVFoundation
import CoreText
import ImageIO
import SwiftUI

@MainActor
enum BattleResources {
    struct Portrait: Decodable {
        struct Framing: Decodable {
            let fit: String
            let scale: CGFloat
            let offsetX: CGFloat
            let offsetY: CGFloat
            let background: String
        }

        let background: String?
        let backgroundOpacity: Double
        let backgroundShadeAlpha: Double
        let backgroundShadeColor: UInt32
        let backgroundTone: String?
        let framing: Framing
        let mirrored: Bool
        let authoredFacing: CGFloat
    }

    private static let images = NSCache<NSString, NSImage>()
    private static let bitmaps = NSCache<NSString, CGImage>()
    private static let scaledIcons: NSCache<NSString, CGImage> = {
        let cache = NSCache<NSString, CGImage>()
        // Live window resizing can request many sizes of each combat icon.
        cache.totalCostLimit = 8 * 1024 * 1024
        return cache
    }()
    private static let portraitBitmaps: NSCache<NSString, CGImage> = {
        let cache = NSCache<NSString, CGImage>()
        cache.totalCostLimit = 64 * 1024 * 1024
        return cache
    }()
    private static var portraitLoads: [String: Task<CGImage?, Never>] = [:]
    static let portraits: [String: Portrait] = {
        guard let url = Bundle.main.url(forResource: "portraits", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: Portrait].self, from: data)) ?? [:]
    }()

    static let projection = BattlefieldArtwork.bundled

    struct SynergyArt: Decodable {
        let icon: String
        let description: String
        /// The synergy's effect in each app language, by language code.
        let translations: [String: String]?
    }

    static let synergies: [String: SynergyArt] = {
        guard let file = Bundle.main.url(forResource: "sandbox-synergies", withExtension: "json"),
              let data = try? Data(contentsOf: file) else { return [:] }
        return (try? JSONDecoder().decode([String: SynergyArt].self, from: data)) ?? [:]
    }()

    static func image(_ name: String) -> NSImage? {
        let key = name as NSString
        if let cached = images.object(forKey: key) { return cached }
        guard let url = Bundle.main.url(forResource: name, withExtension: "webp"),
              let image = NSImage(contentsOf: url) else { return nil }
        images.setObject(image, forKey: key)
        return image
    }

    static func cgImage(_ name: String) -> CGImage? {
        let key = name as NSString
        if let cached = bitmaps.object(forKey: key) { return cached }
        guard let bitmap = image(name)?.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return nil }
        bitmaps.setObject(bitmap, forKey: key)
        return bitmap
    }

    static func prepareSandboxArtwork(for catalogue: [SandboxCreature]) async {
        BattlefieldWindAura.prewarm()
        BattlefieldGriffinAura.prewarm()
        BattlefieldPegasusAura.prewarm()
        var names: Set<String> = [
            "board-0", "ready-plate", "army_icon", "board_icon", "flag_green_icon", "flag_red_icon", "tr_up",
            "ui_container_frame_1_9slice", "ui_container_frame_2_9slice",
            "ui_ai_toggle_orb_green_on", "ui_ai_toggle_orb_red_on",
            "ui_control_fullscreen_forged_bronze_v1",
            "ui_control_music_on_forged_bronze_v1", "ui_control_music_muted_forged_bronze_v1",
        ]
        for side in ["left", "right"] {
            for piece in ["center_v11", "inner_v11", "outer_rail_v12", "outer_top_v12", "outer_bottom_v12"] {
                names.insert("\(side)-\(piece)")
            }
        }
        for entry in catalogue where entry.level == 1 {
            names.insert("\(creature(entry.name))_portrait")
            if let background = portraits[entry.name]?.background { names.insert(background) }
        }
        let pending = names.sorted().compactMap { name -> (String, URL)? in
            guard bitmaps.object(forKey: name as NSString) == nil,
                  let url = Bundle.main.url(forResource: name, withExtension: "webp") else { return nil }
            return (name, url)
        }
        guard !pending.isEmpty else { return }
        let decode = Task.detached(priority: .userInitiated) {
            pending.compactMap { name, url -> (String, CGImage)? in
                // CA can decode an ImageIO-backed NSImage during the first render. Materialize the
                // pixels on this worker before SwiftUI attaches the board and its roster.
                guard !Task.isCancelled, let bitmap = BattlefieldAtlas.decode(url, maxDimension: nil) else { return nil }
                return (name, bitmap)
            }
        }
        let ready = await withTaskCancellationHandler { await decode.value } onCancel: { decode.cancel() }
        guard !Task.isCancelled else { return }
        for (name, bitmap) in ready {
            let key = name as NSString
            bitmaps.setObject(bitmap, forKey: key)
            images.setObject(NSImage(cgImage: bitmap, size: .zero), forKey: key)
        }
    }

    static func scaledIcon(_ name: String, pixelSide: Int) -> CGImage? {
        let key = "\(name)-\(pixelSide)" as NSString
        if let cached = scaledIcons.object(forKey: key) { return cached }
        guard let artwork = cgImage(name),
              let space = CGColorSpace(name: CGColorSpace.sRGB),
              let canvas = CGContext(data: nil, width: pixelSide, height: pixelSide, bitsPerComponent: 8, bytesPerRow: 0,
                                     space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        canvas.interpolationQuality = .high
        canvas.draw(artwork, in: CGRect(x: 0, y: 0, width: pixelSide, height: pixelSide))
        guard let icon = canvas.makeImage() else { return nil }
        scaledIcons.setObject(icon, forKey: key, cost: icon.bytesPerRow * icon.height)
        return icon
    }

    static func inspectorPortrait(for name: String) -> CGImage? {
        portraitBitmaps.object(forKey: "\(creature(name))_inspect" as NSString)
    }

    static func loadInspectorPortrait(for name: String, priority: TaskPriority = .userInitiated) async -> CGImage? {
        await loadPortraitBitmap("\(creature(name))_inspect", priority: priority)
    }

    static func loadSidebarPortrait(for name: String, priority: TaskPriority = .userInitiated) async -> SidebarPortraits.ReadyArtwork {
        let layout = SidebarPortraits.artwork(for: name)
        let portrait = portraits[name]
        async let background = loadPortraitBitmap(portrait?.background, priority: priority)
        let poster: CGImage? = if let page = layout?.animation?.pages.first {
            await SidebarPortraits.frame(.init(page: page, index: 0), priority: priority)
        } else { nil }
        let cutout: CGImage? = if let poster { poster } else { await loadInspectorPortrait(for: name, priority: priority) }
        let card: CGImage? = if cutout == nil || portrait?.framing.background == "soft" {
            await loadPortraitBitmap("\(creature(name))_portrait", priority: priority)
        } else { nil }
        return .init(layout: layout, animation: poster == nil ? nil : layout?.animation,
                     cutout: cutout, background: await background, card: card)
    }

    private static func loadPortraitBitmap(_ resource: String?, priority: TaskPriority) async -> CGImage? {
        guard let resource else { return nil }
        let key = resource as NSString
        if let cached = portraitBitmaps.object(forKey: key) { return cached }
        if let load = portraitLoads[resource] { return await load.value }
        guard let url = Bundle.main.url(forResource: resource, withExtension: "webp") else { return nil }
        let load = Task {
            let bitmap = await Task.detached(priority: priority) { decodeBitmap(at: url) }.value
            if let bitmap {
                portraitBitmaps.setObject(bitmap, forKey: key, cost: bitmap.bytesPerRow * bitmap.height)
            }
            portraitLoads.removeValue(forKey: resource)
            return bitmap
        }
        portraitLoads[resource] = load
        return await load.value
    }

    nonisolated static func decodeBitmap(at url: URL) -> CGImage? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        return CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCacheImmediately: true] as CFDictionary)
    }

    static func nameFlag(_ team: Team, filled: Bool) -> CGImage? {
        let key = "flag-\(team.rawValue)-\(filled)" as NSString
        if let cached = bitmaps.object(forKey: key) { return cached }
        let width = 512
        let height = 128
        guard let artwork = cgImage("ui_creature_name_flag_classic_v9"),
              let space = CGColorSpace(name: CGColorSpace.sRGB),
              let canvas = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                                     space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue |
                                        CGBitmapInfo.byteOrder32Big.rawValue),
              let pixels = canvas.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
        canvas.interpolationQuality = .high
        canvas.draw(artwork, in: CGRect(x: 0, y: 0, width: width, height: height))
        let shades = BattlePalette.clothColors(team)
        let tint = team == .player ? 0.9 : team == .opponent ? 0.8 : 1
        let shifts: [UInt32] = [16, 8, 0]
        let cloth = (0..<width).map { x in
            let edge = abs(2 * Double(x) / Double(width - 1) - 1)
            return shifts.map { shift in
                let middle = Double((shades.center >> shift) & 255)
                let rim = Double((shades.edge >> shift) & 255)
                return (middle + (rim - middle) * edge) * tint / 255
            }
        }
        // Shade the folds from the source red channel and keep the painted gold trim.
        for y in 0..<height {
            for x in 0..<width {
                let offset = (y * width + x) * 4
                let alpha = Double(pixels[offset + 3])
                guard alpha > 0 else { continue }
                let red = Double(pixels[offset])
                let material = min(1, red / alpha)
                let goldRatio = Double(pixels[offset + 1]) / max(1, red)
                let gold = min(1, max(0, (goldRatio - 0.30) / 0.25))
                let goldMix = gold * gold * (3 - 2 * gold)
                for channel in 0..<3 {
                    let tone = filled ? cloth[x][channel] * (2 * min(1, 1.35 * material)) : 0.15 * material + 0.028
                    let painted = Double(pixels[offset + channel])
                    pixels[offset + channel] = UInt8(min(alpha, tone * alpha * (1 - goldMix) + painted * goldMix))
                }
            }
        }
        guard let flag = canvas.makeImage() else { return nil }
        bitmaps.setObject(flag, forKey: key)
        return flag
    }

    static func creature(_ name: String) -> String {
        name.lowercased().replacingOccurrences(of: " ", with: "_")
    }

    static func spellIconName(_ name: String) -> String {
        "spell-\(creature(name))"
    }

    private static let stoneFrames = slicedStones("stones")
    private static let fightStoneFrames = slicedStones("stones-fight")

    private static func slicedStones(_ resource: String) -> [CGImage] {
        guard let atlas = cgImage(resource) else { return [] }
        return (0..<9).compactMap { index in
            atlas.cropping(to: CGRect(x: (index % 3) * 256, y: (index / 3) * 461, width: 256, height: 461))
        }
    }

    static func stone(_ cell: Cell, fighting: Bool) -> CGImage? {
        let frames = fighting && !fightStoneFrames.isEmpty ? fightStoneFrames : stoneFrames
        guard !frames.isEmpty else { return nil }
        return frames[(Int(cell.x) * 11 + Int(cell.y) * 7) % frames.count]
    }

    private static let displayName: String? = {
        guard let url = Bundle.main.url(forResource: "HoCForge-Regular", withExtension: "ttf"),
              let descriptor = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor],
              let font = descriptor.first else { return nil }
        CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        return CTFontDescriptorCopyAttribute(font, kCTFontNameAttribute) as? String
    }()

    static func display(_ size: CGFloat) -> Font {
        if let displayName { return .custom(displayName, size: size) }
        return .system(size: size, design: .serif)
    }

    static func forecastFont(_ size: CGFloat) -> CTFont {
        CTFontCreateWithName((displayName ?? "Georgia") as CFString, size, nil)
    }
}

@MainActor
final class BattleSound {
    private struct SpellSound: Decodable { let slug: String }
    private static let spellSounds: [String: SpellSound] = {
        guard let url = Bundle.main.url(forResource: "spell-sounds", withExtension: "json", subdirectory: "Sounds"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: SpellSound].self, from: data)) ?? [:]
    }()
    private var players: [String: AVAudioPlayer] = [:]
    private var movement: AVAudioPlayer?
    private let audio: GameAudioSettings

    init(audio: GameAudioSettings) {
        self.audio = audio
    }

    static func castKey(for spell: String, caster: String) -> String? {
        if caster == "Blacksmith" && spell == "Craft" { return "blacksmith_cast" }
        return spellSounds[spell]?.slug
    }

    func play(_ key: String) {
        let gain = audio.gain(.effects)
        guard gain > 0 else { return }
        guard let player = player(for: key) else { return }
        player.volume = gain
        player.numberOfLoops = 0
        player.currentTime = 0
        player.play()
    }

    func startMovement(_ key: String) {
        stopMovement()
        let gain = audio.gain(.effects)
        guard gain > 0 else { return }
        guard let player = player(for: key) else { return }
        player.volume = gain
        player.numberOfLoops = -1
        player.currentTime = 0
        player.play()
        movement = player
    }

    func stopMovement() {
        movement?.stop()
        movement = nil
    }

    func refreshMix() {
        let gain = audio.gain(.effects)
        for player in players.values { player.volume = gain }
    }

    private func player(for key: String) -> AVAudioPlayer? {
        if players[key] == nil,
           let url = Bundle.main.url(forResource: key, withExtension: "mp3", subdirectory: "Sounds") {
            players[key] = try? AVAudioPlayer(contentsOf: url)
        }
        return players[key]
    }
}
