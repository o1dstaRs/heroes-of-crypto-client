import Foundation
import SwiftUI

struct BattleFloatingResult: Decodable {
    struct Damage: Decodable {
        struct Shadow: Decodable {
            let blur: CGFloat
            let angle: CGFloat
            let distance: CGFloat
        }

        let bottom: CGFloat
        let fontSize: CGFloat
        let strokeWidth: CGFloat
        let shadow: Shadow
    }

    struct Kills: Decodable {
        let bottom: CGFloat
        let fontSize: CGFloat
        let strokeWidth: CGFloat
        let iconSize: CGFloat
        let halfSpacing: CGFloat
        let y: CGFloat
    }

    let duration: TimeInterval
    let fadeIn: Double
    let fadeOutFrom: Double
    let flagGap: CGFloat
    let columnWidth: CGFloat
    let columns: [Int]
    let rowStep: CGFloat
    let damage: Damage
    let kills: Kills

    static let style = BattleStatusEffects.bundled?.floatingResult ?? Self(
        duration: 0.65, fadeIn: 0.125, fadeOutFrom: 0.62, flagGap: 6, columnWidth: 160,
        columns: [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6], rowStep: 46,
        damage: Damage(bottom: 36, fontSize: 60, strokeWidth: 5, shadow: .init(blur: 4, angle: .pi / 6, distance: 2)),
        kills: Kills(bottom: 80, fontSize: 40, strokeWidth: 4, iconSize: 40, halfSpacing: 25, y: 55)
    )

    var displayDuration: TimeInterval { max(duration, BattleStatusEffects.overheadDuration) }

    func opacity(at elapsed: TimeInterval) -> Double {
        max(0, min(1, elapsed / (duration * fadeIn), (displayDuration - elapsed) / (duration * (1 - fadeOutFrom))))
    }

    func offset(for lane: Int, casualties: Int, flagX: CGFloat, boardWidth: CGFloat, scale: CGSize) -> CGPoint {
        let spacing = columnWidth * scale.width
        let available = columns.filter { column in
            let center = flagX + CGFloat(column) * spacing
            return column == 0 || (center >= spacing / 2 && center <= boardWidth - spacing / 2)
        }
        let x = CGFloat(available[lane % available.count]) * spacing
        let bottom = casualties > 0 ? kills.bottom : damage.bottom
        let y = (bottom + flagGap + CGFloat(lane / available.count) * rowStep) * scale.height
        return CGPoint(x: x, y: -y)
    }

    func effectFlanks(artWidths: [CGFloat], captionWidths: [CGFloat], damage: ClosedRange<CGFloat>,
                      flagX: CGFloat, boardWidth: CGFloat, scale: CGFloat, center: Bool) -> (centers: [CGFloat], shift: CGFloat) {
        let gap = flagGap * scale
        var left = damage.lowerBound - gap
        var right = damage.upperBound + gap
        var span = damage
        let centers = zip(artWidths, captionWidths).map { art, caption -> CGFloat in
            let half = art / 2
            let tileCenter: CGFloat
            if flagX + right + art <= boardWidth {
                tileCenter = right + half
                right = tileCenter + caption / 2 + gap
            } else {
                tileCenter = left - half
                left = tileCenter - caption / 2 - gap
            }
            span = min(span.lowerBound, tileCenter - half)...max(span.upperBound, tileCenter + half)
            return tileCenter
        }
        let maximumShift: CGFloat = 60 * scale
        let shift = max(-maximumShift, min(maximumShift, -(span.lowerBound + span.upperBound) / 2))
        let minimum = -flagX - span.lowerBound
        let maximum = boardWidth - flagX - span.upperBound
        let bounded = minimum <= maximum ? max(minimum, min(maximum, shift)) : shift
        return (centers, center ? bounded : 0)
    }
}

struct BattleStatusEffects: Decodable {
    struct FlagMotion: Decodable {
        let kind: String
        let duration: TimeInterval
        let heightRatio: CGFloat
        let restarts: Bool
    }

    struct MissStealth: Decodable {
        struct Layer: Decodable {
            let color: UInt32
            let opacity: Double
            let shift: CGFloat
        }

