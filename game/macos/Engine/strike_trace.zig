const std = @import("std");
const st = @import("state.zig");
const engine = @import("engine.zig");
const chakram = @import("chakram_trace.zig");
const gaze = @import("petrification_trace.zig");

pub const Health = struct {
    id: u8,
    name_id: u16,
    team: u8,
    hp: f64,
    amount: f64,
    anchor: st.Cell,
    abilities: st.AbilityMask,
    buffs: st.SpellList,
    debuffs: st.SpellListN(st.MAX_DEBUFFS),
    effects: st.SpellListN(st.MAX_EFFECTS),
};

pub const Snapshot = struct {
    entries: [st.MAX_UNITS]Health = undefined,
    count: usize = 0,

    pub fn capture(state: *const st.State) Snapshot {
        var snapshot: Snapshot = .{};
        snapshot.fill(state);
        return snapshot;
    }

    fn fill(snapshot: *Snapshot, state: *const st.State) void {
        snapshot.count = 0;
        for (state.holderOrder()) |slot| {
            const unit = &state.units[slot];
            if (unit.isDead()) continue;
            snapshot.entries[snapshot.count] = .{
                .id = unit.uid,
                .name_id = unit.name_id,
                .team = unit.team,
                .hp = engine.cumulativeHp(unit),
                .amount = unit.amount_alive,
                .anchor = engine.baseCell(unit),
                .abilities = unit.ability_mask,
                .buffs = unit.buffs,
                .debuffs = unit.debuffs,
                .effects = unit.effects,
            };
            snapshot.count += 1;
        }
    }

    pub fn find(snapshot: *const Snapshot, id: u8) ?*const Health {
        for (snapshot.entries[0..snapshot.count]) |*unit| if (unit.id == id) return unit;
        return null;
    }
};

pub fn hasResponded(state: *const st.State, slot: u8) bool {
    return state.units[slot].responded or state.fight.replied & engine.unitBit(slot) != 0;
}

pub const Kind = enum { melee, shot, obstacle_melee, obstacle_shot };
pub const Splash = struct { center: st.Cell, single: bool = false };
pub const Aim = struct {
    cell: ?st.Cell = null,
    target: ?u8 = null, // slot in a shot or swing, converted to a UID at launch
    end: ?[2]f64 = null,
    splash: ?Splash = null,
    piercing: bool = false,
};
pub const Reply = struct { actor: u8, target: u8, spent: bool };
pub const Miss = struct { actor: u8, target: u8 };
pub const Cleanse = struct { actor: u8, target: u8, progress: f64 };
pub const BorrowedBuff = struct { receiver: u8, donor: u8, spell: st.SpellId, laps: f64 };
/// Predatory Assimilation's steal: the ability card that left the victim for the thief.
pub const AbilitySteal = struct { thief: u8, victim: u8, name: []const u8 };
/// A Lucky Strike roll that multiplied an attack or its reply, which the web lists in damageForAnimation.luckyStrikeBy.
pub const LuckyStrike = struct { actor: u8 };
pub const RayContact = struct { target: u8, progress: f64 };
pub const RangedKill = struct { actor: u8, target: u8 };
pub const ReflectedHit = struct { source: u8, target: u8, damage: f64, casualties: f64, lethal: bool };
pub const SwordBurn = struct { source: u8, target: u8 };
pub const LightningHit = struct {
    source: u8,
    target: u8,
    damage: f64,
    casualties: f64,
    lethal: bool,
    shield: ?enum { water, covenant },
    waterSpentBefore: bool,
    covenantBefore: bool,
};
pub const FuseHit = struct { target: u8, damage: f64, casualties: f64, lethal: bool };
/// A Fire Breath burn on a creature standing on the band behind the breather's target.
pub const BreathHit = struct { source: u8, target: u8, damage: f64, casualties: f64, lethal: bool };
/// Poison that lands as the next creature activates, in the turn advance after a command.
pub const PoisonTick = struct { target: u8, damage: f64, casualties: f64, lethal: bool };
/// One stack's share of an Armageddon wave, which lands as a lap begins.
pub const ArmageddonHit = struct { target: u8, wave: u8, damage: f64, casualties: f64, lethal: bool };
pub const CapturedFuse = struct { source: u8, hits: std.ArrayList(FuseHit) = .empty };

pub const Gravechain = struct {
    pub const Position = struct { x: f64, y: f64 };
    pub const Link = struct {
        target: u8,
        parent: ?u8,
        depth: usize,
        position: Position,
        applied: bool = false,
    };

    source: u8,
    links: []const Link,
};

