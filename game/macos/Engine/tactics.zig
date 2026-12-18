const std = @import("std");
const ai = @import("common/ai.zig");
const combat = @import("common/combat.zig");
const engine = @import("common/engine.zig");
const pathing = @import("common/path.zig");
const rec = @import("common/recording.zig");
const spells = @import("common/spells.zig");
const st = @import("common/state.zig");
const terrain = @import("common/terrain.zig");
const util = @import("common/v08/util.zig");
const projectile = @import("projectile_aim.zig");

const Cell = st.Cell;
const State = st.State;

// SideRectanglePlacement uses the approved augment's zone width and edge insets.
pub fn inDeployment(state: *const State, cell: Cell, team: u8) bool {
    if (team != st.Team.LEFT and team != st.Team.RIGHT) return false;
    const size: i32 = switch (state.setup[team].placement) {
        0 => 3,
        1 => 4,
        else => 6,
    };
    const inset: i32 = if (size == 3) 1 else 0;
    const edge: i32 = if (size == 6) 0 else 1;
    if (cell.y < inset or cell.y >= st.GRID - inset) return false;
    return switch (team) {
        st.Team.LEFT => cell.x >= edge and cell.x < edge + size,
        st.Team.RIGHT => cell.x >= st.GRID - edge - size and cell.x < st.GRID - edge,
        else => false,
    };
}

pub fn placement(state: *const State, slot: u8, anchor: Cell) ?engine.Cells {
    const unit = &state.units[slot];
    const cells = engine.cellsForAnchor(anchor, unit.fw, unit.fh);
    for (cells.slice()) |cell| if (!inDeployment(state, cell, unit.team)) return null;
    return if (engine.cellsFreeFor(state, slot, cells.slice())) cells else null;
}

pub fn movePath(ctx: *ai.Ctx) ?*const pathing.MovePath {
    const unit = ctx.unit();
    if (!unit.canMove() or unit.moved_this_turn) return null;
    const paths = ctx.actualPath();
    return if (paths.overflow) null else paths;
}

pub fn attack(ctx: *ai.Ctx, target: u8) ?rec.Action {
    const state = ctx.s;
    const unit = ctx.unit();
    if (unit.attack_type_selected == st.AttackType.RANGE) {
        var options: [max_attack_angles]AttackAngle = undefined;
        const angles = attackAngles(ctx, target, &.{}, &options, null);
        if (angles.len == 0) return null;
        return aimedAttack(ctx, target, angles[0]);
    }
    if (!canAimMelee(ctx, target)) return null;
    const from = engine.unitCells(unit);
    const to = engine.unitCells(&state.units[target]);
    if (ai.adjacent(from.slice(), to.slice())) {
        return .{ .melee_attack = .{ .attacker = ctx.ui, .target = target, .attack_from = engine.baseCell(unit), .path = &.{} } };
    }

    const approach = routeToContact(ctx, to.slice()) orelse return null;
    return meleeAction(ctx, target, approach);
}

// A contact ring around two footprints of up to 2 × 2 has at most sixteen landing
// anchors. A ranged target has at most four cells with four edges each.
pub const max_attack_angles = 16;
pub const Splash = struct { center: Cell, single: bool = false };
pub const RangedReply = struct { target: u8, splash: ?Splash };
pub const AreaAim = struct { aim: Cell, splash: Splash, divisor: f64, hits: []const projectile.ShotHit = &.{} };
pub const AttackAngle = struct {
    cell: Cell,
    side: ?u8 = null,
    splash: ?Splash = null,
    range: ?projectile.Range = null,
    hit: ?projectile.ShotHit = null,
    hits: []const projectile.ShotHit = &.{},
};

fn prefersRangeEdge(unit: *const st.Unit, lhs: AttackAngle, rhs: AttackAngle) bool {
    const left = lhs.range.?;
    const right = rhs.range.?;
    if (left.clean != right.clean) return left.clean;
    if (left.divisor != right.divisor) return left.divisor < right.divisor;
    const origin = projectile.Point.fromWorld(.{ unit.pos_x, unit.pos_y });
    const dx = left.aim.x - origin.x;
    const dy = left.aim.y - origin.y;
    const rx = right.aim.x - origin.x;
    const ry = right.aim.y - origin.y;
    return dx * dx + dy * dy < rx * rx + ry * ry;
}

