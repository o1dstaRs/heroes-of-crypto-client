import SwiftUI

struct SidebarPortraitClip: Decodable {
    struct Page: Decodable {
        let resource: String
        let columns: Int
        let rows: Int
        let frameCount: Int
    }

    struct Frame {
        let page: Page
        let index: Int
    }

    let frameSeconds: TimeInterval
    let pauseSeconds: TimeInterval
    let reverse: Bool
    let pages: [Page]

    var frames: [Frame] {
        pages.flatMap { page in (0..<page.frameCount).map { Frame(page: page, index: $0) } }
    }
}

@MainActor
enum SidebarPortraits {
    struct Artwork: Decodable {
        let scale: CGFloat
        let scaleX: CGFloat
        let offsetX: CGFloat
        let offsetY: CGFloat
        let animation: SidebarPortraitClip?
    }

    struct ReadyArtwork {
        let layout: Artwork?
        let animation: SidebarPortraitClip?
        let cutout: CGImage?
        let background: CGImage?
        let card: CGImage?
    }

    private struct Catalogue: Decodable {
        let aspect: CGFloat
        let creatures: [String: Artwork]
    }

    private static let catalogue: Catalogue? = {
        guard let url = Bundle.main.url(forResource: "sidebar-portraits", withExtension: "json"),
              let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(Catalogue.self, from: data)
    }()
    static var aspect: CGFloat { catalogue?.aspect ?? 190 / 256 }
    static func artwork(for name: String) -> Artwork? { catalogue?.creatures[name] }

    // Keep turn-to-turn opening pages resident while a visible portrait streams through its later pages.
    private static let openingPages = Set(catalogue?.creatures.values.compactMap { $0.animation?.pages.first?.resource } ?? [])
    private static let openings = pageCache(mebibytes: 112)
    private static let playback = pageCache(mebibytes: 32)
    private static var loading: [String: Task<BattlefieldAtlas.Sheet?, Never>] = [:]

    private static func pageCache(mebibytes: Int) -> NSCache<NSString, BattlefieldAtlas.Sheet> {
        let cache = NSCache<NSString, BattlefieldAtlas.Sheet>()
        cache.totalCostLimit = mebibytes * 1024 * 1024
        return cache
    }

    private static func cache(for resource: String) -> NSCache<NSString, BattlefieldAtlas.Sheet> {
        openingPages.contains(resource) ? openings : playback
    }

    @discardableResult
    static func warm(_ resource: String, priority: TaskPriority = .utility) -> Task<BattlefieldAtlas.Sheet?, Never>? {
        if let task = loading[resource] { return task }
        let cache = cache(for: resource)
        guard cache.object(forKey: resource as NSString) == nil,
              let url = Bundle.main.url(forResource: resource, withExtension: nil, subdirectory: "SidebarPortraits")
        else { return nil }
        let task = Task {
            let image = await Task.detached(priority: priority) { BattlefieldAtlas.decode(url, maxDimension: nil) }.value
            loading.removeValue(forKey: resource)
            guard let image else { return nil as BattlefieldAtlas.Sheet? }
            let page = BattlefieldAtlas.Sheet(image)
            cache.setObject(page, forKey: resource as NSString, cost: image.bytesPerRow * image.height)
            return page
        }
        loading[resource] = task
        return task
    }

    static func page(_ resource: String, priority: TaskPriority = .userInitiated) async -> BattlefieldAtlas.Sheet? {
        if let cached = cache(for: resource).object(forKey: resource as NSString) { return cached }
        return await warm(resource, priority: priority)?.value
    }

    static func frame(_ frame: SidebarPortraitClip.Frame, priority: TaskPriority = .userInitiated) async -> CGImage? {
        let page = await page(frame.page.resource, priority: priority)
        return page?.frame(columns: frame.page.columns, rows: frame.page.rows, index: frame.index)
    }
}

struct SidebarPortraitHandoff {
    struct Subject: Equatable {
        let name: String
        let team: Team?
    }

    struct Layer: Identifiable {
        let id = UUID()
        let subject: Subject
        let artwork: SidebarPortraits.ReadyArtwork
    }

    private(set) var layers: [Layer] = []

    mutating func show(_ layer: Layer, crossfade: Bool) {
        if crossfade { layers.append(layer) }
        else { layers = [layer] }
    }

    mutating func finishFade(to id: UUID) {
        guard let index = layers.firstIndex(where: { $0.id == id }) else { return }
        // Once this layer is opaque, every layer underneath it can be released.
        layers.removeFirst(index)
    }
}

struct SidebarAnimatedPortrait: View {
    let clip: SidebarPortraitClip
    let poster: CGImage
    let playing: Bool

    @Environment(\.appearsActive) private var appearsActive
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var bitmap: CGImage?
    @State private var frameIndex = 0

    var body: some View {
        let shouldPlay = playing && appearsActive && !reduceMotion
        Image(decorative: bitmap ?? poster, scale: 1).resizable().interpolation(.high).scaledToFit()
            .task(id: shouldPlay) {
                if shouldPlay { await play() }
            }
    }

    private func play() async {
        let forward = clip.frames
        guard forward.count > 1 else { return }

        let cycle = clip.reverse ? forward + Array(forward.reversed()) : forward
        let clock = ContinuousClock()
        var deadline = clock.now
        var prefetchedFrom: String?
        var currentPage: BattlefieldAtlas.Sheet?
        var index = cycle.indices.contains(frameIndex) ? frameIndex : 0
        while !Task.isCancelled {
            let frame = cycle[index]
            let resource = frame.page.resource
            if prefetchedFrom != resource {
                let nextPage = cycle[index...].first { $0.page.resource != resource }?.page
                    ?? cycle.first?.page
                if let nextPage { SidebarPortraits.warm(nextPage.resource) }
                prefetchedFrom = resource
                currentPage = nil
            }
            if currentPage == nil { currentPage = await SidebarPortraits.page(resource) }
            guard !Task.isCancelled else { return }
            if let image = currentPage?.frame(columns: frame.page.columns, rows: frame.page.rows, index: frame.index) {
                bitmap = image
                frameIndex = index
            }
            let endpoint = index == forward.count - 1 || index == cycle.count - 1
            let hold = Duration.seconds(clip.frameSeconds + (endpoint ? clip.pauseSeconds : 0))
            deadline += hold
            if deadline <= clock.now { deadline = clock.now + hold }
            try? await clock.sleep(until: deadline)
            index = (index + 1) % cycle.count
        }
    }
}
