import SwiftUI

@MainActor
struct BattleDragonFireBreath: Decodable {
    struct Frame {
        let image: CGImage
        let mouth: CGPoint
        let angle: CGFloat
        let bounds: CGRect

        func draw(in context: GraphicsContext) {
            var layer = context
            layer.translateBy(x: mouth.x, y: mouth.y)
            layer.rotate(by: .radians(Double(angle)))
            layer.draw(Image(decorative: image, scale: 1).interpolation(.high), in: bounds)
        }
    }

    private let resource: String
    private let columns: Int
    private let rows: Int
    private let frameCount: Int
    private let attackDuration: TimeInterval
    private let start: TimeInterval
    private let end: TimeInterval
    private let mouths: [String: [[CGFloat]]]
    private let lengthCells: CGFloat
    private let widthCells: CGFloat
    private let canvasSize: CGFloat
    private let canvasTop: CGFloat

    private static let bundled: Self? = {
        guard let url = Bundle.main.url(forResource: "black-dragon-fire-breath", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }()

    static var atlas: BattlefieldAtlas.Asset? { bundled.map { .init(resource: $0.resource, maxDimension: nil) } }

    static func frame(pose: CreaturePose, body: CreatureAnimation.Frame, board: CreatureBoardPresentation,
                      facing: CGFloat, cell: CGFloat, inBackground: Bool = true) -> Frame? {
        guard pose.action == .attack || pose.action == .meleeAttack,
              body.action == .attack || body.action == .meleeAttack,
              let effect = bundled, effect.frameCount > 0 else { return nil }
        let duration = pose.playbackDuration ?? effect.attackDuration
        guard duration > 0 else { return nil }
        let time = pose.time * effect.attackDuration / duration
        guard time >= effect.start, time < effect.end else { return nil }
        let direction = body.attackDirection.map { "_\($0)" } ?? ""
        guard let anchors = effect.mouths["attack\(direction)"], anchors.indices.contains(body.index),
              anchors[body.index].count == 3 else { return nil }
        let anchor = anchors[body.index]
        let index = min(effect.frameCount - 1, Int((time - effect.start) / (effect.end - effect.start) * Double(effect.frameCount)))
        guard let image = BattlefieldAtlas.frame(effect.resource, columns: effect.columns, rows: effect.rows,
                                                 index: index, inBackground: inBackground, combat: true) else { return nil }
        let size = board.canvasSize(for: body)
        // The web mouth coordinates are measured in the original 1024px attack cel.
        let mouth = CGPoint(x: board.ground.x + (anchor[0] / 1024 - body.anchorX) * size.width * facing,
                            y: board.ground.y + (anchor[1] / 1024 - body.foot) * size.height)
        let angle = atan2(sin(anchor[2]) * size.height, cos(anchor[2]) * size.width * facing)
        let width = cell * effect.lengthCells / 0.78
        let height = cell * effect.widthCells / 0.4
        let bounds = CGRect(x: -0.08 * width, y: (effect.canvasTop - 0.5) * height,
                            width: effect.canvasSize * width, height: effect.canvasSize * height)
        return Frame(image: image, mouth: mouth, angle: angle, bounds: bounds)
    }
}