pub fn attackAngles(ctx: *ai.Ctx, target: u8, moves: []const Cell, output: *[max_attack_angles]AttackAngle, storage: ?std.mem.Allocator) []const AttackAngle {
    const unit = ctx.unit();
    const target_cells = engine.unitCells(&ctx.s.units[target]);
    var count: usize = 0;
    if (unit.attack_type_selected == st.AttackType.RANGE) {
        if (projectile.canAimThrough(ctx.s, ctx.ui)) return &.{};
        for (target_cells.slice()) |cell| {
            for (0..4) |index| {
                const side: u8 = @intCast(index);
                const range = projectile.rangeEdge(ctx.s, ctx.ui, target, cell, side, storage) orelse continue;
                if (range.stops_at_obstacle and shotObstacle(ctx, range) == null) continue;
                output[count] = .{ .cell = cell, .side = side, .splash = shotSplash(ctx.s, ctx.ui, target, cell, side), .range = range };
                count += 1;
            }
        }
        std.sort.insertion(AttackAngle, output[0..count], unit, prefersRangeEdge);
    } else if (canAimMelee(ctx, target)) {
        const base = engine.baseCell(unit);
        if (ai.adjacent(engine.unitCells(unit).slice(), target_cells.slice())) {
            output[count] = meleeAngle(ctx, target, base, 1, storage);
            count += 1;
        }
        const paths = if (moves.len > 0) movePath(ctx) else null;
        for (moves) |anchor| {
            if (ai.sameCell(anchor, base) or !ai.adjacent(ai.footprintForAnchor(unit, anchor).slice(), target_cells.slice())) continue;
            const route = if (paths) |path| path.get(pathing.key(anchor.x, anchor.y)) else null;
            const length = if (route) |r| paths.?.routeCells(r, &ctx.route_buf) else 1;
            output[count] = meleeAngle(ctx, target, anchor, length, storage);
            count += 1;
        }
    }
    return output[0..count];
}

fn meleeAngle(ctx: *const ai.Ctx, victim: u8, anchor: Cell, length: usize, storage: ?std.mem.Allocator) AttackAngle {
    return .{
        .cell = anchor,
        .hit = if (storage != null) projectile.meleeHit(ctx.s, ctx.ui, victim, anchor, length) else null,
        .hits = if (storage) |arena| projectile.meleeRiders(ctx.s, ctx.ui, victim, anchor, length, arena) else &.{},
    };
}

pub fn aimedAttack(ctx: *ai.Ctx, target: u8, angle: AttackAngle) ?rec.Action {
    if (angle.side) |side| return aimedShot(ctx, target, angle.cell, side);
    if (!canAimMelee(ctx, target)) return null;
    const base = engine.baseCell(ctx.unit());
    const target_cells = engine.unitCells(&ctx.s.units[target]);
    const landing = ai.footprintForAnchor(ctx.unit(), angle.cell);
    if (!ai.adjacent(landing.slice(), target_cells.slice())) return null;
    if (ai.sameCell(angle.cell, base)) return meleeAction(ctx, target, .{ .cell = base, .steps = &.{}, .lava = false });
    const path = movePath(ctx) orelse return null;
    const route = path.get(pathing.key(angle.cell.x, angle.cell.y)) orelse return null;
    if (!ai.isLegalMoveRoute(ctx, angle.cell, path, route)) return null;
    return meleeAction(ctx, target, contactFromRoute(ctx, path, route));
}

fn canAimMelee(ctx: *const ai.Ctx, target: u8) bool {
    const unit = ctx.unit();
    return ai.isMeleeSelection(unit.attack_type_selected) and !unit.has(.no_melee) and ai.isLegalMeleeTarget(ctx.s, ctx.ui, target);
}

