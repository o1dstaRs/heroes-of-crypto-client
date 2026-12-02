import CoreGraphics
import Foundation
import MetalKit

@MainActor
enum BattleIceMaterial {
    nonisolated static let duration = BattleDamageSpellRules.bundled?.iceShatter ?? 1.02
    nonisolated static let fractureDuration = BattleDamageSpellRules.bundled?.iceFracture ?? 0.13

    private static let material = BattlefieldAuraRenderer(["iceFragment"], resource: "ice-statue", vertexName: "iceVertex")
    private static let loader = BattlefieldAuraRenderer.gpu.map { MTKTextureLoader(device: $0.device) }

    static func prewarm() { _ = material }

    static func image(_ source: CGImage, trim: CGRect?, fractured: Bool, facing: CGFloat = 1) -> CGImage? {
        guard let material, let loader,
              let texture = try? loader.newTexture(cgImage: source, options: [.SRGB: false]) else { return nil }
        let width = Float(texture.width)
        let height = Float(texture.height)
        let corners: [BattlefieldAuraRenderer.Vertex] = [
            .init(position: SIMD2(0, 0), uv: SIMD2(0, 0)), .init(position: SIMD2(width, 0), uv: SIMD2(1, 0)),
            .init(position: SIMD2(width, height), uv: SIMD2(1, 1)), .init(position: SIMD2(0, height), uv: SIMD2(0, 1)),
        ]
        let vertices = [corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]
        guard let mesh = material.mesh(vertices, scale: 1) else { return nil }
        let crop = trim ?? CGRect(x: 0, y: 0, width: 1, height: 1)
        let uv = SIMD4(Float(crop.minX), Float(crop.minY), Float(crop.width), Float(crop.height))
        // The board mirrors the sprite after shading. Keep the reflected light in screen space.
        let light = SIMD4<Float>(facing < 0 ? -1 : 1, 0, 0, 0)
        let layer = BattlefieldAuraRenderer.Layer(material: 0, vertices: 0..<vertices.count, parameter: fractured ? 1 : 0)
        return material.images([.init(mesh: mesh, layers: [layer])], uniforms: [uv, light], texture: texture)?.first
    }
}
