import { expect, test } from "bun:test";
import { Container } from "pixi.js";

import { PixiApp } from "./PixiApp";
import { touchViewStageTransform } from "./touchView";

const W = 844;
const H = 390;

test("the stage transform is the old canvas CSS zoom: translate(x, y) scale(zoom) about the centre", () => {
    const view = { zoom: 2.5, x: -40, y: 25 };
    const stage = touchViewStageTransform(view, W, H);
    for (const p of [
        { x: 0, y: 0 },
        { x: W / 2, y: H / 2 },
        { x: 700, y: 90 },
    ]) {
        const css = { x: W / 2 + (p.x - W / 2) * view.zoom + view.x, y: H / 2 + (p.y - H / 2) * view.zoom + view.y };
        expect(stage.x + stage.scale * p.x).toBeCloseTo(css.x);
        expect(stage.y + stage.scale * p.y).toBeCloseTo(css.y);
    }
    expect(touchViewStageTransform({ zoom: 1, x: 0, y: 0 }, W, H)).toEqual({ scale: 1, x: 0, y: 0 });
});

/** A PixiApp with just the transforms screenToWorld/worldToScreen read; the board is mirrored and fitted. */
const transformsOnly = () => {
    const app = new PixiApp();
    const stage = new Container();
    const camera = new Container();
    camera.scale.set(0.31, 0.27);
    camera.position.set(420, 300);
    const boardRoot = new Container();
    boardRoot.x = W;
    boardRoot.scale.x = -1;
    Object.assign(app, { app: { renderer: { screen: { width: W, height: H } } }, stage, camera, boardRoot });
    return { app, stage };
};

test("with a touch zoom, the world point under a finger and the screen point of a world point stay inverse", () => {
    const { app, stage } = transformsOnly();
    const centreWorld = app.screenToWorld(W / 2, H / 2);
    const unzoomed = app.screenToWorld(600, 120);
    app.setTouchView({ zoom: 2, x: 30, y: -10 });
    expect(stage.scale.x).toBe(2);
    for (const screen of [
        { x: 600, y: 120 },
        { x: 12, y: 377 },
    ]) {
        const world = app.screenToWorld(screen.x, screen.y);
        const back = app.worldToScreen(world.x, world.y);
        expect(back.x).toBeCloseTo(screen.x);
        expect(back.y).toBeCloseTo(screen.y);
    }
    // The finger now at the zoomed spot of (600, 120) touches what (600, 120) touched before the zoom.
    const zoomedScreen = { x: W / 2 + (600 - W / 2) * 2 + 30, y: H / 2 + (120 - H / 2) * 2 - 10 };
    const sameWorld = app.screenToWorld(zoomedScreen.x, zoomedScreen.y);
    expect(sameWorld.x).toBeCloseTo(unzoomed.x);
    expect(sameWorld.y).toBeCloseTo(unzoomed.y);
    app.setTouchView({ zoom: 1, x: 0, y: 0 });
    expect(app.screenToWorld(W / 2, H / 2)).toEqual(centreWorld);
});