fn aimedShot(ctx: *ai.Ctx, target: u8, cell: Cell, side: u8) ?rec.Action {
    const unit = ctx.unit();
    if (unit.attack_type_selected != st.AttackType.RANGE or projectile.canAimThrough(ctx.s, ctx.ui)) return null;
    const range = projectile.rangeEdge(ctx.s, ctx.ui, target, cell, side, null) orelse return null;
    if (range.stops_at_obstacle) return shotObstacle(ctx, range);
    return projectile.shotAction(ctx.ui, target, cell, side);
}

fn shotObstacle(ctx: *ai.Ctx, range: projectile.Range) ?rec.Action {
    const stone = range.obstacle.?.world() orelse return null;
    return obstacleAttackAt(ctx, engine.cellForPosition(stone[0], stone[1]), stone);
}

pub fn canAimAreaThrow(state: *const State, slot: u8) bool {
    const unit = &state.units[slot];
    return unit.attack_type_selected == st.AttackType.RANGE and unit.has(.area_throw) and
        !unit.moved_this_turn and engine.canLandRangeAttack(state, unit);
}

pub fn areaAim(state: *const State, slot: u8, cell: Cell, storage: ?std.mem.Allocator) ?AreaAim {
    const code = state.grid.board[@intCast(cell.x)][@intCast(cell.y)];
    if (code != st.EMPTY and code != st.LAVA and !(code == st.BLOCK and terrain.hasScatteredMountains(state))) return null;
    const splash = areaSplash(state, slot, cell);
    const attacker = &state.units[slot];
    var ring: spells.Cells = .{};
    spells.cellsAroundCell(splash.center, &ring);
    var first: ?u8 = null;
    var owner: ?u8 = null;
    var members: [9]u8 = undefined;
    var count: usize = 0;
    for (0..ring.len + 1) |index| {
        const target = ai.occupant(state, if (index == ring.len) splash.center else ring.slice()[index]) orelse continue;
        if (first == null) first = target;
        if (owner == null and combat.wingshieldOwner(&state.units[target])) owner = target;
        if (std.mem.indexOfScalar(u8, members[0..count], target) == null) {
            members[count] = target;
            count += 1;
        }
    }
    if (combat.forcedTarget(state, attacker)) |forced| {
        const cell_set = engine.unitCells(&state.units[forced]);
        var lands = false;
        for (cell_set.slice()) |part| {
            lands = lands or (@abs(part.x - splash.center.x) <= 1 and @abs(part.y - splash.center.y) <= 1);
        }
        if (!lands or (owner != null and !combat.wingshieldOwner(&state.units[forced]))) return null;
    }
    if (owner orelse first) |victim| {
        if (state.forbids(attacker, state.units[victim].uid)) return null;
    }
    if (owner != null) {
        var written: usize = 0;
        for (members[0..count]) |target| {
            if (!combat.wingshieldOwner(&state.units[target])) continue;
            members[written] = target;
            written += 1;
        }
        count = written;
    }
    const point = engine.positionForCell(@floatFromInt(splash.center.x), @floatFromInt(splash.center.y));
    const divisor = util.rangeDivisorAt(attacker, point[0], point[1], attacker.pos_x, attacker.pos_y);
    return .{
        .aim = cell,
        .splash = splash,
        .divisor = divisor,
        .hits = if (storage) |arena| projectile.splashHits(state, slot, members[0..count], divisor, arena) else &.{},
    };
}

fn areaSplash(state: *const State, slot: u8, aim: Cell) Splash {
    const unit = &state.units[slot];
    const position = engine.positionForCell(@floatFromInt(aim.x), @floatFromInt(aim.y));
    var groups: combat.Groups = undefined;
    combat.evaluateGroups(&groups, state, slot, unit.pos_x, unit.pos_y, position[0], position[1], false, true);
    return .{ .center = if (groups.n > 0) groups.entry[0] else aim };
}

fn shotSplash(state: *const State, slot: u8, target: u8, cell: ?Cell, side: u8) ?Splash {
    const unit = &state.units[slot];
    if (!combat.isSplashShooter(unit)) return null;
    const aim = combat.aimEdge(state, unit, &state.units[target], cell, side) orelse return null;
    var groups: combat.Groups = undefined;
    combat.evaluateGroups(&groups, state, slot, unit.pos_x, unit.pos_y, aim[0], aim[1], unit.has(.through_shot), true);
    if (groups.n == 0) return null;
    return .{ .center = groups.entry[0], .single = combat.wingshieldOwner(&state.units[groups.first(0)]) };
}

