import CoreGraphics
import Foundation
import SwiftUI

private struct WebCreaturePlacement: Decodable {
    struct Point: Decodable {
        let x: CGFloat
        let y: CGFloat
        var cgPoint: CGPoint { CGPoint(x: x, y: y) }
    }

    struct Cast: Decodable {
        let alpha: CGFloat
        let corners: [Point]
    }

    struct Contact: Decodable {
        let x: CGFloat
        let y: CGFloat
        let width: CGFloat
        let height: CGFloat
        let alpha: CGFloat
    }

    struct Flag: Decodable {
        struct Pointer: Decodable {
            let position, scale, opacity: CGFloat
            let outline: [[CGFloat]]
        }
        let x, y, width, height, fontSize, textX: CGFloat
        let outline: [[CGFloat]]
        let pointer: Pointer?

        func geometryError(_ mac: BattleStackFlagLayout, labelLength: Int) -> CGFloat {
            return max(abs(x - mac.center.x), abs(y - mac.center.y), abs(width - mac.width), abs(height - mac.height),
                       abs(fontSize - mac.fontSize(labelLength: labelLength)), abs(textX - mac.textX))
        }

        func motionError(_ mac: BattleStackFlagLayout, phase: CGFloat, time: TimeInterval,
                         clothTime: TimeInterval, active: Bool, cyclops: Bool) -> CGFloat {
            let cloth = mac.outline(phase: phase, time: clothTime, active: active, cyclops: cyclops, animated: true)
            guard (pointer != nil) == active else { return .infinity }
            let clothError = outlineError(actual: cloth, expected: outline)
            guard let pointer else { return clothError }
            let arrow = mac.pointer(at: time, animated: true)
            return max(clothError, abs(arrow.y - pointer.position), abs(arrow.scale - pointer.scale),
                       abs(arrow.opacity - pointer.opacity), outlineError(actual: arrow.points, expected: pointer.outline))
        }

        private func outlineError(actual: [CGPoint], expected: [[CGFloat]]) -> CGFloat {
            guard actual.count == expected.count else { return .infinity }
            return zip(actual, expected).reduce(CGFloat(0)) { error, pair in
                guard pair.1.count == 2 else { return .infinity }
                return max(error, abs(pair.0.x - pair.1[0]), abs(pair.0.y - pair.1[1]))
            }
        }
    }

    struct FlagAnimation: Decodable {
        struct Sample: Decodable {
            let now: Double
            let active: Bool
            let amount: Int
            let flag: Flag
        }
        let id: String
        let samples: [Sample]
    }

    struct Sample: Decodable {
        struct Camera: Decodable {
            let width: CGFloat
            let height: CGFloat
            let legacySize: CGFloat
        }
        struct Body: Decodable {
            let x: CGFloat
            let y: CGFloat
            let width: CGFloat
            let height: CGFloat
            let anchorX: CGFloat
            let foot: CGFloat
        }
        let column: CGFloat
        let row: CGFloat
        let facing: CGFloat
        let camera: Camera
        let body: Body
        let casts: [Cast]
        let contact: Contact?
        let flag: Flag
    }

    struct Standing: Decodable {
        let width: Int32
        let height: Int32
        let flies: Bool
    }

    struct Walk: Decodable {
        struct Frame: Decodable { let xCells, yCells, anchorX, foot: CGFloat }
        struct Sample: Decodable { let index: Int; let timeMs, distance: Double }
        struct Landing: Decodable { let index: Int; let holdMs: Double }
        let framing: [Frame?]
        let travel: [Sample]
        let landing: [Landing]
    }

    struct Reaction: Decodable {
        struct Frame: Decodable {
            let xCells, yCells, anchorX, foot: CGFloat
            let pixelWidth, pixelHeight: Int
        }
        let holdsMs: [Double]
        let framing: [Frame]
    }

