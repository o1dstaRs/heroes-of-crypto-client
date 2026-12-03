import AppKit
import SwiftUI

private struct SandboxCursorKey: EnvironmentKey {
    static let defaultValue: SandboxCursorController? = nil
}

extension EnvironmentValues {
    var sandboxCursor: SandboxCursorController? {
        get { self[SandboxCursorKey.self] }
        set { self[SandboxCursorKey.self] = newValue }
    }
}

@MainActor
final class SandboxCursorController {
    fileprivate weak var surface: SandboxCursorHost.Surface?
    private var board: SandboxCursorMode = .standard
    private var controls: [UUID: SandboxCursorMode] = [:]

    fileprivate var mode: SandboxCursorMode {
        if controls.values.contains(.help) { return .help }
        switch board {
        case .standard where !controls.isEmpty: return .interactive
        default: return board
        }
    }

    func setBoard(_ next: SandboxCursorMode) {
        let previous = mode
        board = next
        if mode != previous { surface?.cursorModeChanged() }
    }

    func setControl(_ id: UUID, mode next: SandboxCursorMode?) {
        let previous = mode
        controls[id] = next
        if mode != previous { surface?.cursorModeChanged() }
    }
}

struct SandboxCursorTarget: ViewModifier {
    var hovering: Bool? = nil
    var hoverMode: SandboxCursorMode = .interactive
    @Environment(\.sandboxCursor) private var cursor
    @Environment(\.isEnabled) private var enabled
    @State private var id = UUID()
    @State private var pointerInside = false

    func body(content: Content) -> some View {
        if let cursor {
            let mode = enabled && (hovering ?? pointerInside) ? hoverMode : nil
            Group {
                if hovering == nil {
                    content.onHover { pointerInside = $0 }
                } else {
                    content
                }
            }
            .onChange(of: mode, initial: true) { cursor.setControl(id, mode: mode) }
            .onDisappear { cursor.setControl(id, mode: nil) }
        } else {
            content
        }
    }
}

struct SandboxCursorHost: NSViewRepresentable {
    let controller: SandboxCursorController

    func makeNSView(context: Context) -> Surface {
        Surface(frame: .zero)
    }

    func updateNSView(_ view: Surface, context: Context) {
        guard view.controller !== controller else { return }
        if view.controller?.surface === view { view.controller?.surface = nil }
        controller.surface?.releaseCursor()
        view.controller = controller
        controller.surface = view
        view.cursorModeChanged()
    }

    static func dismantleNSView(_ view: Surface, coordinator: ()) {
        view.stopMonitoring()
        if view.controller?.surface === view { view.controller?.surface = nil }
        view.controller = nil
    }

    final class Surface: NSView {
        weak var controller: SandboxCursorController?
        private let cursorLayer = CALayer()
        private var tracking: NSTrackingArea?
        private var dragMonitor: Any?
        private var tracksPointer = false
        private var menuIsTracking = false
        private var displayedMode: SandboxCursorMode?
        private var artwork: SandboxCursorArtwork?

        override init(frame: NSRect) {
            super.init(frame: frame)
            wantsLayer = true
            cursorLayer.anchorPoint = .zero
            cursorLayer.isHidden = true
            layer?.addSublayer(cursorLayer)
        }

        required init?(coder: NSCoder) { nil }

        override func hitTest(_ point: NSPoint) -> NSView? { nil }

