import CoreText
import SwiftUI

@MainActor
final class BattleGlyphFont {
    private let font: CTFont
    private let baseline: CGFloat
    private let shadowDistance: CGFloat
    private let boldWidth: CGFloat
    private let canvasBounds: Bool
    private let paths = NSCache<NSString, CGPath>()

    init(size: CGFloat, shadowDistance: CGFloat = 0, canvasBounds: Bool = false) {
        font = BattleResources.forecastFont(size)
        self.shadowDistance = shadowDistance
        self.canvasBounds = canvasBounds
        // Pixi uses the ink ascent and descent of this reference line to lay out its text texture.
        let sample = CTLineGetBoundsWithOptions(Self.line("|ÉqÅM", font: font), .useGlyphPathBounds)
        // The bundled face has one weight. Canvas synthesizes bold by expanding its outline by 1/64 em.
        boldWidth = size / 32
        baseline = canvasBounds
            ? sample.maxY + boldWidth / 2 - ceil(sample.height + boldWidth + shadowDistance) / 2
            : (sample.maxY + sample.minY - shadowDistance) / 2
        paths.countLimit = 256
    }

    func draw(_ text: String, strokeWidth: CGFloat = 0, fill: Color, outline: Color? = nil, in context: GraphicsContext) {
        let key = text as NSString
        let path: Path
        if let cached = paths.object(forKey: key) {
            path = Path(cached)
        } else {
            let glyphs = CGMutablePath()
            let line = Self.line(text, font: font)
            let advance = CTLineGetTypographicBounds(line, nil, nil, nil)
            let inkWidth = CTLineGetBoundsWithOptions(line, .useGlyphPathBounds).width + boldWidth
            let width = canvasBounds ? ceil(max(advance, inkWidth) + shadowDistance) : advance + shadowDistance
            for run in CTLineGetGlyphRuns(line) as? [CTRun] ?? [] {
                for index in 0..<CTRunGetGlyphCount(run) {
                    var glyph: CGGlyph = 0
                    var position = CGPoint.zero
                    CTRunGetGlyphs(run, CFRange(location: index, length: 1), &glyph)
                    CTRunGetPositions(run, CFRange(location: index, length: 1), &position)
                    let transform = CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: position.x - width / 2,
                                                      ty: baseline - position.y)
                    if let shape = CTFontCreatePathForGlyph(font, glyph, nil) { glyphs.addPath(shape, transform: transform) }
                }
            }
            paths.setObject(glyphs, forKey: key)
            path = Path(glyphs)
        }
        context.drawLayer { layer in
            if let outline {
                layer.stroke(path, with: .color(outline), lineWidth: strokeWidth + boldWidth)
            }
            layer.fill(path, with: .color(fill))
            layer.stroke(path, with: .color(fill), lineWidth: boldWidth)
        }
    }

    private static func line(_ text: String, font: CTFont) -> CTLine {
        CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [
            NSAttributedString.Key(kCTFontAttributeName as String): font,
        ]))
    }
}
