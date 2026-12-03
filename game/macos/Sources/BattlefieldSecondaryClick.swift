import AppKit
import SwiftUI

/// Routes board modifiers and leaves unhandled primary events to SwiftUI.
struct BattlefieldSecondaryClick: NSViewRepresentable {
    enum PrimaryEvent {
        case press(CGPoint, shift: Bool)
        case drag(CGPoint)
        case release(CGPoint)
        case cancel
    }

    let enabled: Bool
    let pointerMoved: (CGPoint?, Bool) -> Void
    let rotateFireWall: (() -> Void)?
    let primary: (PrimaryEvent) -> Bool
    let inspect: (CGPoint) -> Bool

    func makeNSView(context: Context) -> EventView { EventView() }

    func updateNSView(_ view: EventView, context: Context) {
        let resumed = enabled && view.inspect == nil
        view.pointerMoved = pointerMoved
        view.inspect = enabled ? inspect : nil
        view.primary = enabled ? primary : nil
        view.rotateFireWall = rotateFireWall
        if resumed { view.refreshPointerAfterLayout() }
    }

    static func dismantleNSView(_ view: EventView, coordinator: ()) {
        view.pointerMoved = nil
        view.stopMonitoring()
    }

    final class EventView: NSView {
        var pointerMoved: ((CGPoint?, Bool) -> Void)?
        var inspect: ((CGPoint) -> Bool)?
        var primary: ((PrimaryEvent) -> Bool)?
        var rotateFireWall: (() -> Void)?
        private var tracking: NSTrackingArea?
        private var monitor: Any?
        private var shiftDown = false
        private var capturesPrimary = false

        override var isFlipped: Bool { true }
        override func hitTest(_ point: NSPoint) -> NSView? { nil }

        override func updateTrackingAreas() {
            super.updateTrackingAreas()
            if tracking == nil {
                let area = NSTrackingArea(rect: .zero, options: [.mouseMoved, .mouseEnteredAndExited, .activeInKeyWindow, .inVisibleRect],
                                          owner: self, userInfo: nil)
                addTrackingArea(area)
                tracking = area
            }
        }

        override func mouseEntered(with event: NSEvent) { mouseMoved(with: event) }

        override func mouseMoved(with event: NSEvent) {
            updatePointer(at: event.locationInWindow, shift: event.modifierFlags.contains(.shift))
        }

        override func mouseExited(with event: NSEvent) { pointerMoved?(nil, false) }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            stopMonitoring()
            let center = NotificationCenter.default
            center.removeObserver(self, name: NSWindow.didBecomeKeyNotification, object: nil)
            center.removeObserver(self, name: NSWindow.didResignKeyNotification, object: nil)
            guard let window else { return }
            center.addObserver(self, selector: #selector(windowBecameKey(_:)), name: NSWindow.didBecomeKeyNotification, object: window)
            center.addObserver(self, selector: #selector(windowResignedKey(_:)), name: NSWindow.didResignKeyNotification, object: window)
            shiftDown = NSEvent.modifierFlags.contains(.shift)
            monitor = NSEvent.addLocalMonitorForEvents(
                matching: [.rightMouseDown, .leftMouseDown, .leftMouseDragged, .leftMouseUp, .flagsChanged]
            ) { [weak self] event in
                guard let self, let window = self.window else { return event }
                if event.type == .flagsChanged {
                    guard window.isKeyWindow, event.window == nil || event.window === window else { return event }
                    let pressed = event.modifierFlags.contains(.shift)
                    let wentDown = pressed && !self.shiftDown
                    self.shiftDown = pressed
                    if wentDown { self.rotateFireWall?() }
                    return event
                }
                return event.window === window ? self.routeClick(event) : event
            }
        }

        func routeClick(_ event: NSEvent) -> NSEvent? {
            let point = convert(event.locationInWindow, from: nil)
            // Once a Shift press owns the gesture, consume its drag and release even if Shift was released first.
            if capturesPrimary, event.type == .leftMouseDragged || event.type == .leftMouseUp {
                if event.type == .leftMouseUp {
                    capturesPrimary = false
                    _ = primary?(.release(point))
                } else {
                    _ = primary?(.drag(point))
                }
                return nil
            }
            guard event.type == .leftMouseDown || event.type == .rightMouseDown, visibleRect.contains(point) else { return event }
            let controlClick = event.type == .leftMouseDown && event.modifierFlags.contains(.control)
            if event.type == .rightMouseDown || controlClick {
                guard let inspect else { return event }
                return inspect(point) || controlClick ? nil : event
            }
            capturesPrimary = primary?(.press(point, shift: event.modifierFlags.contains(.shift))) == true
            return capturesPrimary ? nil : event
        }

        @objc private func windowBecameKey(_ notification: Notification) {
            shiftDown = NSEvent.modifierFlags.contains(.shift)
            if let window { updatePointer(at: window.mouseLocationOutsideOfEventStream) }
        }

        @objc private func windowResignedKey(_ notification: Notification) {
            capturesPrimary = false
            _ = primary?(.cancel)
            pointerMoved?(nil, false)
        }

        func refreshPointerAfterLayout() {
            // Resuming board input may leave the pointer still over the same unit.
            DispatchQueue.main.async { [weak self] in
                guard let self, inspect != nil, let window, window.isKeyWindow else { return }
                updatePointer(at: window.mouseLocationOutsideOfEventStream)
            }
        }

        private func updatePointer(at location: NSPoint, shift: Bool = false) {
            let point = convert(location, from: nil)
            pointerMoved?(visibleRect.contains(point) ? point : nil, shift)
        }

        func stopMonitoring() {
            if let monitor { NSEvent.removeMonitor(monitor) }
            monitor = nil
            capturesPrimary = false
        }
    }
}