pub fn actionSplash(state: *const State, action: rec.Action) ?Splash {
    return switch (action) {
        .area_throw_attack => |area| areaSplash(state, area.attacker, area.target_cell),
        .range_attack => |shot| if (!shot.free) shotSplash(state, shot.attacker, shot.target, shot.aim_cell, shot.aim_side) else null,
        .obstacle_attack => |hit| if (!hit.has_from and terrain.hasScatteredMountains(state) and
            combat.isSplashShooter(&state.units[hit.attacker]))
            areaSplash(state, hit.attacker, engine.cellForPosition(hit.target_x, hit.target_y))
        else
            null,
        else => null,
    };
}

pub fn rangedReply(state: *const State, responder: u8, attacker: u8) ?RangedReply {
    const slot = state.slotOf(responder) orelse return null;
    const target = state.slotOf(attacker) orelse return null;
    const unit = &state.units[slot];
    const other = &state.units[target];
    const is_splash = combat.isSplashShooter(unit);
    var groups: combat.Groups = undefined;
    combat.evaluateGroups(&groups, state, slot, unit.pos_x, unit.pos_y, other.pos_x, other.pos_y, unit.has(.through_shot), is_splash);
    if (groups.n == 0) return null;
    const victim = &state.units[groups.first(0)];
    return .{
        .target = victim.uid,
        .splash = if (is_splash) .{ .center = groups.entry[0], .single = combat.wingshieldOwner(victim) } else null,
    };
}

fn meleeAction(ctx: *const ai.Ctx, target: u8, approach: Contact) rec.Action {
    return .{ .melee_attack = .{
        .attacker = ctx.ui,
        .target = target,
        .attack_from = approach.cell,
        .path = approach.steps,
        .has_lava = approach.lava,
    } };
}

const Contact = struct { cell: Cell, steps: []const Cell, lava: bool };

fn routeToContact(ctx: *ai.Ctx, target: []const Cell) ?Contact {
    const paths = movePath(ctx) orelse return null;
    var best: ?*const pathing.Route = null;
    for (paths.known()) |*route| {
        if (best) |current| if (route.weight >= current.weight) continue;
        const landing = ai.footprintForAnchor(ctx.unit(), route.cell);
        if (!ai.adjacent(landing.slice(), target) or !ai.isLegalMoveRoute(ctx, route.cell, paths, route)) continue;
        best = route;
    }
    return contactFromRoute(ctx, paths, best orelse return null);
}

fn contactFromRoute(ctx: *ai.Ctx, paths: *const pathing.MovePath, route: *const pathing.Route) Contact {
    const length = paths.routeCells(route, &ctx.route_buf);
    return .{ .cell = route.cell, .steps = ctx.route_buf[0..length], .lava = route.has_lava };
}

pub fn obstacleAttack(ctx: *ai.Ctx, cell: Cell) ?rec.Action {
    const point = engine.positionForCell(@floatFromInt(cell.x), @floatFromInt(cell.y));
    return obstacleAttackAt(ctx, cell, point);
}

fn obstacleAttackAt(ctx: *ai.Ctx, cell: Cell, point: [2]f64) ?rec.Action {
    const unit = ctx.unit();
    const from = engine.baseCell(unit);
    const shot = unit.attack_type_selected == st.AttackType.RANGE and engine.canLandRangeAttack(ctx.s, unit);
    var contact: Contact = .{ .cell = from, .steps = &.{}, .lava = false };
    if (!shot) {
        if (!ai.isMeleeSelection(unit.attack_type_selected) or unit.has(.no_melee)) return null;
        const footprint = engine.unitCells(unit);
        if (!ai.adjacent(footprint.slice(), &.{cell})) contact = routeToContact(ctx, &.{cell}) orelse return null;
    }
    const action: rec.Action = .{ .obstacle_attack = .{
        .attacker = ctx.ui,
        .target_x = point[0],
        .target_y = point[1],
        .attack_from = contact.cell,
        .has_from = !shot,
        .path = contact.steps,
        .has_lava = contact.lava,
    } };
    var trial = ctx.s.*;
    var events: engine.Events = .{};
    return if (engine.apply(&trial, action, &events) and !trial.overflow) action else null;
}