        override func viewWillMove(toWindow newWindow: NSWindow?) {
            if window !== newWindow { stopMonitoring() }
            super.viewWillMove(toWindow: newWindow)
        }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            guard let window, dragMonitor == nil else { return }
            let center = NotificationCenter.default
            for name in [NSWindow.didBecomeKeyNotification, NSWindow.didEndSheetNotification] {
                center.addObserver(self, selector: #selector(windowAvailable(_:)), name: name, object: window)
            }
            for name in [NSWindow.didResignKeyNotification, NSWindow.willBeginSheetNotification, NSWindow.willCloseNotification] {
                center.addObserver(self, selector: #selector(windowUnavailable(_:)), name: name, object: window)
            }
            center.addObserver(self, selector: #selector(menuOpened(_:)), name: NSMenu.didBeginTrackingNotification, object: nil)
            center.addObserver(self, selector: #selector(menuClosed(_:)), name: NSMenu.didEndTrackingNotification, object: nil)

            // The tracking area follows ordinary movement. Drag events still go to the control that started the drag.
            dragMonitor = NSEvent.addLocalMonitorForEvents(matching: [.leftMouseDown, .leftMouseDragged, .leftMouseUp]) { [weak self, weak window] event in
                if let window, event.window === window { self?.trackPointer(at: event.locationInWindow) }
                return event
            }
            cursorModeChanged()
        }

        func stopMonitoring() {
            if let dragMonitor { NSEvent.removeMonitor(dragMonitor) }
            dragMonitor = nil
            NotificationCenter.default.removeObserver(self)
            tracksPointer = false
            menuIsTracking = false
            releaseCursor()
        }

        @objc private func windowAvailable(_ notification: Notification) { cursorModeChanged() }
        @objc private func windowUnavailable(_ notification: Notification) { releaseCursor() }
        @objc private func menuOpened(_ notification: Notification) {
            menuIsTracking = true
            releaseCursor()
        }
        @objc private func menuClosed(_ notification: Notification) {
            menuIsTracking = false
            cursorModeChanged()
        }

        override func updateTrackingAreas() {
            super.updateTrackingAreas()
            if tracking == nil {
                let area = NSTrackingArea(rect: .zero, options: [.mouseEnteredAndExited, .mouseMoved, .activeInKeyWindow,
                                                                  .inVisibleRect, .enabledDuringMouseDrag], owner: self, userInfo: nil)
                addTrackingArea(area)
                tracking = area
            }
            cursorModeChanged()
        }

        override func mouseEntered(with event: NSEvent) {
            trackPointer(at: event.locationInWindow)
        }

        override func mouseExited(with event: NSEvent) {
            tracksPointer = false
            releaseCursor()
        }

        override func mouseMoved(with event: NSEvent) {
            trackPointer(at: event.locationInWindow)
        }

        func cursorModeChanged() {
            // Mode changes and layouts alone must never steal the cursor back from a native popover.
            guard tracksPointer, let window else { return }
            refreshCursor(at: window.mouseLocationOutsideOfEventStream)
        }

        private func trackPointer(at point: NSPoint) {
            tracksPointer = true
            refreshCursor(at: point)
        }

        private func refreshCursor(at point: NSPoint) {
            guard let controller, controller.surface === self, let window, window.isKeyWindow,
                  !menuIsTracking, window.attachedSheet == nil, window.contentLayoutRect.contains(point),
                  !isOverEditableText(at: point, in: window) else {
                releaseCursor()
                return
            }
            let local = convert(point, from: nil)
            guard visibleRect.contains(local) else {
                releaseCursor()
                return
            }
            let mode = controller.mode
            let newArt = mode != displayedMode
            if newArt { artwork = SandboxCursorArtwork.art(for: mode) }
            displayedMode = mode
            guard let artwork else {
                releaseCursor()
                return
            }

            CATransaction.begin()
            CATransaction.setDisableActions(true)
            if newArt {
                cursorLayer.contents = artwork.image
                cursorLayer.bounds = CGRect(origin: .zero, size: artwork.size)
            }
            cursorLayer.position = CGPoint(x: local.x - artwork.hotSpot.x, y: local.y + artwork.hotSpot.y - artwork.size.height)
            if cursorLayer.isHidden {
                // AppKit can still set its current cursor underneath the overlay. Keep it hidden until we hand control back.
                NSCursor.hide()
                cursorLayer.isHidden = false
            }
            CATransaction.commit()
        }

        private func isOverEditableText(at point: NSPoint, in window: NSWindow) -> Bool {
            guard let content = window.contentView else { return false }
            var hit = content.hitTest(content.superview?.convert(point, from: nil) ?? point)
            while let view = hit {
                if let field = view as? NSTextField, field.isEnabled && field.isEditable { return true }
                if let editor = view as? NSTextView, editor.isEditable { return true }
                hit = view.superview
            }
            return false
        }

        func releaseCursor() {
            guard !cursorLayer.isHidden else { return }
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            cursorLayer.isHidden = true
            CATransaction.commit()
            NSCursor.unhide()
        }
    }
}

@MainActor
private struct SandboxCursorArtwork {
    let image: CGImage
    let size: CGSize
    let hotSpot: CGPoint

    private static var cache: [SandboxCursorMode: Self] = [:]

    static func art(for mode: SandboxCursorMode) -> Self? {
        if let artwork = cache[mode] { return artwork }
        let (asset, fallback): (String, NSCursor) = switch mode {
        case .standard, .help: ("cursor_default", .arrow)
        case .interactive: ("cursor_interactive_point_x", .pointingHand)
        case .melee: ("cursor_melee", .crosshair)
        case .ranged: ("cursor_ranged", .crosshair)
        case .magic: ("cursor_magic", .crosshair)
        }
        let authored: Self? = if mode == .help, let arrow = art(for: .standard) {
            help(arrow)
        } else if let bitmap = BattleResources.cgImage(asset) {
            if case let .melee(direction) = mode { sword(bitmap, direction: direction) }
            else { Self(image: bitmap, size: CGSize(width: bitmap.width, height: bitmap.height), hotSpot: .zero) }
        } else {
            nil
        }
        if let authored {
            cache[mode] = authored
            return authored
        }
        var rect = CGRect(origin: .zero, size: fallback.image.size)
        guard let image = fallback.image.cgImage(forProposedRect: &rect, context: nil, hints: nil) else { return nil }
        let artwork = Self(image: image, size: rect.size, hotSpot: fallback.hotSpot)
        cache[mode] = artwork
        return artwork
    }

    private static func help(_ arrow: Self) -> Self {
        let badgeSide: CGFloat = 19
        let badgeX = max(0, arrow.size.width - 3)
        let size = CGSize(width: badgeX + badgeSide, height: max(arrow.size.height, badgeSide))
        let badge = BattleResources.cgImage("icon_question_mark_128")
        let cursor = NSImage(size: size, flipped: false) { bounds in
            guard let context = NSGraphicsContext.current?.cgContext else { return false }
            context.interpolationQuality = .high
            context.draw(arrow.image, in: CGRect(x: 0, y: bounds.height - arrow.size.height,
                                                 width: arrow.size.width, height: arrow.size.height))
            if let badge {
                context.draw(badge, in: CGRect(x: badgeX, y: 0, width: badgeSide, height: badgeSide))
            } else {
                NSAttributedString(string: "?", attributes: [
                    .font: NSFont.systemFont(ofSize: 15, weight: .bold), .foregroundColor: NSColor.systemYellow,
                    .strokeColor: NSColor.black, .strokeWidth: -8,
                ]).draw(at: CGPoint(x: badgeX + 3, y: 0))
            }
            return true
        }
        guard let image = cursor.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return arrow }
        return Self(image: image, size: size, hotSpot: arrow.hotSpot)
    }

    private static func sword(_ bitmap: CGImage, direction: SandboxCursorMode.MeleeDirection) -> Self? {
        // The source points from the lower right to the upper left. Keep its blade tip on the click point.
        let size = CGSize(width: bitmap.width, height: bitmap.height)
        let rotation = CGAffineTransform(rotationAngle: direction.angle - atan2(23, -18))
        let source = CGRect(origin: .zero, size: size)
        let bounds = source.applying(rotation).integral
        let tip = CGPoint(x: 0, y: size.height).applying(rotation)
        let hotspot = CGPoint(x: min(bounds.width - 1, (tip.x - bounds.minX).rounded()),
                              y: min(bounds.height - 1, (bounds.maxY - tip.y).rounded()))
        guard let canvas = CGContext(data: nil, width: Int(bounds.width), height: Int(bounds.height),
                                     bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                     bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        canvas.translateBy(x: -bounds.minX, y: -bounds.minY)
        canvas.concatenate(rotation)
        canvas.draw(bitmap, in: source)
        guard let rotated = canvas.makeImage() else { return nil }
        return Self(image: rotated, size: bounds.size, hotSpot: hotspot)
    }
}
