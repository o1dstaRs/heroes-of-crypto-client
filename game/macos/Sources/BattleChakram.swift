import CoreGraphics
import Foundation

struct BattleChakram {
    struct Point {
        let logical: CGPoint
        var boardOffset = CGSize.zero
        var spriteOffset = CGSize.zero
        var hand = false
        var victim: Int? = nil
        var neck = false

        func position(in field: BattlefieldProjection?, spriteCellSize: CGFloat? = nil) -> CGPoint {
            let floor = field?.point(x: logical.x, y: logical.y) ?? CGPoint(x: logical.x, y: -logical.y)
            let spriteScale = spriteCellSize ?? field?.spriteCellSize ?? 1
            return CGPoint(x: floor.x + boardOffset.width * (field?.screenCellWidth ?? 1) + spriteOffset.width * spriteScale,
                           y: floor.y + boardOffset.height * (field?.screenCellHeight ?? 1) + spriteOffset.height * spriteScale)
        }

        static func attached(at logical: CGPoint, body: CreatureBoardPresentation, painted: CGPoint,
                             in field: BattlefieldProjection) -> Self {
            let floor = field.point(x: logical.x, y: logical.y)
            return Self(logical: logical,
                        boardOffset: CGSize(width: (body.ground.x - floor.x) / field.screenCellWidth,
                                            height: (body.ground.y - floor.y) / field.screenCellHeight),
                        spriteOffset: CGSize(width: (painted.x - body.ground.x) / field.spriteCellSize,
                                             height: (painted.y - body.ground.y) / field.spriteCellSize))
        }

        func interpolatingOffsets(to other: Self, fraction: CGFloat) -> Self {
            func blend(_ start: CGSize, _ end: CGSize) -> CGSize {
                CGSize(width: start.width + (end.width - start.width) * fraction,
                       height: start.height + (end.height - start.height) * fraction)
            }
            var point = self
            point.boardOffset = blend(boardOffset, other.boardOffset)
            point.spriteOffset = blend(spriteOffset, other.spriteOffset)
            return point
        }
    }

    struct Leg {
        let from: Point
        let to: Point
        let start: TimeInterval
        let end: TimeInterval
        let flightStart: TimeInterval
    }

    struct Impact {
        let point: Point
        let incoming: Point
        let time: TimeInterval
        let contact: Moment.ChakramFlight.Contact
        let ricochets: Bool
    }

    struct Wound {
        let stack: Stack
        let position: CGPoint
        let facing: CGFloat
        let origin: CGPoint
        let start: TimeInterval

        var ends: TimeInterval { start + (BattleDamageSpellRules.bundled?.chakramWoundLife ?? 0.85) * 4 }
    }

    let release: TimeInterval
    let legs: [Leg]
    let bridges: [Range<Int>]
    let impacts: [Impact]
    let catchTime: TimeInterval
    let releaseDiameter: CGFloat?

    init(origin: Point, destination: Point, returningTo hand: Point, release: TimeInterval,
         contacts: [Moment.ChakramFlight.Contact], recipients: [Int: Point], stacks: [Int: Stack],
         releaseDiameter: CGFloat?, cellsPerSecond: CGFloat) {
        let world = BattlefieldProjection.worldUnits
        var previous = origin
        var time = release
        var flightStart = release
        var legs: [Leg] = []
        var bridges: [Range<Int>] = []
        var impacts: [Impact] = []
        var previousVictim: Int?
        func fly(to point: Point) {
            let start = previous.position(in: world, spriteCellSize: 1)
            let end = point.position(in: world, spriteCellSize: 1)
            let arrival = time + hypot(end.x - start.x, end.y - start.y) / cellsPerSecond
            legs.append(Leg(from: previous, to: point, start: time, end: arrival, flightStart: flightStart))
            previous = point
            time = arrival
        }
        if contacts.isEmpty { fly(to: destination) }
        for (index, contact) in contacts.enumerated() {
            let bridgeStart = legs.count
            flightStart = time
            let sourceCell = contact.route.first
            let startsOnSource = previousVictim.flatMap { stacks[$0] }.map { source in
                sourceCell.map(source.cells.contains) ?? false
            } ?? false
            let route = startsOnSource ? contact.route.dropFirst() : contact.route[...]
            let arrival = contact.route.last.map { Point(logical: BattlefieldProjection.logicalCenter([$0])) }
            let at: Point
            if contact.kind == .shield, let arrival {
                at = arrival
            } else if index == 0 {
                at = destination
            } else {
                at = recipients[contact.target] ?? arrival ?? previous
            }
            if let world, index > 0, previous.neck || at.neck, !route.isEmpty {
                let groundStart = startsOnSource ? BattlefieldProjection.logicalCenter([contact.route[0]]) : previous.logical
                let groundRoute = [groundStart] + route.map { BattlefieldProjection.logicalCenter([$0]) }
                let ground = groundRoute.map { world.point(x: $0.x, y: $0.y) }
                let boardPath = Self.alignBridge(ground, from: previous.position(in: world, spriteCellSize: 0),
                                                 to: at.position(in: world, spriteCellSize: 0))
                let paintedPath = Self.alignBridge(ground, from: previous.position(in: world, spriteCellSize: 1),
                                                   to: at.position(in: world, spriteCellSize: 1))
                for index in 1..<(ground.count - 1) {
                    let board = boardPath[index], painted = paintedPath[index], floor = ground[index]
                    fly(to: Point(logical: groundRoute[index], boardOffset: CGSize(width: board.x - floor.x, height: board.y - floor.y),
                                  spriteOffset: CGSize(width: painted.x - board.x, height: painted.y - board.y)))
                }
            } else {
                for cell in route.dropLast() {
                    fly(to: Point(logical: BattlefieldProjection.logicalCenter([cell])))
                }
            }
            let incoming = previous
            var impactPoint = at
            impactPoint.victim = contact.kind == .hit && contact.delta < 0 ? contact.target : nil
            fly(to: impactPoint)
            if index > 0 && legs.count - bridgeStart > 1 { bridges.append(bridgeStart..<legs.count) }
            let nextIsVictim = index + 1 < contacts.count && contacts[index + 1].kind != .shield
            impacts.append(Impact(point: previous, incoming: incoming, time: time, contact: contact,
                                  ricochets: contact.kind == .hit && contact.delta < 0 && nextIsVictim))
            previousVictim = contact.target
        }
        flightStart = time
        fly(to: hand)
        self.release = release
        self.legs = legs
        self.bridges = bridges
        self.impacts = impacts
        self.catchTime = time
        self.releaseDiameter = releaseDiameter
    }

