import CoreGraphics
import Foundation
import Metal

extension SkirmishSmoke {
    @MainActor
    static func checkValkyrieAura(_ artwork: BattlefieldArtwork) throws {
        guard MTLCreateSystemDefaultDevice() != nil else { return }
        let aura = BattlefieldValkyrieAura()
        let projection = BattlefieldProjection(data: artwork, width: 932, height: 900, legacySize: 900)
        let board = CGRect(x: 0, y: 0, width: 16, height: 16)
        let area = CGRect(x: 1, y: 5, width: 5, height: 5)

        func frame(_ time: TimeInterval, board limits: CGRect = board,
                   reduced: Bool = false) throws -> [BattlefieldValkyrieAura.Layer] {
            aura.beginFrame(at: time, reset: nil)
            return try aura.frame(owner: 1, area: area, board: limits, projection: projection,
                                  time: time, opacity: 0.7, scale: 2, reduceMotion: reduced)
                .unwrap("Valkyrie's blood shader did not render")
        }
        func pixels(_ layer: BattlefieldValkyrieAura.Layer) throws -> Data {
            try (layer.image.dataProvider?.data).unwrap("missing Valkyrie aura pixels") as Data
        }
        let first = try frame(0)
        let second = try frame(0.18)
        try require(first.count == 1 && second.count == 2, "Valkyrie lost the separate droplet layer or sprayed before its first impulse")
        let ribbon = try pixels(second[0])
        let spray = try pixels(second[1])
        let center = projection.point(x: area.midX, y: area.midY)
        let x = Int(2 * (center.x - second[0].bounds.minX))
        let y = Int(2 * (center.y - second[0].bounds.minY))
        let centerAlpha = y * second[0].image.bytesPerRow + x * 4 + 3
        try require(ribbon.indices.contains(centerAlpha) && ribbon[centerAlpha] == 0 &&
                    stride(from: 3, to: ribbon.count, by: 4).contains { ribbon[$0] > 0 }, "Valkyrie's blood filled the centre of the aura")
        try require(try pixels(first[0]) != ribbon && stride(from: 3, to: spray.count, by: 4).contains { spray[$0] > 0 },
                    "Valkyrie's pressure crest or droplet motion is missing")

        let narrowed = try frame(0.20, board: board.insetBy(dx: 2, dy: 2))
        try require(narrowed.count == 1 && narrowed[0].bounds.minX > second[0].bounds.minX,
                    "Valkyrie's ribbon or droplets stayed on cells lost to narrowing")
        let hiddenGap = try frame(0.75)
        let still = try frame(0.90, reduced: true)
        try require(hiddenGap.count == 1 && still.count == 1, "Valkyrie's old spray survived a pause or reduced motion")
    }
}