pub const GravechainRoute = struct {
    links: [st.MAX_UNITS]Gravechain.Link = undefined,
    count: usize = 0,
    applied: bool = false,

    pub fn link(route: *GravechainRoute, target: *const st.Unit, parent: ?u8, depth: usize) void {
        route.links[route.count] = .{
            .target = target.uid,
            .parent = parent,
            .depth = depth,
            .position = .{ .x = (target.pos_x - engine.MIN_X) / engine.CELL, .y = (target.pos_y - engine.MIN_Y) / engine.CELL },
        };
        route.count += 1;
    }

    pub fn bind(route: *GravechainRoute, index: usize) void {
        route.links[index].applied = true;
        route.applied = true;
    }
};

pub const Strike = struct {
    kind: Kind,
    target: ?u8,
    aim: Aim,
    misses: [st.MAX_UNITS]Miss = undefined,
    miss_count: usize = 0,
    cleanses: [st.MAX_UNITS]Cleanse = undefined,
    cleanse_count: usize = 0,
    borrowed_buffs: [st.MAX_UNITS]BorrowedBuff = undefined,
    borrowed_buff_count: usize = 0,
    ability_steals: [st.MAX_UNITS]AbilitySteal = undefined,
    ability_steal_count: usize = 0,
    lucky_strikes: [st.MAX_UNITS]LuckyStrike = undefined,
    lucky_strike_count: usize = 0,
    ray_contacts: [st.MAX_UNITS]RayContact = undefined,
    ray_contact_count: usize = 0,
    ranged_kills: [st.MAX_UNITS]RangedKill = undefined,
    ranged_kill_count: usize = 0,
    reply: ?Reply = null,
    flight_start: usize,
    gaze_start: usize,
    gravechain_start: usize,
    mirror_start: usize,
    fire_shield_start: usize,
    sword_start: usize,
    lightning_start: usize,
    breath_start: usize,
    end: ?*const Snapshot = null,
};

pub const max_strikes = 5;

pub const Capture = struct {
    state: *const st.State,
    boundaries: std.heap.ArenaAllocator,
    // Two opening stones, followed by a regular/echo volley, or three obstacle projectiles.
    strikes: [max_strikes]Strike = undefined,
    count: usize = 0,
    incomplete: bool = false,
    fuses: std.ArrayList(CapturedFuse) = .empty,
    gravechains: std.ArrayList(Gravechain) = .empty,
    mirror_hits: std.ArrayList(ReflectedHit) = .empty,
    fire_shield_hits: std.ArrayList(ReflectedHit) = .empty,
    sword_burns: std.ArrayList(SwordBurn) = .empty,
    lightning_hits: std.ArrayList(LightningHit) = .empty,
    breath_hits: std.ArrayList(BreathHit) = .empty,
    poison_ticks: std.ArrayList(PoisonTick) = .empty,
    armageddon_hits: std.ArrayList(ArmageddonHit) = .empty,

    pub fn init(state: *const st.State, allocator: std.mem.Allocator) Capture {
        return .{ .state = state, .boundaries = std.heap.ArenaAllocator.init(allocator) };
    }

    pub fn clear(self: *Capture) void {
        self.count = 0;
        self.incomplete = false;
        self.fuses = .empty;
        self.gravechains = .empty;
        self.mirror_hits = .empty;
        self.fire_shield_hits = .empty;
        self.sword_burns = .empty;
        self.lightning_hits = .empty;
        self.breath_hits = .empty;
        self.poison_ticks = .empty;
        self.armageddon_hits = .empty;
        _ = self.boundaries.reset(.retain_capacity);
    }

    pub fn slice(self: *const Capture) ?[]const Strike {
        if (self.incomplete) return null;
        return self.strikes[0..self.count];
    }
};

// Only collect strikes on the accepted action's state. AI search and forecasts use their own copies.
pub threadlocal var current: ?*Capture = null;

fn captureFor(state: *const st.State) ?*Capture {
    const capture = current orelse return null;
    return if (capture.state == state and !capture.incomplete) capture else null;
}

pub fn active(state: *const st.State) bool {
    return captureFor(state) != null;
}

pub fn begin(state: *const st.State, kind: Kind, aim: Aim) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == capture.strikes.len) {
        capture.incomplete = true;
        return;
    }
    if (capture.count > 0) {
        const boundary = capture.boundaries.allocator().create(Snapshot) catch {
            capture.incomplete = true;
            return;
        };
        boundary.fill(state);
        capture.strikes[capture.count - 1].end = boundary;
    }
    capture.strikes[capture.count] = .{
        .kind = kind,
        .target = if (aim.target) |slot| state.units[slot].uid else null,
        .aim = aim,
        .flight_start = if (chakram.current) |trace| trace.flights.count else 0,
        .gaze_start = gaze.pending(state).len,
        .gravechain_start = capture.gravechains.items.len,
        .mirror_start = capture.mirror_hits.items.len,
        .fire_shield_start = capture.fire_shield_hits.items.len,
        .sword_start = capture.sword_burns.items.len,
        .lightning_start = capture.lightning_hits.items.len,
        .breath_start = capture.breath_hits.items.len,
    };
    capture.count += 1;
}

