import CoreImage
import SwiftUI

/// Samples the composed battlefield colour before we paint damage numbers or controls over it.
@MainActor
enum BattlefieldOptics {
    struct Field {
        enum Medium { case heat, water }

        let medium: Medium
        let center: CGPoint
        let radii: CGSize
        let strength: CGFloat
        let time: TimeInterval
        var burst: TimeInterval = -1
        var bodyID: Int? = nil
        var mirrored = false
        var bodyMask: BodyMask? = nil
        var frontFilm: BodyMask? = nil

        var bounds: CGRect {
            let limit: CGFloat = medium == .water ? 1.08 : 1.06
            return CGRect(x: center.x - radii.width * limit, y: center.y - radii.height * limit,
                          width: radii.width * limit * 2, height: radii.height * limit * 2)
        }
    }

    struct BodyMask {
        let image: CGImage
        let bounds: CGRect
        let mirrored: Bool

        func texture(viewport: CGSize, scale: CGFloat) -> CIImage {
            let pixels = BattlefieldOptics.pixelBounds(bounds, viewport: viewport, scale: scale)
            return CIImage(cgImage: image).transformed(by: CGAffineTransform(
                a: (mirrored ? -1 : 1) * pixels.width / CGFloat(image.width), b: 0, c: 0,
                d: pixels.height / CGFloat(image.height), tx: mirrored ? pixels.maxX : pixels.minX, ty: pixels.minY
            ))
        }
    }

    private static let inputsPerPass = 8
    private static let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!
    private static let context = CIContext(options: [.cacheIntermediates: false,
                                                     .workingColorSpace: colorSpace,
                                                     .outputColorSpace: colorSpace])

    static func heatSources(_ values: [Float]) -> [Field] {
        stride(from: 0, to: values.count, by: 6).compactMap { offset in
            guard offset + 5 < values.count, values[offset..<(offset + 6)].allSatisfy(\.isFinite),
                  values[offset + 2] > 0, values[offset + 3] > 0, values[offset + 4] > 0 else { return nil }
            return Field(medium: .heat, center: CGPoint(x: CGFloat(values[offset]), y: CGFloat(values[offset + 1])),
                         radii: CGSize(width: CGFloat(values[offset + 2]), height: CGFloat(values[offset + 3])),
                         strength: CGFloat(values[offset + 4]), time: Double(values[offset + 5]))
        }
    }

    @ViewBuilder
    static func compose<Scene: View>(_ scene: Scene, size: CGSize, scale: CGFloat, fields: [Field],
                                     capture: Capture,
                                     waterFields: (() -> [Field])? = nil) -> some View {
        if size.width > 0, size.height > 0, !fields.isEmpty || waterFields != nil {
            if let snapshot = capture.frame(scene, size: size, scale: scale, fields: fields, waterFields: waterFields) {
                ZStack(alignment: .topLeading) {
                    Image(decorative: snapshot.image, scale: snapshot.scale)
                        .resizable()
                        .interpolation(.high)
                        .frame(width: size.width, height: size.height)
                    if let patch = snapshot.patch {
                        Image(decorative: patch.image, scale: snapshot.scale)
                            .position(x: patch.bounds.midX, y: patch.bounds.midY)
                    }
                }
            } else {
                scene
            }
        } else {
            let _ = capture.clear()
            scene
        }
    }

    @MainActor
    final class Capture {
        struct Frame {
            let image: CGImage
            let scale: CGFloat
            let patch: (image: CGImage, bounds: CGRect)?
        }

        private static let pixelBudget: CGFloat = 2_000_000
        private var renderer: ImageRenderer<AnyView>?

        func clear() { renderer = nil }

        static func rasterScale(size: CGSize, displayScale: CGFloat) -> CGFloat {
            let nativeScale = min(max(displayScale, 1), 2)
            return min(nativeScale, sqrt(pixelBudget / (size.width * size.height)))
        }

        func frame<Scene: View>(_ scene: Scene, size: CGSize, scale: CGFloat, fields: [Field],
                               waterFields: (() -> [Field])? = nil) -> Frame? {
            let content = AnyView(scene.frame(width: size.width, height: size.height))
            let renderer: ImageRenderer<AnyView>
            if let cached = self.renderer {
                renderer = cached
                renderer.content = content
            } else {
                renderer = ImageRenderer(content: content)
                self.renderer = renderer
            }
            // Preserve Retina detail in ordinary windows and limit the work in full-screen refraction.
            let rasterScale = Self.rasterScale(size: size, displayScale: scale)
            renderer.scale = rasterScale
            guard let image = renderer.cgImage else { return nil }
            let patch = refract(image, viewport: size, scale: rasterScale, fields: (waterFields?() ?? []) + fields)
            return Frame(image: image, scale: rasterScale, patch: patch)
        }
    }