        struct Band: Decodable {
            let x, y, width, height: CGFloat
        }

        struct Frame {
            let opacity, strength: Double
            let echoTravel, scanLine: CGFloat
        }

        let durationMs, peakMs, minimumOpacity: Double
        var echo: Layer? = nil
        var scan: Layer? = nil
        var bands: [Band]? = nil

        var duration: TimeInterval { durationMs / 1000 }

        func frame(at age: TimeInterval) -> Frame? {
            let elapsed = age * 1000
            guard (0..<durationMs).contains(elapsed) else { return nil }
            let progress = elapsed / durationMs
            let envelope = min(elapsed / peakMs, (durationMs - elapsed) / (durationMs - peakMs))
            let strength = envelope * envelope * (3 - 2 * envelope)
            return Frame(opacity: 1 - (1 - minimumOpacity) * strength, strength: strength,
                         echoTravel: 0.6 + 0.75 * progress, scanLine: -0.12 + 1.25 * progress)
        }
    }

    struct AiTurnBrain: Decodable {
        struct Clock {
            private var stackID: Int?
            private var started = Date.distantPast

            mutating func age(for id: Int?, at now: Date) -> TimeInterval? {
                if stackID != id {
                    stackID = id
                    started = now
                }
                return id == nil ? nil : max(0, now.timeIntervalSince(started))
            }
        }

        let resource: String
        let cols, rows, pixelLimit: Int
        let durationMs: Double
        let durations: [Double]
        let sizeCells, anchorY, gapCells: CGFloat

        func frame(at age: TimeInterval, reducedMotion: Bool) -> Int {
            guard !reducedMotion else { return 0 }
            let progress = (max(0, age) * 1000).truncatingRemainder(dividingBy: durationMs) / durationMs
            let frameTime = progress * durations.reduce(0, +)
            var end = 0.0
            return durations.firstIndex {
                end += $0
                return frameTime < end
            } ?? 0
        }

        func bounds(above flag: CGPoint, cellWidth: CGFloat, cellHeight: CGFloat) -> CGRect {
            let side = cellWidth * sizeCells
            return CGRect(x: flag.x - side / 2, y: flag.y - side * anchorY - cellHeight * gapCells,
                          width: side, height: side)
        }

        @MainActor
        func prewarm() {
            BattlefieldAtlas.prefetchStatus(resource, maxDimension: pixelLimit)
        }
    }

    struct Clip: Decodable {
        enum Style: String, Decodable { case common, roar, cut, beholder, procedural, borrow, petrifying, overhead }
        /// Authored milliseconds between the samples of an overhead clip's opacity.
        static let opacityStep = 10.0

        let resource: String
        let cols: Int
        let rows: Int
        let durations: [Double]
        let style: Style
        let fades: Bool?
        let restarts: Bool?
        let registration: [[Double]]?
        let opacity: [Double]?

        var authoredDuration: Double { durations.reduce(0, +) }
        var pixelLimit: Int { max(1024, max(cols, rows) * 256) }

        @MainActor
        func prewarm() {
            BattlefieldAtlas.prefetchStatus(resource, maxDimension: pixelLimit)
        }

        func sample(at progress: Double, appearanceSpeed: Double, reducedMotion: Bool) -> (frame: Int, opacity: Double)? {
            guard (0..<1).contains(progress) else { return nil }
            let total = authoredDuration
            let age = progress * total
            let accelerated = style != .beholder && style != .procedural && style != .borrow && style != .overhead
            let elapsed = reducedMotion ? total * 0.45 :
                accelerated ? max(age, min(age * appearanceSpeed, total / 3)) : age

            var end = 0.0
            guard let frame = durations.firstIndex(where: {
                end += $0
                return elapsed < end
            }) else { return nil }
            if reducedMotion { return (frame, 1) }
            let opacity: Double
            if style == .overhead, let curve = self.opacity, !curve.isEmpty {
                opacity = curve[min(curve.count - 1, max(0, Int(elapsed / Self.opacityStep)))]
            } else if style == .roar {
                opacity = Self.smooth(elapsed / (total * 0.12)) * Self.smooth((total - elapsed) / (total * 0.22))
            } else if style == .petrifying {
                opacity = min(1, progress / 0.09, (1 - progress) / 0.18)
            } else if style == .beholder {
                opacity = min(1, progress / 0.075, (1 - progress) / 0.15)
            } else if fades == true {
                opacity = min(1, progress * appearanceSpeed / 0.08, (1 - progress) / 0.22)
            } else {
                opacity = 1
            }
            return (frame, opacity)
        }

