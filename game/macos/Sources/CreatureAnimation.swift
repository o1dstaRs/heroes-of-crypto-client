import ImageIO
import Observation
import SwiftUI

enum CreatureAction: String {
    case idle, walk, attack, hit, death, cast
    case meleeAttack = "melee_attack"
}

struct CreaturePose {
    let action: CreatureAction
    let time: TimeInterval
    var walkDistance: Double? = nil
    var walkLength: Double? = nil
    var landing: Bool = false
    var playbackDuration: TimeInterval? = nil
    var verticalAttack: String? = nil
    var frameIndex: Int? = nil
}

private struct CreatureBoardFraming: Decodable {
    struct FlagHead: Decodable {
        let xCells, riseCells: CGFloat
    }

    struct StandingShadow: Decodable {
        let frame: CreatureClip.Source
        let widthCells: CGFloat
        let heightCells: CGFloat
        let anchorX: CGFloat
        let foot: CGFloat
    }

    let heightCells: CGFloat
    let widthScale: CGFloat
    let scaleX: CGFloat
    let scaleY: CGFloat
    let squareScale: CGFloat
    let offsetXCells: CGFloat
    let offsetYCells: CGFloat
    let tallOffsetYCells: CGFloat
    let flagOffsetXCells: CGFloat?
    let flagOffsetYCells: CGFloat?
    var groundDeltaYCells: CGFloat? = nil
    var standingFootprintWidth: Int32? = nil
    var standingFootprintHeight: Int32? = nil
    var flagHead: FlagHead? = nil
    var idleShadowFootDelta: CGFloat? = nil
    var shadow: BattleCreatureShadow? = nil
    var idleShadow: StandingShadow? = nil

    static let fallback = Self(heightCells: 1.5, widthScale: 1, scaleX: 1, scaleY: 1, squareScale: 1,
                               offsetXCells: 0, offsetYCells: 0, tallOffsetYCells: 0,
                               flagOffsetXCells: nil, flagOffsetYCells: nil)
}

struct CreatureBoardPresentation {
    let ground: CGPoint
    let height: CGFloat
    let widthScale: CGFloat
    let rowProgress: CGFloat
    let perspective: CGFloat

    func canvasSize(aspect: CGFloat, heightScale: CGFloat, widthRatio: CGFloat) -> CGSize {
        let canvasHeight = height * heightScale
        return CGSize(width: canvasHeight * aspect * widthScale * widthRatio, height: canvasHeight)
    }

    func canvasSize(for frame: CreatureAnimation.Frame) -> CGSize {
        canvasSize(aspect: CGFloat(frame.image.width) / CGFloat(frame.image.height),
                   heightScale: frame.heightScale, widthRatio: frame.widthRatio)
    }

    func deepWoundsBounds(frame: CreatureAnimation.Frame?, facing: CGFloat, cellWidth: CGFloat) -> CGRect {
        let size = frame.map {
            canvasSize(aspect: CGFloat($0.image.width) / CGFloat($0.image.height),
                       heightScale: $0.heightScale, widthRatio: $0.widthRatio)
        }
        // The web projectile's impact point is in the upper half of the live sprite canvas.
        let x = ground.x + facing * (0.5 - (frame?.anchorX ?? 0.5)) * (size?.width ?? 0)
        let y = ground.y + (0.45 - (frame?.foot ?? 0.93)) * (size?.height ?? height)
        let side = cellWidth * 1.45 * 0.9
        return CGRect(x: x - side / 2, y: y - side / 2, width: side, height: side)
    }
}

/// The Tsar Cannon's engine burst on one of its 1024 px mechanical cels: muzzle gas at the shot cel (kind 0) or
/// sparks at a hit (kind 1). Position and size are fractions of the cel's canvas, the pivot a fraction of the burst.
struct CreatureEngineGas: Decodable {
    let kind: Float
    let frame: Int
    let x: CGFloat
    let y: CGFloat
    let angle: CGFloat
    let width: CGFloat
    let height: CGFloat
    let pivotX: CGFloat
    let pivotY: CGFloat
    let life: TimeInterval
}

private struct CreatureClip: Decodable {
    struct Walk: Decodable {
        struct LandingFrame: Decodable { let index: Int; let holdMs: Double }
        let first: Int
        let last: Int
        let frameDistance: Double
        let introDistance: Double?
        let introHoldsMs: [Double]?
        let landing: [LandingFrame]?
        let keepsPhaseAtRest: Bool?

        var landingDuration: TimeInterval { (landing ?? []).reduce(0) { $0 + $1.holdMs } / 1000 }

        func landingFrame(at time: TimeInterval) -> Int? {
            var remaining = time * 1000
            for frame in landing ?? [] {
                if remaining + 1e-6 < frame.holdMs { return frame.index }
                remaining -= frame.holdMs
            }
            return nil
        }

        func frameIndex(distance: Double, length: Double, time: TimeInterval, introHold: TimeInterval) -> Int? {
            let count = last - first + 1
            guard count > 0, frameDistance > 0 else { return nil }
            let start: Double
            if let introDistance, first > 0 {
                start = min(introDistance, length)
                if start > 0, distance < start { return min(first - 1, Int(distance / start * Double(first))) }
            } else if first > 0, let introHoldsMs, introHoldsMs.count == first {
                var remaining = time * 1000
                for (index, hold) in introHoldsMs.enumerated() {
                    if remaining + 1e-6 < hold { return index }
                    remaining -= hold
                }
                let introTime = (time * 1000 - remaining) / 1000
                start = distance * introTime / max(time, 0.000_001)
            } else if first > 0, introHold > 0 {
                let introTime = introHold * Double(first)
                if time < introTime { return min(first - 1, Int(time / introHold)) }
                start = distance * introTime / max(introTime, time)
            } else {
                start = 0
            }
            let steps = Int(floor(max(0, distance - start) / frameDistance + 1e-9))
            return first + steps % count
        }
    }

    struct Source: Decodable {
        struct Trim: Decodable {
            let x: CGFloat
            let y: CGFloat
            let width: CGFloat
            let height: CGFloat

            var rect: CGRect { CGRect(x: x, y: y, width: width, height: height) }
        }

        let resource: String
        let columns: Int
        let rows: Int
        let index: Int
        let trim: Trim?
        let maxDimension: Int?

