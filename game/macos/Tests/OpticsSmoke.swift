import AppKit
import SwiftUI

extension SkirmishSmoke {
    @MainActor
    static func checkBattlefieldOptics() throws {
        try checkSidebarPortraitHandoff()

        let first = BattleAimArtwork.magicHelixFrame(at: 1.0 / 60)
        let next = BattleAimArtwork.magicHelixFrame(at: 1.01 / 18)
        let last = BattleAimArtwork.magicHelixFrame(at: 15.01 / 18)
        let looped = BattleAimArtwork.magicHelixFrame(at: 16.01 / 18)
        try require(first.index == 0 && next.index == 1 && last.index == 15 && looped.index == 0,
                    "the magic aim guide should loop 16 frames at the web's 18 frames per second")
        let peak = BattleAimArtwork.magicHelixFrame(at: 1 / (4 * 1.35))
        try require(abs(peak.opacity - 1) < 0.0001, "the magic aim guide should pulse at 1.35 Hz")

        let size = CGSize(width: 144, height: 96)
        let scene = Canvas { context, _ in
            for column in 0..<144 {
                let tone = column.isMultiple(of: 2) ? Color.white : Color.black
                context.fill(Path(CGRect(x: column, y: 0, width: 1, height: 96)), with: .color(tone))
            }
            context.fill(Path(CGRect(x: 16, y: 15, width: 128, height: 6)), with: .color(.cyan))
        }
        let renderer = ImageRenderer(content: scene.frame(width: size.width, height: size.height))
        renderer.scale = 2
        let image = try renderer.cgImage.unwrap("could not stage the composed battlefield")
        let heat = BattlefieldOptics.heatSources([70, 38, 32, 29, 0.9, 0.7])
        let water = BattlefieldOptics.Field(medium: .water, center: CGPoint(x: 104, y: 64),
                                            radii: CGSize(width: 25, height: 25), strength: 1, time: 1, bodyID: 7)
        let heated = try BattlefieldOptics.refract(image, viewport: size, scale: 2, fields: heat)
            .unwrap("Fire Wall heat failed to sample the scene")
        let shield = try BattlefieldOptics.refract(image, viewport: size, scale: 2, fields: [water])
            .unwrap("Water Shield failed to sample the scene")
        try require(heated.bounds.width < size.width && shield.bounds.height < size.height,
                    "refraction regenerated colour outside the spell bounds")
        func original(under rect: CGRect) throws -> NSBitmapImageRep {
            let crop = CGRect(x: rect.minX * 2, y: rect.minY * 2, width: rect.width * 2, height: rect.height * 2)
            return NSBitmapImageRep(cgImage: try image.cropping(to: crop).unwrap("could not crop control image"))
        }
        func changes(_ patch: (image: CGImage, bounds: CGRect)) throws -> Int {
            let control = try original(under: patch.bounds)
            let result = NSBitmapImageRep(cgImage: patch.image)
            var count = 0
            for y in stride(from: 0, to: result.pixelsHigh, by: 2) {
                for x in stride(from: 0, to: result.pixelsWide, by: 2) {
                    if result.colorAt(x: x, y: y) != control.colorAt(x: x, y: y) { count += 1 }
                }
            }
            return count
        }
        try require(try changes(heated) > 60 && changes(shield) > 60, "the spells only repainted the pre-existing pixels")
        let both = heat + [water]
        let full = try BattlefieldOptics.refract(image, viewport: size, scale: 2, fields: both)
            .unwrap("could not stage the full-size refraction control")
        let capture = BattlefieldOptics.Capture()
        let frame = try capture.frame(scene, size: size, scale: 2, fields: heat, waterFields: { [water] })
            .unwrap("bounded refraction did not render")
        let bounded = try frame.patch.unwrap("bounded refraction lost its patch")
        try require(bounded.bounds == full.bounds && frame.scale == 2,
                    "the capture moved the spell or reduced scale for a small refraction")
        let large = CGSize(width: 2048, height: 1440)
        let wideScale = BattlefieldOptics.Capture.rasterScale(size: large, displayScale: 2)
        try require(wideScale < 2 && large.width * large.height * wideScale * wideScale <= 2_000_001,
                    "large refraction captures exceeded the raster budget")
        let fullPixels = NSBitmapImageRep(cgImage: full.image)
        let boundedPixels = NSBitmapImageRep(cgImage: bounded.image)
        for y in stride(from: 0, to: fullPixels.pixelsHigh, by: 8) {
            for x in stride(from: 0, to: fullPixels.pixelsWide, by: 8) {
                let a = fullPixels.colorAt(x: x, y: y)?.usingColorSpace(.sRGB)
                let b = boundedPixels.colorAt(x: x, y: y)?.usingColorSpace(.sRGB)
                guard let a, let b else { throw EngineError(message: "missing refraction pixels") }
                try require(abs(a.redComponent - b.redComponent) < 0.025 &&
                            abs(a.greenComponent - b.greenComponent) < 0.025 &&
                            abs(a.blueComponent - b.blueComponent) < 0.025,
                            "the bounded refraction did not match the original scene")
            }
        }

        let sprite = ImageRenderer(content: Canvas { context, _ in
            context.fill(Path(CGRect(x: 0, y: 0, width: 14, height: 17)), with: .color(.white))
            context.fill(Path(CGRect(x: 28.5, y: 16, width: 0.5, height: 14)), with: .color(.white))
        }.frame(width: 32, height: 40))
        sprite.scale = 2
        let alpha = try sprite.cgImage.unwrap("could not stage a transparent sprite pose")
        let spriteBounds = CGRect(x: 88, y: 44, width: 32, height: 40)
        func shieldWithBody(mirrored: Bool) throws -> CGImage {
            let patch = BattlefieldOptics.refract(image, viewport: size, scale: 2, fields: [water],
                                                  bodyMasks: [7: .init(image: alpha, bounds: spriteBounds, mirrored: mirrored)])
            return try patch.unwrap("could not refract the masked sprite").image
        }
        let control = try original(under: shield.bounds)
        func distortion(_ patch: CGImage, in area: CGRect) -> CGFloat {
            let sample = NSBitmapImageRep(cgImage: patch)
            let region = area.offsetBy(dx: -shield.bounds.minX, dy: -shield.bounds.minY)
            var difference: CGFloat = 0
            for y in Int(region.minY * 2)..<Int(region.maxY * 2) {
                for x in Int(region.minX * 2)..<Int(region.maxX * 2) {
                    let a = sample.colorAt(x: x, y: y)?.usingColorSpace(.sRGB)?.redComponent ?? 0
                    let b = control.colorAt(x: x, y: y)?.usingColorSpace(.sRGB)?.redComponent ?? 0
                    difference += abs(a - b)
                }
            }
            return difference / (region.width * region.height * 4)
        }
        let masked = try shieldWithBody(mirrored: false)
        let mirrored = try shieldWithBody(mirrored: true)
        let left = CGRect(x: 90, y: 48, width: 10, height: 11)
        let right = CGRect(x: 108, y: 48, width: 10, height: 11)
        let transparent = CGRect(x: 93, y: 68, width: 10, height: 10)
        try require(distortion(masked, in: left) < distortion(shield.image, in: left) * 0.45 &&
                    distortion(mirrored, in: right) < distortion(shield.image, in: right) * 0.45,
                    "Water Shield distorted an opaque part of the current or mirrored pose")
        try require(distortion(masked, in: right) == distortion(shield.image, in: right) &&
                    distortion(masked, in: transparent) == distortion(shield.image, in: transparent),
                    "Water Shield mask followed the sprite's rectangle instead of its alpha")
        let besideThinEdge = CGRect(x: 117.5, y: 64, width: 0.5, height: 4)
        try require(distortion(masked, in: besideThinEdge) < distortion(shield.image, in: besideThinEdge) * 0.45,
                    "Water Shield pulled a thin sprite edge into transparent pixels")

        var vanished = water
        vanished.burst = 0.40
        let gone = try BattlefieldOptics.refract(image, viewport: size, scale: 2, fields: [vanished])
            .unwrap("an expired water field failed to preserve its input")
        try require(try changes(gone) == 0, "Water Shield still warped the board after its tear disappeared")

        let rules = BattleWaterShieldRules.bundled
        try require(rules.shellSeconds == 2.2 && rules.ringSeconds == 0.55 && rules.filmSeconds == 0.4,
                    "the app did not load the web's shield timings")
        let pose = BattleWaterShield.Pose(origin: CGPoint(x: 72, y: 78), size: CGSize(width: 65, height: 66),
                                         anchor: CGPoint(x: 0.52, y: 0.92), facing: -1,
                                         floor: CGPoint(x: 72, y: 83), cellWidth: 50, opacity: 1)
        let viewport = CGRect(origin: .zero, size: size)
        func film(_ age: TimeInterval) throws -> BattleWaterShield.Film {
            try BattleWaterShield.film(pose, time: 1, age: age, scale: 2, viewport: viewport)
                .unwrap("the web's Water Shield shader did not render on Metal")
        }
        func coverage(_ image: CGImage) throws -> Int {
            let pixels = try (image.dataProvider?.data).unwrap("missing film pixels") as Data
            return stride(from: 3, to: pixels.count, by: 4).filter { pixels[$0] > 8 }.count
        }
        let intact = try film(-1), torn = try film(0.17), spray = try film(0.47), dry = try film(2.19)
        let front = try coverage(intact.front), rear = try coverage(intact.rear)
        let tornPixels = try coverage(torn.front), sprayPixels = try coverage(spray.front), dryPixels = try coverage(dry.front)
        try require(front > rear && rear > 0 && torn.bounds.width > intact.bounds.width &&
                    tornPixels != front && sprayPixels > 0 && sprayPixels < front && dryPixels == 0,
                    "the shared film, tearing, or settling phases did not produce distinct frames")
        try require(pose.center.x > pose.origin.x && abs(pose.radii.width - 50 * 0.475) < 0.001 &&
                    pose.groundY > 0.97, "the shield did not follow the mirrored sprite anchor and world floor")
    }