pub fn reply(state: *const st.State, actor: u8, target: u8, missed: bool) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    capture.strikes[capture.count - 1].reply = .{
        .actor = state.units[actor].uid,
        .target = state.units[target].uid,
        .spent = false,
    };
    if (missed) miss(state, actor, target);
}

pub fn spendReply(state: *const st.State, actor: u8) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    if (capture.strikes[capture.count - 1].reply) |*response| {
        if (response.actor == state.units[actor].uid) response.spent = true;
    }
}

pub fn miss(state: *const st.State, actor: u8, target: u8) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.miss_count == strike.misses.len) return;
    strike.misses[strike.miss_count] = .{ .actor = state.units[actor].uid, .target = state.units[target].uid };
    strike.miss_count += 1;
}

/// The web presents the spin's own verdict for the chosen target, or the attacker on a reply.
pub fn spinMiss(state: *const st.State, actor: u8, target: u8, is_attack: bool) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    const primary: ?u8 = if (is_attack) strike.target else if (strike.reply) |response| response.target else null;
    if (primary == state.units[target].uid) miss(state, actor, target);
}

pub fn cleanse(state: *const st.State, actor: u8, target: u8, progress: f64) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.cleanse_count == strike.cleanses.len) return;
    strike.cleanses[strike.cleanse_count] = .{ .actor = state.units[actor].uid, .target = state.units[target].uid, .progress = progress };
    strike.cleanse_count += 1;
}

pub fn recordBorrowedBuff(state: *const st.State, receiver: u8, donor: u8, buff: st.AppliedSpell) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.borrowed_buff_count == strike.borrowed_buffs.len) return;
    strike.borrowed_buffs[strike.borrowed_buff_count] = .{
        .receiver = receiver,
        .donor = donor,
        .spell = buff.id,
        .laps = buff.shownLaps(),
    };
    strike.borrowed_buff_count += 1;
}

pub fn recordAbilitySteal(state: *const st.State, thief: u8, victim: u8, ability: st.AbilityId) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.ability_steal_count == strike.ability_steals.len) return;
    strike.ability_steals[strike.ability_steal_count] = .{ .thief = thief, .victim = victim, .name = ability.name() };
    strike.ability_steal_count += 1;
}

pub fn recordLuckyStrike(state: *const st.State, actor: u8) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.lucky_strike_count == strike.lucky_strikes.len) return;
    strike.lucky_strikes[strike.lucky_strike_count] = .{ .actor = actor };
    strike.lucky_strike_count += 1;
}

pub fn rayContact(state: *const st.State, target: u8, progress: f64) void {
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.ray_contact_count == strike.ray_contacts.len) return;
    strike.ray_contacts[strike.ray_contact_count] = .{ .target = state.units[target].uid, .progress = progress };
    strike.ray_contact_count += 1;
}

pub fn rangedKill(state: *const st.State, actor: u8, target: u8, damage: f64) void {
    if (damage <= 0) return;
    const victim = &state.units[target];
    const source = &state.units[actor];
    if (!victim.isDead() or victim.team == source.team) return;
    const capture = captureFor(state) orelse return;
    if (capture.count == 0) return;
    const strike = &capture.strikes[capture.count - 1];
    if (strike.kind != .shot or strike.ranged_kill_count == strike.ranged_kills.len) return;
    strike.ranged_kills[strike.ranged_kill_count] = .{ .actor = source.uid, .target = victim.uid };
    strike.ranged_kill_count += 1;
}

pub fn recordMirrorHit(state: *const st.State, source: u8, target: u8, damage: f64, casualties: f64, lethal: bool) void {
    const capture = captureFor(state) orelse return;
    if (damage <= 0) return;
    capture.mirror_hits.append(capture.boundaries.allocator(), .{
        .source = source,
        .target = target,
        .damage = damage,
        .casualties = casualties,
        .lethal = lethal,
    }) catch return;
}

pub fn recordPoisonTick(state: *const st.State, target: u8, damage: f64, casualties: f64, lethal: bool) void {
    const capture = captureFor(state) orelse return;
    if (damage <= 0 and casualties <= 0) return;
    capture.poison_ticks.append(capture.boundaries.allocator(), .{
        .target = target,
        .damage = damage,
        .casualties = casualties,
        .lethal = lethal,
    }) catch return;
}

pub fn recordArmageddonHit(state: *const st.State, target: u8, wave: i32, damage: f64, casualties: f64, lethal: bool) void {
    const capture = captureFor(state) orelse return;
    capture.armageddon_hits.append(capture.boundaries.allocator(), .{
        .target = target,
        .wave = @intCast(std.math.clamp(wave, 0, 255)),
        .damage = damage,
        .casualties = casualties,
        .lethal = lethal,
    }) catch return;
}