        private static func smooth(_ value: Double) -> Double {
            let t = min(1, max(0, value))
            return t * t * (3 - 2 * t)
        }
    }

    struct BorrowedGraceHalo: Decodable {
        let gold: UInt32
        let green: UInt32
        let startRadius: CGFloat
        let endRadius: CGFloat
        let spread: CGFloat
        let stroke: CGFloat
        let duration: Double
        let fadeIn: Double

        func sample(at progress: Double) -> (radius: CGFloat, opacity: Double) {
            let age = max(0, min(1, progress / duration))
            let easeOut = 1 - age
            return (startRadius + (endRadius - startRadius) * (1 - easeOut * easeOut * easeOut),
                    min(1, age / fadeIn) * easeOut * easeOut)
        }
    }

    /// The browser's PredatoryAssimilationPops: a painted claw grabs the stolen card above the victim's flag, carries it
    /// to the thief's and reveals it there. The authored timeline plays over the overhead duration, in real time.
    struct PredatoryAssimilation: Decodable {
        struct Layout: Decodable {
            let claw, captured, acquired, lift, stackLift, arc: CGFloat
        }

        struct Pose {
            let travel: CGFloat
            let frame: Int
            let claw, captured, acquired: Double
            let acquiredScale: CGFloat
        }

        let resource: String
        let cols: Int
        let rows: Int
        let lifeMs: Double
        let releaseMs: Double
        let stepMs: Double
        let poses: [[Double]]
        let layout: Layout

        var pixelLimit: Int { max(1024, max(cols, rows) * 256) }
        /// Real seconds after the theft's contact when the claw lets go of the card above the thief.
        var release: TimeInterval { releaseMs / lifeMs * BattleStatusEffects.overheadDuration }

        func pose(at age: TimeInterval) -> Pose? {
            let authored = max(0, age) / BattleStatusEffects.overheadDuration * lifeMs
            guard authored < lifeMs, let row = poses.isEmpty ? nil : poses[min(poses.count - 1, Int(authored / stepMs))],
                  row.count >= 6 else { return nil }
            return Pose(travel: CGFloat(row[0]), frame: Int(row[1]), claw: row[2], captured: row[3], acquired: row[4],
                        acquiredScale: CGFloat(row[5]))
        }

        @MainActor
        func prewarm() {
            BattlefieldAtlas.prefetchStatus(resource, maxDimension: pixelLimit)
        }
    }

    /// The browser's InfestHatchPops: once the victim's death plays out, authored cels hatch the summoned Arachna from
    /// its corpse while the body stays hidden, and the body takes over at the handoff cel. Real time, as the browser's.
    struct InfestHatch: Decodable {
        struct Art: Decodable {
            let resource: String
            let cols, rows, frameCount: Int
            let frameWidth: Double
        }

        let spider, queen: Art
        let speed, durationMs, frameMs, referenceCanvas, corpseBeatMs, corpseWaitMs, fadeInMs: Double
        let handoffFrame: Int

        /// Frames 1024 px cels at 512 px, about what a hatching body covers on a Retina board.
        static let pixelLimit = 2048

        static func hatches(_ creature: String) -> Bool { creature == "Arachna Spider" || creature == "Arachna Queen" }

        var duration: TimeInterval { durationMs / 1000 }
        var handoff: TimeInterval { Double(handoffFrame) * frameMs / speed / 1000 }
        /// A generic death gets the corpse beat; a death clip plays out first, up to the wait cap.
        func wait(corpse clip: TimeInterval) -> TimeInterval { max(corpseBeatMs / 1000, min(corpseWaitMs / 1000, clip)) }
        func art(for creature: String) -> Art { creature == "Arachna Queen" ? queen : spider }
        /// The cel the browser shows at this age; nil once the body has taken over.
        func frame(at age: TimeInterval) -> Int? {
            guard age >= 0, age < duration else { return nil }
            let frame = Int(age * 1000 * speed / frameMs)
            return frame < handoffFrame ? frame : nil
        }