    private static func checkSidebarPortraitHandoff() throws {
        let artwork = SidebarPortraits.ReadyArtwork(layout: nil, animation: nil, cutout: nil, background: nil, card: nil)
        let outgoing = SidebarPortraitHandoff.Layer(subject: .init(name: "Wolf", team: .player), artwork: artwork)
        let incoming = SidebarPortraitHandoff.Layer(subject: .init(name: "Arbalester", team: .opponent), artwork: artwork)
        let following = SidebarPortraitHandoff.Layer(subject: .init(name: "Fairy", team: .player), artwork: artwork)
        var handoff = SidebarPortraitHandoff()
        handoff.show(outgoing, crossfade: false)
        handoff.show(incoming, crossfade: true)
        try require(handoff.layers.map(\.id) == [outgoing.id, incoming.id],
                    "the outgoing portrait must still cover the sidebar while the new portrait fades in")

        handoff.show(following, crossfade: true)
        handoff.finishFade(to: incoming.id)
        try require(handoff.layers.map(\.id) == [incoming.id, following.id],
                    "finishing an older fade removed the next incoming portrait")
        handoff.show(outgoing, crossfade: false)
        handoff.finishFade(to: following.id)
        try require(handoff.layers.map(\.id) == [outgoing.id], "an old fade completion interfered with an instant swap")
    }
}
