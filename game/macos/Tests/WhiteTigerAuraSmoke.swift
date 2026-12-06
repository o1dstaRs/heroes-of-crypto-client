import CoreGraphics
import Foundation
import Metal

extension SkirmishSmoke {
    @MainActor
    static func checkWhiteTigerAura(_ artwork: BattlefieldArtwork) async throws {
        guard MTLCreateSystemDefaultDevice() != nil else { return }
        let aura = BattlefieldWhiteTigerAura()
        let projection = BattlefieldProjection(data: artwork, width: 932, height: 900, legacySize: 900)
        let board = CGRect(x: 0, y: 0, width: 16, height: 16)
        // A wide tiger on (7, 8) and (8, 8) with a two-cell Disguise Aura.
        let area = CGRect(x: 5, y: 6, width: 6, height: 5)

        func render(_ time: TimeInterval, now: TimeInterval, revealed: Bool, board limits: CGRect = board,
                    reduced: Bool = false) async throws -> BattlefieldWhiteTigerAura.Frame {
            let request = aura.frame(owner: 1, range: 2, footprint: .wide, area: area, board: limits, revealed: revealed,
                                     projection: projection, time: time, now: now, opacity: 0.7, scale: 2,
                                     reduceMotion: reduced)
            let rendered = await request.pending?.value
            return try (rendered ?? request.latest).unwrap("the White Tiger's aura shader did not render")
        }
        func pixels(_ frame: BattlefieldWhiteTigerAura.Frame) throws -> Data {
            try (frame.image.dataProvider?.data).unwrap("missing White Tiger aura pixels") as Data
        }
        func tint(_ frame: BattlefieldWhiteTigerAura.Frame) throws -> (red: Double, green: Double, peak: UInt8) {
            let data = try pixels(frame)
            var red = 0.0, green = 0.0, peak: UInt8 = 0
            for index in stride(from: 0, to: data.count, by: 4) {
                red += Double(data[index])
                green += Double(data[index + 1])
                peak = max(peak, data[index + 3])
            }
            return (red, green, peak)
        }

        let hidden = try await render(1.0, now: 100, revealed: false)
        let calm = try tint(hidden)
        try require(calm.green > calm.red * 1.5 && calm.peak > 100,
                    "the hidden White Tiger's pawprints are missing or not green")
        let tiger = projection.point(x: 8, y: 8.5)
        let x = Int(2 * (tiger.x - hidden.bounds.minX)), y = Int(2 * (tiger.y - hidden.bounds.minY))
        let middle = y * hidden.image.bytesPerRow + x * 4 + 3
        let calmPixels = try pixels(hidden)
        try require(calmPixels.indices.contains(middle) && calmPixels[middle] == 0,
                    "the White Tiger's mist covered the tiger itself")

        let stepped = try await render(1.14, now: 100.016, revealed: false)
        try require(stepped.bounds == hidden.bounds && (try pixels(stepped)) != calmPixels,
                    "the White Tiger's pawprints stopped landing")

        // The browser eases into red over about 160 ms once an enemy stands in range.
        let flipped = try tint(try await render(1.2, now: 100.032, revealed: true))
        try require(flipped.green > flipped.red, "the White Tiger's aura snapped to red instead of easing")
        let alert = try tint(try await render(2.0, now: 101, revealed: true))
        try require(alert.red > alert.green * 1.5, "a revealed White Tiger's aura did not turn red")
        let still = try tint(try await render(0, now: 101.1, revealed: false, reduced: true))
        try require(still.green > still.red * 1.5, "Reduce Motion should show the hidden colour at once")

        let narrowed = try await render(2.1, now: 101.2, revealed: false, board: board.insetBy(dx: 6, dy: 6))
        try require(narrowed.bounds.minX > hidden.bounds.minX && narrowed.bounds.maxX < hidden.bounds.maxX,
                    "the White Tiger's pawprints stayed on cells lost to narrowing")
    }
}