        func opacity(at age: TimeInterval) -> Double { min(1, max(0, age) * 1000 * speed / fadeInMs) }
        /// The cel's inner reference square spans the creature's idle canvas; the rest is padding for unfolding legs.
        func scale(_ art: Art) -> CGFloat { CGFloat(art.frameWidth / referenceCanvas) }

        @MainActor
        func prewarm() {
            for art in [spider, queen] { BattlefieldAtlas.prefetchStatus(art.resource, maxDimension: Self.pixelLimit) }
        }
    }

    let clips: [String: Clip]
    let flagMotions: [String: FlagMotion]?
    let aiTurnBrain: AiTurnBrain?
    let passive: Set<String>
    let icons: [String: String]
    let colors: [String: String]
    let palette: [String: String]
    let borrowedClips: Set<String>
    let borrowedGraceHalo: BorrowedGraceHalo?
    let duration: TimeInterval
    let appearanceSpeed: Double
    let floatingResult: BattleFloatingResult?
    let missStealth: MissStealth?
    let paralysisWashStrength: Float?
    let predatoryAssimilation: PredatoryAssimilation?
    let infestHatch: InfestHatch?

    static let bundled: Self? = {
        guard let url = Bundle.main.url(forResource: "status-effects", withExtension: "json") else { return nil }
        return try? load(url)
    }()

    static let overheadDuration = bundled?.duration ?? 1.30
    static let washDuration = 0.65
    static let missStealthStyle = bundled?.missStealth ?? MissStealth(durationMs: 440, peakMs: 72, minimumOpacity: 0.52)
    static let paralysisWashMatrix: ColorMatrix = {
        let white = bundled?.paralysisWashStrength ?? 0.3
        var matrix = ColorMatrix()
        matrix.r1 = 1 - white
        matrix.g2 = 1 - white
        matrix.b3 = 1 - white
        matrix.r5 = white
        matrix.g5 = white
        matrix.b5 = white
        return matrix
    }()

    static func load(_ url: URL) throws -> Self {
        try JSONDecoder().decode(Self.self, from: Data(contentsOf: url))
    }

    @MainActor
    static func prewarmTurn(_ stack: Stack) {
        guard let art = bundled else { return }
        for spell in stack.book where spell.charges > 0 { art.clips[spell.name]?.prewarm() }
        if stack.abilities.contains("Spit Ball") {
            for clip in art.clips.values where clip.style == .beholder { clip.prewarm() }
        }
    }

    static func isPassive(_ name: String) -> Bool {
        name.hasSuffix(" Blessing") || name.hasSuffix(" Aura") || name.hasSuffix(" Augment") ||
            bundled?.passive.contains(name) == true
    }

    static func captionColor(_ name: String, source: Faction?) -> UInt32 {
        guard let art = bundled else { return 0xe9e6df }
        let faction = art.colors[name] ?? source?.title ?? "System"
        return art.palette[faction].flatMap { UInt32($0.dropFirst(), radix: 16) } ?? 0xe9e6df
    }

    static func washTint(kind: StackStatus.Kind, age: TimeInterval) -> UInt32? {
        washTint(color: kind == .buff ? 0x4dff9e : 0x2a0a3a, age: age)
    }

    /// RenderableUnit.flashLuckyStrike's gold.
    static let luckyStrikeWash: UInt32 = 0xffd94d

    /// RenderableUnit.currentEffectTint: the body washes toward the colour and back, peaking at 70%.
    static func washTint(color: UInt32, age: TimeInterval) -> UInt32? {
        guard (0..<washDuration).contains(age) else { return nil }
        let progress = sin(.pi * age / washDuration) * 0.7
        return [16, 8, 0].reduce(0) { result, channel in
            let target = Double((color >> channel) & 0xff)
            let value = UInt32((255 + (target - 255) * progress).rounded())
            return result | (value << channel)
        }
    }
}
