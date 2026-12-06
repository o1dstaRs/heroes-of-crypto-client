import Foundation

/// The browser's Tsar Cannon engine burst: muzzle gas as a shot leaves the bore, sparks as a hit lands and the cannon
/// stands. It follows the cannon's body for its own lifetime, past the clip, and the cannon's death clears it.
struct BattleCannonGas {
    /// `native-mesh-programs.ts` registers the browser's gas shader as mesh program 5.
    static let program = 5
    /// The burst's rectangle as two triangles: x, y, u, v over its unit square.
    static let quad: [Float] = [0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1, 0, 1, 0, 1]

    let stack: Int
    let action: CreatureAction
    let direction: String?
    let start: TimeInterval
    let end: TimeInterval
    /// The browser seeds a body's bursts by their serial, from 1.
    let seed: Float

    /// The shader's uniforms after its tint: the burst's age in seconds, its seed and its kind.
    func uniforms(at elapsed: TimeInterval, kind: Float) -> [Float] { [Float(max(0, elapsed - start)), seed, kind] }
}
