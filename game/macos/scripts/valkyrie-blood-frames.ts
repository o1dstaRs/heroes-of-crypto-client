import { GridConstants, GridSettings } from "@heroesofcrypto/common";
import { BLOOD_DROP_LIMIT, ValkyrieBloodMotion } from "../../core/src/scenes/ValkyrieBloodMotion";

const grid = new GridSettings(
    GridConstants.GRID_SIZE,
    GridConstants.MAX_Y,
    GridConstants.MIN_Y,
    GridConstants.MAX_X,
    GridConstants.MIN_X,
    GridConstants.MOVEMENT_DELTA,
    GridConstants.UNIT_SIZE_DELTA,
);
const cell = grid.getCellSize();
const xOrigin = grid.getMinX();
const yOrigin = grid.getMinY();

Object.assign(globalThis, {
    hocMakeValkyrieSpray() {
        const motion = new ValkyrieBloodMotion();
        const packed = new Float32Array(BLOOD_DROP_LIMIT * 12);
        return (left: number, bottom: number, right: number, top: number, now: number, narrowing: number) => {
            const count = motion.update(
                {
                    left: xOrigin + left * cell,
                    right: xOrigin + right * cell,
                    bottom: yOrigin + bottom * cell,
                    top: yOrigin + top * cell,
                },
                grid,
                now,
                narrowing,
            );
            for (let i = 0; i < count; i++) {
                // Projected quad in cells, then its shared opacity, contact state, age and seed.
                for (let corner = 0; corner < 8; corner += 2) {
                    packed[i * 12 + corner] = (motion.positions[i * 8 + corner] - xOrigin) / cell;
                    packed[i * 12 + corner + 1] = (motion.positions[i * 8 + corner + 1] - yOrigin) / cell;
                }
                packed.set(motion.material.subarray(i * 16, i * 16 + 4), i * 12 + 8);
            }
            return packed.subarray(0, count * 12);
        };
    },
});
