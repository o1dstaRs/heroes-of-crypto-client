import {
    AbilityFactory,
    EffectFactory,
    GridConstants,
    GridSettings,
    HoCConfig,
    TeamVals,
    Unit,
    UnitVals,
} from "@heroesofcrypto/common";
import { BufferImageSource, Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import creatures from "../../heroes-of-crypto-common/src/configuration/creatures.json";
import { BATTLEFIELD_HEIGHT_RATIO } from "../src/pixi/boardFit";
import { RenderableUnit, type BattlefieldUnitPreview } from "../src/scenes/RenderableUnit";
import { unprojectBattlefieldPoint } from "../src/scenes/sandbox/BattlefieldVisualGrid";
import { MANTICORE_IDLE_PERIOD_MS } from "../src/scenes/ManticoreLabIdleMotion";
import { WHITE_TIGER_TAIL_SPEED } from "../src/scenes/WhiteTigerIdleTail";
import { stackFlagClearance } from "../src/scenes/battlefieldStackFlag";
import { resolveStoredBattlefieldCreatureFraming } from "../src/ui/battlefieldCreatureFraming";
import { resolveBattlefieldShadowTuningForBuild } from "../src/ui/battlefieldShadowTuning";

type AtlasPlayback = NonNullable<ReturnType<RenderableUnit["getAnimationAtlasPlayback"]>>;

export interface BoardAtlasFrame {
    resource: string;
    columns: number;
    rows: number;
    index: number;
    trim?: { x: number; y: number; width: number; height: number };
    maxDimension?: number;
}

type BoardCanvasScale = { xCells: number; yCells: number; square: boolean };

interface BoardFramePlacement extends BoardCanvasScale {
    anchorX: number;
    foot: number;
}

interface BoardReactionFrame extends BoardFramePlacement {
    pixelWidth: number;
    pixelHeight: number;
}

interface BoardWalkReference {
    framing: (BoardFramePlacement | null)[];
    introHoldsMs: number[];
    landing: { index: number; holdMs: number }[];
    travel: { index: number; timeMs: number; distance: number }[];
}

export interface BoardStandingPlacement {
    /** Ground adjustment in logical cells, before the painted board projection. */
    groundDeltaYCells: number;
    width: number;
    height: number;
    flies: boolean;
    /** Figure placement relative to the projected ground, in camera cells. */
    offsetXCells: number;
    offsetYCells: number;
    shadowFoot: number;
    widthCells: number;
    heightCells: number;
    frame: BoardAtlasFrame;
    idleShadow: {
        frame: BoardAtlasFrame;
        widthCells: number;
        heightCells: number;
        anchorX: number;
        foot: number;
    };
    contactVisible: boolean;
    flagHead: { xCells: number; riseCells: number };
}

interface BoardFlagReference {
    x: number;
    y: number;
    width: number;
    height: number;
    fontSize: number;
    textX: number;
    outline: number[][];
    pointer: { position: number; scale: number; opacity: number; outline: number[][] } | null;
}

export interface BoardPlacementCase {
    column: number;
    row: number;
    facing: number;
    camera: { width: number; height: number; legacySize: number };
    body: { x: number; y: number; width: number; height: number; anchorX: number; foot: number };
    casts: { x: number; y: number; corners: readonly { x: number; y: number }[]; alpha: number }[];
    contact: { x: number; y: number; width: number; height: number; alpha: number } | null;
    flag: BoardFlagReference;
}

export interface BoardProceduralIdle {
    source: string;
    fragment: string;
    durationMs: number;
    uniforms: Record<string, number | number[]>[];
    atlasFrame?: BoardAtlasFrame;
    samplers?: Record<string, { width: number; height: number; pixels: Uint8Array }>;
}

// These Web idles deform the canonical standing artwork. The legacy native loops
// use different paintings, so matching their canvas dimensions leaves visibly different silhouettes.
const proceduralIdleDurations = new Map<string, number>([
    ["Arachna Queen", 3200],
    ["Arachna Spider", 3200],
    ["Crusader", 4800],
    ["Hyena", 6000 / 1.3],
    ["Manticore", MANTICORE_IDLE_PERIOD_MS],
    ["Valkyrie", 4800],
    ["Wyvern", (4000 * Math.PI) / WHITE_TIGER_TAIL_SPEED],
]);

interface BoardAtlasClip {
    frames: BoardAtlasFrame[];
    holdsMs: readonly number[];
    footAnchorY: number;
    walk?: AtlasPlayback["walk"];
    walkReference?: BoardWalkReference;
    reactionFraming?: BoardReactionFrame[];
    idleFraming?: BoardCanvasScale & {
        anchorX: number;
        foot: number;
        frameHeight: number;
    };
    actionScale?: BoardCanvasScale;
    standingPlacement?: BoardStandingPlacement;
    placementCases?: BoardPlacementCase[];
    flagAnimation?: {
        id: string;
        samples: {
            now: number;
            active: boolean;
            amount: number;
            flag: BoardFlagReference;
        }[];
    };
    proceduralIdle?: BoardProceduralIdle;
}

const grid = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const factions = new Map(
    Object.entries(creatures).flatMap(([faction, entries]) =>
        typeof entries === "object" ? Object.keys(entries).map((name) => [name, faction] as const) : [],
    ),
);

/** Sample the production walk clock and sprite at the same 60 Hz steps the live scene uses. */
function captureWalkReference(
    unit: RenderableUnit,
    root: Container,
    playback: AtlasPlayback,
    standing: BoardStandingPlacement,
): BoardWalkReference {
    const framing = Array<BoardFramePlacement | null>(playback.frames.length).fill(null);
    const introHoldsMs = Array<number>(playback.walk?.first ?? 0).fill(0);
    const landing: BoardWalkReference["landing"] = [];
    const travel: BoardWalkReference["travel"] = [];
    const ground = unit.getProjectileGroundPoint(grid);
    const cell = grid.getCellSize();
    const normalX = ground.x + standing.offsetXCells * cell;
    const normalY = ground.y - standing.offsetYCells * cell;
    const square = standing.width === 2 && standing.height === 2;
    const tickMs = 1000 / 60;
    const step = 1 / 240;
    const speed = standing.flies ? 4.8 : 4;
    const ticks = Math.round((8 / speed) * 60);
    const sample = (now: number): number => {
        unit.ensureVisual(root, grid, now);
        const pose = unit.getBattlefieldPreviewAt(unit.getPosition(), grid);
        const index = pose ? playback.frames.indexOf(pose.texture) : -1;
        if (pose && index >= 0) {
            const scaleX = Math.abs(pose.scaleX),
                scaleY = Math.abs(pose.scaleY);
            const width = pose.texture.width * scaleX,
                height = pose.texture.height * scaleY;
            framing[index] = {
                xCells: (pose.texture.height * scaleX) / cell,
                yCells: height / cell,
                square,
                anchorX: pose.anchorX - (pose.x - normalX) / width,
                foot: pose.anchorY + (pose.y - normalY) / height,
            };
        }
        return index;
    };
    const travelSamples = Array.from({ length: ticks }, (_, tick) => ({
        distance: (tick * speed) / 60,
        timeMs: tick * tickMs,
        advance: tick > 0,
    }));
    const gait = playback.walk;
    if (gait && gait.first === 0 && gait.frameDistance < speed / 60) {
        // Tsar Cannon's 64 wheel cels advance faster than the display. Sample the center of each
        // registered cel as well, without advancing the timed render loop between display ticks.
        for (let index = 0; index <= gait.last; index += 1) {
            const distance = (index + 0.5) * gait.frameDistance;
            travelSamples.push({ distance, timeMs: (distance / speed) * 1000, advance: false });
        }
        travelSamples.sort((left, right) => left.distance - right.distance);
    }
    // The move manager supplies distance before the visual update advances any timed take-off frame.
    for (const { distance, timeMs, advance } of travelSamples) {
        unit.setBoardWalkDistanceCells(distance);
        if (advance) unit.stepSpawnAnimation(step);
        const index = sample(timeMs);
        if (index < 0) throw new Error(`Missing walking cel at ${timeMs} ms for ${unit.getName()}.`);
        travel.push({ index, timeMs, distance });
        if (index < introHoldsMs.length) introHoldsMs[index] += tickMs;
    }
    unit.setBoardWalkDistanceCells(8);
    unit.finishBoardWalkAnimationAfterFullCycle();
    for (let tick = 0; unit.getAnimationAtlasPlayback("walk") && tick < 240; tick += 1) {
        const index = sample((ticks + tick) * tickMs);
        if (index < 0) break;
        const current = landing.at(-1);
        if (current?.index === index) current.holdMs += tickMs;
        else landing.push({ index, holdMs: tickMs });
        unit.stepSpawnAnimation(step);
    }
    return { framing, introHoldsMs, landing, travel };
}

/** Resolve the browser's real sprite selection and timing without creating a renderer or uploading textures. */
export function boardAnimationReferences(
    names: readonly string[],
    actions: readonly string[],
    dimensions: (key: string) => { width: number; height: number } | undefined,
    auditPlacement = false,
    captureProceduralIdles = false,
): Map<string, Record<string, BoardAtlasClip>> {
    const host = globalThis as { document?: unknown };
    const previousDocument = host.document;
    host.document ??= {
        cookie: "",
        createElement: () => ({ getContext: () => null, setAttribute: () => {} }),
        querySelector: () => null,
    };
    const textures = new Map<string, Texture>();
    const pixel = new Uint8Array(4);
    const texture = (key: string): Texture => {
        const found = textures.get(key);
        if (found) return found;
        const size = dimensions(key) ?? { width: 8192, height: 8192 };
        const result = new Texture({ source: new BufferImageSource({ resource: pixel, ...size, label: key }) });
        textures.set(key, result);
        return result;
    };
    const captureFrame = ({ frame, source, trim, orig }: Texture): BoardAtlasFrame => {
        const columns = Math.max(1, Math.round(source.pixelWidth / frame.width));
        const rows = Math.max(1, Math.round(source.pixelHeight / frame.height));
        return {
            resource: `${source.label}.webp`,
            columns,
            rows,
            index: Math.round(frame.y / frame.height) * columns + Math.round(frame.x / frame.width),
            trim: trim
                ? {
                      x: trim.x / orig.width,
                      y: trim.y / orig.height,
                      width: trim.width / orig.width,
                      height: trim.height / orig.height,
                  }
                : undefined,
        };
    };
    const capture = (playback: AtlasPlayback): BoardAtlasClip => ({
        frames: playback.frames.map(captureFrame),
        holdsMs: playback.holdsMs,
        footAnchorY: playback.footAnchorY,
        walk: playback.walk,
    });
    const references = new Map<string, Record<string, BoardAtlasClip>>();
    try {
        for (const name of names) {
            const faction = factions.get(name);
            if (!faction) throw new Error(`Unknown battlefield creature ${name}`);
            const effects = new EffectFactory();
            const base = Unit.createUnit(
                HoCConfig.getCreatureConfig(
                    TeamVals.LEFT,
                    faction,
                    name,
                    name.toLowerCase().replaceAll(" ", "_") + "_512",
                    1,
                ),
                grid,
                TeamVals.LEFT,
                UnitVals.CREATURE,
                new AbilityFactory(effects),
                effects,
                false,
            );
            const unit = RenderableUnit.fromBase(base, texture);
            const root = new Container();
            const clips: Record<string, BoardAtlasClip> = {};
            const canvasScale = (pose: BattlefieldUnitPreview): BoardCanvasScale => ({
                xCells: (Math.abs(pose.scaleX) * pose.texture.height) / grid.getCellSize(),
                yCells: (Math.abs(pose.scaleY) * pose.texture.height) / grid.getCellSize(),
                square: unit.getFootprintWidth() === 2 && unit.getFootprintHeight() === 2,
            });
            const size = grid.getCellSize();
            const footprintHeight = unit.getFootprintHeight();
            const position = (column: number, row: number) => {
                unit.setPosition(grid.getMinX() + column * size, grid.getMinY() + row * size);
            };
            const castShadows = () =>
                root.children.filter(
                    (node): node is Sprite =>
                        node instanceof Sprite &&
                        node.visible &&
                        (node.label === "creature-cast-shadow" || node.label === "creature-cast-shadow-band"),
                );
            const countFlag = (): BoardFlagReference => {
                const badge = root.children.find((node) => node.label === "stack-count-flag");
                const frame = unit.getBlessingHaloFrame();
                const cloth = badge?.children.find((node) => node.label === "stack-count-cloth");
                const pointer = badge?.children.find((node) => node.label === "stack-count-pointer");
                const glow = badge?.children.find((node) => node.label === "stack-count-pointer-glow");
                const text = badge?.children.find((node): node is Text => node instanceof Text);
                const outline = (art: unknown): number[][] => {
                    const fill =
                        art instanceof Graphics
                            ? art.context.instructions.find((instruction) => instruction.action === "fill")
                            : undefined;
                    if (!fill || !("path" in fill.data)) return [];
                    return fill.data.path.instructions.flatMap(({ action, data }) =>
                        action === "moveTo" || action === "lineTo" ? [[Number(data[0]), Number(data[1])]] : [],
                    );
                };
                if (!frame || !text || !(cloth instanceof Graphics)) {
                    throw new Error("Could not locate the Web stack-count flag for " + name);
                }
                return {
                    ...root.toGlobal(frame),
                    width: frame.width * Math.abs(root.scale.x),
                    height: frame.height * Math.abs(root.scale.y),
                    fontSize: text.style.fontSize,
                    textX: text.x,
                    outline: outline(cloth),
                    pointer:
                        pointer?.visible && glow
                            ? {
                                  position: pointer.y,
                                  scale: pointer.scale.x,
                                  opacity: glow.alpha,
                                  outline: outline(pointer),
                              }
                            : null,
                };
            };
            try {
                unit.setBattlefieldVisualProjection(true);
                position(8, 1 + footprintHeight / 2);
                root.scale.set(1, -1);
                // Pixi normally caches the camera matrix during a render. Badge placement reads that cache.
                root.worldTransform.copyFrom(root.getGlobalTransform());
                unit.ensureVisual(root, grid, 0);
                const idle = unit.getAnimationAtlasPlayback("idle");
                const resting = unit.getBattlefieldPreviewAt(unit.getPosition(), grid);
                if (resting) {
                    const ground = unit.getProjectileGroundPoint(grid);
                    const logicalGround = unprojectBattlefieldPoint(ground, grid);
                    if (!logicalGround) throw new Error("Could not locate the rendered feet of " + name);
                    const shadow = root.children.find(
                        (node): node is Sprite => node instanceof Sprite && node.label === "creature-cast-shadow",
                    );
                    if (!shadow) throw new Error("Could not locate the rendered shadow of " + name);
                    const tuning = resolveBattlefieldShadowTuningForBuild(name, true).bottom;
                    const shadowOriginY = shadow.y - size * tuning.offsetYCells;
                    const badge = unit.getBlessingHaloFrame();
                    if (!badge) throw new Error("Could not locate the Web flag head anchor for " + name);
                    const flagFraming = resolveStoredBattlefieldCreatureFraming(name);
                    const flagHead = {
                        xCells: (badge.x - resting.x) / size - (flagFraming.flagOffsetXCells ?? 0),
                        riseCells:
                            (badge.y - shadowOriginY - stackFlagClearance(size) - badge.height / 2) / size +
                            (flagFraming.flagOffsetYCells ?? 0),
                    };
                    // Cannon paints its resting pose through the material renderer, outside the usual clip.
                    const clip =
                        name === "Tsar Cannon" || !idle
                            ? { frames: [captureFrame(resting.texture)], holdsMs: [1000], footAnchorY: resting.anchorY }
                            : capture(idle);
                    clips.idle = {
                        ...clip,
                        idleFraming: {
                            ...canvasScale(resting),
                            anchorX: resting.anchorX,
                            // The body and shadow share a board origin. Preserve any vertical
                            // body-only lift (Efreet) in the registered body anchor.
                            foot:
                                resting.anchorY +
                                (resting.y - shadowOriginY) / (Math.abs(resting.scaleY) * resting.texture.height),
                            frameHeight: resting.texture.height,
                        },
                        standingPlacement: {
                            groundDeltaYCells: (logicalGround.y - unit.getPosition().y) / size,
                            width: unit.getFootprintWidth(),
                            height: footprintHeight,
                            flies: unit.canFly(),
                            offsetXCells: (resting.x - ground.x) / size,
                            offsetYCells: (ground.y - shadowOriginY) / size,
                            shadowFoot: shadow.anchor.y,
                            widthCells: (Math.abs(resting.scaleX) * resting.texture.width) / size,
                            heightCells: (Math.abs(resting.scaleY) * resting.texture.height) / size,
                            frame: captureFrame(resting.texture),
                            idleShadow: {
                                frame: captureFrame(shadow.texture),
                                widthCells:
                                    (Math.abs(shadow.scale.x) * shadow.texture.width) / (size * tuning.widthScale),
                                heightCells:
                                    (Math.abs(shadow.scale.y) * shadow.texture.height) / (size * tuning.lengthScale),
                                anchorX: shadow.anchor.x,
                                foot: shadow.anchor.y,
                            },
                            contactVisible: root.children.some(
                                (node) => node.visible && node.label === "creature-contact-shadow",
                            ),
                            flagHead,
                        },
                    };
                    const wolfIdle = name === "Wolf";
                    const durationMs = captureProceduralIdles
                        ? wolfIdle
                            ? clip.holdsMs.reduce((total, hold) => total + hold, 0)
                            : proceduralIdleDurations.get(name)
                        : undefined;
                    if (durationMs) {
                        const body = root.children.find(
                            (node): node is Sprite =>
                                node instanceof Sprite &&
                                node.texture === resting.texture &&
                                !node.label.startsWith("creature-"),
                        );
                        const filter = body?.filters?.find((filter) =>
                            filter.glProgram?.fragment?.includes("in vec2 vBodyCoord;"),
                        );
                        const fragment = filter?.glProgram?.fragment;
                        if (!filter || !fragment) throw new Error("Could not locate the Web idle shader for " + name);
                        const group = Object.getOwnPropertyNames(filter.resources)
                            .map((key) => filter.resources[key])
                            .find((group) => group?.uniforms)?.uniforms as Record<string, unknown> | undefined;
                        if (!group) throw new Error("Could not locate the Web idle uniforms for " + name);
                        const frameCount = Math.round((durationMs / 1000) * (wolfIdle ? 24 : 12));
                        const uniforms = Array.from({ length: frameCount }, (_, frame) => {
                            unit.ensureVisual(root, grid, (durationMs * frame) / frameCount);
                            return Object.fromEntries(
                                Object.entries(group).flatMap(([key, value]): [string, number | number[]][] =>
                                    typeof value === "number"
                                        ? [[key, value]]
                                        : value instanceof Float32Array
                                          ? [[key, Array.from(value)]]
                                          : [],
                                ),
                            );
                        });
                        clips.idle.proceduralIdle = {
                            source: clips.idle.standingPlacement!.frame.resource,
                            fragment,
                            durationMs,
                            uniforms,
                        };
                        if (wolfIdle) {
                            const capture = clips.idle.proceduralIdle;
                            capture.atlasFrame = clips.idle.standingPlacement!.frame;
                            capture.samplers = Object.fromEntries(
                                ["uPalette", "uLowerBodyGeometry", "uBodyTones"].map((key) => {
                                    const source = filter.resources[key];
                                    if (
                                        !(source instanceof BufferImageSource) ||
                                        !(source.resource instanceof Uint8Array)
                                    ) {
                                        throw new Error("Could not locate the Wolf idle texture " + key);
                                    }
                                    return [
                                        key,
                                        { width: source.width, height: source.height, pixels: source.resource },
                                    ];
                                }),
                            );
                        }
                        unit.ensureVisual(root, grid, 0);
                    }
                    if (auditPlacement) {
                        const cases: BoardPlacementCase[] = [];
                        const center = grid.getGridSize() / 2;
                        for (const camera of [
                            { width: 932, height: 900, legacySize: 900 },
                            { width: 590, height: 900, legacySize: 1000 },
                            { width: 1410, height: 1070, legacySize: 1070 },
                        ]) {
                            root.position.set(camera.width / 2, camera.height);
                            root.scale.set(
                                camera.width / (grid.getGridSize() * size),
                                (-camera.legacySize * BATTLEFIELD_HEIGHT_RATIO) / (grid.getGridSize() * size),
                            );
                            root.worldTransform.copyFrom(root.getGlobalTransform());
                            for (const row of [1 + footprintHeight / 2, 8, 15 - footprintHeight / 2]) {
                                for (const facing of [1, -1]) {
                                    const column = center + facing * 3;
                                    position(column, row);
                                    unit.setBoardFacing(facing);
                                    unit.ensureVisual(root, grid, 0);
                                    const body = unit.getBattlefieldPreviewAt(unit.getPosition(), grid)!;
                                    const art = root.toGlobal({ x: body.x, y: body.y });
                                    const contact = root.children.find(
                                        (node): node is Graphics =>
                                            node instanceof Graphics &&
                                            node.label === "creature-contact-shadow" &&
                                            node.visible,
                                    );
                                    const contactOrigin = contact?.getGlobalPosition();
                                    const contactSize = contact?.getLocalBounds();
                                    cases.push({
                                        column,
                                        row,
                                        facing,
                                        camera,
                                        body: {
                                            ...art,
                                            width: Math.abs(body.scaleX * root.scale.x) * body.texture.width,
                                            height: Math.abs(body.scaleY * root.scale.y) * body.texture.height,
                                            anchorX: body.anchorX,
                                            foot: body.anchorY,
                                        },
                                        casts: castShadows().map((node) => ({
                                            ...node.getGlobalPosition(),
                                            alpha: node.alpha,
                                            corners: [
                                                [0, 0],
                                                [1, 0],
                                                [1, 1],
                                                [0, 1],
                                            ].map(([x, y]) =>
                                                node.toGlobal({
                                                    x: (x - node.anchor.x) * node.texture.width,
                                                    y: (y - node.anchor.y) * node.texture.height,
                                                }),
                                            ),
                                        })),
                                        contact:
                                            contact && contactOrigin && contactSize
                                                ? {
                                                      ...contactOrigin,
                                                      width: contactSize.width * Math.abs(root.scale.x),
                                                      height: contactSize.height * Math.abs(root.scale.y),
                                                      alpha: contact.alpha,
                                                  }
                                                : null,
                                        flag: countFlag(),
                                    });
                                }
                            }
                        }
                        clips.idle.placementCases = cases;
                        const samples = [
                            { now: 0, active: false, amount: 1 },
                            { now: 26, active: false, amount: 1 },
                            { now: 58, active: false, amount: 1 },
                            { now: 96, active: false, amount: 12 },
                            { now: 151, active: false, amount: 103 },
                            { now: 207, active: false, amount: 1234 },
                            { now: 286, active: true, amount: 103 },
                            { now: 330, active: true, amount: 103 },
                            { now: 466, active: true, amount: 103 },
                            { now: 700, active: true, amount: 103 },
                            { now: 1_400, active: false, amount: 103 },
                        ].map((sample) => {
                            unit.setActiveTurn(sample.active);
                            unit.setBadgeEmphasis(1, sample.amount);
                            unit.ensureVisual(root, grid, sample.now);
                            return { ...sample, flag: countFlag() };
                        });
                        clips.idle.flagAnimation = { id: unit.getId(), samples };
                        unit.setActiveTurn(false);
                        unit.clearBadgeEmphasis();
                        root.position.set(0);
                        root.scale.set(1, -1);
                        root.worldTransform.copyFrom(root.getGlobalTransform());
                        unit.setBoardFacing(1);
                        position(8, 1 + footprintHeight / 2);
                        unit.ensureVisual(root, grid, 0);
                    }
                }

                const verifyWalk = faction === "Chaos" || faction === "Life" || name === "Harpy" || name === "Mantis";
                unit.startBoardWalkAnimation(1, verifyWalk ? 8 : undefined);
                const walk = unit.getAnimationAtlasPlayback("walk");
                if (walk) {
                    clips.walk = capture(walk);
                    const standing = clips.idle?.standingPlacement;
                    if (standing && verifyWalk) {
                        clips.walk.walkReference = captureWalkReference(unit, root, walk, standing);
                    }
                }
                unit.stopBoardWalkAnimation();

                for (const action of actions) {
                    if (action === "idle" || action === "walk") continue;
                    if (unit.playOneShotAnimation(action, undefined, true)) {
                        const playback = unit.getAnimationAtlasPlayback("action");
                        if (playback) {
                            const clip = capture(playback);
                            if (action === "death" || action === "hit") {
                                const standing = clips.idle?.standingPlacement;
                                if (!standing) throw new Error(`Missing standing reference for ${name}.`);
                                const ground = unit.getProjectileGroundPoint(grid);
                                const originX = ground.x + standing.offsetXCells * size;
                                const originY = ground.y - standing.offsetYCells * size;
                                let elapsed = 0;
                                let previousSample = 0;
                                clip.reactionFraming = playback.frames.map((texture, index) => {
                                    const hold = playback.holdsMs[index];
                                    const sample = elapsed + hold / 2;
                                    // The board's 60 Hz loop passes the legacy 1/240 step to the sprite.
                                    unit.stepSpawnAnimation((sample - previousSample) / 4000);
                                    unit.ensureVisual(root, grid, sample);
                                    const pose = unit.getBattlefieldPreviewAt(unit.getPosition(), grid);
                                    if (pose?.texture !== texture) {
                                        throw new Error(
                                            `Could not sample ${name}'s ${action} cel ${index} at ${sample} ms.`,
                                        );
                                    }
                                    elapsed += hold;
                                    previousSample = sample;
                                    return {
                                        ...canvasScale(pose),
                                        anchorX: pose.anchorX + (originX - pose.x) / (pose.scaleX * texture.width),
                                        foot:
                                            pose.anchorY +
                                            (pose.y - originY) / (Math.abs(pose.scaleY) * texture.height),
                                        pixelWidth: texture.frame.width,
                                        pixelHeight: texture.frame.height,
                                    };
                                });
                            } else if (action.includes("attack") || action === "cast") {
                                // Keep the browser's padded canvas at its authored size around the standing figure.
                                unit.ensureVisual(root, grid, 0);
                                const pose = unit.getBattlefieldPreviewAt(unit.getPosition(), grid);
                                if (pose?.texture === playback.frames[0]) clip.actionScale = canvasScale(pose);
                            }
                            clips[action] = clip;
                        }
                    }
                    unit.returnToIdleAnimation();
                }
                references.set(name, clips);
            } finally {
                root.destroy({ children: true });
            }
        }
    } finally {
        if (previousDocument === undefined) delete host.document;
        else host.document = previousDocument;
    }
    return references;
}
