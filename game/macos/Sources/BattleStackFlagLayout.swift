import CoreGraphics
import Foundation

struct BattleStackFlagStyle: Decodable {
    struct Size: Decodable {
        let width, height, minWidth, minHeight, minAspect, maxAspect, notch, minNotch: CGFloat
        let clearance, minClearance: CGFloat
    }
    struct Digits: Decodable {
        let minPreferred, minScreen, minFitted, usableWidth, estimatedGlyphWidth: CGFloat
        let normalScale, threeDigitScale, sizeScale, notchOffset, shadowBlur, shadowDistance, shadowAngle: CGFloat
    }
    struct Cloth: Decodable {
        struct Palette: Decodable {
            let edge, center: UInt32
        }
        let green, red: Palette
        let border: UInt32
        let panelLeft, panelRight, panelY, panelRadius, panelAlpha: CGFloat
        let hemInset, minHemInset, hemWidth, hemAlpha: CGFloat

        func palette(for team: Team) -> Palette? {
            switch team {
            case .player: green
            case .opponent: red
            case .draw: nil
            }
        }
    }
    struct Wave: Decodable {
        let frameMs: Double
        let segments: Int
        let amplitude, cycles, speed, topFactor, cyclopsScale: CGFloat
    }
    struct Pointer: Decodable {
        let sizeScale, height, halfWidth, minHeight, minHalfWidth, shaft, head, minGap, gapHeight, liftCells: CGFloat
        let period, pulse, glowMin, glowPulse: CGFloat
        let glowColor, fill, border: UInt32
    }
    struct Statuses: Decodable { let respondSide, respondHeight: CGFloat }

    let cellSize: CGFloat
    let size: Size
    let text: Digits
    let cloth: Cloth
    let wave: Wave
    let pointer: Pointer
    let statuses: Statuses

    static let bundled: Self? = {
        guard let url = Bundle.main.url(forResource: "battle-stack-flag", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }()

    var clearance: CGFloat { max(size.minClearance, floor(cellSize * size.clearance)) }
}

struct BattleStackFlagLayout {
    struct Clock {
        private var frame: Int?
        private var amount: Int?
        private var active: Bool?
        private var aspect: CGFloat?
        private(set) var time: TimeInterval = 0

        mutating func sample(at now: TimeInterval, layout: BattleStackFlagLayout, amount: Int, active: Bool, cyclops: Bool) {
            let step = Int(floor(now * 1000 / layout.style.wave.frameMs))
            if self.amount != amount || self.active != active || aspect != layout.aspect ||
                ((!active || cyclops) && frame != step) {
                frame = step
                self.amount = amount
                self.active = active
                aspect = layout.aspect
                time = now
            }
        }
    }

    struct Pointer {
        let y, scale, opacity: CGFloat
        let points: [CGPoint]
    }

    let style: BattleStackFlagStyle
    let scaleX: CGFloat
    let scaleY: CGFloat
    let aspect: CGFloat
    let localWidth: CGFloat
    let localHeight: CGFloat
    let notch: CGFloat
    var top: CGPoint

    init(style: BattleStackFlagStyle, projection: BattlefieldProjection, top: CGPoint) {
        self.style = style
        self.top = top
        scaleX = projection.screenCellWidth / style.cellSize
        scaleY = projection.screenCellHeight / style.cellSize
        aspect = min(style.size.maxAspect, max(style.size.minAspect, scaleX / max(0.01, scaleY)))
        localWidth = max(style.size.minWidth, floor(style.cellSize * style.size.width))
        localHeight = max(style.size.minHeight, floor(style.cellSize * style.size.height)) * aspect
        notch = max(style.size.minNotch, floor(localWidth * style.size.notch))
    }

    var width: CGFloat { localWidth * scaleX }
    var height: CGFloat { localHeight * scaleY }
    var center: CGPoint { CGPoint(x: top.x, y: top.y + height / 2) }
    var bottom: CGFloat { top.y + height }
    var textX: CGFloat { -notch * style.text.notchOffset }
    var transform: CGAffineTransform { CGAffineTransform(a: scaleX, b: 0, c: 0, d: -scaleY, tx: center.x, ty: center.y) }

    func effectAnchor(responded: Bool) -> CGPoint {
        let raise = responded ? max(0, localWidth - localHeight) * scaleY / 2 : 0
        return CGPoint(x: top.x, y: top.y - raise)
    }

    func fontSize(labelLength: Int) -> CGFloat {
        let text = style.text
        let preferred = max(text.minPreferred, floor(style.cellSize * style.size.height),
                            ceil(text.minScreen / max(0.01, scaleX)))
        let usable = (localWidth - notch) * text.usableWidth
        let estimate = max(1, CGFloat(labelLength) * preferred * text.estimatedGlyphWidth)
        let fitted = max(text.minFitted, floor(preferred * min(1, usable / estimate)))
        return fitted * (labelLength == 3 ? text.threeDigitScale : text.normalScale) * text.sizeScale
    }

    static func phase(for id: String) -> CGFloat {
        let hash = id.utf16.reduce(UInt32(0)) { ($0 &* 31) &+ UInt32($1) }
        return (CGFloat(hash % 1000) / 1000) * .pi * 2
    }

    func outline(phase: CGFloat, time: TimeInterval, active: Bool, cyclops: Bool, animated: Bool) -> [CGPoint] {
        let wave = style.wave
        let amplitude = animated && (!active || cyclops) ? localHeight * wave.amplitude * (cyclops ? wave.cyclopsScale : 1) : 0
        var lower = [CGPoint]()
        var upper = [CGPoint]()
        for step in 0...wave.segments {
            let u = CGFloat(step) / CGFloat(wave.segments)
            let offset = amplitude * pow(u, 4) * sin(.pi * 2 * wave.cycles * u - wave.speed * time + phase)
            let x = localWidth * (u - 0.5)
            lower.append(CGPoint(x: x, y: -localHeight / 2 + offset * wave.topFactor))
            upper.append(CGPoint(x: x, y: localHeight / 2 + offset))
        }
        let tipY = (lower[wave.segments].y + upper[wave.segments].y) / 2
        return lower + [CGPoint(x: localWidth / 2 - notch, y: tipY)] + upper.reversed()
    }

    func pointer(at time: TimeInterval, animated: Bool) -> Pointer {
        let p = style.pointer
        let breath = animated ? 0.5 - 0.5 * cos(time * (.pi * 2 / p.period)) : 0
        let pulse = breath * breath * (3 - 2 * breath)
        let y = localHeight / 2 + max(p.minGap, localHeight * p.gapHeight) + localWidth * p.liftCells / style.size.width
        let height = max(p.minHeight, localHeight * p.height) * p.sizeScale
        let width = max(p.minHalfWidth, localWidth * p.halfWidth) * p.sizeScale
        let shaft = width * p.shaft
        let head = height * p.head
        return Pointer(y: y, scale: 1 + pulse * p.pulse, opacity: p.glowMin + pulse * p.glowPulse,
                       points: [CGPoint(x: -shaft, y: height), CGPoint(x: shaft, y: height),
                                CGPoint(x: shaft, y: head), CGPoint(x: width, y: head), .zero,
                                CGPoint(x: -width, y: head), CGPoint(x: -shaft, y: head)])
    }
}