        var boardPixelLimit: Int { maxDimension ?? max(2048, max(columns, rows) * 384) }
    }

    struct Page: Decodable {
        let resource: String
        let firstFrame: Int
        let frameCount: Int
        let columns: Int
        let rows: Int
    }

    struct Registration: Decodable {
        let x: CGFloat
        let y: CGFloat
        let anchorX: CGFloat?
        let foot: CGFloat?
    }

    struct ProjectileRelease: Decodable {
        let x: CGFloat
        let y: CGFloat
        let aspect: CGFloat
        let length: CGFloat?
    }

    struct IdleWind: Decodable {
        let speed: Double
        let windFrames: Int
        let gestureIntervalMs: Double
        let gestureHoldsMs: [Double]
        let subframes: Int

        func frame(at elapsed: TimeInterval) -> Int {
            let milliseconds = elapsed * 1000
            if milliseconds >= gestureIntervalMs {
                var offset = milliseconds.truncatingRemainder(dividingBy: gestureIntervalMs)
                for (index, hold) in gestureHoldsMs.enumerated() {
                    if offset < hold {
                        return windFrames + index * subframes + Int(offset / (hold / Double(subframes)))
                    }
                    offset -= hold
                }
            }
            let phase = (elapsed * speed).truncatingRemainder(dividingBy: 2 * .pi)
            return min(windFrames - 1, Int(phase / (2 * .pi) * Double(windFrames)))
        }
    }

    let resource: String?
    let columns: Int?
    let rows: Int?
    let frameCount: Int
    let frameDuration: Double
    let durations: [Double]?
    let sequence: [Int]?
    let repeatFrom: Int?
    let walk: Walk?
    let footAnchor: CGFloat
    let impactFrame: Int?
    let releaseFrame: Int?
    let projectileRelease: ProjectileRelease?
    let engineGas: CreatureEngineGas?
    let pages: [Page]?
    let frameSources: [Source]?
    let registration: [Registration]?
    let browserIdleFraming: Bool?
    let browserDeathFraming: Bool?
    let browserHitFraming: Bool?
    let browserWalkFraming: Bool?
    let idleWind: IdleWind?

    var cycle: TimeInterval {
        if let durations { return durations.reduce(0, +) / 1000 }
        return Double(frameCount) * frameDuration
    }

    func frameIndex(at elapsed: TimeInterval, looping: Bool, with samples: [Double]? = nil) -> Int? {
        guard frameCount > 0 && frameDuration > 0 && elapsed >= 0 else { return nil }
        if let idleWind { return idleWind.frame(at: elapsed) }
        if let durations = samples ?? durations, durations.count == (sequence?.count ?? frameCount) {
            let period = durations.reduce(0, +)
            guard period > 0 else { return nil }
            var remaining = elapsed * 1000
            if looping && remaining >= period {
                let prefix = durations.prefix(repeatFrom ?? 0).reduce(0, +)
                guard period > prefix else { return nil }
                remaining = prefix + (remaining - prefix).truncatingRemainder(dividingBy: period - prefix)
            }
            for (index, duration) in durations.enumerated() where remaining >= 0 {
                if remaining < duration { return sequence?[index] ?? index }
                remaining -= duration
            }
            return nil
        }
        let position = elapsed / frameDuration
        return looping ? Int(position.truncatingRemainder(dividingBy: Double(frameCount))) :
            position < Double(frameCount) ? Int(position) : nil
    }
}

@MainActor
enum CreatureAnimation {
    private struct FramingTable: Decodable {
        let creatures: [String: CreatureBoardFraming]
        let topRowScale: CGFloat
        let standardFootLine: CGFloat
        let tallFootLine: CGFloat
        let duplicateIdleSpacingMs: Double?
    }

    struct Frame {
        let image: CGImage
        let index: Int
        let action: CreatureAction
        let foot: CGFloat
        let heightScale: CGFloat
        let widthRatio: CGFloat
        let anchorX: CGFloat
        let trim: CGRect?
        var attackDirection: String? = nil
        /// The bundled clip the cel comes from, such as `melee_attack_up`.
        var key: String? = nil
    }

    struct ShadowFrame {
        let image: CGImage
        let canvas: CGSize
        let anchor: CGPoint
        let trim: CGRect?
    }

    struct Timing {
        let duration: TimeInterval
        let impact: TimeInterval?
        let release: TimeInterval?
        let lethalMeleeDuration: TimeInterval?
    }