pub const SpellAim = enum { unit, cell, army };

pub fn spellAim(state: *const State, spell: u8) ?SpellAim {
    return switch (state.spell_cfg[spell].target) {
        st.SpellTarget.ANY_ALLY, st.SpellTarget.ANY_ENEMY, st.SpellTarget.ENEMY_WITHIN_MOVEMENT_RANGE => .unit,
        st.SpellTarget.FREE_CELL, st.SpellTarget.ALLIES_AREA => .cell,
        st.SpellTarget.ALL_ALLIES, st.SpellTarget.ALL_FLYING, st.SpellTarget.RANDOM_CLOSE_TO_CASTER => .army,
        else => null,
    };
}

pub fn canPrepareSpell(state: *const State, slot: u8, spell: u8) bool {
    if (spell >= st.N_CAST_SPELLS or spellAim(state, spell) == null) return false;
    const unit = &state.units[slot];
    if (unit.moved_this_turn) return false;
    const book = unit.bookSpell(spell) orelse return false;
    return spells.usable(unit, book, &state.spell_cfg[spell]);
}

/// Why the prepared unit spell cannot land on a creature, in the web's words (game/core/src/scenes/spellRefusal.ts):
/// the board hint and the fight log line. `template` is an English line with `{spell}`, `{target}`, `{effect}`,
/// `{blocker}` and `{level}` slots; Aggr and a Hidden enemy are answered by their own hints.
pub const SpellRefusal = struct {
    template: []const u8,
    aggr: bool = false,
    hidden: bool = false,
    effect: ?[]const u8 = null,
    /// The creature standing in the spell's line.
    blocker: ?u8 = null,
    level: ?f64 = null,
};

const generic_refusal: SpellRefusal = .{ .template = "Cannot cast {spell} on {target}" };

/// Names the rule that refused `spell` on `target`. Ask only after spellAction refused it: the engine decides, this only
/// says why, walking spells.zig's castSpellOriented and canCastSpell in the order the web's armedSpellRefusal does
/// (Hidden, Aggr, the canCastSpell branches, then the line of sight).
pub fn spellRefusal(state: *const State, slot: u8, target: u8, spell_raw: u8) SpellRefusal {
    if (!canPrepareSpell(state, slot, spell_raw)) return generic_refusal;
    const caster = &state.units[slot];
    const unit = &state.units[target];
    const spell: spells.CS = @fromBackingInt(@intCast(spell_raw));
    const cfg = &state.spell_cfg[spell_raw];
    const enemy = unit.team != caster.team;
    if (state.disguise and enemy and unit.isHidden()) return .{ .template = "Cannot cast {spell}", .hidden = true };
    const enemy_spell = cfg.target == st.SpellTarget.ANY_ENEMY or cfg.target == st.SpellTarget.ENEMY_WITHIN_MOVEMENT_RANGE;
    if (enemy and enemy_spell) {
        if (combat.forcedTarget(state, caster)) |forced| {
            if (forced != target) return .{ .template = "", .aggr = true };
        }
    }
    if (!spells.canCastSpell(state, slot, target, spell, cfg)) return canCastRefusal(state, slot, target, spell, cfg);
    if (!spells.lineOfSightClear(state, slot, target, spell)) {
        const walls = spell == .ring_of_fire;
        const blocker = if (spell == .vine_throw or walls)
            laneBlocker(state, engine.baseCell(caster), engine.baseCell(unit), walls)
        else
            null;
        return if (blocker) |b| .{ .template = "{spell} is blocked by {blocker}", .blocker = b } else .{ .template = "{spell} is blocked by an obstacle" };
    }
    return generic_refusal;
}

