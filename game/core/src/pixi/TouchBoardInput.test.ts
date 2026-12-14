import { describe, expect, mock, test } from "bun:test";

import { TouchBoardInput, type TouchBoardView, type TouchPoint } from "./TouchBoardInput";

const fixture = (zoomAnchor?: () => TouchPoint) => {
    const taps = mock(() => {});
    const gestures = mock(() => {});
    let view: TouchBoardView = { zoom: 1, x: 0, y: 0 };
    const input = new TouchBoardInput({
        size: () => ({ width: 400, height: 300 }),
        zoomAnchor,
        toPoint: (point) => point,
        onTap: taps,
        onGesture: gestures,
        onView: (next) => {
            view = next;
        },
    });
    return { input, taps, gestures, view: () => view };
};

describe("touch battlefield gestures", () => {
    test("one quick tap fires once and suppresses its compatibility mouse click", () => {
        const { input, taps } = fixture();
        input.down(1, { x: 30, y: 50 }, 100);
        input.up(1, 160);
        input.up(1, 170);
        expect(taps).toHaveBeenCalledTimes(1);
        expect(taps).toHaveBeenCalledWith({ x: 30, y: 50 }, false);
        expect(input.ignoreMouse()).toBe(true);
        input.allowMouse();
        expect(input.ignoreMouse()).toBe(false);
    });
    test("long press inspects without issuing an ordinary action tap", () => {
        const { input, taps } = fixture();
        input.down(1, { x: 30, y: 50 }, 100);
        input.up(1, 700);
        expect(taps).toHaveBeenCalledTimes(1);
        expect(taps).toHaveBeenCalledWith({ x: 30, y: 50 }, true);
    });
    test("a pinch never becomes a tap when either finger lifts first", () => {
        const { input, taps, view } = fixture();
        input.down(1, { x: 100, y: 100 });
        input.down(2, { x: 200, y: 100 });
        input.move(2, { x: 300, y: 100 });
        expect(view().zoom).toBeCloseTo(2);
        input.up(1);
        input.move(2, { x: 320, y: 100 });
        input.up(2);
        expect(taps).not.toHaveBeenCalled();
        input.down(3, { x: 80, y: 80 });
        input.up(3);
        expect(taps).toHaveBeenCalledTimes(1);
    });
    test("dragging pans within bounds and never commits a board action", () => {
        const { input, taps, view } = fixture();
        input.zoomBy(2);
        input.down(1, { x: 100, y: 100 });
        input.move(1, { x: 1000, y: 1000 });
        input.up(1);
        expect(view()).toEqual({ zoom: 2, x: 200, y: 150 });
        expect(taps).not.toHaveBeenCalled();
    });
    test("repeated zoom buttons keep the battlefield anchor fixed instead of drifting toward the wall", () => {
        const anchor = { x: 170, y: 210 };
        const { input, view, taps } = fixture(() => anchor);
        const displayedAnchor = () => ({
            x: (anchor.x - 200) * view().zoom + 200 + view().x,
            y: (anchor.y - 150) * view().zoom + 150 + view().y,
        });
        input.zoomBy(2);
        expect(displayedAnchor()).toEqual(anchor);
        input.zoomBy(1.5);
        expect(view().zoom).toBe(3);
        expect(displayedAnchor()).toEqual(anchor);
        input.zoomBy(1 / 3);
        expect(view()).toEqual({ zoom: 1, x: 0, y: 0 });
        expect(taps).not.toHaveBeenCalled();
    });
    test("pinch zoom still follows the fingers rather than the zoom-button anchor", () => {
        const { input, view, taps } = fixture(() => ({ x: 170, y: 210 }));
        input.down(1, { x: 100, y: 100 });
        input.down(2, { x: 200, y: 100 });
        input.move(2, { x: 300, y: 100 });
        expect(view()).toEqual({ zoom: 2, x: 100, y: 50 });
        input.up(2);
        input.up(1);
        expect(taps).not.toHaveBeenCalled();
    });
    test("cancellation and camera reset discard contacts and pending gestures", () => {
        const { input, taps, view } = fixture();
        input.down(1, { x: 100, y: 100 });
        input.cancel();
        input.up(1);
        input.zoomBy(100);
        expect(view().zoom).toBe(3.5);
        input.reset();
        expect(view()).toEqual({ zoom: 1, x: 0, y: 0 });
        input.zoomBy(0.01);
        expect(view().zoom).toBe(1);
        expect(taps).not.toHaveBeenCalled();
    });
    test("a layout resize drops contacts without cancelling an already selected action", () => {
        const { input, taps, gestures } = fixture();
        input.down(1, { x: 100, y: 100 });
        input.reset(false);
        input.up(1);
        expect(taps).not.toHaveBeenCalled();
        expect(gestures).not.toHaveBeenCalled();
    });
});

describe("touch drags that carry a stack", () => {
    const dragFixture = (pickUp: boolean) => {
        const calls: string[] = [];
        let view: TouchBoardView = { zoom: 1, x: 0, y: 0 };
        const input = new TouchBoardInput({
            size: () => ({ width: 400, height: 300 }),
            toPoint: (point) => point,
            onTap: () => calls.push("tap"),
            onGesture: () => calls.push("gesture"),
            onView: (next) => {
                view = next;
            },
            onDragStart: (client) => {
                calls.push(`start ${client.x},${client.y}`);
                return pickUp;
            },
            onDrag: (client) => calls.push(`drag ${client.x},${client.y}`),
            onDrop: (client) => calls.push(`drop ${client.x},${client.y}`),
            onDragCancel: () => calls.push("cancel"),
        });
        return { input, calls, view: () => view };
    };
    test("a picked-up stack follows the finger and drops where it lifts, never as a tap", () => {
        const { input, calls } = dragFixture(true);
        input.down(1, { x: 100, y: 100 }, 0);
        input.move(1, { x: 104, y: 100 });
        input.move(1, { x: 130, y: 120 });
        input.move(1, { x: 160, y: 150 });
        input.up(1, 500);
        expect(calls).toEqual(["start 100,100", "drag 130,120", "drag 160,150", "drop 160,150"]);
    });
    test("a second finger abandons the drag and becomes a pinch", () => {
        const { input, calls } = dragFixture(true);
        input.down(1, { x: 100, y: 100 }, 0);
        input.move(1, { x: 130, y: 120 });
        input.down(2, { x: 200, y: 200 }, 50);
        input.up(1, 200);
        input.up(2, 210);
        expect(calls).toEqual(["start 100,100", "drag 130,120", "cancel", "gesture"]);
    });
    test("nothing to pick up: the drag pans as before", () => {
        const { input, calls } = dragFixture(false);
        input.down(1, { x: 100, y: 100 }, 0);
        input.move(1, { x: 130, y: 120 });
        input.up(1, 200);
        expect(calls).toEqual(["start 100,100", "gesture"]);
    });
});
