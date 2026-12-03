import CoreGraphics
import Foundation

struct BattleCastling {
    private enum Phase: String, Decodable {
        case takeoff, approach, grip, lift, carry, drop, release, land
        case returnFlight = "return"
    }

    private struct Tuning: Decodable {
        struct Harpy: Decodable {
            struct Hold: Decodable {
                let phase: Phase
                let seconds: TimeInterval
                let secondsPerCell: TimeInterval
            }

            let speed: Double
            let phases: [Hold]
            let passengerLiftCells: CGFloat
            let flightLiftCells: CGFloat
            let carryCadenceCells: CGFloat
            let carryCadenceSpeed: CGFloat
        }

        let swapSeconds: TimeInterval
        let swapBow: CGFloat
        let harpy: Harpy
    }

    struct Flight {
        let pose: CreaturePose
        /// The reference shoulder height and the extra flight lift are scaled independently.
        let shoulderFactor: CGFloat
        let flightLiftCells: CGFloat
        let passengerLiftCells: CGFloat
        let gripBlend: CGFloat?
        let facing: CGFloat

        func casterOffset(from ground: CGPoint, toward grip: CGPoint, shoulder: CGFloat, cell: CGFloat) -> CGSize {
            let lift = shoulder * shoulderFactor + cell * flightLiftCells
            let blend = gripBlend ?? 0
            return CGSize(width: (grip.x - ground.x) * blend,
                          height: -lift + (grip.y - ground.y + lift) * blend)
        }
    }

    struct Sample {
        let caster: CGPoint
        let passenger: CGPoint
        let flight: Flight?
    }

    private static let tuning: Tuning? = {
        guard let url = Bundle.main.url(forResource: "castling-animation", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Tuning.self, from: data)
    }()

    let caster: Int
    let passenger: Int
    let origin: CGPoint
    let pickup: CGPoint
    let start: TimeInterval
    let end: TimeInterval
    let isHarpy: Bool
    let approachFacing: CGFloat
    private let carryFacing: CGFloat
    private let distance: CGFloat
    private let phases: [(phase: Phase, duration: TimeInterval)]
    private let rules: Tuning

    init?(caster: Stack, passenger: Int, origin: CGPoint, pickup: CGPoint, start: TimeInterval, facing: CGFloat) {
        guard let rules = Self.tuning, origin != pickup else { return nil }
        self.rules = rules
        self.caster = caster.id
        self.passenger = passenger
        self.origin = origin
        self.pickup = pickup
        self.start = start
        isHarpy = caster.name == "Harpy"
        let dx = pickup.x - origin.x
        let distance = hypot(dx, pickup.y - origin.y)
        self.distance = distance
        approachFacing = dx == 0 ? facing : dx > 0 ? 1 : -1
        carryFacing = dx == 0 ? facing : -approachFacing
        let holds = isHarpy ? rules.harpy.phases : []
        phases = holds.map { ($0.phase, ($0.seconds + Double(distance) * $0.secondsPerCell) / rules.harpy.speed) }
        end = start + (isHarpy ? phases.reduce(0) { $0 + $1.duration } : rules.swapSeconds)
    }

    func involves(_ id: Int) -> Bool { id == caster || id == passenger }

