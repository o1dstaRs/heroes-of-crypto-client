import ImageIO
import SwiftUI

struct BattleZenaDeath {
    let stack: Stack
    let position: CGPoint
    let direction: CGPoint
    let facing: CGFloat
    let impact: Date
    let started: Date
    let motionSeed = UInt32.random(in: UInt32.min...UInt32.max)

    static var rules: BattleDamageSpellRules.ZenaBrutality? { BattleDamageSpellRules.bundled?.zenaBrutality }

    static func artworkAspect(for name: String) -> CGFloat? {
        let resource = name.lowercased().replacingOccurrences(of: " ", with: "_")
        guard let url = Bundle.main.url(forResource: resource, withExtension: "webp"),
              let asset = CGImageSourceCreateWithURL(url as CFURL, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(asset, 0, nil) as? [String: Any],
              let width = properties[kCGImagePropertyPixelWidth as String] as? NSNumber,
              let height = properties[kCGImagePropertyPixelHeight as String] as? NSNumber,
              height.doubleValue > 0 else { return nil }
        return width.doubleValue / height.doubleValue
    }

    var endsAt: Date { started.addingTimeInterval(Self.rules.map { $0.life / $0.agePerSecond } ?? 0) }

    struct Pose {
        let ground: CGPoint
        let size: CGSize
        let facing: CGFloat
        let foot: CGFloat
        let stretch: CGFloat

        var cutoutSize: CGSize { CGSize(width: size.width * facing, height: -size.height / stretch) }

        func cutPoint(_ cut: BattleDamageSpellRules.ZenaBrutality.Cut) -> CGPoint {
            CGPoint(x: ground.x + (cut.x - 0.5) * size.width * facing,
                    y: ground.y + (cut.y - foot) * size.height)
        }

        func layer(in context: GraphicsContext) -> GraphicsContext {
            var result = context
            result.translateBy(x: ground.x, y: ground.y)
            result.scaleBy(x: 1, y: -stretch)
            return result
        }

        func draw(_ art: CGImage, outline: Path, headOnly: Bool, in context: GraphicsContext) {
            var sprite = context
            sprite.clip(to: outline, options: headOnly ? [] : .inverse)
            sprite.scaleBy(x: facing, y: -1)
            let height = size.height / stretch
            let bounds = CGRect(x: -size.width / 2, y: -foot * height, width: size.width, height: height)
            sprite.draw(Image(decorative: art, scale: 1).interpolation(.high), in: bounds)
        }
    }
}
