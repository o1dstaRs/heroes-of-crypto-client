import { describe, expect, mock, test } from "bun:test";

import { PixiGameManager } from "./PixiGameManager";
import type { PixiScene } from "./PixiScene";
import type { TouchBoardInput, TouchBoardView } from "./TouchBoardInput";
import { touchViewStageTransform } from "./touchView";
import { VisibleButtonState } from "../scenes/VisibleState";
import { GAME_VIEWPORT_CHANGED, resolveGameViewport } from "../viewport/gameViewport";

describe("touch action confirmations", () => {
    test("a preview cannot execute until explicitly confirmed and only executes once", () => {
        const manager = new PixiGameManager();
        manager.m_scene = { getTouchInteractionKey: () => "turn-1" } as unknown as PixiScene;
        const run = mock(() => {});
        manager.RequestTouchConfirmation("Confirm action", run);
        expect(run).not.toHaveBeenCalled();
        expect(manager.GetTouchActionLabel()).toBe("Confirm action");
        manager.ConfirmTouchAction();
        manager.ConfirmTouchAction();
        expect(run).toHaveBeenCalledTimes(1);
        expect(manager.GetTouchActionLabel()).toBeNull();
    });
    test("a changed turn, selection or scene invalidates the pending action", () => {
        const manager = new PixiGameManager();
        let key = "turn-1";
        manager.m_scene = { getTouchInteractionKey: () => key } as unknown as PixiScene;
        const run = mock(() => {});
        manager.RequestTouchConfirmation("Ready placement?", run);
        key = "turn-2";
        manager.ConfirmTouchAction();
        manager.RequestTouchConfirmation("Split selected stack?", run);
        manager.m_scene = { getTouchInteractionKey: () => key } as unknown as PixiScene;
        manager.ConfirmTouchAction();
        expect(run).not.toHaveBeenCalled();
    });
    test("cancelling or replacing a preview never executes the abandoned action", () => {
        const manager = new PixiGameManager();
        manager.m_scene = { getTouchInteractionKey: () => "turn-1" } as unknown as PixiScene;
        const abandoned = mock(() => {});
        const selected = mock(() => {});
        manager.RequestTouchConfirmation("Move", abandoned);
        manager.CancelTouchAction();
        manager.ConfirmTouchAction();
        manager.RequestTouchConfirmation("Move", abandoned);
        manager.RequestTouchConfirmation("Attack", selected);
        manager.ConfirmTouchAction();
        expect(abandoned).not.toHaveBeenCalled();
        expect(selected).toHaveBeenCalledTimes(1);
    });
    test("each preview owns its anchor and a toolbar confirmation does not reuse a board location", () => {
        const manager = new PixiGameManager();
        manager.m_scene = { getTouchInteractionKey: () => "turn-1" } as unknown as PixiScene;
        const anchor = { x: 500, y: 300 };
        manager.RequestTouchConfirmation("Attack", () => {}, anchor);
        anchor.x = 0;
        const first = manager.GetTouchActionPreview()!;
        expect(first.anchor).toEqual({ x: 500, y: 300 });
        first.anchor!.y = 0;
        expect(manager.GetTouchActionPreview()!.anchor).toEqual({ x: 500, y: 300 });
        manager.RequestTouchConfirmation("Attack", () => {}, { x: 700, y: 200 });
        expect(manager.GetTouchActionPreview()!.anchor).toEqual({ x: 700, y: 200 });
        manager.RequestTouchConfirmation("Ready placement?", () => {});
        expect(manager.GetTouchActionPreview()).toEqual({ label: "Ready placement?" });
        manager.CancelTouchAction();
        expect(manager.GetTouchActionPreview()).toBeNull();
    });
});

const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 844, height: 390 };