/// canCastSpell's branches (spells.zig), each refusal named; the generic line when none explains it.
fn canCastRefusal(state: *const State, slot: u8, target: u8, spell: spells.CS, cfg: *const st.SpellConfig) SpellRefusal {
    const caster = &state.units[slot];
    const unit = &state.units[target];
    const same_team = caster.team == unit.team;
    const own = !cfg.self_cast and (slot == target or (caster.name_id == unit.name_id and same_team));
    const immune = engine.getMagicResist(unit) == 100;
    const SP = st.SpellPower;
    const ST = st.SpellTarget;
    if (cfg.power_type == SP.RESURRECT) {
        if (!same_team) return .{ .template = "{spell} can only target allies" };
        if (unit.amount_died <= 0) return .{ .template = "{target} has no fallen creatures" };
        if (unit.has(.mechanism)) return .{ .template = "{target} cannot be resurrected" };
        if (own) return .{ .template = "{target} cannot receive its own {spell}" };
        return generic_refusal;
    }
    if (cfg.power_type == SP.HEAL) {
        if (!same_team) return .{ .template = "{spell} can only target allies" };
        if (cfg.is_giftable) {
            if (spell.gifted()) |id| {
                if (unit.has(id)) return .{ .template = "{target} already has {effect}", .effect = spell.name() };
            }
            if (@as(f64, @floatFromInt(unit.level)) > cfg.max_gift_level) {
                return .{ .template = "{spell} can only be gifted up to level {level}", .level = cfg.max_gift_level };
            }
        } else {
            if (immune) return .{ .template = "{target} is immune to magic" };
            if (unit.has(.mechanism)) return .{ .template = "{target} cannot be healed" };
            if (unit.hp >= unit.max_hp) return .{ .template = "{target} is at full health" };
        }
        if (own) return .{ .template = "{target} cannot receive its own {spell}" };
        return generic_refusal;
    }
    if (cfg.target == ST.ANY_ALLY) {
        if (!same_team) return .{ .template = "{spell} can only target allies" };
        if (immune) return .{ .template = "{target} is immune to magic" };
        if (own) return .{ .template = "{target} cannot receive its own {spell}" };
        return alreadyApplied(unit, spell, cfg) orelse generic_refusal;
    }
    if (cfg.target == ST.ANY_ENEMY or cfg.target == ST.ENEMY_WITHIN_MOVEMENT_RANGE) {
        if (same_team) return .{ .template = "{spell} can only target enemies" };
        if (cfg.target == ST.ENEMY_WITHIN_MOVEMENT_RANGE) {
            if (unit.fw != caster.fw or unit.fh != caster.fh) return .{ .template = "{spell} needs a creature of the same size" };
            if (!spells.castlingReach(state, slot, target)) return .{ .template = "{target} is out of reach" };
        }
        if (immune) return .{ .template = "{target} is immune to magic" };
        if (cfg.power_type == SP.MIND and engine.moraleLocked(unit)) return .{ .template = "{target} is immune to mind spells" };
        if (spells.elementMultiplier(cfg.element, unit) <= 0) return .{ .template = "{target} is immune to {spell}" };
        return alreadyApplied(unit, spell, cfg) orelse generic_refusal;
    }
    return generic_refusal;
}

/// canCastSpell's notAlreadyApplied, naming the status the target already carries: the spell's own or its conflict.
fn alreadyApplied(unit: *const st.Unit, spell: spells.CS, cfg: *const st.SpellConfig) ?SpellRefusal {
    const Carries = struct {
        fn f(u: *const st.Unit, buff: bool, id: st.SpellId) bool {
            if (buff) return u.buffs.find(id) != null;
            return u.effects.find(id) != null or u.debuffs.find(id) != null;
        }
    };
    // The runes stack: carrying one is no reason to refuse another.
    const stacks = cfg.is_buff and (spell == .armor_rune or spell == .weapon_rune);
    if (spell.applied()) |id| {
        if (!stacks and Carries.f(unit, cfg.is_buff, id)) return .{ .template = "{target} already has {effect}", .effect = spell.name() };
    }
    if (cfg.conflict) |id| {
        if (Carries.f(unit, cfg.is_buff, id)) return .{ .template = "{target} already has {effect}", .effect = id.name() };
    }
    return null;
}