    let standing: Standing
    let cases: [Sample]
    let canvasInset: CanvasInset?
    let flagAnimation: FlagAnimation
    let walk: Walk?
    let death: Reaction
    let hit: Reaction

    struct CanvasInset: Decodable {
        let x: CGFloat
        let y: CGFloat
        let width: CGFloat
        let height: CGFloat

        func apply(to canvas: CGRect, facing: CGFloat) -> CGRect {
            let x = facing > 0 ? x : 1 - x - width
            return CGRect(x: canvas.minX + x * canvas.width, y: canvas.minY + y * canvas.height,
                          width: width * canvas.width, height: height * canvas.height)
        }
    }
}

@MainActor
func checkCreatureBoardPlacement(_ reference: URL, artwork: BattlefieldArtwork) throws {
    try checkCreatureShadowCompositing()
    let roster = try JSONDecoder().decode([String: WebCreaturePlacement].self, from: Data(contentsOf: reference))
    let expected = Set(CreatureAnimation.boardCreatureNames)
    guard Set(roster.keys) == expected, !expected.isEmpty else {
        throw EngineError(message: "The web placement audit must include every bundled creature, including summons.")
    }
    var failures = [String]()
    var deathCels = 0
    var hitCels = 0
    func coordinates(_ lhs: CGPoint, _ rhs: CGPoint) -> CGFloat { max(abs(lhs.x - rhs.x), abs(lhs.y - rhs.y)) }
    func bodyRect(_ origin: CGPoint, canvas: CGSize, anchorX: CGFloat, foot: CGFloat, facing: CGFloat) -> CGRect {
        CGRect(x: origin.x - canvas.width * (facing > 0 ? anchorX : 1 - anchorX),
               y: origin.y - canvas.height * foot, width: canvas.width, height: canvas.height)
    }
    for name in roster.keys.sorted() {
        guard let web = roster[name], let frame = CreatureAnimation.frame(name, pose: CreaturePose(action: .idle, time: 0)),
              let shadow = CreatureAnimation.boardShadow(name), web.cases.count == 18 else {
            failures.append(name + " is missing its standing frame, shadow or placement cases")
            continue
        }
        let footprint = Footprint(width: web.standing.width, height: web.standing.height)
        deathCels += try checkReaction(name, action: .death, reference: web.death, footprint: footprint, artwork: artwork)
        hitCels += try checkReaction(name, action: .hit, reference: web.hit, footprint: footprint, artwork: artwork)
        if let walk = web.walk { try checkWalk(name, walk: walk, footprint: footprint, artwork: artwork) }
        var bodyError: CGFloat = 0
        var castError: CGFloat = 0
        var contactError: CGFloat = 0
        var opacityError: CGFloat = 0
        var flagError: CGFloat = 0
        var motionError: CGFloat = 0
        var flag: BattleStackFlagLayout?
        let phase = BattleStackFlagLayout.phase(for: web.flagAnimation.id)
        let cyclops = name == "Cyclops"
        for sample in web.cases {
            let camera = sample.camera
            let projection = BattlefieldProjection(data: artwork, width: camera.width, height: camera.height,
                                                   legacySize: camera.legacySize)
            let board = CreatureAnimation.boardPresentation(name, footprint: footprint,
                                                            position: CGPoint(x: sample.column, y: sample.row),
                                                            projection: projection, facing: sample.facing)
            let size = board.canvasSize(for: frame)
            let canvas = bodyRect(board.ground, canvas: size, anchorX: frame.anchorX, foot: frame.foot, facing: sample.facing)
            let macBody = web.canvasInset?.apply(to: canvas, facing: sample.facing) ?? canvas
            let webBody = bodyRect(CGPoint(x: sample.body.x, y: sample.body.y),
                                   canvas: CGSize(width: sample.body.width, height: sample.body.height),
                                   anchorX: sample.body.anchorX, foot: sample.body.foot, facing: sample.facing)
            bodyError = max(bodyError, coordinates(macBody.origin, webBody.origin), abs(macBody.maxX - webBody.maxX),
                            abs(macBody.maxY - webBody.maxY))
            flag = CreatureAnimation.flagLayout(for: name, presentation: board, projection: projection, facing: sample.facing)
            guard let flag else {
                flagError = .infinity
                continue
            }
            flagError = max(flagError, sample.flag.geometryError(flag, labelLength: 1))
            motionError = max(motionError, sample.flag.motionError(flag, phase: phase, time: 0,
                                                                   clothTime: 0, active: false, cyclops: cyclops))
            guard let source = CreatureAnimation.shadowFrame(name, body: frame, board: board) else {
                castError = .infinity
                continue
            }
            let mac = shadow.layout(board: board, canvas: source.canvas, anchor: source.anchor,
                                    facing: sample.facing, footprint: footprint, projection: projection,
                                    flies: web.standing.flies, hidden: false)
            guard mac.casts.count == sample.casts.count, (mac.contact == nil) == (sample.contact == nil) else {
                castError = .infinity
                continue
            }
            for (cast, webCast) in zip(mac.casts, sample.casts) {
                let rect = cast.band ?? cast.rect
                let corners = [
                    CGPoint(x: rect.minX, y: rect.minY), CGPoint(x: rect.maxX, y: rect.minY),
                    CGPoint(x: rect.maxX, y: rect.maxY), CGPoint(x: rect.minX, y: rect.maxY),
                ].map { $0.applying(cast.transform) }
                for (mac, web) in zip(corners, webCast.corners) {
                    castError = max(castError, coordinates(mac, web.cgPoint))
                }
                opacityError = max(opacityError, abs(cast.opacity - webCast.alpha))
            }
            if let contact = mac.contact, let webContact = sample.contact {
                let origin = CGPoint(x: webContact.x - webContact.width / 2, y: webContact.y - webContact.height / 2)
                contactError = max(contactError, coordinates(contact.rect.origin, origin),
                                   abs(contact.rect.width - webContact.width), abs(contact.rect.height - webContact.height))
                opacityError = max(opacityError, abs(contact.opacity - webContact.alpha))
            }
        }
        if let flag, !web.flagAnimation.samples.isEmpty {
            var clock = BattleStackFlagLayout.Clock()
            for sample in web.flagAnimation.samples {
                let now = sample.now / 1000
                clock.sample(at: now, layout: flag, amount: sample.amount, active: sample.active, cyclops: cyclops)
                flagError = max(flagError, sample.flag.geometryError(flag, labelLength: String(sample.amount).count))
                motionError = max(motionError, sample.flag.motionError(flag, phase: phase, time: now, clothTime: clock.time,
                                                                      active: sample.active, cyclops: cyclops))
            }
        } else {
            motionError = .infinity
        }
        let detail = String(format: "body %.3f, silhouette %.3f, contact %.3f, opacity %.4f, flag %.3f, flag animation %.4f",
                            bodyError, castError, contactError, opacityError, flagError, motionError)
        if max(bodyError, castError, contactError, flagError) <= 0.05 && max(opacityError, motionError) <= 0.0001 {
            print("[x] \(name) (\(detail))")
        } else {
            failures.append(name + " (" + detail + ")")
            print("[ ] \(name) (\(detail))")
        }
    }
    guard failures.isEmpty else {
        throw EngineError(message: "\(failures.count) creatures differ from the web: \(failures.joined(separator: "; "))")
    }
    print("Death parity checked \(deathCels) cels across \(roster.count) units.")
    print("Hit parity checked \(hitCels) cels across \(roster.count) units.")
}