    private static let clips: [String: [String: CreatureClip]] = {
        guard let url = Bundle.main.url(forResource: "animations", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: [String: CreatureClip]].self, from: data)) ?? [:]
    }()

    private static let framing: FramingTable? = {
        guard let url = Bundle.main.url(forResource: "creature-framing", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(FramingTable.self, from: data)
    }()
    private struct BrowserTiming: Decodable {
        let holds: [String: [String: [Double]]]
        let lethalMeleeHolds: [String: [String: Double]]
        let meleeMinimumHolds: [String: Double]
    }

    private static let browserTiming: BrowserTiming = {
        guard let url = Bundle.main.url(forResource: "animation-timing", withExtension: "json"),
              let data = try? Data(contentsOf: url) else {
            return BrowserTiming(holds: [:], lethalMeleeHolds: [:], meleeMinimumHolds: [:])
        }
        let decoder = JSONDecoder()
        if let current = try? decoder.decode(BrowserTiming.self, from: data) { return current }
        let legacy = (try? decoder.decode([String: [String: [Double]]].self, from: data)) ?? [:]
        return BrowserTiming(holds: legacy, lethalMeleeHolds: [:], meleeMinimumHolds: [:])
    }()

    static var duplicateIdleSpacing: TimeInterval { (framing?.duplicateIdleSpacingMs ?? 0) / 1000 }

    static func boardPresentation(_ stack: Stack, position: CGPoint, projection: BattlefieldProjection,
                                  facing: CGFloat) -> CreatureBoardPresentation {
        boardPresentation(stack.name, footprint: stack.footprint, position: position, projection: projection, facing: facing)
    }

    static func boardPresentation(_ creature: String, footprint: Footprint, position: CGPoint,
                                  projection: BattlefieldProjection, facing: CGFloat) -> CreatureBoardPresentation {
        let profile = framing?.creatures[creature] ?? .fallback
        let height = footprint.height
        let bottomRow = position.y - CGFloat(height) / 2
        let progress = min(1, max(0, (bottomRow - 1) / CGFloat(14 - height)))
        let perspective = 1 + ((framing?.topRowScale ?? 0.85) - 1) * progress
        let square = footprint == .square ? profile.squareScale : 1
        let tall = height > 1
        let footLine = tall ? framing?.tallFootLine ?? 0.7 : framing?.standardFootLine ?? 0.25
        let defaultFootLine = profile.standingFootprintHeight == height ? profile.groundDeltaYCells : nil
        let groundY = position.y + (defaultFootLine ?? (-footLine + (tall ? profile.tallOffsetYCells : 0)))
        var ground = projection.point(x: position.x, y: groundY)
        ground.x += profile.offsetXCells * projection.screenCellWidth * facing * perspective
        ground.y += profile.offsetYCells * projection.screenCellHeight * perspective
        let bodyHeight = projection.spriteCellSize * profile.heightCells * profile.scaleY * square * perspective
        if creature == "Scavenger" && profile.groundDeltaYCells == nil { ground.y -= bodyHeight * 0.05 }
        return CreatureBoardPresentation(ground: ground, height: bodyHeight,
                                         widthScale: profile.widthScale * profile.scaleX / profile.scaleY,
                                         rowProgress: progress, perspective: perspective)
    }

    static func boardShadow(_ creature: String) -> BattleCreatureShadow? { framing?.creatures[creature]?.shadow }

    static var boardCreatureNames: Set<String> { Set(framing?.creatures.keys.map { $0 } ?? []) }

    static func shadowFrame(_ creature: String, body: Frame?, standing: CGImage? = nil,
                            board: CreatureBoardPresentation, inBackground: Bool = false) -> ShadowFrame? {
        let profile = framing?.creatures[creature]
        let idle = body == nil || body?.action == .idle
        if idle, let profile, let shadow = profile.idleShadow {
            let source = shadow.frame
            let limit = inBackground && creature != "Arbalester" ? source.boardPixelLimit : nil
            if let image = BattlefieldAtlas.frame(source.resource, columns: source.columns, rows: source.rows,
                                                  index: source.index, maxDimension: limit, inBackground: inBackground) {
                let square = profile.standingFootprintWidth == 2 && profile.standingFootprintHeight == 2 ? profile.squareScale : 1
                let cell = board.height / (profile.heightCells * profile.scaleY * square)
                return ShadowFrame(image: image, canvas: CGSize(width: shadow.widthCells * cell, height: shadow.heightCells * cell),
                                   anchor: CGPoint(x: shadow.anchorX, y: shadow.foot), trim: source.trim?.rect)
            }
            if !inBackground { return nil }
        }
        if let body {
            // The Wolf's idle shader moves its body while keeping the first painted pose on the ground.
            let source = idle && creature == "Wolf"
                ? frame(creature, pose: CreaturePose(action: .idle, time: 0), inBackground: inBackground) ?? body : body
            let correction = idle ? profile?.idleShadowFootDelta ?? 0 : 0
            return ShadowFrame(image: source.image, canvas: board.canvasSize(for: body),
                               anchor: CGPoint(x: body.anchorX, y: body.foot + correction), trim: source.trim)
        }
        guard let standing else { return nil }
        return ShadowFrame(image: standing,
                           canvas: board.canvasSize(aspect: CGFloat(standing.width) / CGFloat(standing.height),
                                                    heightScale: 1, widthRatio: 1),
                           anchor: CGPoint(x: 0.5, y: 0.93), trim: nil)
    }

    static func flagLayout(for creature: String, presentation: CreatureBoardPresentation,
                           projection: BattlefieldProjection, facing: CGFloat,
                           walkingFrame: Frame? = nil) -> BattleStackFlagLayout? {
        guard let style = BattleStackFlagStyle.bundled else { return nil }
        let profile = framing?.creatures[creature] ?? .fallback
        let square = profile.standingFootprintWidth == 2 && profile.standingFootprintHeight == 2 ? profile.squareScale : 1
        let cell = presentation.height / (profile.heightCells * profile.scaleY * square)
        let headX = walkingFrame.map { (0.5 - $0.anchorX) * presentation.canvasSize(for: $0).width } ??
            (profile.flagHead?.xCells ?? 0) * cell
        let rise = profile.flagHead.map { $0.riseCells * cell } ?? presentation.height * 0.93
        let offsetX = (profile.flagOffsetXCells ?? 0) * projection.screenCellWidth * facing
        let offsetY = (profile.flagOffsetYCells ?? 0) * projection.screenCellHeight
        let aboveHead = CGPoint(x: presentation.ground.x + headX * facing + offsetX,
                                y: presentation.ground.y - rise - style.clearance + offsetY)
        var flag = BattleStackFlagLayout(style: style, projection: projection, top: aboveHead)
        // The top of the sprite is separated from the lower edge of the ribbon by the authored clearance.
        flag.top.y -= flag.height
        return flag
    }

    static func canonicalDeathFoot(for creature: String) -> CGFloat {
        clips[creature]?[CreatureAction.idle.rawValue]?.footAnchor ?? 0.97
    }

    private static func clipKey(for creature: String, action: CreatureAction, direction: String?) -> String? {
        let candidates: [CreatureAction] = switch action {
        case .attack: [.attack, .meleeAttack]
        case .meleeAttack: [.meleeAttack, .attack]
        default: [action]
        }
        let keys = candidates.flatMap { action -> [String] in
            if let band = direction, action == .attack || action == .meleeAttack {
                return ["\(action.rawValue)_\(band)", action.rawValue]
            }
            return [action.rawValue]
        }
        return keys.first { clips[creature]?[$0] != nil }
    }

    private static func browserHolds(for creature: String, key: String, clip: CreatureClip) -> [Double]? {
        guard clip.frameSources == nil, clip.sequence == nil,
              let holds = browserTiming.holds[creature]?[key], holds.count == clip.frameCount else { return nil }
        return holds
    }

    static func minimumMeleeHold(for creature: String) -> TimeInterval {
        (browserTiming.meleeMinimumHolds[creature] ?? 0) / 1000
    }

    static func timing(for creature: String, action: CreatureAction, direction: String?,
                       releaseFrame: Int? = nil) -> Timing? {
        guard let key = clipKey(for: creature, action: action, direction: direction),
              let clip = clips[creature]?[key] else { return nil }
        let webSamples = browserHolds(for: creature, key: key, clip: clip)
        let duration = webSamples.map { $0.reduce(0, +) / 1000 } ?? clip.cycle
        func contact(_ index: Int?) -> TimeInterval? {
            guard let index, (0..<clip.frameCount).contains(index) else { return nil }
            if let webSamples, webSamples.count == clip.frameCount { return webSamples.prefix(index).reduce(0, +) / 1000 }
            if let durations = clip.durations, durations.count == clip.frameCount {
                return durations.prefix(index).reduce(0, +) / 1000 * duration / clip.cycle
            }
            return Double(index) / Double(clip.frameCount) * duration
        }
        return Timing(duration: duration, impact: contact(clip.impactFrame),
                      release: contact(releaseFrame) ?? contact(clip.releaseFrame),
                      lethalMeleeDuration: browserTiming.lethalMeleeHolds[creature]?[key].map { $0 / 1000 })
    }

    static func projectileRelease(for stack: Stack, at position: CGPoint, direction: String?, facing: CGFloat,
                                  projection: BattlefieldProjection, toward target: CGPoint? = nil, spriteCellSize: CGFloat? = nil)
        -> (point: CGPoint, length: CGFloat?, height: CGFloat?)? {
        guard let key = clipKey(for: stack.name, action: .attack, direction: direction),
              let clip = clips[stack.name]?[key], let pin = clip.projectileRelease, let index = clip.releaseFrame,
              (0..<clip.frameCount).contains(index) else { return nil }
        // Match the release cel's drawing transform without waiting for its atlas to decode.
        let frame = registration(for: stack.name, key: key, clip: clip, index: index)
        let body = boardPresentation(stack, position: position, projection: projection, facing: facing)
        let scale = (spriteCellSize ?? projection.spriteCellSize) / projection.spriteCellSize
        let size = body.canvasSize(aspect: pin.aspect, heightScale: frame.height * scale, widthRatio: frame.widthRatio)
        var point = CGPoint(x: body.ground.x + facing * size.width * (pin.x - frame.anchorX),
                            y: body.ground.y + size.height * (pin.y - frame.foot))
        if let target {
            let centerX = projection.point(x: position.x, y: position.y).x
            let handOffset = point.x - centerX
            let reach = abs(handOffset)
            let ahead = (target.x - centerX) * (handOffset < 0 ? -1 : 1)
            let slack = (spriteCellSize ?? projection.spriteCellSize) * 0.1
            if reach >= 0.001 && ahead + slack < reach {
                // The web slides very close shots toward the body so they still fly forward.
                let share = max(0, (ahead + slack) / reach)
                let centerY = body.ground.y + size.height * (stack.name == "Orc" ? -330.0 / 1024 : 0.45 - frame.foot)
                point = CGPoint(x: centerX + handOffset * share, y: centerY + (point.y - centerY) * share)
            }
        }
        let weaponWidth = stack.name == "Zena" && key == "attack" ? size.width / frame.widthRatio : size.width
        let height = stack.name == "Gargantuan" ? pin.length.map { size.height * pin.aspect * $0 } : nil
        return (point, pin.length.map { weaponWidth * $0 }, height)
    }

    static func engineGas(for creature: String, action: CreatureAction, direction: String?) -> CreatureEngineGas? {
        clipKey(for: creature, action: action, direction: direction).flatMap { clips[creature]?[$0]?.engineGas }
    }

    /// Where the browser draws a Tsar Cannon engine burst: the transform takes the burst's unit square (x right, y down)
    /// through its pivot, rotation and size on the cel it pins to, then through that cel's drawing transform.
    static func engineGasTransform(for stack: Stack, action: CreatureAction, direction: String?, at position: CGPoint,
                                   facing: CGFloat, projection: BattlefieldProjection)
        -> (gas: CreatureEngineGas, transform: CGAffineTransform)? {
        guard let key = clipKey(for: stack.name, action: action, direction: direction), let clip = clips[stack.name]?[key],
              let gas = clip.engineGas, (0..<clip.frameCount).contains(gas.frame) else { return nil }
        let frame = registration(for: stack.name, key: key, clip: clip, index: gas.frame)
        let body = boardPresentation(stack, position: position, projection: projection, facing: facing)
        let size = body.canvasSize(aspect: 1, heightScale: frame.height, widthRatio: frame.widthRatio)
        let cel = CGAffineTransform(a: facing * size.width, b: 0, c: 0, d: size.height,
                                    tx: body.ground.x - facing * size.width * frame.anchorX,
                                    ty: body.ground.y - size.height * frame.foot)
        let burst = CGAffineTransform(translationX: -gas.pivotX, y: -gas.pivotY)
            .concatenating(CGAffineTransform(scaleX: gas.width, y: gas.height))
            .concatenating(CGAffineTransform(rotationAngle: gas.angle))
            .concatenating(CGAffineTransform(translationX: gas.x, y: gas.y))
        return (gas, burst.concatenating(cel))
    }

    static func projectileImpactHeight(for creature: String) -> CGFloat {
        guard let clip = clips[creature]?[CreatureAction.idle.rawValue] else { return -0.48 }
        let frame = registration(for: creature, key: CreatureAction.idle.rawValue, clip: clip, index: 0)
        let anchor = creature == "Orc" ? -330.0 / 768 : 0.45 - frame.foot
        return frame.height * anchor
    }

    private static func sheets(for creature: String, clip: CreatureClip) -> [BattlefieldAtlas.Asset] {
        let limit = creature == "Arbalester" ? nil : 2048
        if let sources = clip.frameSources {
            var seen = Set<BattlefieldAtlas.Asset>()
            return sources.compactMap { source in
                let ceiling = source.maxDimension ?? limit.map { _ in source.boardPixelLimit }
                let asset = BattlefieldAtlas.Asset(resource: source.resource, maxDimension: ceiling)
                return seen.insert(asset).inserted ? asset : nil
            }
        }
        let resources = clip.pages?.map(\.resource) ?? [clip.resource].compactMap { $0 }
        return resources.map { BattlefieldAtlas.Asset(resource: $0, maxDimension: limit) }
    }

    static func combatSheets(for creature: String, action: CreatureAction, direction: String? = nil) -> [BattlefieldAtlas.Asset] {
        guard let key = clipKey(for: creature, action: action, direction: direction),
              let clip = clips[creature]?[key] else { return [] }
        let bodySheets = sheets(for: creature, clip: clip)
        if creature == "Black Dragon", action == .attack || action == .meleeAttack, let flame = BattleDragonFireBreath.atlas {
            return bodySheets + [flame]
        }
        return bodySheets
    }

    /// The idle cels and idle shadow a stack returns to after acting. A paged idle turns its pages on its own clock.
    static func idleSheets(for creature: String) -> [BattlefieldAtlas.Asset] {
        guard let clip = clips[creature]?[CreatureAction.idle.rawValue], clip.pages == nil else { return [] }
        let shadow = (framing?.creatures[creature]?.idleShadow?.frame).map {
            BattlefieldAtlas.Asset(resource: $0.resource, maxDimension: creature == "Arbalester" ? nil : $0.boardPixelLimit)
        }
        return sheets(for: creature, clip: clip) + [shadow].compactMap { $0 }
    }

    @discardableResult
    static func prewarm(_ creature: String, action: CreatureAction, direction: String? = nil,
                        firstPageOnly: Bool = false) -> [BattlefieldAtlas.Asset] {
        guard let key = clipKey(for: creature, action: action, direction: direction),
              let clip = clips[creature]?[key] else { return [] }
        let assets = sheets(for: creature, clip: clip)
        let warmed = Array(firstPageOnly || clip.pages != nil ? assets.prefix(1) : assets[...])
        for asset in warmed {
            BattlefieldAtlas.prefetch(asset.resource, maxDimension: asset.maxDimension, combat: action != .idle)
        }
        if action == .idle, let mask = framing?.creatures[creature]?.idleShadow?.frame {
            BattlefieldAtlas.prefetch(mask.resource, maxDimension: creature == "Arbalester" ? nil : mask.boardPixelLimit)
        }
        return warmed
    }

    /// Decodes the opening cels of whatever the active stack may do, and keeps them for its whole turn: an AI or a
    /// player can think for longer than the cache keeps an undrawn sheet.
    static func prewarmCombatTurn(_ stack: Stack) {
        let ranged = stack.selectedAttack == .ranged
        let attack: CreatureAction = ranged ? .attack : .meleeAttack
        var turn = prewarm(stack.name, action: attack, firstPageOnly: true)
        turn += prewarm(stack.name, action: .walk, firstPageOnly: true)
        if ranged {
            BattleProjectile.forShooter(stack.name)?.prewarm()
            BattleAimArtwork.prewarm(ranged: true)
        }
        turn += prewarm(stack.name, action: attack, direction: "up", firstPageOnly: true)
        turn += prewarm(stack.name, action: attack, direction: "down", firstPageOnly: true)
        if !stack.book.isEmpty {
            turn += prewarm(stack.name, action: .cast, firstPageOnly: true)
            BattleAimArtwork.prewarm(ranged: false)
        }
        BattlefieldAtlas.hold(turn, as: .turn)
    }

    static func landingDuration(for creature: String) -> TimeInterval {
        clips[creature]?[CreatureAction.walk.rawValue]?.walk?.landingDuration ?? 0
    }

    static func keepsWalkPhaseAtRest(for creature: String) -> Bool {
        clips[creature]?[CreatureAction.walk.rawValue]?.walk?.keepsPhaseAtRest == true
    }

    /// The time into the pose's clip. An action drawn over a longer or shorter playback runs its clip at that pace,
    /// as `frame(_:pose:)` resolves the cel, so effects locked to the clip's frames keep the same clock.
    static func clipTime(_ creature: String, pose: CreaturePose) -> TimeInterval {
        let requested: CreatureAction = pose.action == .idle && pose.walkDistance != nil ? .walk : pose.action
        guard let duration = pose.playbackDuration, duration > 0,
              let key = clipKey(for: creature, action: requested, direction: pose.verticalAttack),
              let clip = clips[creature]?[key] else { return pose.time }
        let cycle = browserHolds(for: creature, key: key, clip: clip).map { $0.reduce(0, +) / 1000 } ?? clip.cycle
        return min(pose.time / duration, 0.999_999) * cycle
    }

    /// How far through its hold an action's frame `index` is, from 0 to 1, on the clip's own clock.
    static func frameProgress(_ creature: String, pose: CreaturePose, index: Int) -> Double? {
        guard let key = clipKey(for: creature, action: pose.action, direction: pose.verticalAttack),
              let clip = clips[creature]?[key], clip.sequence == nil,
              let durations = browserHolds(for: creature, key: key, clip: clip) ?? clip.durations,
              durations.indices.contains(index), durations[index] > 0 else { return nil }
        let start = durations.prefix(index).reduce(0, +)
        return min(1, max(0, (clipTime(creature, pose: pose) * 1000 - start) / durations[index]))
    }

    static func frame(_ creature: String, pose: CreaturePose, inBackground: Bool = false) -> Frame? {
        let requested: CreatureAction = pose.action == .idle && pose.walkDistance != nil ? .walk : pose.action
        guard let key = clipKey(for: creature, action: requested, direction: pose.verticalAttack),
              let clip = clips[creature]?[key] else { return nil }
        let webSamples = browserHolds(for: creature, key: key, clip: clip)
        let time = clipTime(creature, pose: pose)
        let looping = requested == .idle || requested == .walk
        let gaitIndex = pose.walkDistance.flatMap { distance in
            clip.walk?.frameIndex(distance: distance, length: pose.walkLength ?? distance,
                                  time: pose.time, introHold: clip.frameDuration)
        }
        let index = pose.frameIndex ?? (pose.landing ? clip.walk?.landingFrame(at: time) :
            (gaitIndex ?? clip.frameIndex(at: time, looping: looping, with: webSamples)))
        guard let index, (0..<clip.frameCount).contains(index) else { return nil }
        let image: CGImage?
        let source = clip.frameSources.flatMap { $0.indices.contains(index) ? $0[index] : nil }
        let limit = inBackground && creature != "Arbalester" ? 2048 : nil
        let combat = requested != .idle
        if let source {
            let ceiling = source.maxDimension ?? limit.map { _ in source.boardPixelLimit }
            image = BattlefieldAtlas.frame(source.resource, columns: source.columns, rows: source.rows, index: source.index,
                                           maxDimension: ceiling, inBackground: inBackground, combat: combat)
            if inBackground, image != nil, let sources = clip.frameSources {
                let end = min(sources.count, index + 5)
                if let upcoming = sources[(index + 1)..<end].first(where: { $0.resource != source.resource }) {
                    BattlefieldAtlas.prefetch(upcoming.resource, maxDimension: upcoming.maxDimension ?? limit.map { _ in upcoming.boardPixelLimit },
                                               combat: combat)
                }
            }
        } else if let pages = clip.pages, let pageIndex = pages.firstIndex(where: { index < $0.firstFrame + $0.frameCount }) {
            let page = pages[pageIndex]
            image = BattlefieldAtlas.frame(page.resource, columns: page.columns, rows: page.rows,
                                           index: index - page.firstFrame, maxDimension: limit, inBackground: inBackground,
                                           combat: combat)
            if image != nil, pageIndex + 1 < pages.count, index >= page.firstFrame + max(0, page.frameCount - 6) {
                BattlefieldAtlas.prefetch(pages[pageIndex + 1].resource, maxDimension: limit, combat: combat)
            }
        } else if let resource = clip.resource, let columns = clip.columns, let rows = clip.rows {
            image = BattlefieldAtlas.frame(resource, columns: columns, rows: rows, index: index,
                                           maxDimension: limit, inBackground: inBackground, combat: combat)
        } else {
            image = nil
        }
        guard let image else {
            // Use the already warmed straight attack at the same point in the windup while
            // the angled atlas decodes. Holding the idle frame makes a landed click look ignored.
            if inBackground, let direction = pose.verticalAttack, key.hasSuffix("_\(direction)") {
                return frame(creature, pose: CreaturePose(action: requested, time: pose.time,
                                                         playbackDuration: pose.playbackDuration), inBackground: true)
            }
            return nil
        }
        let frame = registration(for: creature, key: key, clip: clip, index: index)
        let trim = source?.trim
        let trimRatio = trim.map { $0.height / $0.width } ?? 1
        let attackDirection = pose.verticalAttack.flatMap { key.hasSuffix("_\($0)") ? $0 : nil }
        return Frame(image: image, index: index, action: frame.action, foot: frame.foot, heightScale: frame.height,
                     widthRatio: frame.widthRatio * trimRatio, anchorX: frame.anchorX, trim: trim?.rect,
                     attackDirection: attackDirection, key: key)
    }

    /// The cel as the battlefield draws it, with the canvas fraction it covers; a browser body filter's light can
    /// spill past the cel.
    static func battlefieldArt(_ sprite: Frame, creature: String, pose: CreaturePose,
                               idle: (time: TimeInterval, age: TimeInterval), battlefieldTime: TimeInterval,
                               reduceMotion: Bool, battleMageStanding: @autoclosure () -> CGImage? = nil)
        -> (image: CGImage, trim: CGRect?) {
        // Frame-locked effects follow the action's own clock; ambient motion rests with Reduce Motion. A native idle
        // appearance comes first, as the browser's idle filter precedes its crack bridge and surface clean-up.
        let native: CGImage? = switch creature {
        case "Fairy" where sprite.action == .idle:
            FairyIdleAppearance.image(sprite.image, frame: sprite.index, elapsed: idle.time)
        case "Elf" where sprite.action == .idle && pose.action == .idle && !reduceMotion:
            ElfIdleAppearance.image(sprite.image, time: battlefieldTime, idleAge: idle.age)
        default:
            nil
        }
        if let key = sprite.key,
           let shaded = BattleBodyShaders.art(native ?? sprite.image, creature: creature, key: key, frame: sprite.index,
                                              trimmed: sprite.trim != nil, time: reduceMotion ? 0 : battlefieldTime,
                                              idleTime: reduceMotion ? 0 : idle.time,
                                              actionTime: clipTime(creature, pose: pose), varies: native != nil) {
            guard shaded.padding > 0 else { return (shaded.image, sprite.trim) }
            let cel = sprite.trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
            return (shaded.image, cel.insetBy(dx: -cel.width * shaded.padding, dy: -cel.height * shaded.padding))
        }
        return (battlefieldImage(sprite, creature: creature, pose: pose, idle: idle, battlefieldTime: battlefieldTime,
                                 reduceMotion: reduceMotion, painted: battleMageStanding()), sprite.trim)
    }

    static func battlefieldImage(_ sprite: Frame, creature: String, pose: CreaturePose,
                                 idle: (time: TimeInterval, age: TimeInterval), battlefieldTime: TimeInterval,
                                 reduceMotion: Bool, battleMageStanding: @autoclosure () -> CGImage? = nil) -> CGImage {
        let art = battlefieldArt(sprite, creature: creature, pose: pose, idle: idle, battlefieldTime: battlefieldTime,
                                 reduceMotion: reduceMotion, battleMageStanding: battleMageStanding())
        return art.image
    }

    private static func battlefieldImage(_ sprite: Frame, creature: String, pose: CreaturePose,
                                         idle: (time: TimeInterval, age: TimeInterval), battlefieldTime: TimeInterval,
                                         reduceMotion: Bool, painted battleMageStanding: @autoclosure () -> CGImage?)
        -> CGImage {
        guard sprite.action == .idle || (creature == "Nightmare" && sprite.action == .walk) else { return sprite.image }
        switch creature {
        case "Battle Mage" where pose.action == .idle:
            guard let standing = battleMageStanding() else { return sprite.image }
            return reduceMotion ? standing : BattleMageIdleAppearance.image(standing, elapsed: idle.time)
        case "Fairy":
            return FairyIdleAppearance.image(sprite.image, frame: sprite.index, elapsed: idle.time)
        case "Nightmare" where !reduceMotion:
            let flameTime = battlefieldTime + (idle.time - idle.age)
            return NightmareIdleAppearance.image(sprite.image, elapsed: flameTime, walking: sprite.action == .walk)
        case "Elf" where pose.action == .idle && !reduceMotion:
            return ElfIdleAppearance.image(sprite.image, time: battlefieldTime, idleAge: idle.age)
        case "Goblin Knight" where pose.action == .idle && !reduceMotion:
            return GoblinKnightIdleAppearance.image(sprite.image, frame: sprite.index, elapsed: idle.time)
        default:
            return sprite.image
        }
    }

    private static func registration(for creature: String, key: String, clip: CreatureClip, index: Int)
        -> (action: CreatureAction, foot: CGFloat, height: CGFloat, widthRatio: CGFloat, anchorX: CGFloat) {
        let action = CreatureAction(rawValue: key) ?? (key.hasPrefix("melee_attack") ? .meleeAttack : .attack)
        let browserFraming = clip.browserIdleFraming == true || clip.browserDeathFraming == true ||
            clip.browserHitFraming == true || clip.browserWalkFraming == true
        let geometry = browserFraming ? (height: CGFloat(1), foot: clip.footAnchor) :
            SpriteRegistration.geometry(creature, action: action, index: index, foot: clip.footAnchor)
        let registration = clip.registration.flatMap { $0.indices.contains(index) ? $0[index] : nil }
        let clipHeight = registration?.y ?? 1
        return (action, registration?.foot ?? geometry.foot, geometry.height * clipHeight,
                (registration?.x ?? 1) / clipHeight, registration?.anchorX ?? 0.5)
    }
}

