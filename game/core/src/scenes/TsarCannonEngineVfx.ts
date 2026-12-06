import { Container, Filter, GlProgram, Matrix, Sprite, Texture } from "pixi.js";
import {
    CANNON_GAS_FRAGMENT as fragment,
    CANNON_GAS_LIFE_S,
    CANNON_GAS_PIVOT,
    CANNON_GAS_SIZE,
    CANNON_GAS_VERTEX as vertex,
    cannonGasPlacement,
} from "./TsarCannonGas";
import { CANNON_SHOT_RELEASE_FRAME, isCannonAttack } from "./TsarCannonReactions";

export interface CannonVfxAction {
    stateName: string;
    frameIndex?: number;
    progress: number;
    instance?: object;
}
interface Burst {
    layer: Container;
    sprite: Sprite;
    filter: Filter;
    born: number;
    kind: "hit" | "shot";
    origin: { x: number; y: number };
    angle: number;
}
interface State {
    action?: object | string;
    frame: number;
    fired: boolean;
    serial: number;
    bursts: Burst[];
}
const states = new WeakMap<Sprite, State>();

function spawn(now: number, kind: "hit" | "shot", action: CannonVfxAction, serial: number): Burst {
    const layer = new Container({ eventMode: "none" });
    layer.label = `tsar-cannon-engine-${kind}`;
    const sprite = new Sprite(Texture.WHITE);
    sprite.width = CANNON_GAS_SIZE.width;
    sprite.height = CANNON_GAS_SIZE.height;
    if (kind === "hit") sprite.blendMode = "add";
    layer.addChild(sprite);
    const filter = new Filter({
        glProgram: GlProgram.from({ vertex, fragment }),
        resolution: 2,
        antialias: "inherit",
        resources: {
            burst: {
                uMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
                uAge: { value: 0, type: "f32" },
                uKind: { value: kind === "hit" ? 1 : 0, type: "f32" },
                uSeed: { value: serial * 1.618, type: "f32" },
            },
        },
    });
    filter.apply = (...args: Parameters<Filter["apply"]>) => {
        args[0].calculateSpriteMatrix(filter.resources.burst.uniforms.uMatrix, sprite);
        Filter.prototype.apply.call(filter, ...args);
    };
    sprite.filters = [filter];
    const { origin, angle } = cannonGasPlacement(
        kind,
        action.stateName,
        action.frameIndex ?? CANNON_SHOT_RELEASE_FRAME,
    );
    const pivot = CANNON_GAS_PIVOT[kind];
    sprite.pivot.set(pivot.x / CANNON_GAS_SIZE.width, pivot.y / CANNON_GAS_SIZE.height);
    // Texture.WHITE is 1x1: pivot remains in texture coordinates while width scales it to native pixels.
    return { layer, sprite, filter, born: now, kind, origin, angle };
}
function dispose(b: Burst): void {
    b.layer.destroy({ children: true });
    b.filter.destroy();
}

/** One burst per authored hit/release; continues its own lifetime after the body returns to idle. */
export function syncCannonEngineVfx(body: Sprite, now: number, action?: CannonVfxAction): void {
    let state = states.get(body);
    if (!state) {
        if (!action || (action.stateName !== "hit" && !isCannonAttack(action.stateName))) return;
        state = { frame: -1, fired: false, serial: 0, bursts: [] };
        states.set(body, state);
        const owned = state;
        body.once("destroyed", () => {
            owned.bursts.forEach(dispose);
            states.delete(body);
        });
    }
    const frame = action?.frameIndex ?? Math.floor((action?.progress ?? 0) * 23);
    const key = action?.instance ?? action?.stateName;
    if (key !== state.action || frame < state.frame) {
        state.action = key;
        state.fired = false;
    }
    state.frame = frame;
    const hit = action?.stateName === "hit";
    const shot = isCannonAttack(action?.stateName) && frame >= CANNON_SHOT_RELEASE_FRAME;
    if (action && !state.fired && (hit || shot)) {
        state.fired = true;
        // Bound resource use under repeated manual lab triggers.
        if (state.bursts.length >= 4) dispose(state.bursts.shift()!);
        state.bursts.push(spawn(now, hit ? "hit" : "shot", action, ++state.serial));
    }
    for (let i = state.bursts.length - 1; i >= 0; i--) {
        const b = state.bursts[i],
            age = (now - b.born) / 1000;
        if (age > CANNON_GAS_LIFE_S[b.kind] || action?.stateName === "death") {
            dispose(b);
            state.bursts.splice(i, 1);
            continue;
        }
        if (body.parent && b.layer.parent !== body.parent) body.parent.addChild(b.layer);
        b.layer.position.copyFrom(body.position);
        b.layer.scale.copyFrom(body.scale);
        b.layer.rotation = body.rotation;
        b.layer.skew.copyFrom(body.skew);
        b.layer.pivot.copyFrom(body.pivot);
        b.layer.zIndex = body.zIndex + 0.02;
        b.layer.alpha = body.alpha;
        b.layer.visible = body.visible;
        const size = body.texture.width,
            pad = size === 1024 ? 128 : 0;
        b.sprite.position.set(b.origin.x + pad - body.anchor.x * size, b.origin.y + pad - body.anchor.y * size);
        b.sprite.rotation = b.angle;
        b.filter.resources.burst.uniforms.uAge = Math.max(0, age);
    }
}