@MainActor
private func checkReaction(_ creature: String, action: CreatureAction, reference: WebCreaturePlacement.Reaction,
                            footprint: Footprint, artwork: BattlefieldArtwork) throws -> Int {
    let projection = BattlefieldProjection(data: artwork, width: 16, height: 16, legacySize: 16)
    let position = CGPoint(x: 8, y: 1 + CGFloat(footprint.height) / 2)
    let body = CreatureAnimation.boardPresentation(creature, footprint: footprint, position: position,
                                                    projection: projection, facing: 1)
    let duration = reference.holdsMs.reduce(0, +) / 1000
    let label = "\(creature) \(action.rawValue)"
    guard !reference.framing.isEmpty, reference.framing.count == reference.holdsMs.count,
          let timing = CreatureAnimation.timing(for: creature, action: action, direction: nil),
          abs(timing.duration - duration) < 0.000001 else {
        throw EngineError(message: "\(label) has different timing from the web.")
    }
    var start = 0.0
    for (index, expected) in reference.framing.enumerated() {
        let hold = reference.holdsMs[index] / 1000
        let opening = CreaturePose(action: action, time: start + 0.000001, playbackDuration: duration)
        let closing = CreaturePose(action: action, time: start + hold - 0.000001, playbackDuration: duration)
        guard let frame = CreatureAnimation.frame(creature, pose: opening),
              frame.action == action, frame.index == index,
              CreatureAnimation.frame(creature, pose: closing, inBackground: action == .death)?.index == index else {
            throw EngineError(message: "\(label) missed cel \(index) or its authored hold.")
        }
        // Hit sheets can arrive at half resolution. The screen registration depends on the aspect ratio.
        let pixelsMatch = if action == .death {
            frame.image.width == expected.pixelWidth && frame.image.height == expected.pixelHeight
        } else {
            frame.image.width * expected.pixelHeight == frame.image.height * expected.pixelWidth
        }
        guard pixelsMatch else {
            throw EngineError(message: "\(label) cel \(index) decoded at \(frame.image.width)×\(frame.image.height), expected canvas \(expected.pixelWidth)×\(expected.pixelHeight).")
        }
        let size = body.canvasSize(for: frame)
        let aspect = CGFloat(frame.image.width) / CGFloat(frame.image.height) * (frame.trim.map { $0.height / $0.width } ?? 1)
        let cell = projection.spriteCellSize
        let error = max(abs(size.width / (aspect * cell) - expected.xCells), abs(size.height / cell - expected.yCells),
                        abs(frame.anchorX - expected.anchorX), abs(frame.foot - expected.foot))
        guard error < 0.0001 else {
            throw EngineError(message: "\(label) cel \(index) differs in board size or anchoring from the web (\(error)).")
        }
        start += hold
    }
    let expired = CreaturePose(action: action, time: duration + 0.000001)
    guard CreatureAnimation.frame(creature, pose: expired) == nil else {
        throw EngineError(message: "\(label) outlasted its final web hold.")
    }
    return reference.framing.count
}