// The web renderer registers the source canvases around the same standing sole row.
// Wide attack art includes room for the lunge without shrinking the creature.
private enum SpriteRegistration {
    static let wolfHitScales: [CGFloat] = [1, 1, 1.115, 1.115, 1.115, 1.115, 1.115, 1, 1]
    static let wolfDeathScales: [CGFloat] = [1, 1, 1.115, 1.115, 1.115, 1.115, 1.115, 1.1]

    static func geometry(_ creature: String, action: CreatureAction, index: Int, foot: CGFloat) -> (height: CGFloat, foot: CGFloat) {
        if creature == "Wolf" {
            switch action {
            case .attack, .meleeAttack: return (1024.0 / 768, foot)
            case .hit, .death:
                let scales = action == .hit ? wolfHitScales : wolfDeathScales
                let height = scales[min(index, scales.count - 1)]
                return (height, (697 + 33 / height) / 768)
            default: return (1, 730.0 / 768)
            }
        }
        if creature == "Arbalester" {
            let scale: CGFloat = 727.0 / 688
            let neutralAnchor: CGFloat = 369.0 / 384 - 32 / (768 * scale)
            switch action {
            case .attack, .meleeAttack: return (scale * 512 / 384, (neutralAnchor * 384 + 64) / 512)
            case .idle, .hit, .death: return (scale, neutralAnchor)
            default: break
            }
        }
        return (1, foot)
    }
}

