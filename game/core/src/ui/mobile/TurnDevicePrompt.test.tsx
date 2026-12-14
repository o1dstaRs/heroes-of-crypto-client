import { describe, expect, test } from "bun:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { TurnDevicePrompt, turnDeviceRoute } from "./TurnDevicePrompt";

const IPHONE_CHROME =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1";
const IPAD_DESKTOP_MODE =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile";

describe("turn-device prompt", () => {
    test("points iPhone and iPad players at Portrait Orientation Lock, whatever the page can lock", () => {
        expect(turnDeviceRoute(IPHONE_CHROME, 5, true)).toBe("ios");
        expect(turnDeviceRoute(IPAD_DESKTOP_MODE, 5, false)).toBe("ios");
    });

    test("offers a landscape lock where the browser has one, and auto-rotate otherwise", () => {
        expect(turnDeviceRoute(ANDROID, 5, true)).toBe("lock");
        expect(turnDeviceRoute(ANDROID, 5, false)).toBe("auto-rotate");
        // A desktop Mac without touch is not an iPad.
        expect(turnDeviceRoute(IPAD_DESKTOP_MODE, 0, false)).toBe("auto-rotate");
    });

    test("renders a labelled dialog with the turn instruction", () => {
        const html = renderToStaticMarkup(<TurnDevicePrompt />);
        expect(html).toContain('role="dialog"');
        expect(html).toContain('aria-labelledby="hoc-turn-device-title"');
        expect(html).toContain("Turn your device sideways");
    });
});
