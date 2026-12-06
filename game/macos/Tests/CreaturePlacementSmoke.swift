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
    try checkBodyShaders()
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

/// The Angel's blade lights the air behind it on the browser's canvas, past the cel, and the overhead blessing widens
/// the light threefold while the sword is held aloft.
@MainActor
private func checkAngelSwordLight(cel: (String, CreatureAction, String?, Int) throws -> CreatureAnimation.Frame,
                                  save: (CGImage, String) -> Void) throws {
    let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
    /// Alpha on the cel's canvas, 256 pixels square, with any padded margin cut away.
    func coverage(_ image: CGImage, padding: CGFloat) -> [UInt8] {
        var bytes = [UInt8](repeating: 0, count: 256 * 256 * 4)
        bytes.withUnsafeMutableBytes { buffer in
            let context = CGContext(data: buffer.baseAddress, width: 256, height: 256, bitsPerComponent: 8, bytesPerRow: 1024,
                                    space: rgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
            context?.draw(image, in: CGRect(x: -256 * padding, y: -256 * padding, width: 256 * (1 + 2 * padding),
                                            height: 256 * (1 + 2 * padding)))
        }
        return stride(from: 3, to: bytes.count, by: 4).map { bytes[$0] }
    }
    func art(_ frame: CreatureAnimation.Frame, action: TimeInterval = 0) throws -> BattleBodyShaders.Art {
        guard let art = BattleBodyShaders.art(frame.image, creature: "Angel", key: frame.key!, frame: frame.index,
                                              trimmed: frame.trim != nil, time: 1, idleTime: 1, actionTime: action) else {
            throw EngineError(message: "Angel \(frame.key!) frame \(frame.index) must take the browser's sword light")
        }
        return art
    }
    for (action, direction, frame) in [(CreatureAction.idle, String?.none, 5), (.walk, nil, 4), (.meleeAttack, nil, 3),
                                       (.meleeAttack, "up", 3), (.hit, nil, 2), (.death, nil, 1)] {
        let source = try cel("Angel", action, direction, frame)
        let lit = try art(source)
        let name = "Angel-\(source.key!)-\(frame)"
        save(source.image, name + "-painted")
        save(lit.image, name + "-shaded")
        let painted = coverage(source.image, padding: 0), shaded = coverage(lit.image, padding: lit.padding)
        let halo = zip(painted, shaded).filter { $0.0 < 4 && $0.1 > 24 }.count
        guard lit.padding > 0, halo > 150 else {
            throw EngineError(message: "\(name) must light the air behind its blade (\(halo) pixels)")
        }
    }
    let rest = try cel("Angel", .idle, nil, 5)
    let drawn = CreatureAnimation.battlefieldArt(rest, creature: "Angel", pose: CreaturePose(action: .idle, time: 1),
                                                 idle: (1, 1), battlefieldTime: 1, reduceMotion: false)
    guard let trim = drawn.trim, trim.minX < 0, trim.minY < 0, trim.maxX > 1, trim.maxY > 1 else {
        throw EngineError(message: "The battlefield must draw the Angel's spilled sword light around its cel")
    }
    let hold = try cel("Angel", .cast, nil, 9)
    let raised = try art(hold, action: 0.45), lowered = try art(hold, action: 0.2)
    save(raised.image, "Angel-cast-9-blessing")
    let wide = coverage(raised.image, padding: raised.padding).filter { $0 > 24 }.count
    let narrow = coverage(lowered.image, padding: lowered.padding).filter { $0 > 24 }.count
    guard raised.padding > lowered.padding, wide > narrow + 400 else {
        throw EngineError(message: "The Angel's blessing must widen the sword light overhead (\(narrow) → \(wide))")
    }
}

/// Browser body filters: the Crusader's blade burns while it walks, is hit and attacks; the Goblin Knight's sword
/// casts its ice glow at rest and in action; the Efreet's fire keeps moving in every state the browser burns it; the
/// Monk's orb glows and breathes; the Hydra's crest burns and its tail waves; the Dryad and Scavenger take the
/// browser's colour grades.
@MainActor
private func checkBodyShaders() throws {
    let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
    func pixels(_ image: CGImage, width: Int, height: Int) -> [UInt8] {
        var bytes = [UInt8](repeating: 0, count: width * height * 4)
        bytes.withUnsafeMutableBytes { buffer in
            let context = CGContext(data: buffer.baseAddress, width: width, height: height, bitsPerComponent: 8,
                                    bytesPerRow: width * 4, space: rgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
            context?.interpolationQuality = .high
            context?.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
        }
        return bytes
    }
    /// Pixels matching `test` inside `region` of a `canvas`-pixel square, from the top left. Shaded cels render
    /// smaller than painted ones, so both are counted at the canvas size.
    func count(_ image: CGImage, canvas: CGFloat, region: CGRect, _ test: (Int, Int, Int, Int) -> Bool) -> Int {
        let width = Int(canvas), height = Int(canvas)
        let bytes = pixels(image, width: width, height: height)
        var total = 0
        for y in Int(region.minY / canvas * CGFloat(height))..<Int(region.maxY / canvas * CGFloat(height)) {
            for x in Int(region.minX / canvas * CGFloat(width))..<Int(region.maxX / canvas * CGFloat(width)) {
                let i = (y * width + x) * 4
                if test(Int(bytes[i]), Int(bytes[i + 1]), Int(bytes[i + 2]), Int(bytes[i + 3])) { total += 1 }
            }
        }
        return total
    }
    func difference(_ a: CGImage, _ b: CGImage) -> Double {
        let lhs = pixels(a, width: 96, height: 96), rhs = pixels(b, width: 96, height: 96)
        return zip(lhs, rhs).reduce(0.0) { $0 + abs(Double($1.0) - Double($1.1)) } / Double(lhs.count)
    }
    func cel(_ creature: String, _ action: CreatureAction, direction: String? = nil, frame: Int) throws
        -> CreatureAnimation.Frame {
        guard let cel = CreatureAnimation.frame(creature, pose: CreaturePose(action: action, time: 0, verticalAttack: direction,
                                                                             frameIndex: frame)),
              cel.key != nil else {
            throw EngineError(message: "\(creature) \(action.rawValue) cels must carry their clip key for the body shader")
        }
        return cel
    }
    func shaded(_ creature: String, _ cel: CreatureAnimation.Frame, at time: TimeInterval) throws -> CGImage {
        guard let image = BattleBodyShaders.image(cel.image, creature: creature, key: cel.key!, frame: cel.index, time: time,
                                                  idleTime: time) else {
            throw EngineError(message: "\(creature) \(cel.key!) frame \(cel.index) must take the browser's body filter")
        }
        return image
    }

    // Set HOC_BODY_SHADER_DUMP to a directory to review each painted and shaded cel.
    let dump = ProcessInfo.processInfo.environment["HOC_BODY_SHADER_DUMP"].map { URL(fileURLWithPath: $0) }
    func save(_ image: CGImage, _ name: String) {
        guard let dump, let target = CGImageDestinationCreateWithURL(dump.appendingPathComponent(name + ".png") as CFURL,
                                                                      "public.png" as CFString, 1, nil) else { return }
        CGImageDestinationAddImage(target, image, nil)
        CGImageDestinationFinalize(target)
    }

    let fire: (Int, Int, Int, Int) -> Bool = { r, _, b, a in a > 96 && r > 200 && r - b > 120 }
    let iceGlow: (Int, Int, Int, Int) -> Bool = { r, g, b, a in a > 64 && b > 170 && g > 120 && b - r > 70 }
    let walk = try cel("Crusader", .walk, frame: 2)
    let blade = CGRect(x: 500, y: 150, width: 210, height: 230)
    let raw = count(walk.image, canvas: 768, region: blade, fire)
    let burning = count(try shaded("Crusader", walk, at: 1), canvas: 768, region: blade, fire)
    guard burning > raw + 400 else {
        throw EngineError(message: "The Crusader's blade must burn while it walks (\(raw) → \(burning) flame pixels)")
    }
    let knight = try cel("Goblin Knight", .idle, frame: 0)
    let sword = CGRect(x: 380, y: 440, width: 260, height: 300)
    let plain = count(knight.image, canvas: 768, region: sword, iceGlow)
    let lit = try shaded("Goblin Knight", knight, at: 2)
    save(knight.image, "Goblin_Knight-glow-painted")
    save(lit, "Goblin_Knight-glow-shaded")
    let glowing = count(lit, canvas: 768, region: sword, iceGlow)
    guard glowing > plain + 150 else {
        throw EngineError(message: "The Goblin Knight's sword must glow with ice at rest (\(plain) → \(glowing) pixels)")
    }
    let cases: [(String, CreatureAction, String?, Int)] = [
        ("Crusader", .walk, nil, 2), ("Crusader", .hit, nil, 2), ("Crusader", .meleeAttack, nil, 2),
        ("Crusader", .meleeAttack, "up", 2),
        ("Goblin Knight", .idle, nil, 0), ("Goblin Knight", .walk, nil, 3), ("Goblin Knight", .hit, nil, 3),
        ("Goblin Knight", .meleeAttack, "down", 3),
        ("Efreet", .idle, nil, 4), ("Efreet", .walk, nil, 5), ("Efreet", .hit, nil, 3), ("Efreet", .cast, nil, 3),
        ("Efreet", .meleeAttack, nil, 3),
        ("Monk", .idle, nil, 3), ("Monk", .walk, nil, 3), ("Monk", .hit, nil, 3), ("Monk", .meleeAttack, nil, 3),
        ("Hydra", .idle, nil, 40), ("Hydra", .walk, nil, 3),
        ("Nightmare", .hit, nil, 2), ("Nightmare", .meleeAttack, nil, 2), ("Nightmare", .cast, nil, 3),
        ("Champion", .idle, nil, 4), ("Champion", .walk, nil, 3), ("Squire", .idle, nil, 5),
        ("White Tiger", .idle, nil, 4), ("Centaur", .idle, nil, 3), ("Cyclops", .idle, nil, 1), ("Nomad", .idle, nil, 3),
        ("Wandering Mage", .idle, nil, 30), ("Unicorn", .idle, nil, 0),
    ]
    // These change only where a small flame, plume, tail or cloth moves over the painted figure.
    let local: Set<String> = ["Hydra-walk", "Champion-idle", "Champion-walk", "Squire-idle", "White Tiger-idle",
                              "Centaur-idle", "Cyclops-idle", "Nomad-idle",
                              "Wandering Mage-idle", "Unicorn-idle"]
    for (creature, action, direction, frame) in cases {
        let source = try cel(creature, action, direction: direction, frame: frame)
        let early = try shaded(creature, source, at: 1), later = try shaded(creature, source, at: 3)
        let name = "\(creature)-\(source.key!)-\(frame)".replacingOccurrences(of: " ", with: "_")
        save(source.image, name + "-painted")
        save(early, name + "-shaded")
        guard difference(source.image, early) > (local.contains("\(creature)-\(source.key!)") ? 0.1 : 0.4) else {
            throw EngineError(message: "\(creature) \(source.key!) must differ from the painted cel under its body filter")
        }
        guard difference(early, later) > 0.05 else {
            throw EngineError(message: "\(creature) \(source.key!) must keep moving while its frame holds")
        }
        // Some sheets carry a faint painted haze; the filter must add nothing to the empty canvas.
        let painted = pixels(source.image, width: early.width, height: early.height)[3]
        guard pixels(early, width: early.width, height: early.height)[3] <= painted &+ 2 else {
            throw EngineError(message: "\(creature) \(source.key!) must leave the empty canvas as painted")
        }
    }
    // Colour grades hold still; they only have to reach the cel.
    for (creature, action, frame) in [("Dryad", CreatureAction.idle, 5), ("Scavenger", .idle, 2), ("Scavenger", .hit, 3),
                                      ("Nightmare", .death, 2), ("Blacksmith", .walk, 3), ("White Tiger", .walk, 3),
                                      ("Unicorn", .walk, 3), ("Fairy", .walk, 5), ("Centaur", .walk, 3),
                                      ("Gargantuan", .walk, 3), ("Centaur", .meleeAttack, 2), ("Centaur", .attack, 3),
                                      ("Troll", .meleeAttack, 2), ("Troll", .cast, 3), ("Arbalester", .walk, 3),
                                      ("Arbalester", .death, 7), ("Arbalester", .meleeAttack, 5), ("Arbalester", .attack, 4),
                                      ("Wyvern", .walk, 7), ("Wyvern", .meleeAttack, 3), ("Valkyrie", .hit, 3),
                                      ("Valkyrie", .death, 4), ("Valkyrie", .meleeAttack, 3), ("Fairy", .hit, 2),
                                      ("Fairy", .death, 5), ("Fairy", .meleeAttack, 3)] {
        let source = try cel(creature, action, frame: frame)
        let graded = try shaded(creature, source, at: 1)
        let name = "\(creature)-\(source.key!)-\(frame)".replacingOccurrences(of: " ", with: "_")
        save(source.image, name + "-painted")
        save(graded, name + "-shaded")
        guard difference(source.image, graded) > 0.2, difference(graded, try shaded(creature, source, at: 3)) == 0 else {
            throw EngineError(message: "\(creature) \(source.key!) must take the browser's still colour grade")
        }
    }
    // The Troll's redrawn middle melee poses grow about the ground anchor to keep the idle's body size, as
    // TrollLabAttackVisuals does: frame 1's crown sits at 264 px against the idle's 238 above the 922 px ground.
    let guardPose = try cel("Troll", .meleeAttack, frame: 0), windUp = try cel("Troll", .meleeAttack, frame: 1)
    let growth = windUp.heightScale / guardPose.heightScale
    guard abs(growth - (922.0 - 238.0) / (922.0 - 264.0)) < 0.002, windUp.foot == guardPose.foot else {
        throw EngineError(message: "The Troll's wind-up must grow \(growth)× about the ground to keep its body size")
    }
    // The Mantis's eye pulses like an ember, dim as the pulse starts and full at its middle; the rest stays painted.
    let mantis = try cel("Mantis", .idle, frame: 6)
    let dim = try shaded("Mantis", mantis, at: 0), ember = try shaded("Mantis", mantis, at: 1.1)
    save(mantis.image, "Mantis-idle-6-painted")
    save(ember, "Mantis-idle-6-shaded")
    func eyeRed(_ image: CGImage) -> Int {
        let bytes = pixels(image, width: 512, height: 512)
        return (133..<152).reduce(0) { sum, y in (364..<389).reduce(sum) { $0 + Int(bytes[(y * 512 + $1) * 4]) } }
    }
    guard eyeRed(ember) > eyeRed(dim) + 2000, difference(mantis.image, ember) < 0.1 else {
        throw EngineError(message: "The Mantis's eye alone must pulse (\(eyeRed(dim)) → \(eyeRed(ember)))")
    }
    // The Manticore's eye burns through its redrawn melee, at each frame's eye on the 896 px canvas.
    for (direction, eye) in [(String?.none, (681, 550)), ("up", (596, 446))] {
        let strike = try cel("Manticore", .meleeAttack, direction: direction, frame: 3)
        let burning = try shaded("Manticore", strike, at: 1)
        func glow(_ image: CGImage) -> Int {
            let bytes = pixels(image, width: 896, height: 896)
            return ((eye.1 - 16)..<(eye.1 + 16)).reduce(0) { sum, y in
                ((eye.0 - 16)..<(eye.0 + 16)).reduce(sum) { $0 + Int(bytes[(y * 896 + $1) * 4]) - Int(bytes[(y * 896 + $1) * 4 + 1]) }
            }
        }
        save(strike.image, "Manticore-\(strike.key!)-3-painted")
        save(burning, "Manticore-\(strike.key!)-3-shaded")
        guard glow(burning) > glow(strike.image) + 8000, difference(strike.image, burning) < 0.4 else {
            throw EngineError(message: "The Manticore's eye alone must burn in \(strike.key!) (\(glow(strike.image)) → \(glow(burning)))")
        }
    }
    // The Griffin's feathers fall only while it preens, and the Manticore's body sags as its death opens.
    let preen = try cel("Griffin", .idle, frame: 60)
    func feathers(at time: TimeInterval) -> CGImage? {
        BattleBodyShaders.image(preen.image, creature: "Griffin", key: "idle", frame: preen.index, time: time,
                                idleTime: time)
    }
    guard feathers(at: 0) == nil, let release = stride(from: 0.0, through: 30.0, by: 0.05).first(where: {
              feathers(at: $0) != nil
          }), let feathered = feathers(at: release + 0.4) else {
        throw EngineError(message: "The Griffin must shed feathers during its preen alone")
    }
    let groomed = pixels(preen.image, width: 768, height: 768), shed = pixels(feathered, width: 768, height: 768)
    let changed = stride(from: 0, to: groomed.count, by: 4).filter { abs(Int(groomed[$0 + 3]) - Int(shed[$0 + 3])) > 24 }
        .count
    save(preen.image, "Griffin-idle-60-painted")
    save(feathered, "Griffin-idle-60-shaded")
    guard changed > 40 else {
        throw EngineError(message: "The Griffin's loose feathers must show mid-flight (\(changed) pixels)")
    }
    let dying = try cel("Manticore", .death, frame: 0)
    guard let opening = BattleBodyShaders.art(dying.image, creature: "Manticore", key: "death", frame: 0, time: 1,
                                              actionTime: 0.2)?.image,
          difference(dying.image, opening) > 0.1,
          BattleBodyShaders.image(try cel("Manticore", .death, frame: 2).image, creature: "Manticore", key: "death",
                                  frame: 2, time: 1) == nil else {
        throw EngineError(message: "The Manticore must sag as its death opens, and only on the opening frame")
    }
    save(dying.image, "Manticore-death-0-painted")
    save(opening, "Manticore-death-0-shaded")
    // The Nightmare's cast breath drifts past its canvas mid-exhale, as the browser's smoke sprites do, and is gone
    // before the exhale starts. Frame 5 begins 1,020 authored ms in, at the browser's 1.8× cast speed.
    let breathing = try cel("Nightmare", .cast, frame: 5)
    guard let breath = BattleBodyShaders.art(breathing.image, creature: "Nightmare", key: "cast", frame: 5, time: 1,
                                             actionTime: 1.02 / 1.8 + 0.05), breath.padding > 0.2,
          let inhale = BattleBodyShaders.art(try cel("Nightmare", .cast, frame: 1).image, creature: "Nightmare",
                                             key: "cast", frame: 1, time: 1, actionTime: 0.06), inhale.padding == 0 else {
        throw EngineError(message: "The Nightmare's cast must breathe its smoke past the canvas only mid-exhale")
    }
    let side = breath.image.width, margin = Int(CGFloat(side) * breath.padding / (1 + 2 * breath.padding)) - 2
    let breathAlpha = pixels(breath.image, width: side, height: side)
    let cloud = (0..<side).reduce(0) { total, y in
        total + ((side - margin)..<side).filter { breathAlpha[(y * side + $0) * 4 + 3] > 16 }.count
    }
    save(breathing.image, "Nightmare-cast-5-painted")
    save(breath.image, "Nightmare-cast-5-shaded")
    guard cloud > side else {
        throw EngineError(message: "The Nightmare's breath must reach past the canvas's edge (\(cloud) pixels)")
    }
    // The Troll's fist gathers additive light while its hand closes on a cast, and none while it is open.
    guard let fist = BattleBodyShaders.light(creature: "Troll", key: "cast", frame: 4, progress: 0.3),
          fist.rings.count == 29, abs(fist.center.x - 416.8 / 1152) < 0.002, abs(fist.center.y - 165.3 / 1152) < 0.002,
          BattleBodyShaders.light(creature: "Troll", key: "cast", frame: 2, progress: 0.5) == nil,
          BattleBodyShaders.light(creature: "Troll", key: "cast", frame: 3, progress: 0) == nil else {
        throw EngineError(message: "The Troll's fist must glow at its closing hand only while the hand closes")
    }
    // Frame-locked effects follow the clip's clock when an action plays over a shorter time: frame 4 of the Troll's
    // 1.24 s cast begins at 0.55 s and holds 0.3 s.
    let hurried = CreaturePose(action: .cast, time: 0.35, playbackDuration: 0.62)
    guard abs(CreatureAnimation.clipTime("Troll", pose: hurried) - 0.7) < 0.001,
          let midway = CreatureAnimation.frameProgress("Troll", pose: hurried, index: 4), abs(midway - 0.5) < 0.001 else {
        throw EngineError(message: "A hurried action's effects must keep to its clip's clock")
    }
    // The Unicorn raises dust at its pawing hoof 2.25 s into each 3 s idle, and none while it stands.
    let pawing = try cel("Unicorn", .idle, frame: 0)
    guard let dusty = BattleBodyShaders.image(pawing.image, creature: "Unicorn", key: "idle", frame: 0, time: 1,
                                              idleTime: 2.3),
          let still = BattleBodyShaders.image(pawing.image, creature: "Unicorn", key: "idle", frame: 0, time: 1,
                                              idleTime: 2.0) else {
        throw EngineError(message: "The Unicorn's idle must take the browser's wind")
    }
    let hoof = CGRect(x: 416, y: 638, width: 230, height: 110)
    let raised = count(dusty, canvas: 768, region: hoof) { _, _, _, alpha in alpha > 40 }
    let bare = count(still, canvas: 768, region: hoof) { _, _, _, alpha in alpha > 40 }
    save(dusty, "Unicorn-idle-dust-shaded")
    guard raised > bare + 400 else {
        throw EngineError(message: "The Unicorn must raise dust at its pawing hoof (\(bare) → \(raised) pixels)")
    }
    // The Wolf's bite gathers back and then lunges its head and body forward between the exact idle bookends, and
    // its paws, below 655 px of the authored 768 px pose (783 px of the 1024 px canvas), stay where they were painted.
    // Both reaches are shaded, so the paws compare texel for texel.
    let biting = try cel("Wolf", .attack, frame: 4)
    guard biting.key == "attack",
          let lunge = BattleBodyShaders.image(biting.image, creature: "Wolf", key: "attack", frame: 4, time: 1,
                                              actionTime: 0.21),
          let gather = BattleBodyShaders.image(biting.image, creature: "Wolf", key: "attack", frame: 4, time: 1,
                                               actionTime: 0.07),
          difference(biting.image, lunge) > 0.2, difference(gather, lunge) > 0.2,
          BattleBodyShaders.image(biting.image, creature: "Wolf", key: "attack", frame: 4, time: 1,
                                  actionTime: 0.01) == nil else {
        throw EngineError(message: "The Wolf's bite must reach forward mid-attack and keep its idle bookends")
    }
    let wolfSide = 256
    let paintedWolf = pixels(gather, width: wolfSide, height: wolfSide)
    let lungedWolf = pixels(lunge, width: wolfSide, height: wolfSide)
    let pawRows = (wolfSide * 790 / 1024)..<wolfSide
    let shifted = pawRows.reduce(0) { total, y in
        total + (0..<wolfSide).filter { abs(Int(paintedWolf[(y * wolfSide + $0) * 4 + 3]) -
                                            Int(lungedWolf[(y * wolfSide + $0) * 4 + 3])) > 8 }.count
    }
    save(biting.image, "Wolf-attack-4-painted")
    save(lunge, "Wolf-attack-4-shaded")
    guard shifted == 0 else {
        throw EngineError(message: "The Wolf's paws must stay planted through its bite (\(shifted) pixels moved)")
    }
    // The Berserker's sword-idle poses take the reference pose's tones, and its rest pose shifts its weight only
    // inside the first hold's envelope.
    let swordPose = try cel("Berserker", .idle, frame: 5)
    let rest = try cel("Berserker", .idle, frame: 0)
    guard let toned = BattleBodyShaders.image(swordPose.image, creature: "Berserker", key: "idle", frame: 5, time: 1,
                                              idleTime: 3.5),
          let shifting = BattleBodyShaders.image(rest.image, creature: "Berserker", key: "idle", frame: 0, time: 1,
                                                 idleTime: 0.8),
          BattleBodyShaders.image(rest.image, creature: "Berserker", key: "idle", frame: 0, time: 1,
                                  idleTime: 0) == nil else {
        throw EngineError(message: "The Berserker's idle must take the browser's tones and weight shift")
    }
    let toneChange = difference(swordPose.image, toned), shift = difference(rest.image, shifting)
    save(swordPose.image, "Berserker-idle-5-painted")
    save(toned, "Berserker-idle-5-shaded")
    save(shifting, "Berserker-idle-0-shaded")
    guard toneChange > 0.2, shift > 0.2 else {
        throw EngineError(message: "The Berserker's idle must change its tones (\(toneChange)) and shift (\(shift))")
    }
    // The Fairy's strike leans her upper body through its middle, and her resting breath keeps its native warp under
    // the surface clean-up every Fairy cel takes.
    let fairyStrike = try cel("Fairy", .meleeAttack, frame: 3)
    guard let fairyLean = BattleBodyShaders.image(fairyStrike.image, creature: "Fairy", key: "melee_attack", frame: 3,
                                                  time: 1, actionTime: 0.47),
          let fairyUpright = BattleBodyShaders.image(fairyStrike.image, creature: "Fairy", key: "melee_attack", frame: 3,
                                                     time: 1, actionTime: 0),
          difference(fairyLean, fairyUpright) > 0.2 else {
        throw EngineError(message: "The Fairy's strike must lean her upper body as the browser's does")
    }
    let fairyRest = try cel("Fairy", .idle, frame: 4)
    let fairyBreath = FairyIdleAppearance.image(fairyRest.image, frame: 4, elapsed: 2.1)
    let fairyCleaned = CreatureAnimation.battlefieldImage(fairyRest, creature: "Fairy",
                                                          pose: CreaturePose(action: .idle, time: 2.1), idle: (2.1, 2.1),
                                                          battlefieldTime: 2.1, reduceMotion: false)
    save(fairyBreath, "Fairy-idle-4-native")
    save(fairyCleaned, "Fairy-idle-4-shaded")
    guard difference(fairyBreath, fairyCleaned) > 0.05,
          let fairyExpected = BattleBodyShaders.image(fairyBreath, creature: "Fairy", key: "idle", frame: 4, time: 2.1,
                                                      idleTime: 2.1), difference(fairyExpected, fairyCleaned) == 0 else {
        throw EngineError(message: "The Fairy's resting breath must take the surface clean-up over its native warp")
    }
    // The browser bridges one-texel alpha cracks in the Harpy, Elf, Valkyrie and Peasant before their other filters,
    // and leaves an open gap alone. The Peasant's walk, combat and hit sheets are repaired at source.
    let crackSide = 40
    guard let crackContext = CGContext(data: nil, width: crackSide, height: crackSide, bitsPerComponent: 8,
                                       bytesPerRow: crackSide * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                       bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
        throw EngineError(message: "The crack check needs a bitmap")
    }
    crackContext.setFillColor(CGColor(srgbRed: 0.6, green: 0.4, blue: 0.2, alpha: 1))
    // A one-texel crack at x 19 and a four-texel gap from x 26.
    crackContext.fill([CGRect(x: 4, y: 4, width: 15, height: 32), CGRect(x: 20, y: 4, width: 6, height: 32),
                       CGRect(x: 30, y: 4, width: 6, height: 32)])
    guard let cracked = crackContext.makeImage(),
          let bridged = BattleBodyShaders.image(cracked, creature: "Harpy", key: "idle", frame: 0, time: 1) else {
        throw EngineError(message: "The Harpy's cels must take the browser's crack bridge")
    }
    let bridgedPixels = pixels(bridged, width: crackSide, height: crackSide)
    let crackAlpha = bridgedPixels[(20 * crackSide + 19) * 4 + 3], gapAlpha = bridgedPixels[(20 * crackSide + 28) * 4 + 3]
    let peasantWalk = try cel("Peasant", .walk, frame: 2), peasantRest = try cel("Peasant", .idle, frame: 0)
    guard crackAlpha > 200, gapAlpha < 20,
          BattleBodyShaders.image(peasantWalk.image, creature: "Peasant", key: "walk", frame: 2, time: 1) == nil,
          BattleBodyShaders.image(peasantRest.image, creature: "Peasant", key: "idle", frame: 0, time: 1) != nil else {
        throw EngineError(message: "The crack bridge must close one-texel cracks only (\(crackAlpha), \(gapAlpha)) and " +
                          "leave the Peasant's repaired sheets alone")
    }
    // A still shade is shaded once and reused as the clocks move on; the Elf's native idle comes first.
    let harpyRest = try cel("Harpy", .idle, frame: 0)
    guard let early = BattleBodyShaders.art(harpyRest.image, creature: "Harpy", key: "idle", frame: 0, time: 1, idleTime: 1),
          let late = BattleBodyShaders.art(harpyRest.image, creature: "Harpy", key: "idle", frame: 0, time: 9, idleTime: 9),
          early.image === late.image else {
        throw EngineError(message: "A still body shade must be reused across frames")
    }
    save(harpyRest.image, "Harpy-idle-0-painted")
    save(early.image, "Harpy-idle-0-shaded")
    let elfRest = try cel("Elf", .idle, frame: 0)
    let elfNative = ElfIdleAppearance.image(elfRest.image, time: 2.3, idleAge: 2.3)
    let elfShaded = CreatureAnimation.battlefieldImage(elfRest, creature: "Elf", pose: CreaturePose(action: .idle, time: 2.3),
                                                       idle: (2.3, 2.3), battlefieldTime: 2.3, reduceMotion: false)
    guard let elfExpected = BattleBodyShaders.image(elfNative, creature: "Elf", key: "idle", frame: 0, time: 2.3,
                                                    idleTime: 2.3), difference(elfExpected, elfShaded) == 0 else {
        throw EngineError(message: "The Elf's native idle must take the crack bridge after it")
    }
    save(elfNative, "Elf-idle-0-native")
    save(elfShaded, "Elf-idle-0-shaded")
    // The Tsar Cannon's muzzle breathes smoke past its canvas while it rests, after fading in as the rest begins.
    let resting = try cel("Tsar Cannon", .idle, frame: 0)
    guard let breathing = BattleBodyShaders.art(resting.image, creature: "Tsar Cannon", key: "idle", frame: 0, time: 1,
                                                idleTime: 3), breathing.padding > 0.25,
          BattleBodyShaders.art(resting.image, creature: "Tsar Cannon", key: "idle", frame: 0, time: 1,
                                idleTime: 0) == nil else {
        throw EngineError(message: "The Tsar Cannon's muzzle must smoke past its canvas only once it has rested")
    }
    let cannonSide = breathing.image.width
    let cannonMargin = Int(CGFloat(cannonSide) * breathing.padding / (1 + 2 * breathing.padding)) - 2
    let cannonAlpha = pixels(breathing.image, width: cannonSide, height: cannonSide)
    let muzzleSmoke = (0..<cannonSide).reduce(0) { total, y in
        total + ((cannonSide - cannonMargin)..<cannonSide).filter { cannonAlpha[(y * cannonSide + $0) * 4 + 3] > 16 }.count
    }
    save(resting.image, "Tsar Cannon-idle-0-painted")
    save(breathing.image, "Tsar Cannon-idle-smoke-shaded")
    guard muzzleSmoke > cannonSide / 4 else {
        throw EngineError(message: "The Tsar Cannon's smoke must drift past its canvas (\(muzzleSmoke) pixels)")
    }
    // The Black Dragon exhales smoke for part of each breath and is painted between exhales.
    let dragon = try cel("Black Dragon", .idle, frame: 20)
    let exhale = try shaded("Black Dragon", dragon, at: 1.5), drift = try shaded("Black Dragon", dragon, at: 2.2)
    save(dragon.image, "Black_Dragon-idle-20-painted")
    save(exhale, "Black_Dragon-idle-20-shaded")
    guard difference(dragon.image, exhale) > 0.1, difference(exhale, drift) > 0.05,
          BattleBodyShaders.image(dragon.image, creature: "Black Dragon", key: "idle", frame: 20, time: 0.5,
                                  idleTime: 0.5) == nil else {
        throw EngineError(message: "The Black Dragon must exhale its smoke mid-breath and rest painted between breaths")
    }
    try checkAngelSwordLight(cel: cel, save: save)
    guard BattleBodyShaders.image(walk.image, creature: "Crusader", key: "death", frame: 0, time: 1) == nil,
          BattleBodyShaders.image(walk.image, creature: "Pikeman", key: "walk", frame: 0, time: 1) == nil else {
        throw EngineError(message: "Cels the browser draws as painted must keep their pixels")
    }
}