@MainActor
@Observable
final class AtlasAvailability {
    var revision = 0
}

@MainActor
enum BattlefieldAtlas {
    struct Asset: Hashable {
        let resource: String
        let maxDimension: Int?
    }

    private struct Crop: Hashable {
        let columns: Int
        let rows: Int
        let index: Int
    }
    @MainActor
    final class Sheet {
        let image: CGImage
        private var frames: [Crop: CGImage] = [:]

        init(_ image: CGImage) { self.image = image }

        func frame(columns: Int, rows: Int, index: Int) -> CGImage? {
            guard columns > 0, rows > 0, index >= 0 && index < columns * rows else { return nil }
            let crop = Crop(columns: columns, rows: rows, index: index)
            if let cached = frames[crop] { return cached }
            let column = index % columns
            let row = index / columns
            let x = column * image.width / columns
            let y = row * image.height / rows
            let rect = CGRect(x: x, y: y, width: (column + 1) * image.width / columns - x,
                              height: (row + 1) * image.height / rows - y)
            let cel = image.cropping(to: rect)
            frames[crop] = cel
            return cel
        }
    }

    static let availability = AtlasAvailability()
    private static let decodeQueue = DispatchQueue(label: "io.heroesofcrypto.atlases", qos: .userInitiated)
    // Fight art gets its own lane so a cold attack does not wait behind idle and background sheets.
    private static let combatDecodeQueue = DispatchQueue(label: "io.heroesofcrypto.atlases.combat", qos: .userInitiated)
    // Short impact cues must be drawable while full attack and reaction sheets are decoding.
    private static let statusDecodeQueue = DispatchQueue(label: "io.heroesofcrypto.atlases.status", qos: .userInitiated)
    /// Sheets kept for what the board is about to play: the active stack's turn, and the exchange on screen.
    enum Hold { case turn, exchange }