/// The creature first in the way of Vine Throw's or Ring of Fire's lane, to name it; terrain, the board's edge and a
/// clear lane give null. spells.zig's sightBlocked walks the same 8-connected Bresenham lane and only answers whether
/// something blocks: it decides, this names.
fn laneBlocker(state: *const State, from: Cell, to: Cell, walls: bool) ?u8 {
    const caster_code = state.grid.board[@intCast(from.x)][@intCast(from.y)];
    const target_code = state.grid.board[@intCast(to.x)][@intCast(to.y)];
    var x = from.x;
    var y = from.y;
    const dx: i32 = @intCast(@abs(to.x - x));
    const dy: i32 = @intCast(@abs(to.y - y));
    const sx: i32 = if (x < to.x) 1 else -1;
    const sy: i32 = if (y < to.y) 1 else -1;
    var err = dx - dy;
    var guard: i32 = 0;
    while (guard <= dx + dy + 1 and !(x == to.x and y == to.y)) : (guard += 1) {
        const e2 = err * 2;
        if (e2 > -dy) {
            err -= dy;
            x += sx;
        }
        if (e2 < dx) {
            err += dx;
            y += sy;
        }
        const cell: Cell = .{ .x = x, .y = y };
        if (x == to.x and y == to.y) break;
        if (!engine.cellWithinGrid(cell)) {
            if (walls) return null;
            continue;
        }
        const code = state.grid.board[@intCast(x)][@intCast(y)];
        if (code == st.EMPTY or code == st.LAVA) continue;
        if (code == st.BLOCK or code == st.HOLE) {
            if (walls) return null;
            continue;
        }
        if (st.isUnitCode(code) and code != caster_code and code != target_code) return code - 1;
    }
    return null;
}

pub const FireWallAim = struct {
    footprint: engine.Cells = .{},
    lit: engine.Cells = .{},
};

// Mirrors the four-cell Fire Wall footprint and board rules in Zig's fireWallCast.
pub fn fireWallAim(state: *const State, center: Cell, orientation: u2) FireWallAim {
    const dx, const dy = switch (orientation) {
        0 => .{ @as(i32, 1), @as(i32, 0) },
        1 => .{ @as(i32, 1), @as(i32, -1) },
        2 => .{ @as(i32, 0), @as(i32, 1) },
        3 => .{ @as(i32, 1), @as(i32, 1) },
    };
    var result: FireWallAim = .{};
    var new_cells: usize = 0;
    for (0..4) |index| {
        const offset = @as(i32, @intCast(index)) - 2;
        const cell: Cell = .{ .x = center.x + dx * offset, .y = center.y + dy * offset };
        if (!engine.cellWithinGrid(cell)) continue;
        result.footprint.push(cell);
        const tile = state.grid.board[@intCast(cell.x)][@intCast(cell.y)];
        if (tile != st.EMPTY and tile != st.LAVA) continue;
        result.lit.push(cell);
        if (!state.fight.hasFire(cell.x, cell.y)) new_cells += 1;
    }
    if (@as(usize, state.fight.n_fire) + new_cells > st.MAX_FIRE) result.lit.len = 0;
    return result;
}

pub fn spellAction(state: *const State, slot: u8, spell: u8, cell: ?Cell, orientation: u2) ?rec.Action {
    if (!canPrepareSpell(state, slot, spell)) return null;
    const where = spellAim(state, spell) orelse return null;
    const target = if (where == .unit) ai.occupant(state, cell orelse return null) orelse return null else 0;
    if ((where == .army) != (cell == null)) return null;
    const action: rec.Action = .{ .cast_spell = .{
        .caster = slot,
        .spell = spell,
        .target = target,
        .has_target = where == .unit,
        .cell = cell orelse .{ .x = 0, .y = 0 },
        .has_cell = where == .cell,
        .orientation = orientation,
    } };
    // Ask the actual Zig cast to validate the aim. Its RNG and state changes stay in the scratch board.
    var scratch = state.*;
    var events: engine.Events = .{};
    return if (engine.apply(&scratch, action, &events) and !scratch.overflow) action else null;
}
