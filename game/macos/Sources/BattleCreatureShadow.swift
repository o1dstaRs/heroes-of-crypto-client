import SwiftUI

struct BattleCreatureShadow: Decodable {
    struct Row: Decodable {
        let lengthScale: CGFloat
        let widthScale: CGFloat
        let alpha: CGFloat
        let offsetXCells: CGFloat
        let offsetYCells: CGFloat
        let rotationDegrees: CGFloat
        let segmentLengthMultipliers: [CGFloat]
    }

    struct Cast {
        let transform: CGAffineTransform
        let rect: CGRect
        let band: CGRect?
        let opacity: Double
    }

    struct Contact {
        let rect: CGRect
        let opacity: Double
    }

    struct Layout {
        let casts: [Cast]
        let contact: Contact?
    }

    let bottom: Row
    let top: Row
    let contactAlpha: CGFloat
    let contactShadowVisible: Bool

    func layout(board: CreatureBoardPresentation, canvas: CGSize, anchor: CGPoint, facing: CGFloat, footprint: Footprint,
                projection: BattlefieldProjection, flies: Bool, hidden: Bool) -> Layout {
        let progress = board.rowProgress
        func between(_ bottom: CGFloat, _ top: CGFloat) -> CGFloat { bottom + (top - bottom) * progress }
        let cellWidth = projection.screenCellWidth
        let cellHeight = projection.screenCellHeight
        let point = CGPoint(
            x: board.ground.x + cellWidth * between(bottom.offsetXCells, top.offsetXCells) * board.perspective * facing,
            y: board.ground.y - cellHeight * between(bottom.offsetYCells, top.offsetYCells) * board.perspective
        )
        let theta = between(bottom.rotationDegrees, top.rotationDegrees) * .pi / 180 * facing
        let ratio = cellHeight / max(0.001, cellWidth)
        let rotation = CGAffineTransform(a: cos(theta) * facing, b: -sin(theta) * ratio * facing,
                                         c: -sin(theta) / max(0.001, ratio), d: -cos(theta), tx: point.x, ty: point.y)
        let width = canvas.width * between(bottom.widthScale, top.widthScale)
        let length = canvas.height / max(0.01, board.perspective) * between(bottom.lengthScale, top.lengthScale)
        let castOpacity = between(bottom.alpha, top.alpha) * (hidden ? 0.55 : 1)
        let bands = zip(bottom.segmentLengthMultipliers, top.segmentLengthMultipliers).map { between($0.0, $0.1) }
        let segmented = bands.contains { abs($0 - 1) > 0.001 }
        let casts = (segmented ? bands : [1]).enumerated().map { index, multiplier in
            let height = length * multiplier
            let rect = CGRect(x: -width * anchor.x, y: -height * anchor.y, width: width, height: height)
            let bandWidth = width / CGFloat(max(1, bands.count))
            let band = segmented ? CGRect(x: rect.minX + CGFloat(index) * bandWidth, y: rect.minY,
                                           width: bandWidth, height: height) : nil
            return Cast(transform: rotation, rect: rect, band: band, opacity: castOpacity)
        }
        let contact: Contact?
        if contactShadowVisible {
            let cell = projection.spriteCellSize
            let width = max(cell * 0.28, min(canvas.width * 0.52, cell * (0.88 + CGFloat(footprint.width - 1) * 0.67) * 0.72))
            let height = cell * (0.09 + CGFloat(footprint.height - 1) * 0.04) * (flies ? 0.78 : 1)
            let y = board.ground.y + cellHeight * (flies ? 0.015 : 0.005)
            contact = Contact(rect: CGRect(x: board.ground.x - width / 2, y: y - height / 2, width: width, height: height),
                              opacity: contactAlpha * (hidden ? 0.5 : flies ? 0.75 : 1))
        } else {
            contact = nil
        }
        return Layout(casts: casts, contact: contact)
    }

    static func deathOpacity(creature: String, pose: CreaturePose, frame: CreatureAnimation.Frame?) -> Double {
        guard pose.action == .death else { return 1 }
        let fade: Double
        switch creature {
        case "Battle Mage": fade = (pose.time - 0.42) / 0.78
        case "Efreet": fade = (Double(frame?.index ?? 0) - 4) / 4
        default: return 1
        }
        let t = min(1, max(0, fade))
        return 1 - t * t * (3 - 2 * t)
    }

    @MainActor
    static func draw(_ layout: Layout, source: CGImage, trim: CGRect?, alpha: Double = 1, in canvas: GraphicsContext) {
        for cast in layout.casts {
            var shadow = canvas
            shadow.opacity *= cast.opacity * alpha
            shadow.blendMode = .multiply
            shadow.concatenate(cast.transform)
            if let band = cast.band { shadow.clip(to: Path(band)) }
            shadow.addFilter(.colorMultiply(.black))
            let rect = cast.rect
            let crop = trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
            let painted = CGRect(x: rect.minX + crop.minX * rect.width, y: rect.minY + crop.minY * rect.height,
                                 width: crop.width * rect.width, height: crop.height * rect.height)
            shadow.draw(Image(decorative: source, scale: 1).interpolation(.high), in: painted)
        }
        if let contact = layout.contact {
            canvas.fill(Path(ellipseIn: contact.rect), with: .color(.black.opacity(contact.opacity * alpha)))
        }
    }
}