    /// Decoded sheets, evicted least recently drawn first. NSCache evicted in batches that took sheets drawn on the
    /// last frame, so ambient fires, shadows and auras blinked out until they decoded again. A sheet drawn or decoded
    /// within `protectedAge` stays even when the board's working set runs over the budget, and so does a held one:
    /// a stack's attack can wait out a long turn and still start on its first cel.
    @MainActor
    final class SheetCache {
        private struct Entry {
            let sheet: Sheet
            let cost: Int
            var used: TimeInterval
        }

        static let protectedAge: TimeInterval = 2
        let limit: Int
        private let clock: () -> TimeInterval
        private var entries: [String: Entry] = [:]
        private var holds: [Hold: Set<String>] = [:]
        private(set) var totalCost = 0
        private var pressure: DispatchSourceMemoryPressure?

        init(limit: Int, clock: @escaping () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }) {
            self.limit = limit
            self.clock = clock
        }

        /// Gives memory back like NSCache did when the system runs short, keeping only what is on screen or about to play.
        func releaseUnderMemoryPressure() {
            let source = DispatchSource.makeMemoryPressureSource(eventMask: [.warning, .critical], queue: .main)
            source.setEventHandler { [weak self] in MainActor.assumeIsolated { self?.trim(to: 0) } }
            source.resume()
            pressure = source
        }

