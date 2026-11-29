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
    private var controls: Set<UUID> = []

    fileprivate var mode: SandboxCursorMode {
        switch board {
        case .melee, .ranged, .magic: board
        case .standard, .interactive: controls.isEmpty ? board : .interactive
        }
    }

    func setBoard(_ next: SandboxCursorMode) {
        let previous = mode
        board = next
        if mode != previous { surface?.cursorModeChanged() }
    }

    func setControl(_ id: UUID, hovering: Bool) {
        let previous = mode
        if hovering { controls.insert(id) }
        else { controls.remove(id) }
        if mode != previous { surface?.cursorModeChanged() }
    }
}

struct SandboxCursorTarget: ViewModifier {
    var hovering: Bool? = nil
    @Environment(\.sandboxCursor) private var cursor
    @Environment(\.isEnabled) private var enabled
    @State private var id = UUID()
    @State private var pointerInside = false

    func body(content: Content) -> some View {
        if let cursor {
            let active = enabled && (hovering ?? pointerInside)
            Group {
                if hovering == nil {
                    content.onHover { pointerInside = $0 }
                } else {
                    content
                }
            }
            .onChange(of: active, initial: true) { cursor.setControl(id, hovering: active) }
            .onDisappear { cursor.setControl(id, hovering: false) }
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
        view.controller = controller
        controller.surface = view
        view.cursorModeChanged()
    }

    static func dismantleNSView(_ view: Surface, coordinator: ()) {
        view.releaseCursor()
        if view.controller?.surface === view { view.controller?.surface = nil }
        view.controller = nil
    }

    final class Surface: NSView {
        weak var controller: SandboxCursorController?
        private var tracking: NSTrackingArea?
        private weak var cursorWindow: NSWindow?
        private var restoresCursorRects = false
        private var installed: NSCursor?

        override func hitTest(_ point: NSPoint) -> NSView? { nil }

        override func viewWillMove(toWindow newWindow: NSWindow?) {
            if window !== newWindow {
                releaseCursor()
                NotificationCenter.default.removeObserver(self, name: NSWindow.didBecomeKeyNotification, object: window)
                NotificationCenter.default.removeObserver(self, name: NSWindow.didResignKeyNotification, object: window)
            }
            super.viewWillMove(toWindow: newWindow)
        }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            guard let window else { return }
            let center = NotificationCenter.default
            center.addObserver(self, selector: #selector(windowBecameKey(_:)),
                               name: NSWindow.didBecomeKeyNotification, object: window)
            center.addObserver(self, selector: #selector(windowResignedKey(_:)),
                               name: NSWindow.didResignKeyNotification, object: window)
            cursorModeChanged()
        }

        @objc private func windowBecameKey(_ notification: Notification) {
            cursorModeChanged()
        }

        @objc private func windowResignedKey(_ notification: Notification) {
            releaseCursor()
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
            refreshCursor(at: event.locationInWindow)
        }

        override func mouseExited(with event: NSEvent) {
            cursorModeChanged()
        }

        override func mouseMoved(with event: NSEvent) {
            refreshCursor(at: event.locationInWindow)
        }

        func cursorModeChanged() {
            guard let window else { return }
            refreshCursor(at: window.mouseLocationOutsideOfEventStream)
        }

        private func refreshCursor(at point: NSPoint) {
            guard let controller, controller.surface === self, let window, window.isKeyWindow,
                  window.attachedSheet == nil, window.contentLayoutRect.contains(point),
                  visibleRect.contains(convert(point, from: nil)) else {
                releaseCursor()
                return
            }
            if cursorWindow !== window {
                // A custom cursor and the hosting view's default rectangles would otherwise keep
                // replacing one another as SwiftUI redraws the battlefield under a stationary pointer.
                restoresCursorRects = window.areCursorRectsEnabled
                if restoresCursorRects { window.disableCursorRects() }
                cursorWindow = window
            }
            let cursor = isOverEditableText(at: point, in: window) ? NSCursor.iBeam
                : SandboxCursorArtwork.cursor(for: controller.mode)
            if NSCursor.current !== cursor { cursor.set() }
            installed = cursor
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
            guard let window = cursorWindow else { return }
            cursorWindow = nil
            if restoresCursorRects { window.enableCursorRects() }
            restoresCursorRects = false
            if let installed, window.isKeyWindow, NSCursor.current === installed {
                NSCursor.arrow.set()
            }
            installed = nil
        }
    }
}

@MainActor
enum SandboxCursorArtwork {
    private static var cache: [SandboxCursorMode: NSCursor] = [:]

    static func cursor(for mode: SandboxCursorMode) -> NSCursor {
        if let cursor = cache[mode] { return cursor }
        let (asset, fallback): (String, NSCursor) = switch mode {
        case .standard: ("cursor_default", .arrow)
        case .interactive: ("cursor_interactive_point_x", .pointingHand)
        case .melee: ("cursor_melee", .crosshair)
        case .ranged: ("cursor_ranged", .crosshair)
        case .magic: ("cursor_magic", .crosshair)
        }
        guard let bitmap = BattleResources.cgImage(asset) else { return fallback }
        let size = CGSize(width: bitmap.width, height: bitmap.height)
        let cursor = if case let .melee(direction) = mode {
            sword(bitmap, size: size, direction: direction) ?? fallback
        } else {
            NSCursor(image: NSImage(cgImage: bitmap, size: size), hotSpot: .zero)
        }
        cache[mode] = cursor
        return cursor
    }

    private static func sword(_ bitmap: CGImage, size: CGSize, direction: SandboxCursorMode.MeleeDirection) -> NSCursor? {
        // The source points from the lower right to the upper left. Keep its blade tip on the click point.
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
        return NSCursor(image: NSImage(cgImage: rotated, size: bounds.size), hotSpot: hotspot)
    }
}
