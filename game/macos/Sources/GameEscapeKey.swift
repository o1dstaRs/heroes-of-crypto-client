import AppKit
import Carbon.HIToolbox
import SwiftUI
import WebKit

/// Handles Escape before the game window's default fullscreen exit.
struct GameEscapeKey: NSViewRepresentable {
    var webView: WKWebView? = nil
    let perform: () -> Void

    func makeNSView(context: Context) -> EventView { EventView() }

    func updateNSView(_ view: EventView, context: Context) {
        view.webView = webView
        view.perform = perform
    }

    static func dismantleNSView(_ view: EventView, coordinator: ()) {
        view.stopMonitoring()
    }

    final class EventView: NSView {
        weak var webView: WKWebView?
        var perform: (() -> Void)?
        private var monitor: Any?
        private let webEvents = NSHashTable<NSEvent>(options: [.weakMemory, .objectPointerPersonality])

        override func hitTest(_ point: NSPoint) -> NSView? { nil }

        override func viewDidMoveToWindow() {
            super.viewDidMoveToWindow()
            stopMonitoring()
            guard window != nil else { return }
            monitor = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { [weak self] event in
                guard let self, let window = self.window, window.isKeyWindow,
                      (event.window ?? NSApp.keyWindow) === window,
                      event.keyCode == UInt16(kVK_Escape),
                      event.modifierFlags.isDisjoint(with: [.command, .control, .option]) else { return event }
                // WebKit resends the same event to AppKit if the page didn't consume it.
                guard !self.webEvents.contains(event) else { return nil }
                if let webView = self.webView, webView.window === window {
                    self.webEvents.add(event)
                    webView.keyDown(with: event)
                } else if !event.isARepeat {
                    self.perform?()
                }
                return nil
            }
        }

        func stopMonitoring() {
            if let monitor { NSEvent.removeMonitor(monitor) }
            monitor = nil
        }
    }
}