@MainActor
private func checkWalk(_ creature: String, walk: WebCreaturePlacement.Walk, footprint: Footprint,
                       artwork: BattlefieldArtwork) throws {
    let projection = BattlefieldProjection(data: artwork, width: 16, height: 16, legacySize: 16)
    let position = CGPoint(x: 8, y: 1 + CGFloat(footprint.height) / 2)
    let body = CreatureAnimation.boardPresentation(creature, footprint: footprint, position: position,
                                                    projection: projection, facing: 1)
    var checked = Set<Int>()
    let holdsAtRest = CreatureAnimation.keepsWalkPhaseAtRest(for: creature)
    func check(_ index: Int, pose: CreaturePose) throws {
        let frame = CreatureAnimation.frame(creature, pose: pose)
        guard let frame, frame.index == index else {
            throw EngineError(message: "\(creature) selected cel \(frame?.index.description ?? "none") instead of \(index) at \(pose.time) s.")
        }
        guard checked.insert(index).inserted else { return }
        guard walk.framing.indices.contains(index), let reference = walk.framing[index] else {
            throw EngineError(message: "\(creature) walk cel \(index) is missing its web framing.")
        }
        let size = body.canvasSize(for: frame)
        let aspect = CGFloat(frame.image.width) / CGFloat(frame.image.height) * (frame.trim.map { $0.height / $0.width } ?? 1)
        let error = max(abs(size.width / aspect - reference.xCells), abs(size.height - reference.yCells),
                        abs(frame.anchorX - reference.anchorX), abs(frame.foot - reference.foot))
        guard error < 0.0001 else {
            throw EngineError(message: "\(creature) walk cel \(index) differs in size or anchoring from the web.")
        }
        if holdsAtRest {
            let stopped = CreaturePose(action: .idle, time: 2, walkDistance: pose.walkDistance)
            guard CreatureAnimation.frame(creature, pose: stopped)?.index == index else {
                throw EngineError(message: "\(creature) does not keep wheel cel \(index) at rest.")
            }
        }
    }
    for sample in walk.travel {
        try check(sample.index, pose: CreaturePose(action: .walk, time: sample.timeMs / 1000,
                                                    walkDistance: sample.distance, walkLength: 8))
    }
    var time: TimeInterval = 0
    for sample in walk.landing {
        let hold = sample.holdMs / 1000
        try check(sample.index, pose: CreaturePose(action: .walk, time: time + 0.000_001, landing: true))
        try check(sample.index, pose: CreaturePose(action: .walk, time: time + hold - 0.000_001, landing: true))
        time += hold
    }
    guard abs(time - CreatureAnimation.landingDuration(for: creature)) < 0.0001,
          checked.count == walk.framing.compactMap({ $0 }).count else {
        throw EngineError(message: "\(creature) did not cover every web movement cel and landing hold.")
    }
}

