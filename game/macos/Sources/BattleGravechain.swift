import CoreGraphics
import Foundation

@MainActor
final class BattleGravechain {
    struct Style: Decodable {
        /// Seconds of the browser's effect clock, which the shader also reads.
        let travel, hop, afterglow, chainHold, chainFade: Double
        let chainMargin, chainBottom, chainTop, minimumSpan, shackleWidth, shackleHeight: CGFloat

        static let bundled = Bundle.main.url(forResource: "gravechain", withExtension: "json").flatMap { url in
            (try? Data(contentsOf: url)).flatMap { try? JSONDecoder().decode(Self.self, from: $0) }
        }
    }

    struct Wave: Equatable {
        let started: Date
        let endsAt: Date
        let links: [Moment.Gravechain.Link]

        init(started: Date, links: [Moment.Gravechain.Link], style: Style) {
            self.started = started
            self.links = links
            endsAt = started.addingTimeInterval(
                BrowserEffectClock.real(Double(links.map(\.depth).max() ?? 0) * style.hop + style.afterglow))
        }
    }

    struct Frame {
        let image: CGImage
        let bounds: CGRect
    }

    private struct Patch {
        let vertices: [BattlefieldAuraRenderer.Vertex]
        let kind: Float
        let span: Float
        let arrival: Double
        let begin, end: Double
    }

    private struct WaveMesh {
        let wave: Wave
        let mesh: BattlefieldAuraRenderer.Mesh
        let patches: [Patch]
    }

    private static let renderer = BattlefieldAuraRenderer(["gravechainFragment"], resource: "gravechain",
                                                           vertexName: "gravechainVertex")
    private var meshes = [WaveMesh]()
    private var lastProjection = CGRect.null
    private var lastCellSize: CGFloat = 0
    private var lastScale: CGFloat = 0

    func frames(waves: [Wave], projection: BattlefieldProjection, now: Date, scale: CGFloat) -> [Frame] {
        let active = waves.filter { $0.started <= now && now < $0.endsAt }
        guard !active.isEmpty, let style = Style.bundled, let renderer = Self.renderer else {
            meshes.removeAll()
            return []
        }
        let cellSize = projection.screenCellWidth
        let scale = max(1, scale)
        if lastProjection != projection.artworkRect || lastCellSize != cellSize || lastScale != scale {
            meshes.removeAll()
            lastProjection = projection.artworkRect
            lastCellSize = cellSize
            lastScale = scale
        }
        if meshes.map(\.wave) != active {
            meshes = active.compactMap { wave in
                if let cached = meshes.first(where: { $0.wave == wave }) { return cached }
                let patches = Self.patches(wave, projection: projection, cellSize: cellSize, style: style)
                guard let mesh = renderer.mesh(patches.flatMap(\.vertices), scale: scale) else { return nil }
                return WaveMesh(wave: wave, mesh: mesh, patches: patches)
            }
        }

        let targets: [BattlefieldAuraRenderer.Target] = meshes.compactMap { wave in
            // GravechainVfx ages its waves on the browser's quarter-speed effect clock.
            let elapsed = now.timeIntervalSince(wave.wave.started) * BrowserEffectClock.effectSecondsPerSecond
            var layers: [BattlefieldAuraRenderer.Layer] = []
            var parameters: [SIMD4<Float>] = []
            for (index, patch) in wave.patches.enumerated() {
                let age = elapsed - patch.arrival
                guard age >= patch.begin, age < patch.end else { continue }
                layers.append(.init(material: 0, vertices: (index * 6)..<(index * 6 + 6), parameter: Float(parameters.count)))
                parameters.append(SIMD4(Float(age), patch.span, patch.kind, 0))
            }
            guard !layers.isEmpty else { return nil }
            return .init(mesh: wave.mesh, layers: layers, uniforms: parameters)
        }
        guard !targets.isEmpty, let images = renderer.images(targets) else { return [] }
        return zip(images, targets).map { Frame(image: $0, bounds: $1.mesh.bounds) }
    }

    private static func patches(_ wave: Wave, projection: BattlefieldProjection, cellSize: CGFloat, style: Style) -> [Patch] {
        guard cellSize > 0 else { return [] }
        let points = wave.links.reduce(into: [Int: CGPoint]()) { points, link in
            points[link.target] = projection.point(x: link.position.x, y: link.position.y)
        }
        var chains: [Patch] = []
        var impacts: [Patch] = []
        for link in wave.links {
            guard let center = points[link.target] else { continue }
            let arrival = Double(link.depth) * style.hop
            if let parent = link.parent, let from = points[parent] {
                // Metal views are y-down. The material's local coordinates and curvature are y-up on both clients.
                let dx = (center.x - from.x) / cellSize
                let dy = (from.y - center.y) / cellSize
                let span = hypot(dx, dy)
                if span >= style.minimumSpan {
                    let cos = dx / span
                    let sin = dy / span
                    let vertices = quad(left: -style.chainMargin, bottom: style.chainBottom,
                                        right: span + style.chainMargin, top: style.chainTop) { x, y in
                        CGPoint(x: from.x + (x * cos - y * sin) * cellSize,
                                y: from.y - (x * sin + y * cos) * cellSize)
                    }
                    chains.append(Patch(vertices: vertices, kind: 0, span: Float(span), arrival: arrival,
                                        begin: -style.travel, end: style.chainHold + style.chainFade))
                }
            }
            let vertices = quad(left: -style.shackleWidth, bottom: -style.shackleHeight,
                                right: style.shackleWidth, top: style.shackleHeight) { x, y in
                CGPoint(x: center.x + x * cellSize, y: center.y - y * cellSize)
            }
            impacts.append(Patch(vertices: vertices, kind: link.applied ? 1 : 2, span: 0, arrival: arrival,
                                 begin: 0, end: link.applied ? style.afterglow : style.hop))
        }
        return chains + impacts
    }

    private static func quad(left: CGFloat, bottom: CGFloat, right: CGFloat, top: CGFloat,
                             project: (CGFloat, CGFloat) -> CGPoint) -> [BattlefieldAuraRenderer.Vertex] {
        func vertex(_ x: CGFloat, _ y: CGFloat) -> BattlefieldAuraRenderer.Vertex {
            let point = project(x, y)
            return .init(position: SIMD2(Float(point.x), Float(point.y)), uv: SIMD2(Float(x), Float(y)))
        }
        let a = vertex(left, bottom), b = vertex(right, bottom)
        let c = vertex(right, top), d = vertex(left, top)
        return [a, b, c, a, c, d]
    }
}
