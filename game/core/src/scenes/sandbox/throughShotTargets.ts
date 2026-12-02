import type { GridSettings, HoCMath, Unit } from "@heroesofcrypto/common";

/** Find targets reachable by the free Through Shot ray, including behind other enemies. */
export function throughShotTargetIds(
    gs: GridSettings,
    origin: HoCMath.XY,
    targets: readonly Unit[],
    evaluate: (aim: HoCMath.XY) => readonly (readonly Unit[])[],
    canHitPrimary: (unit: Unit) => boolean,
): Set<string> {
    const remaining = new Set(targets.map((target) => target.getId()));
    const hits = new Set<string>();
    const sample = (aim: HoCMath.XY) => {
        const groups = evaluate(aim);
        const primary = groups[0]?.[0];
        if (!primary || !canHitPrimary(primary) || (groups.length === 1 && primary.hasBuffActive("Hidden"))) return;
        for (const group of groups) {
            for (const unit of group) {
                const id = unit.getId();
                if (remaining.delete(id)) hits.add(id);
            }
        }
    };

    for (const target of targets) {
        if (remaining.has(target.getId())) sample(target.getPosition());
    }
    if (!remaining.size) return hits;

    // The ray visits the same cells until it crosses a grid corner. Sample each boundary and the
    // interval beside it so even a narrow opening past a blocker is considered, once per turn.
    const boundaries = new Set<number>();
    const step = gs.getStep();
    for (let x = gs.getMinX(); x <= gs.getMaxX(); x += step) {
        for (let y = gs.getMinY(); y <= gs.getMaxY(); y += step) {
            if (x !== origin.x || y !== origin.y) boundaries.add(Math.atan2(y - origin.y, x - origin.x));
        }
    }
    const angles = [...boundaries].sort((left, right) => left - right);
    const sampleAngle = (angle: number) => sample({ x: origin.x + Math.cos(angle), y: origin.y + Math.sin(angle) });
    for (let i = 0; i < angles.length && remaining.size; i += 1) {
        const angle = angles[i];
        const next = angles[i + 1] ?? angles[0] + Math.PI * 2;
        sampleAngle(angle);
        if (remaining.size) sampleAngle((angle + next) / 2);
    }
    return hits;
}