    static func refract(_ image: CGImage, viewport: CGSize, scale: CGFloat, fields: [Field],
                        bodyMasks: [Int: BodyMask] = [:]) -> (image: CGImage, bounds: CGRect)? {
        let visible = CGRect(origin: .zero, size: viewport)
        let sources = fields.filter { $0.bounds.intersects(visible) }
        guard let first = sources.first else { return nil }
        let base = CIImage(cgImage: image)
        let bounds = sources.dropFirst().reduce(first.bounds) { $0.union($1.bounds) }.intersection(visible)
        let rectangle = pixelBounds(bounds, viewport: viewport, scale: scale).integral.intersection(base.extent)
        guard !rectangle.isEmpty else { return nil }

        var scene = base.clampedToExtent()
        for field in sources where field.medium == .water {
            let body = (field.bodyMask ?? field.bodyID.flatMap { bodyMasks[$0] })?.texture(viewport: viewport, scale: scale)
            let bounds = body?.extent ?? .zero
            let film = field.frontFilm?.texture(viewport: viewport, scale: scale)
            let filmBounds = film?.extent ?? .zero
            let transparent = CIImage(color: CIColor(red: 0, green: 0, blue: 0, alpha: 0))
                .cropped(to: base.extent)
            let arguments: [Any] = [
                scene, body ?? transparent, film ?? transparent, region(field, viewport: viewport, scale: scale),
                CIVector(x: bounds.minX, y: bounds.minY, z: bounds.maxX, w: bounds.maxY),
                CIVector(x: filmBounds.minX, y: filmBounds.minY, z: filmBounds.maxX, w: filmBounds.maxY),
                CIVector(x: field.strength, y: field.time, z: field.burst, w: scale),
                CIVector(x: field.mirrored ? -1 : 1, y: field.strength),
            ]
            let padding = ceil(4 * scale) + 1
            guard let next = waterKernel?.apply(extent: base.extent, roiCallback: { _, area in
                area.insetBy(dx: -padding, dy: -padding)
            }, arguments: arguments) else { return nil }
            scene = next.clampedToExtent()
        }

        let heat = sources.filter { $0.medium == .heat }
        for start in stride(from: 0, to: heat.count, by: inputsPerPass) {
            let batch = heat[start..<min(start + inputsPerPass, heat.count)]
            var arguments: [Any] = []
            for source in batch {
                arguments.append(region(source, viewport: viewport, scale: scale))
                arguments.append(CIVector(x: source.strength, y: source.time))
            }
            for _ in batch.count..<inputsPerPass {
                arguments.append(CIVector(x: 0, y: 0, z: 0, w: 0))
                arguments.append(CIVector(x: 0, y: 0))
            }
            let padding = ceil(batch.reduce(1) { offset, field in
                offset + field.strength * min(field.radii.width, field.radii.height) * 0.017
            } * scale)
            guard let next = heatKernel?.apply(extent: base.extent, roiCallback: { _, area in
                area.insetBy(dx: -padding, dy: -padding)
            }, image: scene, arguments: arguments) else { return nil }
            scene = next.clampedToExtent()
        }
        guard let patch = context.createCGImage(scene, from: rectangle) else { return nil }
        let screenBounds = CGRect(x: rectangle.minX / scale, y: viewport.height - rectangle.maxY / scale,
                                  width: rectangle.width / scale, height: rectangle.height / scale)
        return (patch, screenBounds)
    }

    private nonisolated static func pixelBounds(_ bounds: CGRect, viewport: CGSize, scale: CGFloat) -> CGRect {
        CGRect(x: bounds.minX * scale, y: (viewport.height - bounds.maxY) * scale,
               width: bounds.width * scale, height: bounds.height * scale)
    }

    private static func region(_ field: Field, viewport: CGSize, scale: CGFloat) -> CIVector {
        CIVector(x: field.center.x * scale, y: (viewport.height - field.center.y) * scale,
                 z: field.radii.width * scale, w: field.radii.height * scale)
    }

    private static let heatKernel: CIWarpKernel? = {
        let arguments = (0..<inputsPerPass).map { "vec4 region\($0), vec2 energy\($0)" }.joined(separator: ", ")
        let calls = (0..<inputsPerPass).map { "warp += displacement(p, region\($0), energy\($0));" }.joined(separator: "\n")
        return CIWarpKernel(source: """
            float heatNoise(vec2 p) {
                return sin(p.x*1.17+sin(p.y*1.63))*.55+sin(p.y*2.31-p.x*.72)*.3+sin(p.x*4.11+p.y*3.19)*.15;
            }
            vec2 displacement(vec2 p, vec4 region, vec2 energy) {
                if(energy.x<=0. || region.z<=0. || region.w<=0.) return vec2(0.);
                vec2 q = (p-region.xy)/region.zw;
                float radius = length(q);
                if(radius>=1.) return vec2(0.);
                vec2 flow = q*vec2(13.,19.)-vec2(energy.y*.7,energy.y*9.);
                float mask = 1.-smoothstep(.2,1.,radius);
                return vec2(heatNoise(flow),heatNoise(flow*2.07+energy.y*3.)*.38)*
                       mask*energy.x*min(region.z,region.w)*.016;
            }
            kernel vec2 heat(\(arguments)) {
                vec2 p = destCoord();
                vec2 warp = vec2(0.);
                \(calls)
                return p+warp;
            }
            """)
    }()

    private static let waterKernel: CIKernel? = {
        guard let url = Bundle.main.url(forResource: "water-shield-optics", withExtension: "cikernel"),
              let source = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        return CIKernel(source: source)
    }()
}
