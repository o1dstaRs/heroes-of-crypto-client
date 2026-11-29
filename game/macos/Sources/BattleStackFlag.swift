import SwiftUI

@MainActor
enum BattleStackFlag {
    private static let fonts: NSCache<NSNumber, BattleGlyphFont> = {
        let cache = NSCache<NSNumber, BattleGlyphFont>()
        cache.countLimit = 16
        return cache
    }()

    static func draw(amount: Int, team: Team, phase: CGFloat, active: Bool, pointerVisible: Bool,
                     status: BattleFlagStatus, cyclops: Bool, time: TimeInterval, clothTime: TimeInterval,
                     animated: Bool, pixelWidth: CGFloat, layout: BattleStackFlagLayout, in context: GraphicsContext) {
        let style = layout.style
        let cloth = style.cloth
        let width = layout.localWidth
        let height = layout.localHeight
        let left = -width / 2
        let points = layout.outline(phase: phase, time: clothTime, active: active, cyclops: cyclops, animated: animated)
        let banner = path(points, closing: true)
        var flag = context
        flag.concatenate(layout.transform)
        var upright = flag
        upright.scaleBy(x: 1, y: -1)

        if status.responded, let art = BattleResources.cgImage("tag") {
            let width = width * style.statuses.respondSide
            let height = width * style.statuses.respondHeight
            upright.draw(Image(decorative: art, scale: 1),
                         in: CGRect(x: -width / 2, y: -height / 2, width: width, height: height))
        }
        if team == .draw {
            flag.fill(banner, with: .color(BattlePalette.color(0xd0d0d0)))
        } else {
            let palette = team == .player ? cloth.green : cloth.red
            let edge = BattlePalette.color(palette.edge)
            let tones = Gradient(colors: [edge, BattlePalette.color(palette.center), edge])
            flag.fill(banner, with: .linearGradient(tones, startPoint: CGPoint(x: left, y: 0),
                                                   endPoint: CGPoint(x: width / 2, y: 0)))
        }

        let panel = CGRect(x: left + cloth.panelLeft, y: -height / 2 + cloth.panelY,
                           width: width - layout.notch - cloth.panelLeft - cloth.panelRight,
                           height: height - cloth.panelY * 2)
        flag.fill(Path(roundedRect: panel, cornerRadius: cloth.panelRadius), with: .color(.black.opacity(cloth.panelAlpha)))

        let hemInset = max(cloth.minHemInset, height * cloth.hemInset)
        let hem = points.prefix(style.wave.segments + 1).enumerated().map { i, point in
            CGPoint(x: point.x + (i == 0 ? hemInset : i == style.wave.segments ? -hemInset : 0),
                    y: point.y + hemInset)
        }
        flag.stroke(path(hem), with: .color(.white.opacity(cloth.hemAlpha)),
                    style: StrokeStyle(lineWidth: cloth.hemWidth, lineCap: .round))
        context.stroke(path(points.map { $0.applying(layout.transform) }, closing: true),
                       with: .color(BattlePalette.color(cloth.border)),
                       style: StrokeStyle(lineWidth: pixelWidth, lineJoin: .round))

        if pointerVisible {
            pointer(layout.pointer(at: time, animated: animated), layout: layout, pixelWidth: pixelWidth, in: context)
        }

        let label = String(amount)
        let size = layout.fontSize(labelLength: label.count)
        let key = NSNumber(value: Double(size))
        let digits = style.text
        let font: BattleGlyphFont
        if let cached = fonts.object(forKey: key) {
            font = cached
        } else {
            font = BattleGlyphFont(size: size, shadowDistance: digits.shadowDistance, canvasBounds: true)
            fonts.setObject(font, forKey: key)
        }
        var labelContext = upright
        labelContext.translateBy(x: layout.textX, y: 0)
        labelContext.addFilter(.shadow(color: .black, radius: digits.shadowBlur / 2,
                                       x: cos(digits.shadowAngle) * digits.shadowDistance,
                                       y: sin(digits.shadowAngle) * digits.shadowDistance))
        font.draw(label, fill: .white, in: labelContext)

        if status.immobilized, let art = BattleResources.cgImage("immobilized_chain_ball") {
            let size = height * 2.492
            let origin = CGPoint(x: left - height * 0.18 - size * 0.86, y: -size * 0.208)
            var metal = upright
            metal.addFilter(.colorMultiply(Color(white: 0.6)))
            metal.draw(Image(decorative: art, scale: 1), in: CGRect(origin: origin, size: CGSize(width: size, height: size)))
        }
        if status.waiting, let art = BattleResources.cgImage("hourglass") {
            let x = status.immobilized ? left - height * 2.3 : left - height * (0.5 - 9.0 / 64.0)
            upright.draw(Image(decorative: art, scale: 1),
                         in: CGRect(x: x - height / 2, y: -height / 2, width: height, height: height))
        }
    }

    private static func pointer(_ cursor: BattleStackFlagLayout.Pointer, layout: BattleStackFlagLayout,
                                pixelWidth: CGFloat, in context: GraphicsContext) {
        let style = layout.style.pointer
        let outline = path(cursor.points, closing: true)
        var arrow = context
        arrow.concatenate(layout.transform)
        arrow.translateBy(x: 0, y: cursor.y)
        arrow.scaleBy(x: cursor.scale, y: cursor.scale)

        var glow = arrow
        glow.opacity *= cursor.opacity
        glow.blendMode = .plusLighter
        glow.addFilter(.blur(radius: 1.6 + cursor.opacity * 1.4))
        let gold = BattlePalette.color(style.glowColor)
        glow.drawLayer { layer in
            layer.stroke(outline, with: .color(gold.opacity(0.16)),
                         style: StrokeStyle(lineWidth: max(4, layout.localHeight * 0.34), lineJoin: .round))
            layer.stroke(outline, with: .color(gold.opacity(0.36)),
                         style: StrokeStyle(lineWidth: max(2, layout.localHeight * 0.16), lineJoin: .round))
        }
        arrow.fill(outline, with: .color(BattlePalette.color(style.fill)))

        let points = cursor.points.map {
            CGPoint(x: $0.x * cursor.scale, y: $0.y * cursor.scale + cursor.y).applying(layout.transform)
        }
        context.stroke(path(points, closing: true), with: .color(BattlePalette.color(style.border)), lineWidth: pixelWidth)
    }

    private static func path(_ points: [CGPoint], closing: Bool = false) -> Path {
        Path { path in
            path.addLines(points)
            if closing { path.closeSubpath() }
        }
    }
}