function touchFixture(zoom: number, label: string | null, physical = TABLET) {
    const prior = ["window", "document"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
    const viewport = resolveGameViewport(physical.width, physical.height, true, true);
    const bodyRect = { left: 0, top: 0, ...physical };
    const window = Object.assign(new EventTarget(), {
        innerWidth: physical.width,
        innerHeight: physical.height,
        location: { pathname: "/" },
        matchMedia: () => ({ matches: true }),
    });
    const document = Object.assign(new EventTarget(), {
        documentElement: { clientWidth: physical.width, clientHeight: physical.height },
        body: { getBoundingClientRect: () => bodyRect },
    });
    Object.defineProperty(globalThis, "window", { configurable: true, value: window });
    Object.defineProperty(globalThis, "document", { configurable: true, value: document });
    const canvas = Object.assign(new EventTarget(), {
        width: viewport.width,
        height: viewport.height,
        style: {},
        getBoundingClientRect: () => bodyRect,
    });
    const wrapper = Object.assign(new EventTarget(), {
        clientWidth: viewport.width,
        clientHeight: viewport.height,
        getBoundingClientRect: () => bodyRect,
    });
    const scene = {
        getTouchInteractionKey: () => "turn-1",
        getTouchConfirmationLabel: () => label,
        isTouchInspectionOnly: () => false,
        clearLocalAimTarget: () => {},
        MouseMove: mock((_point: { x: number; y: number }, _drag: boolean) => {}),
        MouseDown: mock((_point: { x: number; y: number }) => {}),
        MouseUp: mock(() => {}),
        beginTouchDrag: mock((_point: { x: number; y: number }) => true),
        endTouchDrag: mock((_point: { x: number; y: number }) => {}),
        sc_selectedUnitProperties: { amount_alive: 0 },
        deleteObject: mock(() => {}),
        cloneObject: mock((_amount: number) => false),
    };
    // The renderer carries the touch zoom: the world point under a finger undoes the stage transform.
    let view: TouchBoardView = { zoom: 1, x: 0, y: 0 };
    const pixiApp = {
        setTouchView: (next: TouchBoardView) => {
            view = next;
        },
        screenToWorld: (x: number, y: number) => {
            const stage = touchViewStageTransform(view, viewport.width, viewport.height);
            return { x: (x - stage.x) / stage.scale, y: (y - stage.y) / stage.scale };
        },
    };
    const manager = new PixiGameManager();
    Object.assign(manager, { m_scene: scene, pixiApp, UpdateHoverInfo: () => {} });
    Reflect.get(manager, "installTouchBoardInput").call(manager, canvas, wrapper);
    const input = Reflect.get(manager, "touchBoardInput") as TouchBoardInput;
    if (zoom !== 1) Reflect.get(input, "setView").call(input, { zoom, x: 0, y: 0 });
    const anchor = { x: viewport.width * 0.7, y: viewport.height * 0.4 };
    return {
        manager,
        scene,
        input,
        anchor,
        viewport,
        window,
        view: () => view,
        tap: () => {
            input.down(1, anchor, 0);
            input.up(1, 50);
        },
        restore: () => {
            for (const [key, descriptor] of prior) {
                if (descriptor) Object.defineProperty(globalThis, key, descriptor);
                else Reflect.deleteProperty(globalThis, key);
            }
        },
    };
}

test("a touch placement tap executes immediately once without creating a confirmation", () => {
    const f = touchFixture(1, null);
    try {
        f.tap();
        expect(f.scene.MouseDown).toHaveBeenCalledTimes(1);
        expect(f.scene.MouseUp).toHaveBeenCalledTimes(1);
        expect(f.manager.GetTouchActionPreview()).toBeNull();
    } finally {
        f.restore();
    }
});

test.each([
    ["tablet", TABLET],
    ["phone", PHONE],
])("zoomed combat anchors to the page while executing the exact canvas target (%s)", (_device, physical) => {
    const f = touchFixture(2, "Confirm action", physical);
    try {
        f.tap();
        expect(f.scene.MouseDown).not.toHaveBeenCalled();
        expect(f.manager.GetTouchActionPreview()!.anchor!.x).toBeCloseTo(f.anchor.x);
        expect(f.manager.GetTouchActionPreview()!.anchor!.y).toBeCloseTo(f.anchor.y);
        f.manager.ConfirmTouchAction();
        const point = f.scene.MouseDown.mock.calls[0][0] as { x: number; y: number };
        expect(point.x).toBeCloseTo(f.viewport.width / 2 + (f.anchor.x - f.viewport.width / 2) / 2);
        expect(point.y).toBeCloseTo(f.viewport.height / 2 + (f.anchor.y - f.viewport.height / 2) / 2);
        expect(f.scene.MouseDown).toHaveBeenCalledTimes(1);
    } finally {
        f.restore();
    }
});

test.each(["zoom", "resize", "orientation"])(
    "%s discards a board preview instead of confirming an obsolete location",
    (change) => {
        const f = touchFixture(1, "Cast spell");
        try {
            f.tap();
            if (change === "zoom") f.input.zoomBy(2);
            else f.window.dispatchEvent(new Event(change === "resize" ? "resize" : GAME_VIEWPORT_CHANGED));
            expect(f.manager.GetTouchActionPreview()).toBeNull();
            f.manager.ConfirmTouchAction();
            expect(f.scene.MouseDown).not.toHaveBeenCalled();
        } finally {
            f.restore();
        }
    },
);

test.each(["Next", "Hourglass", "TimeDenial", "LuckShield", "AI"])(
    "the %s turn button acts on the first touch tap and drops a pending board preview",
    (button) => {
        const f = touchFixture(1, "Confirm action", PHONE);
        try {
            const propagate = mock((_name: string, _state: VisibleButtonState) => {});
            Object.assign(f.scene, { propagateButtonClicked: propagate });
            f.tap();
            expect(f.manager.GetTouchActionPreview()?.label).toBe("Confirm action");
            f.manager.PropagateButtonClicked(button, VisibleButtonState.FIRST);
            expect(propagate).toHaveBeenCalledTimes(1);
            expect(propagate).toHaveBeenCalledWith(button, VisibleButtonState.FIRST);
            expect(f.manager.GetTouchActionPreview()).toBeNull();
            f.manager.ConfirmTouchAction();
            expect(f.scene.MouseDown).not.toHaveBeenCalled();
        } finally {
            f.restore();
        }
    },
);

test("a finger dragging a placed stack carries it to the drop cell without panning or confirming", () => {
    const f = touchFixture(1, null, PHONE);
    try {
        const end = { x: f.anchor.x - 60, y: f.anchor.y + 40 };
        f.input.down(1, f.anchor, 0);
        f.input.move(1, { x: f.anchor.x - 20, y: f.anchor.y + 10 });
        f.input.move(1, end);
        f.input.up(1, 400);
        expect(f.scene.beginTouchDrag).toHaveBeenCalledTimes(1);
        const start = f.scene.beginTouchDrag.mock.calls[0][0];
        expect(start.x).toBeCloseTo(f.anchor.x);
        expect(start.y).toBeCloseTo(f.anchor.y);
        const drop = f.scene.endTouchDrag.mock.calls[0][0];
        expect([drop.x, drop.y]).toEqual([end.x, end.y]);
        expect(f.scene.endTouchDrag).toHaveBeenCalledTimes(1);
        expect(f.scene.MouseMove.mock.calls.at(-1)![0]).toEqual(end);
        expect(f.scene.MouseDown).not.toHaveBeenCalled();
        expect(f.manager.GetTouchActionPreview()).toBeNull();
        expect(f.view()).toEqual({ zoom: 1, x: 0, y: 0 });
    } finally {
        f.restore();
    }
});

test("a drag that starts on nothing the scene can pick up stays a board gesture", () => {
    const f = touchFixture(1, null, PHONE);
    try {
        f.scene.beginTouchDrag.mockImplementation(() => false);
        f.input.down(1, f.anchor, 0);
        f.input.move(1, { x: f.anchor.x - 40, y: f.anchor.y });
        f.input.up(1, 300);
        expect(f.scene.beginTouchDrag).toHaveBeenCalledTimes(1);
        expect(f.scene.endTouchDrag).not.toHaveBeenCalled();
        expect(f.scene.MouseDown).not.toHaveBeenCalled();
    } finally {
        f.restore();
    }
});

test("pre-fight stack edits run at once on touch: no confirmation for splitting or removing", () => {
    const f = touchFixture(1, null, PHONE);
    try {
        f.manager.Split(3);
        f.manager.Delete();
        expect(f.scene.cloneObject).toHaveBeenCalledWith(3);
        expect(f.scene.deleteObject).toHaveBeenCalledTimes(1);
        expect(f.manager.GetTouchActionPreview()).toBeNull();
    } finally {
        f.restore();
    }
});