        func contains(_ key: String) -> Bool { entries[key] != nil }

        /// The sheet for drawing; this marks it as on screen.
        func sheet(_ key: String) -> Sheet? {
            entries[key]?.used = clock()
            return entries[key]?.sheet
        }

        func insert(_ sheet: Sheet, key: String, cost: Int) {
            totalCost += cost - (entries[key]?.cost ?? 0)
            entries[key] = Entry(sheet: sheet, cost: cost, used: clock())
            trim(to: limit)
        }

        /// Keeps `keys` until the same hold is set again; sheets still decoding are kept once they arrive.
        func hold(_ keys: Set<String>, as hold: Hold) {
            holds[hold] = keys
            trim(to: limit)
        }

        private func trim(to budget: Int) {
            guard totalCost > budget else { return }
            let drawnSince = clock() - Self.protectedAge
            let held = holds.values.reduce(into: Set<String>()) { $0.formUnion($1) }
            for (key, entry) in entries.sorted(by: { $0.value.used < $1.value.used }) {
                guard totalCost > budget, entry.used < drawnSince else { break }
                guard !held.contains(key) else { continue }
                entries[key] = nil
                totalCost -= entry.cost
            }
        }
    }

    private static var loading: [String: Task<Void, Never>] = [:]
    private static var missing: Set<String> = []
    /// One sandbox battle decodes about 1.2 GB of sheets. A 384 MB budget evicted and decoded them again all fight;
    /// a sixteenth of the Mac's memory, from 384 MB to 1.5 GB, keeps a board's art resident where the Mac can spare it.
    nonisolated static func sheetBudget(physicalMemory: UInt64) -> Int {
        let megabyte: UInt64 = 1024 * 1024
        return Int(min(1536 * megabyte, max(384 * megabyte, physicalMemory / 16)))
    }

    private static let sheets: SheetCache = {
        let cache = SheetCache(limit: sheetBudget(physicalMemory: ProcessInfo.processInfo.physicalMemory))
        cache.releaseUnderMemoryPressure()
        return cache
    }()

    static func frame(_ resource: String, columns: Int, rows: Int, index: Int, maxDimension: Int? = nil,
                      inBackground: Bool = false, combat: Bool = false) -> CGImage? {
        guard columns > 0, rows > 0, index >= 0 && index < columns * rows else { return nil }
        let key = cacheKey(resource, maxDimension)
        guard let sheet = sheets.sheet(key) ?? (inBackground ? nil : load(resource, key, maxDimension)) else {
            if inBackground { prefetch(resource, maxDimension: maxDimension, combat: combat) }
            return nil
        }
        return sheet.frame(columns: columns, rows: rows, index: index)
    }

    static func prefetch(_ resource: String, maxDimension: Int? = nil, combat: Bool = false) {
        _ = prefetch(resource, maxDimension: maxDimension, on: combat ? combatDecodeQueue : decodeQueue)
    }

    static func prefetchStatus(_ resource: String, maxDimension: Int) {
        _ = prefetch(resource, maxDimension: maxDimension, on: statusDecodeQueue)
    }

    static func isPrepared(_ asset: Asset) -> Bool {
        let key = cacheKey(asset.resource, asset.maxDimension)
        return sheets.contains(key) || missing.contains(key)
    }

    static func hold(_ assets: [Asset], as hold: Hold) {
        sheets.hold(Set(assets.map { cacheKey($0.resource, $0.maxDimension) }), as: hold)
    }

    /// Decodes an exchange's sheets and keeps them until the next exchange, so a late reaction still has its art.
    static func prepareCombat(_ assets: [Asset]) -> [Task<Void, Never>] {
        hold(assets, as: .exchange)
        var seen = Set<Asset>()
        return assets.compactMap { asset in
            guard seen.insert(asset).inserted else { return nil }
            return prefetch(asset.resource, maxDimension: asset.maxDimension, on: combatDecodeQueue)
        }
    }

    private static func prefetch(_ resource: String, maxDimension: Int?, on queue: DispatchQueue) -> Task<Void, Never>? {
        let key = cacheKey(resource, maxDimension)
        guard !sheets.contains(key), !missing.contains(key) else { return nil }
        if let task = loading[key] { return task }
        guard let url = Bundle.main.url(forResource: resource, withExtension: nil, subdirectory: "Atlases") else {
            missing.insert(key)
            return nil
        }
        let task = Task {
            let image: CGImage? = await withCheckedContinuation { continuation in
                queue.async { continuation.resume(returning: decode(url, maxDimension: maxDimension)) }
            }
            loading.removeValue(forKey: key)
            if let image {
                if !sheets.contains(key) { _ = retain(image, key: key) }
                availability.revision += 1
            } else {
                missing.insert(key)
            }
        }
        loading[key] = task
        return task
    }

    private static func cacheKey(_ resource: String, _ maxDimension: Int?) -> String {
        maxDimension.map { "\(resource)#\($0)" } ?? resource
    }

    private static func load(_ resource: String, _ key: String, _ maxDimension: Int?) -> Sheet? {
        guard let url = Bundle.main.url(forResource: resource, withExtension: nil, subdirectory: "Atlases"),
              let decoded = decode(url, maxDimension: maxDimension) else { return nil }
        return retain(decoded, key: key)
    }

    private static func retain(_ image: CGImage, key: String) -> Sheet {
        let sheet = Sheet(image)
        sheets.insert(sheet, key: key, cost: image.bytesPerRow * image.height)
        return sheet
    }

    nonisolated static func decode(_ url: URL, maxDimension: Int?) -> CGImage? {
        guard let source = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let original: CGImage?
        if let maxDimension {
            original = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceThumbnailMaxPixelSize: maxDimension,
            ] as CFDictionary)
        } else {
            original = CGImageSourceCreateImageAtIndex(source, 0, nil)
        }
        guard let compressed = original, let space = CGColorSpace(name: CGColorSpace.sRGB),
              let bitmap = CGContext(data: nil, width: compressed.width, height: compressed.height,
                                     bitsPerComponent: 8, bytesPerRow: 0, space: space,
                                     bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue |
                                        CGBitmapInfo.byteOrder32Little.rawValue) else { return nil }
        // Back every crop with decoded pixels. A crop of the ImageIO provider can decode the WebP on each draw.
        bitmap.draw(compressed, in: CGRect(x: 0, y: 0, width: compressed.width, height: compressed.height))
        return bitmap.makeImage().map { LeprechaunAppearance.grade($0, resource: url.lastPathComponent) }
    }
}