    var firstImpact: TimeInterval { impacts.first?.time ?? legs.first?.end ?? release }

    func legIndex(at elapsed: TimeInterval) -> Int? { legs.firstIndex { ($0.start..<$0.end).contains(elapsed) } }

    @MainActor
    static func torso(_ stack: Stack, at logical: CGPoint, towardNeck: Bool = false, facing heading: CGFloat? = nil) -> Point {
        guard let field = BattlefieldProjection.worldUnits else {
            return Point(logical: logical, spriteOffset: CGSize(width: 0, height: -0.48))
        }
        let facing = heading ?? (stack.team == .player ? 1 : -1)
        let body = CreatureAnimation.boardPresentation(stack, position: logical, projection: field, facing: facing)
        if towardNeck, let cut = BattleZenaDeath.rules?.cuts[stack.name],
           let aspect = BattleZenaDeath.artworkAspect(for: stack.name) {
            let size = body.canvasSize(aspect: aspect, heightScale: 1, widthRatio: 1)
            let foot = CreatureAnimation.canonicalDeathFoot(for: stack.name)
            let painted = CGPoint(x: body.ground.x + (cut.x - 0.5) * size.width * facing,
                                  y: body.ground.y + (cut.y - foot) * size.height)
            var point = Point.attached(at: logical, body: body, painted: painted, in: field)
            point.neck = true
            return point
        }
        let y = body.ground.y + body.height * CreatureAnimation.projectileImpactHeight(for: stack.name)
        return .attached(at: logical, body: body, painted: CGPoint(x: body.ground.x, y: y), in: field)
    }

    @MainActor
    static func paintedHand(_ stack: Stack, at logical: CGPoint, toward target: Point, direction: String?, facing: CGFloat)
        -> (release: Point, catchPoint: Point, diameter: CGFloat?) {
        var hand = torso(stack, at: logical)
        hand.hand = true
        guard let field = BattlefieldProjection.worldUnits,
              let pin = CreatureAnimation.projectileRelease(for: stack, at: logical, direction: direction,
                                                           facing: facing, projection: field) else { return (hand, hand, nil) }
        let body = CreatureAnimation.boardPresentation(stack, position: logical, projection: field, facing: facing)
        var catchPoint = Point.attached(at: logical, body: body, painted: pin.point, in: field)
        catchPoint.hand = true
        // Web slides a point-blank release toward the torso so the disc never starts beyond its target.
        hand.boardOffset.width = 0
        hand.spriteOffset.width = 0
        let bodyCenter = hand.position(in: field, spriteCellSize: 1)
        let handOffset = catchPoint.position(in: field, spriteCellSize: 1).x - bodyCenter.x
        let targetX = target.position(in: field, spriteCellSize: 1).x
        let reach = abs(handOffset)
        let ahead = (targetX - bodyCenter.x) * (handOffset < 0 ? -1 : 1)
        let fraction = reach < 0.001 ? 1 : min(1, max(0, (ahead + 0.1) / reach))
        return (hand.interpolatingOffsets(to: catchPoint, fraction: fraction), catchPoint,
                pin.length.map { $0 / field.spriteCellSize })
    }

    // Match the web's contact path by spreading the two body offsets along the recorded ground route.
    static func alignBridge(_ ground: [CGPoint], from: CGPoint, to: CGPoint) -> [CGPoint] {
        guard let first = ground.first, let last = ground.last, ground.count > 1 else { return [from, to] }
        let start = CGPoint(x: from.x - first.x, y: from.y - first.y)
        let end = CGPoint(x: to.x - last.x, y: to.y - last.y)
        var distances: [CGFloat] = [0]
        var length: CGFloat = 0
        for (previous, current) in zip(ground, ground.dropFirst()) {
            length += hypot(current.x - previous.x, current.y - previous.y)
            distances.append(length)
        }
        return ground.enumerated().map { index, point in
            let progress = length > 0 ? distances[index] / length : CGFloat(index) / CGFloat(ground.count - 1)
            return CGPoint(x: point.x + start.x * (1 - progress) + end.x * progress,
                           y: point.y + start.y * (1 - progress) + end.y * progress)
        }
    }
}