pub fn recordSwordBurn(state: *const st.State, source: u8, target: u8) void {
    const capture = captureFor(state) orelse return;
    capture.sword_burns.append(capture.boundaries.allocator(), .{ .source = source, .target = target }) catch return;
}

pub fn applyFireShieldDamage(state: *st.State, source: u8, target: u8, damage: f64) f64 {
    const capture = captureFor(state) orelse return engine.applyDamageFrom(state, target, damage, 0, false, st.Element.FIRE, source);
    const victim = &state.units[target];
    const hp = engine.cumulativeHp(victim);
    const amount = victim.amount_alive;
    const dealt = engine.applyDamageFrom(state, target, damage, 0, false, st.Element.FIRE, source);
    if (dealt > 0) capture.fire_shield_hits.append(capture.boundaries.allocator(), .{
        .source = state.units[source].uid,
        .target = victim.uid,
        .damage = hp - engine.cumulativeHp(victim),
        .casualties = amount - victim.amount_alive,
        .lethal = victim.isDead(),
    }) catch {};
    return dealt;
}

pub fn applyLightningDamage(state: *st.State, source: u8, target: u8, damage: f64) f64 {
    const capture = captureFor(state) orelse return engine.applyDamageFrom(state, target, damage, 0, false, st.Element.UNSET, null);
    const victim = &state.units[target];
    const hp = engine.cumulativeHp(victim);
    const amount = victim.amount_alive;
    const water = victim.buffs.get(.water_shield) != null;
    const water_spent = victim.water_shield_spent;
    const covenant = victim.buffs.get(.ember_covenant_blessing) != null;
    const dealt = engine.applyDamageFrom(state, target, damage, 0, false, st.Element.UNSET, null);
    capture.lightning_hits.append(capture.boundaries.allocator(), .{
        .source = state.units[source].uid,
        .target = victim.uid,
        .damage = @max(0, hp - engine.cumulativeHp(victim)),
        .casualties = @max(0, amount - victim.amount_alive),
        .lethal = victim.isDead(),
        .shield = if (covenant and victim.buffs.get(.ember_covenant_blessing) == null)
            .covenant
        else if (water and victim.buffs.get(.water_shield) == null)
            .water
        else
            null,
        .waterSpentBefore = water_spent,
        .covenantBefore = covenant,
    }) catch {};
    return dealt;
}

pub fn applyBreathDamage(state: *st.State, source: u8, target: u8, damage: f64) f64 {
    const capture = captureFor(state) orelse return engine.applyDamageFrom(state, target, damage, 0, false, st.Element.FIRE, source);
    const victim = &state.units[target];
    const hp = engine.cumulativeHp(victim);
    const amount = victim.amount_alive;
    const dealt = engine.applyDamageFrom(state, target, damage, 0, false, st.Element.FIRE, source);
    capture.breath_hits.append(capture.boundaries.allocator(), .{
        .source = state.units[source].uid,
        .target = victim.uid,
        .damage = @max(0, hp - engine.cumulativeHp(victim)),
        .casualties = @max(0, amount - victim.amount_alive),
        .lethal = victim.isDead(),
    }) catch {};
    return dealt;
}

pub fn beginFuse(state: *const st.State, source: u8) ?*CapturedFuse {
    const capture = current orelse return null;
    if (capture.state != state) return null;
    capture.fuses.append(capture.boundaries.allocator(), .{ .source = source }) catch return null;
    return &capture.fuses.items[capture.fuses.items.len - 1];
}

pub fn fuseHit(state: *const st.State, explosion: ?*CapturedFuse, target: u8, damage: f64, casualties: f64, lethal: bool) void {
    const fuse = explosion orelse return;
    const capture = current orelse return;
    if (capture.state != state) return;
    fuse.hits.append(capture.boundaries.allocator(), .{ .target = target, .damage = damage, .casualties = casualties, .lethal = lethal }) catch return;
}

pub fn beginGravechain(state: *const st.State, root: *const st.Unit) ?GravechainRoute {
    const capture = current orelse return null;
    if (capture.state != state) return null;
    var route: GravechainRoute = .{};
    route.link(root, null, 0);
    return route;
}

pub fn recordGravechain(state: *const st.State, route: *const GravechainRoute, source: u8) void {
    if (!route.applied) return;
    const capture = current orelse return;
    if (capture.state != state) return;
    const allocator = capture.boundaries.allocator();
    const links = allocator.dupe(Gravechain.Link, route.links[0..route.count]) catch return;
    capture.gravechains.append(allocator, .{ .source = source, .links = links }) catch return;
}