    func sample(at elapsed: TimeInterval) -> Sample {
        let age = max(0, elapsed - start)
        guard isHarpy, let last = phases.last else {
            let progress = min(1, age / rules.swapSeconds)
            let t = progress < 0.5 ? 2 * progress * progress : 1 - pow(2 - 2 * progress, 2) / 2
            return Sample(caster: arc(from: origin, to: pickup, side: 1, t: t),
                          passenger: arc(from: pickup, to: origin, side: -1, t: t), flight: nil)
        }

        var remaining = age
        var current = last
        for hold in phases.dropLast() {
            if remaining < hold.duration {
                current = hold
                break
            }
            remaining -= hold.duration
        }
        let progress = min(1, remaining / current.duration)
        let t = progress * progress * (3 - 2 * progress)
        let phase = current.phase
        let air = rules.harpy.flightLiftCells
        var caster = origin
        var passenger = pickup
        var shoulder: CGFloat = 1
        var lift: CGFloat = 0
        var carried: CGFloat = 0
        var facing = approachFacing
        var grip: CGFloat?
        var frame: Int?
        var walkTime = age
        var walkDistance: CGFloat = 0

        switch phase {
        case .takeoff:
            shoulder = t
            lift = air * t
        case .approach:
            caster = Self.mix(origin, pickup, t)
            walkDistance = distance * t
            lift = air
        case .grip:
            caster = pickup
            grip = progress
            frame = 1
            lift = air * (1 - t)
        case .lift:
            caster = pickup
            grip = 1
            frame = 2
            carried = t
        case .carry:
            // The web leaves pickup at constant speed and cycles the two loaded wing cels by distance.
            passenger = Self.mix(pickup, origin, progress)
            caster = passenger
            grip = 1
            carried = 1
            facing = carryFacing
            let beats = distance * progress * rules.harpy.carryCadenceSpeed / rules.harpy.carryCadenceCells
            frame = 2 + Int(beats.truncatingRemainder(dividingBy: 1) * 2)
        case .drop, .release:
            caster = origin
            passenger = origin
            grip = 1
            facing = carryFacing
            carried = phase == .drop ? 1 - t : 0
            frame = phase == .drop ? 2 : 1
        case .returnFlight:
            passenger = origin
            caster = Self.mix(origin, pickup, t)
            walkDistance = distance * t
            walkTime = remaining
            lift = sin(progress * .pi) * air
        case .land:
            passenger = origin
            caster = pickup
            shoulder = 1 - t
            walkTime = remaining
        }

        let pose = if let frame {
            CreaturePose(action: .cast, time: 0, frameIndex: frame)
        } else {
            CreaturePose(action: .walk, time: walkTime, walkDistance: walkDistance, walkLength: distance, landing: phase == .land)
        }
        return Sample(caster: caster, passenger: passenger,
                      flight: Flight(pose: pose, shoulderFactor: shoulder, flightLiftCells: lift,
                                     passengerLiftCells: carried * rules.harpy.passengerLiftCells, gripBlend: grip, facing: facing))
    }

    private static func mix(_ from: CGPoint, _ to: CGPoint, _ t: CGFloat) -> CGPoint {
        CGPoint(x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t)
    }

    private func arc(from: CGPoint, to: CGPoint, side: CGFloat, t: CGFloat) -> CGPoint {
        let middle = Self.mix(from, to, 0.5)
        let control = CGPoint(x: middle.x - (to.y - from.y) * rules.swapBow * side,
                              y: middle.y + (to.x - from.x) * rules.swapBow * side)
        return Self.mix(Self.mix(from, control, t), Self.mix(control, to, t), t)
    }

    /// The browser measures a grip inside the central opaque silhouette of each carried cel.
    static func grip(in image: CGImage) -> CGPoint? {
        let size = 128
        guard let bitmap = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                                     bytesPerRow: size * 4, space: CGColorSpaceCreateDeviceRGB(),
                                     bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue),
              let data = bitmap.data?.assumingMemoryBound(to: UInt8.self) else { return nil }
        bitmap.interpolationQuality = .low
        bitmap.draw(image, in: CGRect(x: 0, y: 0, width: size, height: size))
        func solid(_ x: Int, _ y: Int) -> Bool { data[(y * size + x) * 4 + 3] >= 128 }

        var left = size, right = -1, top = size, bottom = -1
        for y in 0..<size {
            for x in 0..<size where solid(x, y) {
                left = min(left, x)
                right = max(right, x)
                top = min(top, y)
                bottom = max(bottom, y)
            }
        }
        guard right >= left, bottom - top >= 2 else { return nil }
        let width = CGFloat(right - left + 1), height = CGFloat(bottom - top + 1)
        let center = CGFloat(left + right) / 2
        let first = Int(ceil(center - width * 0.12)), last = Int(floor(center + width * 0.12))
        guard first <= last else { return nil }
        let columns = (first...last).compactMap { x in
            (top...(bottom - 2)).first { solid(x, $0) && solid(x, $0 + 1) && solid(x, $0 + 2) }.map { (x: x, y: $0) }
        }.sorted { $0.y < $1.y }
        guard !columns.isEmpty else { return nil }
        let surface = columns[columns.count / 2]
        let inset = height * (width / height > 0.9 ? 0.04 : 0.18)
        let wanted = min(bottom, Int((CGFloat(surface.y) + inset).rounded()))
        for y in wanted...bottom {
            if let column = columns.filter({ solid($0.x, y) }).min(by: { abs(CGFloat($0.x) - center) < abs(CGFloat($1.x) - center) }) {
                return CGPoint(x: (CGFloat(column.x) + 0.5) / CGFloat(size), y: (CGFloat(y) + 0.5) / CGFloat(size))
            }
        }
        return CGPoint(x: CGFloat(surface.x) / CGFloat(size), y: CGFloat(surface.y) / CGFloat(size))
    }
}