@MainActor
private func checkCreatureShadowCompositing() throws {
    var opaqueAndClear = Data()
    for _ in 0..<8 { opaqueAndClear.append(contentsOf: [255, 64, 0, 255]) }
    opaqueAndClear.append(Data(count: 32))
    let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
    let format = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
    guard let source = CGDataProvider(data: opaqueAndClear as CFData).flatMap({
        CGImage(width: 16, height: 1, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: 64, space: rgb,
                bitmapInfo: format, provider: $0, decode: nil, shouldInterpolate: false, intent: .defaultIntent)
    }) else { throw EngineError(message: "Could not build the creature shadow test texture") }
    let layout = BattleCreatureShadow.Layout(
        casts: [.init(transform: .identity, rect: CGRect(x: 4, y: 4, width: 32, height: 32), band: nil, opacity: 0.5)],
        contact: .init(rect: CGRect(x: 43, y: 12, width: 16, height: 16), opacity: 0.25)
    )
    let renderer = ImageRenderer(content: Canvas { canvas, size in
        canvas.fill(Path(CGRect(origin: .zero, size: size)), with: .color(.white))
        BattleCreatureShadow.draw(layout, source: source, trim: nil, in: canvas)
    }.frame(width: 64, height: 40))
    guard let image = renderer.cgImage, let pixels = CGContext(data: nil, width: 64, height: 40, bitsPerComponent: 8,
                                                               bytesPerRow: 256, space: rgb, bitmapInfo: format.rawValue),
          let bytes = pixels.data?.assumingMemoryBound(to: UInt8.self) else {
        throw EngineError(message: "Could not render the native creature shadow on the test canvas")
    }
    pixels.draw(image, in: CGRect(x: 0, y: 0, width: 64, height: 40))
    let cast = 20 * 256 + 10 * 4
    let clear = 20 * 256 + 30 * 4
    let contact = 20 * 256 + 51 * 4
    guard (115...143).contains(bytes[cast]), bytes[cast] == bytes[cast + 1], bytes[cast] == bytes[cast + 2],
          bytes[clear] > 248, (181...202).contains(bytes[contact]) else {
        throw EngineError(message: "The native shadow must darken the ground only where its silhouette or contact patch is painted")
    }
}
