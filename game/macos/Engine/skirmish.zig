const std = @import("std");
const ffi = @import("common/ffi.zig");
const engine = @import("common/engine.zig");
const combat = @import("common/combat.zig");
const artifacts = @import("common/artifacts.zig");
const ai = @import("common/ai.zig");
const pathing = @import("common/path.zig");
const spell_rules = @import("common/spells.zig");
const rec = @import("common/recording.zig");
const st = @import("common/state.zig");
const v08 = @import("common/v08/policy.zig");
const v08util = @import("common/v08/util.zig");
const tactics = @import("tactics.zig");
const projectile = @import("projectile_aim.zig");
const battle_log = @import("battle_log.zig");
const compare = @import("common/compare.zig");
const chakram = @import("common/chakram_trace.zig");
const gaze = @import("common/petrification_trace.zig");
const strikes = @import("common/strike_trace.zig");
const HealthSnapshot = strikes.Snapshot;

const alloc = std.heap.smp_allocator;
const max_laps = 64;
const max_moments = 8;

const MomentKind = enum { place, move, melee, shot, obstacle, spell, wait, defend, end_turn };
const Counterattack = struct { actor: u8, target: u8, spent: bool, splash: ?tactics.Splash = null };
const HealthChange = struct { target: u8, delta: f64, casualties: f64 };
const FuseExplosion = struct { source: u8, hits: []const strikes.FuseHit };
const StatusApplication = struct {
    target: u8,
    kind: StatusKind,
    name: []const u8,
    borrowedFrom: ?u8 = null,
    laps: ?f64 = null,
    attackGain: ?f64 = null,
};
const max_status_applications = st.MAX_UNITS * (st.MAX_SPELLS + st.MAX_DEBUFFS + st.MAX_EFFECTS);
const Presentation = struct {
    flights: chakram.Flights = .{},
    gazes: []const gaze.Impact = &.{},
    strikes: ?[]const strikes.Strike = null,
    fuses: []const strikes.CapturedFuse = &.{},
    gravechains: []const strikes.Gravechain = &.{},
    mirror_hits: []const strikes.ReflectedHit = &.{},
    fire_shield_hits: []const strikes.ReflectedHit = &.{},
    sword_burns: []const strikes.SwordBurn = &.{},
    lightning_hits: []const strikes.LightningHit = &.{},
    breath_hits: []const strikes.BreathHit = &.{},
};
const Moment = struct {
    kind: MomentKind,
    actor: u8,
    target: ?u8 = null,
    aim: ?st.Cell = null,
    aim_side: ?u8 = null,
    projectile_end: ?projectile.Point = null,
    spell: ?[]const u8 = null,
    spell_area: ?projectile.MeteorCells = null,
    crossed_fire: engine.Swept = .{},
    mirror_sources: [st.MAX_UNITS]u16 = undefined,
    mirror_count: usize = 0,
    mirror_hits: []const strikes.ReflectedHit = &.{},
    fire_shield_hits: []const strikes.ReflectedHit = &.{},
    sword_burns: []const strikes.SwordBurn = &.{},
    lightning_hits: []const strikes.LightningHit = &.{},
    breath_hits: []const strikes.BreathHit = &.{},
    poison_ticks: []const strikes.PoisonTick = &.{},
    armageddon_hits: []const strikes.ArmageddonHit = &.{},
    splash: ?tactics.Splash = null,
    counterattack: ?Counterattack = null,
    chakram_flights: chakram.Flights = .{},
    gaze_impacts: [st.MAX_UNITS * 3]gaze.Impact = undefined,
    gaze_len: usize = 0,
    hurt: [st.MAX_UNITS]u16 = undefined,
    hurt_len: usize = 0,
    health_changes: [st.MAX_UNITS]HealthChange = undefined,
    health_len: usize = 0,
    status_applications: [max_status_applications]StatusApplication = undefined,
    status_len: usize = 0,
    shield_breaks: [st.MAX_UNITS]u16 = undefined,
    shield_break_len: usize = 0,
    covenant_breaks: [st.MAX_UNITS]u16 = undefined,
    covenant_break_len: usize = 0,
    covenant_absorbs: [st.MAX_UNITS]u16 = undefined,
    covenant_absorb_len: usize = 0,
    route: [64]st.Cell = undefined,
    route_len: usize = 0,
    strikes: []const Moment = &.{},
    misses: [st.MAX_UNITS]strikes.Miss = undefined,
    miss_count: usize = 0,
    cleanses: [st.MAX_UNITS]strikes.Cleanse = undefined,
    cleanse_count: usize = 0,
    ability_steals: [st.MAX_UNITS]strikes.AbilitySteal = undefined,
    ability_steal_count: usize = 0,
    lucky_strikes: [st.MAX_UNITS]strikes.LuckyStrike = undefined,
    lucky_strike_count: usize = 0,
    ray_contacts: [st.MAX_UNITS]strikes.RayContact = undefined,
    ray_contact_count: usize = 0,
    ranged_kills: [st.MAX_UNITS]strikes.RangedKill = undefined,
    ranged_kill_count: usize = 0,
    last_fuse_explosions: []const FuseExplosion = &.{},
    gravechains: []const strikes.Gravechain = &.{},
    piercing: ?bool = null,
    obstacle_ranged: ?bool = null,
};

const DamageTally = struct {
    name_id: u16,
    team: u8,
    amount: f64 = 0,
};

const Battle = struct {
    handle: *ffi.Handle,
    winner: ?u8 = null,
    stalled: bool = false,
    deploying: ?u8 = null,
    prepared_spell: ?u8 = null,
    fire_wall_orientation: u2 = 0,
    sandbox: bool = false,
    automated_teams: u8 = 1 << st.Team.RIGHT,
    revision: u32 = 0,
    moments: [max_moments]Moment = undefined,
    strike_storage: std.heap.ArenaAllocator = std.heap.ArenaAllocator.init(alloc),
    n_moments: usize = 0,
    journal: battle_log.Journal = .{},
    damage: [st.MAX_UIDS]?DamageTally = @splat(null),
    opponent_profile: v08util.Battle = .{},

    fn beginUpdate(self: *Battle) void {
        self.revision += 1;
        self.n_moments = 0;
        _ = self.strike_storage.reset(.retain_capacity);
        self.journal.len = 0;
        self.journal.incomplete = false;
    }

    fn recordAction(self: *Battle, action: rec.Action, before: *const HealthSnapshot, after: *const HealthSnapshot, board: ?*const st.State, presentation: Presentation) void {
        if (self.n_moments == self.moments.len) return;
        var path: []const st.Cell = &.{};
        var moment: Moment = switch (action) {
            .move_unit => |move| blk: {
                path = move.path;
                break :blk .{ .kind = .move, .actor = move.unit };
            },
            .melee_attack => |strike| blk: {
                path = strike.path;
                break :blk .{ .kind = .melee, .actor = strike.attacker, .target = strike.target };
            },
            .range_attack => |shot| .{
                .kind = .shot,
                .actor = shot.attacker,
                .target = if (shot.free) null else shot.target,
                .aim = shot.aim_cell orelse if (shot.free) engine.cellForPosition(shot.tx, shot.ty) else null,
                .aim_side = if (shot.aim_cell != null) shot.aim_side else null,
            },
            .area_throw_attack => |area| .{ .kind = .shot, .actor = area.attacker, .aim = area.target_cell },
            .obstacle_attack => |hit| blk: {
                path = hit.path;
                break :blk .{ .kind = .obstacle, .actor = hit.attacker, .aim = engine.cellForPosition(hit.target_x, hit.target_y) };
            },
            .cast_spell => |cast| .{
                .kind = .spell,
                .actor = cast.caster,
                .target = if (cast.has_target) cast.target else null,
                .aim = if (cast.has_cell) cast.cell else null,
                .spell = @as(st.CastSpell, @fromBackingInt(@intCast(cast.spell))).name(),
            },
            .wait_turn => |turn| .{ .kind = .wait, .actor = turn.unit },
            .defend_turn => |turn| .{ .kind = .defend, .actor = turn.unit },
            .end_turn => |turn| .{ .kind = .end_turn, .actor = turn.unit },
            else => return,
        };
        if (board) |prior| {
            const slotted = engine.actionToSlots(prior, action);
            moment.splash = tactics.actionSplash(prior, slotted);
            switch (slotted) {
                .range_attack => |shot| if (shot.free) {
                    var hits: [st.MAX_UNITS]projectile.ShotHit = undefined;
                    const ray = projectile.throughShot(prior, shot.attacker, .{ shot.tx, shot.ty }, &hits);
                    moment.projectile_end = ray.end;
                    if (ray.hits.len > 0) moment.target = ray.hits[0].target;
                } else if (shot.aim_cell) |cell| {
                    if (projectile.rangeEdge(prior, shot.attacker, shot.target, cell, shot.aim_side, null)) |edge| {
                        moment.projectile_end = edge.obstacle;
                        if (moment.splash == null and edge.interception != null) {
                            moment.projectile_end = edge.interception;
                            moment.target = edge.primary;
                        }
                    }
                },
                .cast_spell => |cast| {
                    if (cast.has_target) {
                        const aim = projectile.spellTarget(prior, cast.caster, cast.target, cast.spell, null);
                        moment.projectile_end = aim.end;
                        moment.target = aim.primary;
                        if (aim.splash) |center| moment.splash = .{ .center = center };
                    }
                    if (cast.has_cell) moment.spell_area = projectile.meteorCells(@fromBackingInt(@intCast(cast.spell)), cast.cell);
                    const feedback = projectile.spellFeedback(prior, cast, &moment.mirror_sources, &moment.covenant_absorbs);
                    moment.mirror_count = feedback.reflections;
                    moment.covenant_absorb_len = feedback.absorbs;
                },
                .obstacle_attack => |hit| if (!hit.has_from and moment.splash == null) {
                    moment.projectile_end = projectile.Point.fromWorld(.{ hit.target_x, hit.target_y });
                },
                else => {},
            }
        }
        const flights = presentation.flights;
        moment.chakram_flights = flights;
        moment.gaze_len = presentation.gazes.len;
        @memcpy(moment.gaze_impacts[0..moment.gaze_len], presentation.gazes);
        moment.last_fuse_explosions = self.copyFuseExplosions(presentation.fuses);
        moment.gravechains = self.copyGravechains(presentation.gravechains);
        moment.mirror_hits = self.strike_storage.allocator().dupe(strikes.ReflectedHit, presentation.mirror_hits) catch &.{};
        moment.fire_shield_hits = self.strike_storage.allocator().dupe(strikes.ReflectedHit, presentation.fire_shield_hits) catch &.{};
        moment.sword_burns = self.strike_storage.allocator().dupe(strikes.SwordBurn, presentation.sword_burns) catch &.{};
        moment.lightning_hits = self.strike_storage.allocator().dupe(strikes.LightningHit, presentation.lightning_hits) catch &.{};
        moment.breath_hits = self.strike_storage.allocator().dupe(strikes.BreathHit, presentation.breath_hits) catch &.{};
        if (moment.kind == .shot and flights.count != 0) {
            const first = &flights.items[0];
            if (first.actor == moment.actor) moment.target = first.contacts[0].target;
        }
        if (presentation.strikes) |recorded| {
            if (recorded.len == 1) {
                applyStrike(&moment, &moment, recorded[0], board, true);
            } else if (recorded.len > 1) {
                for (recorded) |strike| {
                    if (strike.reply) |reply| {
                        moment.counterattack = recordedReply(moment.kind, moment.actor, reply, board);
                        break;
                    }
                }
            } else if (moment.kind == .melee or moment.kind == .obstacle) {
                // A move through Fire Wall can finish this command before a swing was made.
                moment.kind = .move;
            }
        }
        recordHealthChanges(&moment, before, after);
        self.tallyDamage(&moment, before);
        if (board) |prior| {
            if (path.len != 0 and prior.fight.n_fire != 0 and std.mem.indexOfScalar(u16, moment.hurt[0..moment.hurt_len], moment.actor) != null) {
                if (prior.slotOf(moment.actor)) |slot| {
                    const mover = &prior.units[slot];
                    const factors = engine.fireBurnFactors(mover);
                    if (factors.elem > 0 and factors.mr < 100) {
                        const origin = engine.unitCells(mover);
                        const landing = engine.cellsForAnchor(path[path.len - 1], mover.fw, mover.fh);
                        engine.burningCellsEntered(prior, slot, origin.slice(), path, landing.slice(), false, &moment.crossed_fire);
                    }
                }
            }
        }
        recordStatusApplications(&moment, before, after, presentation.strikes orelse &.{});
        if (path.len != 0) {
            if (before.find(moment.actor)) |actor| {
                if (!ai.sameCell(path[0], actor.anchor)) {
                    moment.route[0] = actor.anchor;
                    moment.route_len = 1;
                }
            }
            const steps = @min(path.len, moment.route.len - moment.route_len);
            @memcpy(moment.route[moment.route_len..][0..steps], path[0..steps]);
            moment.route_len += steps;
        }
        if (presentation.strikes) |recorded| {
            if (recorded.len > 1) {
                moment.strikes = self.recordStrikes(&moment, before, after, board, recorded);
            }
        }
        self.moments[self.n_moments] = moment;
        self.n_moments += 1;
    }

    fn recordStrikes(self: *Battle, moment: *const Moment, before: *const HealthSnapshot, after: *const HealthSnapshot, board: ?*const st.State, recorded: []const strikes.Strike) []const Moment {
        const phases = self.strike_storage.allocator().alloc(Moment, recorded.len) catch return &.{};
        var prior = before;
        for (recorded, phases, 0..) |strike, *phase, index| {
            const end = strike.end orelse after;
            phase.* = .{ .kind = moment.kind, .actor = moment.actor };
            applyStrike(phase, moment, strike, board, recorded[0].kind == .shot);
            if (index == 0) {
                phase.route_len = moment.route_len;
                @memcpy(phase.route[0..phase.route_len], moment.route[0..moment.route_len]);
                phase.crossed_fire = moment.crossed_fire;
            }
            const next = if (index + 1 < recorded.len) recorded[index + 1] else null;
            const flights = moment.chakram_flights.items[strike.flight_start..if (next) |later| later.flight_start else moment.chakram_flights.count];
            phase.chakram_flights.count = flights.len;
            @memcpy(phase.chakram_flights.items[0..flights.len], flights);
            const gazes = moment.gaze_impacts[strike.gaze_start..if (next) |later| later.gaze_start else moment.gaze_len];
            phase.gaze_len = gazes.len;
            @memcpy(phase.gaze_impacts[0..gazes.len], gazes);
            if (moment.gravechains.len > 0) {
                const wave_start = if (index == 0) 0 else strike.gravechain_start;
                const wave_end = if (next) |later| later.gravechain_start else moment.gravechains.len;
                phase.gravechains = moment.gravechains[wave_start..wave_end];
            }
            if (moment.mirror_hits.len > 0) {
                const start = if (index == 0) 0 else strike.mirror_start;
                const end_index = if (next) |later| later.mirror_start else moment.mirror_hits.len;
                phase.mirror_hits = moment.mirror_hits[start..end_index];
            }
            if (moment.fire_shield_hits.len > 0) {
                const end_index = if (next) |later| later.fire_shield_start else moment.fire_shield_hits.len;
                phase.fire_shield_hits = moment.fire_shield_hits[strike.fire_shield_start..end_index];
            }
            if (moment.sword_burns.len > 0) {
                const start = if (index == 0) 0 else strike.sword_start;
                const end_index = if (next) |later| later.sword_start else moment.sword_burns.len;
                phase.sword_burns = moment.sword_burns[start..end_index];
            }
            if (moment.lightning_hits.len > 0) {
                const end_index = if (next) |later| later.lightning_start else moment.lightning_hits.len;
                phase.lightning_hits = moment.lightning_hits[strike.lightning_start..end_index];
            }
            if (moment.breath_hits.len > 0) {
                const start = if (index == 0) 0 else strike.breath_start;
                const end_index = if (next) |later| later.breath_start else moment.breath_hits.len;
                phase.breath_hits = moment.breath_hits[start..end_index];
            }
            recordHealthChanges(phase, prior, end);
            recordStatusApplications(phase, prior, end, recorded[index..][0..1]);
            if (next == null) phase.last_fuse_explosions = moment.last_fuse_explosions;
            prior = end;
        }
        return phases;
    }

    fn copyFuseExplosions(self: *Battle, fuses: []const strikes.CapturedFuse) []const FuseExplosion {
        if (fuses.len == 0) return &.{};
        const allocator = self.strike_storage.allocator();
        const explosions = allocator.alloc(FuseExplosion, fuses.len) catch return &.{};
        for (fuses, explosions) |fuse, *explosion| {
            const hits = allocator.dupe(strikes.FuseHit, fuse.hits.items) catch return &.{};
            explosion.* = .{ .source = fuse.source, .hits = hits };
        }
        return explosions;
    }

    fn copyGravechains(self: *Battle, waves: []const strikes.Gravechain) []const strikes.Gravechain {
        if (waves.len == 0) return &.{};
        const allocator = self.strike_storage.allocator();
        const copied = allocator.alloc(strikes.Gravechain, waves.len) catch return &.{};
        for (waves, copied) |wave, *recorded| {
            const links = allocator.dupe(strikes.Gravechain.Link, wave.links) catch return &.{};
            recorded.* = .{ .source = wave.source, .links = links };
        }
        return copied;
    }

    fn tallyDamage(self: *Battle, moment: *const Moment, before: *const HealthSnapshot) void {
        switch (moment.kind) {
            .melee, .shot, .spell, .obstacle => {},
            else => return,
        }
        const actor = before.find(moment.actor) orelse return;
        for (moment.health_changes[0..moment.health_len]) |change| {
            if (change.delta >= 0) continue;
            const victim = before.find(change.target) orelse continue;
            // The response belongs to the defending stack.
            const source = if (victim.team != actor.team)
                actor
            else if (victim.id == actor.id and (moment.kind == .melee or moment.kind == .shot))
                before.find(if (moment.counterattack) |reply| reply.actor else moment.target orelse continue) orelse continue
            else
                continue;
            if (self.damage[source.id] == null) self.damage[source.id] = .{ .name_id = source.name_id, .team = source.team };
            self.damage[source.id].?.amount -= change.delta;
        }
    }

    fn recordEvents(self: *Battle, events: []const rec.Event) void {
        for (events) |event| {
            if (event.kind == .fight_finished) self.winner = @intCast(event.arg);
        }
    }

    fn findTurn(self: *Battle) void {
        const state = &self.handle.state;
        var capture = strikes.Capture.init(state, alloc);
        defer capture.boundaries.deinit();
        defer self.attachTransition(capture.poison_ticks.items, capture.armageddon_hits.items);
        const previous_strikes = strikes.current;
        strikes.current = &capture;
        defer strikes.current = previous_strikes;
        for (0..2) |pass| {
            for (0..@as(usize, state.n_holder) + 2) |_| {
                if (state.active >= 0 or state.fight.finished) return;
                var events: engine.Events = .{};
                const advance: rec.Action = .{ .advance = .{ .damage_dealt_this_lap = state.damage_lap == state.fight.lap } };
                const seed = state.rng.state;
                _ = engine.apply(state, advance, &events);
                self.journal.push(advance, seed, state, events.slice());
                self.recordEvents(events.slice());
            }
            if (state.active >= 0 or state.fight.finished) return;
            if (pass == 0) {
                if (!engine.forceStalledLap(state)) break;
                self.journal.incomplete = true;
            }
        }
        self.stalled = true;
    }

    /// A poison tick lands as the next creature activates, and an Armageddon wave as a lap begins, both in the turn
    /// advance that follows a command. The browser presents them after that command, so they join the command's last
    /// moment (its last phase when split).
    fn attachTransition(self: *Battle, ticks: []const strikes.PoisonTick, waves: []const strikes.ArmageddonHit) void {
        if (self.n_moments == 0) return;
        const moment = &self.moments[self.n_moments - 1];
        const phase: ?*Moment = if (moment.strikes.len > 0) @constCast(&moment.strikes[moment.strikes.len - 1]) else null;
        if (ticks.len > 0) {
            const merged = self.strike_storage.allocator().alloc(strikes.PoisonTick, moment.poison_ticks.len + ticks.len) catch return;
            @memcpy(merged[0..moment.poison_ticks.len], moment.poison_ticks);
            @memcpy(merged[moment.poison_ticks.len..], ticks);
            moment.poison_ticks = merged;
            if (phase) |last| last.poison_ticks = merged;
        }
        if (waves.len > 0) {
            const merged = self.strike_storage.allocator().alloc(strikes.ArmageddonHit, moment.armageddon_hits.len + waves.len) catch return;
            @memcpy(merged[0..moment.armageddon_hits.len], moment.armageddon_hits);
            @memcpy(merged[moment.armageddon_hits.len..], waves);
            moment.armageddon_hits = merged;
            if (phase) |last| last.armageddon_hits = merged;
        }
    }

    fn player(self: *const Battle) ?u8 {
        const state = &self.handle.state;
        if (self.stalled or state.fight.finished or state.active < 0) return null;
        const slot: u8 = @intCast(state.active);
        return if (!self.automates(slot)) slot else null;
    }

    fn automates(self: *const Battle, slot: u8) bool {
        const unit = &self.handle.state.units[slot];
        return unit.has(.ai_driven) or self.automated_teams & (@as(u8, 1) << @as(u3, @intCast(unit.team))) != 0;
    }

    fn commit(self: *Battle, action: rec.Action) bool {
        // A refused command leaves the current board, attack mode and RNG intact.
        var next = self.handle.state;
        var events: engine.Events = .{};
        const before = HealthSnapshot.capture(&next);
        const named = engine.actionToUids(&next, action);
        var capture = chakram.Capture{ .state = &next };
        var gaze_capture = gaze.Capture{ .state = &next };
        var strike_capture = strikes.Capture.init(&next, alloc);
        defer strike_capture.boundaries.deinit();
        const previous_strikes = strikes.current;
        strikes.current = &strike_capture;
        defer strikes.current = previous_strikes;
        const previous = chakram.current;
        const previous_gaze = gaze.current;
        chakram.current = &capture;
        gaze.current = &gaze_capture;
        defer chakram.current = previous;
        defer gaze.current = previous_gaze;
        if (!engine.apply(&next, action, &events)) return false;
        self.beginUpdate();
        self.journal.push(named, self.handle.state.rng.state, &next, events.slice());
        const after = HealthSnapshot.capture(&next);
        self.recordAction(named, &before, &after, &self.handle.state, .{
            .flights = capture.drain(),
            .gazes = gaze_capture.drain(),
            .strikes = strike_capture.slice(),
            .fuses = strike_capture.fuses.items,
            .gravechains = strike_capture.gravechains.items,
            .mirror_hits = strike_capture.mirror_hits.items,
            .fire_shield_hits = strike_capture.fire_shield_hits.items,
            .sword_burns = strike_capture.sword_burns.items,
            .lightning_hits = strike_capture.lightning_hits.items,
            .breath_hits = strike_capture.breath_hits.items,
        });
        self.prepared_spell = null;
        self.recordEvents(events.slice());
        // A plain movement ends a manual activation in the browser Sandbox. The AI's
        // scripted approach-and-strike sequence is driven separately by continueMatchWith.
        if (action == .move_unit and next.active == @as(i8, @intCast(action.move_unit.unit))) {
            const end: rec.Action = .{ .end_turn = .{ .unit = action.move_unit.unit, .reason = .manual } };
            const named_end = engine.actionToUids(&next, end);
            const seed = next.rng.state;
            var end_events: engine.Events = .{};
            if (engine.apply(&next, end, &end_events)) {
                self.journal.push(named_end, seed, &next, end_events.slice());
                const completed = HealthSnapshot.capture(&next);
                self.recordAction(named_end, &after, &completed, null, .{});
                self.recordEvents(end_events.slice());
            }
        }
        self.handle.state = next;
        self.findTurn();
        self.stalled = self.stalled or self.handle.state.overflow;
        return true;
    }
};

fn applyStrike(phase: *Moment, moment: *const Moment, strike: strikes.Strike, board: ?*const st.State, original_ray: bool) void {
    const kind: MomentKind = switch (strike.kind) {
        .shot => .shot,
        .melee => .melee,
        .obstacle_shot, .obstacle_melee => .obstacle,
    };
    const same_aim = original_ray and kind == .shot and strike.target == moment.target and
        !strike.aim.piercing and strike.aim.splash == null;
    const end = if (strike.aim.end) |point| projectile.Point.fromWorld(point) else null;
    phase.projectile_end = if (same_aim and moment.aim_side != null) moment.projectile_end else end;
    phase.aim = strike.aim.cell orelse moment.aim;
    phase.aim_side = if (same_aim) moment.aim_side else null;
    phase.kind = kind;
    phase.target = strike.target;
    phase.splash = if (strike.aim.splash) |splash| .{ .center = splash.center, .single = splash.single } else null;
    phase.piercing = strike.aim.piercing;
    phase.obstacle_ranged = if (kind == .obstacle) strike.kind == .obstacle_shot else null;
    phase.counterattack = if (strike.reply) |reply| recordedReply(kind, moment.actor, reply, board) else null;
    phase.miss_count = strike.miss_count;
    @memcpy(phase.misses[0..phase.miss_count], strike.misses[0..phase.miss_count]);
    phase.cleanse_count = strike.cleanse_count;
    @memcpy(phase.cleanses[0..phase.cleanse_count], strike.cleanses[0..phase.cleanse_count]);
    phase.ability_steal_count = strike.ability_steal_count;
    @memcpy(phase.ability_steals[0..phase.ability_steal_count], strike.ability_steals[0..phase.ability_steal_count]);
    phase.lucky_strike_count = strike.lucky_strike_count;
    @memcpy(phase.lucky_strikes[0..phase.lucky_strike_count], strike.lucky_strikes[0..phase.lucky_strike_count]);
    phase.ray_contact_count = strike.ray_contact_count;
    @memcpy(phase.ray_contacts[0..phase.ray_contact_count], strike.ray_contacts[0..phase.ray_contact_count]);
    phase.ranged_kill_count = strike.ranged_kill_count;
    @memcpy(phase.ranged_kills[0..phase.ranged_kill_count], strike.ranged_kills[0..phase.ranged_kill_count]);
}

fn recordedReply(kind: MomentKind, actor: u8, reply: strikes.Reply, board: ?*const st.State) Counterattack {
    var result: Counterattack = .{ .actor = reply.actor, .target = reply.target, .spent = reply.spent };
    if (kind == .shot) {
        if (board) |prior| {
            if (tactics.rangedReply(prior, reply.actor, actor)) |forecast| {
                if (forecast.target == reply.target) result.splash = forecast.splash;
            }
        }
    }
    return result;
}

fn recordHealthChanges(moment: *Moment, before: *const HealthSnapshot, after: *const HealthSnapshot) void {
    for (before.entries[0..before.count]) |*unit| {
        const survivor = after.find(unit.id);
        const delta = (if (survivor) |stack| stack.hp else 0) - unit.hp;
        const casualties = unit.amount - if (survivor) |stack| stack.amount else 0;
        if (@abs(delta) > 0.001 or casualties != 0) {
            moment.health_changes[moment.health_len] = .{ .target = unit.id, .delta = delta, .casualties = casualties };
            moment.health_len += 1;
        }
        if (delta < 0) {
            moment.hurt[moment.hurt_len] = unit.id;
            moment.hurt_len += 1;
        }
    }
}

fn recordStatusApplications(moment: *Moment, before: *const HealthSnapshot, after: *const HealthSnapshot, recorded: []const strikes.Strike) void {
    for (after.entries[0..after.count]) |*unit| {
        const previous = before.find(unit.id) orelse continue;
        if (previous.buffs.get(.water_shield) != null and unit.buffs.get(.water_shield) == null) {
            moment.shield_breaks[moment.shield_break_len] = unit.id;
            moment.shield_break_len += 1;
        }
        if (previous.buffs.get(.ember_covenant_blessing) != null and unit.buffs.get(.ember_covenant_blessing) == null) {
            moment.covenant_breaks[moment.covenant_break_len] = unit.id;
            moment.covenant_break_len += 1;
        }
        recordStatusList(moment, unit.id, .buff, &previous.buffs, &unit.buffs);
        recordStatusList(moment, unit.id, .debuff, &previous.debuffs, &unit.debuffs);
        recordStatusList(moment, unit.id, .effect, &previous.effects, &unit.effects);
        if (moment.kind == .spell and std.mem.eql(u8, moment.spell orelse "", "Craft")) {
            for ([_]st.AbilityId{ .crafted_double_punch, .crafted_double_shot, .crafted_frozen_sword, .crafted_frozen_bow }) |id| {
                if (unit.abilities & id.bit() != 0 and previous.abilities & id.bit() == 0) {
                    addStatusApplication(moment, .{ .target = unit.id, .kind = .buff, .name = id.name() });
                }
            }
        }
    }
    // A successful copy can leave the displayed buff exactly as it was before the shot.
    for (recorded) |*strike| {
        copies: for (strike.borrowed_buffs[0..strike.borrowed_buff_count]) |copy| {
            const name = copy.spell.name();
            for (moment.status_applications[0..moment.status_len]) |*application| {
                if (application.target == copy.receiver and application.kind == .buff and
                    application.borrowedFrom == null and std.mem.eql(u8, application.name, name))
                {
                    application.borrowedFrom = copy.donor;
                    continue :copies;
                }
            }
            const recipient = after.find(copy.receiver);
            const applied = if (recipient) |stack| stack.buffs.get(copy.spell) else null;
            addStatusApplication(moment, .{
                .target = copy.receiver,
                .kind = .buff,
                .name = name,
                .borrowedFrom = copy.donor,
                .laps = if (applied) |buff| buff.shownLaps() else copy.laps,
            });
        }
    }
}

fn addStatusApplication(moment: *Moment, status: StatusApplication) void {
    if (moment.status_len == moment.status_applications.len) return;
    moment.status_applications[moment.status_len] = status;
    moment.status_len += 1;
}

fn recordStatusList(moment: *Moment, target: u8, kind: StatusKind, before: anytype, after: anytype) void {
    for (after.items[0..after.len]) |status| {
        if (status.id.isAugment() or status.id.isArtifact() or status.laps >= st.LAPS_AURA) continue;
        const prior = before.get(status.id);
        if (prior) |previous| {
            if (status.laps <= previous.laps and status.power == previous.power and
                status.src_x == previous.src_x and status.src_y == previous.src_y) continue;
        }
        const name = status.id.name();
        const gain = if (kind == .buff and std.mem.eql(u8, name, "Triumphant Roar"))
            status.power - (if (prior) |previous| previous.power else 0)
        else
            0;
        addStatusApplication(moment, .{
            .target = target,
            .kind = kind,
            .name = name,
            .laps = status.shownLaps(),
            .attackGain = if (gain > 0) gain else null,
        });
    }
}

fn copyError(out: ?[*]u8, capacity: usize, message: []const u8) void {
    if (capacity == 0) return;
    const buffer = out orelse return;
    const length = @min(message.len, capacity - 1);
    @memcpy(buffer[0..length], message[0..length]);
    buffer[length] = 0;
}

export fn hoc_macos_create(json: ?[*]const u8, length: usize, err: ?[*]u8, capacity: usize) ?*Battle {
    const worker = ffi.hoc_engine_new() orelse {
        copyError(err, capacity, "Could not allocate the Zig engine.");
        return null;
    };
    defer ffi.hoc_engine_free(worker);
    const handle = ffi.hoc_state_load(worker, json, length) orelse {
        copyError(err, capacity, std.mem.span(ffi.hoc_last_error(worker)));
        return null;
    };
    const map = handle.state.fight.grid_type;
    if ((map != st.GridType.NORMAL and map != st.GridType.LAVA_CENTER and map != st.GridType.BLOCK_CENTER) or
        handle.state.fight.started or handle.state.fight.finished)
    {
        ffi.hoc_state_free(worker, handle);
        copyError(err, capacity, "Expected a fresh skirmish on a supported battlefield.");
        return null;
    }
    const battle = alloc.create(Battle) catch {
        ffi.hoc_state_free(worker, handle);
        copyError(err, capacity, "Could not allocate the skirmish.");
        return null;
    };
    battle.* = .{ .handle = handle };
    for (handle.state.holderOrder()) |slot| {
        if (handle.state.units[slot].team == st.Team.LEFT) {
            battle.deploying = slot;
            break;
        }
    }
    return battle;
}

export fn hoc_macos_destroy(battle: ?*Battle) void {
    const holder = battle orelse return;
    ffi.hoc_state_free(null, holder.handle);
    holder.strike_storage.deinit();
    alloc.destroy(holder);
}

export fn hoc_macos_log_steps(battle: *const Battle, out: ?[*]u8, capacity: usize) usize {
    const json = std.json.Stringify.valueAlloc(alloc, .{
        .steps = battle.journal.slice(),
        .complete = !battle.journal.incomplete,
    }, .{}) catch return 0;
    defer alloc.free(json);
    if (out != null and json.len <= capacity) @memcpy(out.?[0..json.len], json);
    return json.len;
}

export fn hoc_macos_check_log_state(battle: *const Battle, json: [*]const u8, length: usize, out: ?[*]u8, capacity: usize) bool {
    const digest = std.json.parseFromSlice(std.json.Value, alloc, json[0..length], .{}) catch return false;
    defer digest.deinit();
    const units = rec.get(digest.value, "units");
    if (units != .array or rec.get(digest.value, "fight") != .object) return false;
    for (units.array.items) |unit| {
        if (unit != .array or unit.array.items.len < 35 or unit.array.items[0] != .string) return false;
    }
    var mismatch: compare.Mismatch = .{};
    if (compare.state(&battle.handle.state, battle.handle.ids, digest.value, &mismatch)) return true;
    copyError(out, capacity, mismatch.text());
    return false;
}

const DeploymentCell = extern struct { x: i32, y: i32 };

export fn hoc_macos_configure_sandbox(battle: *Battle, anchors: ?[*]const DeploymentCell, count: usize, automated: u8) bool {
    if (battle.handle.state.fight.started or count != battle.handle.state.n_holder) return false;
    if (count > 0 and anchors == null) return false;
    var next = battle.handle.state;
    for (next.holderOrder(), 0..) |slot, index| {
        const point = anchors.?[index];
        const cells = tactics.placement(&next, slot, .{ .x = point.x, .y = point.y }) orelse return false;
        var registered = true;
        for (cells.slice()) |cell| if (ai.occupant(&next, cell) != slot) {
            registered = false;
            break;
        };
        if (!registered) {
            if (!engine.occupyCells(&next, slot, cells.slice())) return false;
            engine.setPosition(&next.units[slot], engine.positionForCells(cells.slice()).?);
        }
    }
    engine.refreshStackPowerForAllUnits(&next);
    battle.handle.state = next;
    battle.sandbox = true;
    battle.automated_teams = automated;
    battle.deploying = null;
    return true;
}

export fn hoc_macos_set_automation(battle: *Battle, automated: u8) bool {
    const state = &battle.handle.state;
    const teams: u8 = (1 << st.Team.LEFT) | (1 << st.Team.RIGHT);
    if (battle.stalled or state.fight.finished or automated & ~teams != 0) return false;
    battle.automated_teams = automated;
    if (state.active >= 0 and battle.automates(@intCast(state.active))) battle.prepared_spell = null;
    return true;
}

const Stack = struct {
    id: u8,
    name: []const u8,
    team: u8,
    faction: u8,
    amount: f64,
    losses: f64,
    hp: f64,
    max_hp: f64,
    shots: ?f64,
    shot_distance: f64,
    full_damage_shot_cells: ?u8,
    selected_attack: u8,
    attack: f64,
    armor: f64,
    range_armor: f64,
    magic_resist: f64,
    initiative: f64,
    movement: f64,
    morale: f64,
    luck: f64,
    damage_min: f64,
    damage_max: f64,
    flies: bool,
    responded: bool,
    immobilized: bool,
    waiting: bool,
    skipping: bool,
    stack_power: f64,
    /// getAdditionalAbilityPowerPerTeam: the team synergy every ability formula adds (the sidebar's live cards).
    ability_power: f64,
    abilities: []const []const u8,
    book: []const BookEntry,
    statuses: []const Status,
    auras: []const AuraView,
    helping_hand: ?struct { caster: u8, penalty: u8 },
    cells: []const st.Cell,
};

const AuraView = struct { name: []const u8, range: f64, positive: bool };
const BookEntry = struct { name: []const u8, charges: u8 };
const Spell = struct {
    id: u8,
    name: []const u8,
    charges: u8,
    available: bool,
    aim: tactics.SpellAim,
    requiredPower: f64,
    unavailableReason: ?[]const u8,
};
const MomentView = struct {
    kind: MomentKind,
    actor: u8,
    target: ?u8,
    aim: ?st.Cell,
    aimSide: ?u8,
    projectileEnd: ?projectile.Point,
    spell: ?[]const u8,
    spellArea: ?[]const st.Cell,
    crossedFire: []const st.Cell,
    mirrorSources: []const u16,
    mirrorHits: []const strikes.ReflectedHit,
    fireShieldHits: []const strikes.ReflectedHit,
    swordBurns: []const strikes.SwordBurn,
    lightningHits: []const strikes.LightningHit,
    breathHits: []const strikes.BreathHit,
    poisonTicks: []const strikes.PoisonTick,
    armageddonHits: []const strikes.ArmageddonHit,
    splash: ?tactics.Splash,
    counterattack: ?Counterattack,
    chakramFlights: ?*const chakram.Flights,
    gazeImpacts: []const gaze.Impact,
    route: []const st.Cell,
    hurt: []const u16,
    healthChanges: []const HealthChange,
    statusApplications: []const StatusApplication,
    waterShieldBreaks: []const u16,
    covenantBreaks: []const u16,
    covenantAbsorbs: []const u16,
    strikes: []const MomentView,
    misses: []const strikes.Miss,
    cleanses: []const strikes.Cleanse,
    abilitySteals: []const strikes.AbilitySteal,
    luckyStrikes: []const strikes.LuckyStrike,
    rayContacts: []const strikes.RayContact,
    rangedKills: []const strikes.RangedKill,
    lastFuseExplosions: []const FuseExplosion,
    gravechains: []const strikes.Gravechain,
    piercing: ?bool,
    obstacleRanged: ?bool,

    fn from(moment: *const Moment, staged: []const MomentView) MomentView {
        return .{
            .kind = moment.kind,
            .actor = moment.actor,
            .target = moment.target,
            .aim = moment.aim,
            .aimSide = moment.aim_side,
            .projectileEnd = moment.projectile_end,
            .spell = moment.spell,
            .spellArea = if (moment.spell_area) |*area| area.slice() else null,
            .crossedFire = moment.crossed_fire.slice(),
            .mirrorSources = moment.mirror_sources[0..moment.mirror_count],
            .mirrorHits = moment.mirror_hits,
            .fireShieldHits = moment.fire_shield_hits,
            .swordBurns = moment.sword_burns,
            .lightningHits = moment.lightning_hits,
            .breathHits = moment.breath_hits,
            .poisonTicks = moment.poison_ticks,
            .armageddonHits = moment.armageddon_hits,
            .splash = moment.splash,
            .counterattack = moment.counterattack,
            .chakramFlights = if (moment.chakram_flights.count > 0) &moment.chakram_flights else null,
            .gazeImpacts = moment.gaze_impacts[0..moment.gaze_len],
            .route = moment.route[0..moment.route_len],
            .hurt = moment.hurt[0..moment.hurt_len],
            .healthChanges = moment.health_changes[0..moment.health_len],
            .statusApplications = moment.status_applications[0..moment.status_len],
            .waterShieldBreaks = moment.shield_breaks[0..moment.shield_break_len],
            .covenantBreaks = moment.covenant_breaks[0..moment.covenant_break_len],
            .covenantAbsorbs = moment.covenant_absorbs[0..moment.covenant_absorb_len],
            .strikes = staged,
            .misses = moment.misses[0..moment.miss_count],
            .cleanses = moment.cleanses[0..moment.cleanse_count],
            .abilitySteals = moment.ability_steals[0..moment.ability_steal_count],
            .luckyStrikes = moment.lucky_strikes[0..moment.lucky_strike_count],
            .rayContacts = moment.ray_contacts[0..moment.ray_contact_count],
            .rangedKills = moment.ranged_kills[0..moment.ranged_kill_count],
            .lastFuseExplosions = moment.last_fuse_explosions,
            .gravechains = moment.gravechains,
            .piercing = moment.piercing,
            .obstacleRanged = moment.obstacle_ranged,
        };
    }
};
const StatusKind = enum { buff, debuff, effect };
const Status = struct {
    kind: StatusKind,
    name: []const u8,
    laps: f64,
    power: f64,
    first: ?i8,
    second: ?i8,
};

fn addStatuses(output: []Status, list: anytype, kind: StatusKind) usize {
    for (list.items[0..list.len], 0..) |row, i| {
        output[i] = .{
            .kind = kind,
            .name = row.id.name(),
            .laps = @max(0, row.shownLaps()),
            .power = row.power,
            .first = if (row.src_x >= 0) row.src_x else null,
            .second = if (row.src_y >= 0) row.src_y else null,
        };
    }
    return list.len;
}

export fn hoc_macos_view(battle: *Battle, output: ?[*]u8, capacity: usize) usize {
    // The path query's overflow flag belongs to the scratch copy, so reading a view never changes the battle.
    var state = battle.handle.state;
    var forecasts = std.heap.ArenaAllocator.init(alloc);
    defer forecasts.deinit();
    var stacks: [st.MAX_UNITS]Stack = undefined;
    var footprints: [st.MAX_UNITS]engine.Cells = undefined;
    var statuses: [st.MAX_UNITS][st.MAX_SPELLS + st.MAX_DEBUFFS + st.MAX_EFFECTS]Status = undefined;
    var auras: [st.MAX_UNITS][st.MAX_UNIT_AURAS]AuraView = undefined;
    var abilities: [st.MAX_UNITS][st.MAX_ABILITIES][]const u8 = undefined;
    var books: [st.MAX_UNITS][st.MAX_BOOK_SPELLS]BookEntry = undefined;
    var count: usize = 0;
    var attacks: [st.MAX_UNITS]u16 = undefined;
    const AttackView = struct { target: u8, angles: []const tactics.AttackAngle };
    var attack_views: [st.MAX_UNITS]AttackView = undefined;
    var attack_angles: [st.MAX_UNITS][tactics.max_attack_angles]tactics.AttackAngle = undefined;
    var n_attacks: usize = 0;
    var ranged_targets: [st.MAX_UNITS]u16 = undefined;
    var n_ranged_targets: usize = 0;
    var moves: [st.GRID * st.GRID]st.Cell = undefined;
    var n_moves: usize = 0;
    var area_aims: [st.GRID * st.GRID]tactics.AreaAim = undefined;
    var n_area_aims: usize = 0;
    var holes: [st.GRID * st.GRID]st.Cell = undefined;
    var n_holes: usize = 0;
    var stones: [st.GRID * st.GRID]st.Cell = undefined;
    var n_stones: usize = 0;
    var lava: [st.GRID * st.GRID]st.Cell = undefined;
    var n_lava: usize = 0;
    var obstacle_targets: [st.GRID * st.GRID]st.Cell = undefined;
    var n_obstacle_targets: usize = 0;
    var can_wait = false;
    var spells: [st.MAX_BOOK_SPELLS]Spell = undefined;
    var n_spells: usize = 0;
    var spell_cells: [st.GRID * st.GRID]st.Cell = undefined;
    var n_spell_cells: usize = 0;
    var spell_targets: [st.MAX_UNITS]projectile.Spell = undefined;
    var spell_target_storage: [st.MAX_UNITS]projectile.SpellTargetStorage = undefined;
    var n_spell_targets: usize = 0;
    var vine_aim_targets: [st.MAX_UNITS]u16 = undefined;
    var n_vine_aim_targets: usize = 0;
    const SpellRefusalView = struct {
        target: u8,
        template: []const u8,
        aggr: bool,
        hidden: bool,
        spell: []const u8,
        name: []const u8,
        effect: ?[]const u8,
        blocker: ?[]const u8,
        level: ?f64,
    };
    var spell_refusals: [st.MAX_UNITS]SpellRefusalView = undefined;
    var n_spell_refusals: usize = 0;
    var meteor_aims: [st.GRID * st.GRID]projectile.MeteorAim = undefined;
    var meteor_cells: [st.GRID * st.GRID]projectile.MeteorCells = undefined;
    var meteor_hits: [st.GRID * st.GRID][9]projectile.SpellDamage = undefined;
    var n_meteor_aims: usize = 0;
    const is_fire_wall = battle.prepared_spell == @backingInt(st.CastSpell.fire_wall);
    const FireWallAimView = struct { anchor: st.Cell, footprint: []const st.Cell, lit: []const st.Cell };
    var fire_wall_aims: [st.GRID * st.GRID]FireWallAimView = undefined;
    var fire_wall_footprints: [st.GRID * st.GRID]tactics.FireWallAim = undefined;
    const player = battle.player();
    const can_aim_through = player != null and battle.prepared_spell == null and projectile.canAimThrough(&state, player.?);
    const through_targets = if (can_aim_through) projectile.throughTargets(&state, player.?) else 0;
    var ctx: ai.Ctx = undefined;
    if (player) |slot| {
        ai.initCtxInto(&ctx, &state, slot);
        const unit = ctx.unit();
        can_wait = engine.canWaitOnHourglass(&state, slot);
        for (unit.spells[0..unit.n_spells]) |spell| {
            const aim = tactics.spellAim(&state, spell.spell) orelse continue;
            const can_prepare = tactics.canPrepareSpell(&state, slot, spell.spell);
            const available = can_prepare and (aim != .army or tactics.spellAction(&state, slot, spell.spell, null, 0) != null);
            const minimum = state.spell_cfg[spell.spell].min_stack_power;
            spells[n_spells] = .{
                .id = spell.spell,
                .name = @as(st.CastSpell, @fromBackingInt(@intCast(spell.spell))).name(),
                .charges = spell.amount,
                .available = available,
                .aim = aim,
                .requiredPower = minimum,
                .unavailableReason = if (available) null else if (unit.moved_this_turn)
                    "The caster has already moved this turn."
                else if (spell.amount == 0)
                    "No scrolls remaining."
                else if (minimum > engine.getStackPower(unit))
                    "This spell requires more stack power."
                else
                    "The caster cannot use this spell right now.",
            };
            n_spells += 1;
        }
        if (battle.prepared_spell) |spell| {
            switch (tactics.spellAim(&state, spell).?) {
                .army => {},
                .unit => {
                    for (state.holderOrder()) |target| {
                        const other = &state.units[target];
                        if (other.isDead()) continue;
                        if (spell == @backingInt(st.CastSpell.vine_throw) and
                            spell_rules.canCastSpell(&state, slot, target, .vine_throw, &state.spell_cfg[spell]))
                        {
                            vine_aim_targets[n_vine_aim_targets] = other.uid;
                            n_vine_aim_targets += 1;
                        }
                        if (tactics.spellAction(&state, slot, spell, engine.baseCell(other), 0) == null) {
                            // The board hint and the log line say why, as the web's do (Whirlpool on a Black Dragon).
                            const why = tactics.spellRefusal(&state, slot, target, spell);
                            spell_refusals[n_spell_refusals] = .{
                                .target = other.uid,
                                .template = why.template,
                                .aggr = why.aggr,
                                .hidden = why.hidden,
                                .spell = @as(st.CastSpell, @fromBackingInt(@intCast(spell))).name(),
                                .name = battle.handle.names[other.name_id],
                                .effect = why.effect,
                                .blocker = if (why.blocker) |b| battle.handle.names[state.units[b].name_id] else null,
                                .level = why.level,
                            };
                            n_spell_refusals += 1;
                            continue;
                        }
                        spell_target_storage[n_spell_targets] = .{};
                        spell_targets[n_spell_targets] = projectile.spellTarget(&state, slot, target, spell, &spell_target_storage[n_spell_targets]);
                        n_spell_targets += 1;
                        const cells = engine.unitCells(other);
                        for (cells.slice()) |cell| {
                            spell_cells[n_spell_cells] = cell;
                            n_spell_cells += 1;
                        }
                    }
                },
                .cell => {
                    for (0..st.GRID) |x| for (0..st.GRID) |y| {
                        const cell: st.Cell = .{ .x = @intCast(x), .y = @intCast(y) };
                        if (is_fire_wall) {
                            const aim = &fire_wall_footprints[n_spell_cells];
                            aim.* = tactics.fireWallAim(&state, cell, battle.fire_wall_orientation);
                            if (aim.lit.len == 0) continue;
                            fire_wall_aims[n_spell_cells] = .{ .anchor = cell, .footprint = aim.footprint.slice(), .lit = aim.lit.slice() };
                        } else {
                            if (tactics.spellAction(&state, slot, spell, cell, 0) == null) continue;
                            const kind: st.CastSpell = @fromBackingInt(@intCast(spell));
                            if (projectile.meteorCells(kind, cell)) |footprint| {
                                meteor_cells[n_meteor_aims] = footprint;
                                meteor_aims[n_meteor_aims] = projectile.meteorAim(&state, slot, kind, cell, &meteor_cells[n_meteor_aims], &meteor_hits[n_meteor_aims]);
                                n_meteor_aims += 1;
                            }
                        }
                        spell_cells[n_spell_cells] = cell;
                        n_spell_cells += 1;
                    };
                },
            }
        } else if (tactics.canAimAreaThrow(&state, slot)) {
            for (0..st.GRID) |x| for (0..st.GRID) |y| {
                const cell: st.Cell = .{ .x = @intCast(x), .y = @intCast(y) };
                if (tactics.areaAim(&state, slot, cell, forecasts.allocator())) |aim| {
                    area_aims[n_area_aims] = aim;
                    n_area_aims += 1;
                }
            };
        } else if (!can_aim_through) if (tactics.movePath(&ctx)) |path| {
            for (path.known()) |*route| {
                if (ai.isLegalMoveRoute(&ctx, route.cell, path, route)) {
                    moves[n_moves] = route.cell;
                    n_moves += 1;
                }
            }
        };
    } else if (battle.deploying) |slot| {
        for (0..st.GRID) |x| for (0..st.GRID) |y| {
            const cell: st.Cell = .{ .x = @intCast(x), .y = @intCast(y) };
            if (ai.sameCell(cell, engine.baseCell(&state.units[slot])) or tactics.placement(&state, slot, cell) == null) continue;
            moves[n_moves] = cell;
            n_moves += 1;
        };
    }
    for (state.holderOrder()) |slot| {
        const unit = &state.units[slot];
        if (unit.isDead()) continue;
        footprints[count] = engine.unitCells(unit);
        var n_statuses = addStatuses(&statuses[count], &unit.buffs, .buff);
        n_statuses += addStatuses(statuses[count][n_statuses..], &unit.debuffs, .debuff);
        n_statuses += addStatuses(statuses[count][n_statuses..], &unit.effects, .effect);
        var n_auras: usize = 0;
        for (unit.auras[0..unit.auraCount()]) |id| {
            const aura = state.aura_defs[id];
            const range = aura.range + state.setup[unit.team].aura_range;
            if (aura.range <= 0 or range <= 0 or !std.math.isFinite(range)) continue;
            auras[count][n_auras] = .{ .name = aura.buff.name(), .range = range, .positive = aura.is_buff };
            n_auras += 1;
        }
        for (unit.abilities[0..unit.n_abilities], 0..) |ability, i| abilities[count][i] = ability.id.name();
        var book_count: usize = 0;
        for (unit.spells[0..unit.n_spells]) |card| {
            if (card.spell >= st.N_CAST_SPELLS or card.amount == 0) continue;
            books[count][book_count] = .{ .name = @as(st.CastSpell, @fromBackingInt(@intCast(card.spell))).name(), .charges = card.amount };
            book_count += 1;
        }
        const melee_ranged = unit.attack_type_selected == st.AttackType.MELEE and unit.attack_type == st.AttackType.RANGE and !unit.has(.handyman);
        const range_capable = engine.isRangeCapable(unit);
        const full_damage_distance = if (unit.has(.sniper) or artifacts.farsight(unit)) @as(f64, st.GRID) else unit.shot_distance;
        stacks[count] = .{
            .id = unit.uid,
            .name = battle.handle.names[unit.name_id],
            .team = unit.team,
            .faction = unit.faction,
            .amount = unit.amount_alive,
            .losses = unit.amount_died,
            .hp = unit.hp,
            .max_hp = unit.max_hp,
            .shots = if (range_capable) engine.getRangeShots(unit) else null,
            .shot_distance = unit.shot_distance,
            .full_damage_shot_cells = if (range_capable and full_damage_distance > 0 and std.math.isFinite(full_damage_distance))
                @intFromFloat(@min(st.GRID, @floor(full_damage_distance)))
            else
                null,
            .selected_attack = unit.attack_type_selected,
            .attack = engine.getAttack(unit) * unit.attack_multiplier / @as(f64, if (melee_ranged) 2 else 1),
            .armor = engine.getArmor(unit),
            .range_armor = engine.getRangeArmor(unit),
            .magic_resist = engine.getMagicResist(unit),
            .initiative = unit.initiative,
            .movement = engine.getSteps(unit),
            .morale = engine.getMorale(unit),
            .luck = engine.getLuck(unit),
            .damage_min = unit.attack_damage_min,
            .damage_max = unit.attack_damage_max,
            .flies = engine.canFly(unit),
            .responded = strikes.hasResponded(&state, slot),
            .immobilized = !unit.canMove(),
            .waiting = unit.on_hourglass and !unit.isSkipping() and !unit.whirlpooled(),
            .skipping = unit.isSkipping(),
            .stack_power = engine.getStackPower(unit),
            .ability_power = unit.syn_power,
            .abilities = abilities[count][0..unit.n_abilities],
            .book = books[count][0..book_count],
            .statuses = statuses[count][0..n_statuses],
            .auras = auras[count][0..n_auras],
            .helping_hand = if (unit.hh_caster != st.NO_UID and unit.hh_penalty != st.NO_UID)
                .{ .caster = unit.hh_caster, .penalty = unit.hh_penalty }
            else
                null,
            .cells = footprints[count].slice(),
        };
        count += 1;
        if (player != null and battle.prepared_spell == null and unit.team != ctx.unit().team) {
            const angles = tactics.attackAngles(&ctx, slot, moves[0..n_moves], &attack_angles[n_attacks], forecasts.allocator());
            if (engine.unitBit(slot) & through_targets != 0) {
                ranged_targets[n_ranged_targets] = unit.uid;
                n_ranged_targets += 1;
            } else for (angles) |angle| {
                if (angle.range) |range| {
                    if (!range.reaches_target) continue;
                    ranged_targets[n_ranged_targets] = unit.uid;
                    n_ranged_targets += 1;
                    break;
                }
            }
            if (angles.len == 0) continue;
            attacks[n_attacks] = unit.uid;
            attack_views[n_attacks] = .{
                .target = unit.uid,
                .angles = angles,
            };
            n_attacks += 1;
        }
    }
    for (state.grid.board, 0..) |column, x| {
        for (column, 0..) |cell, y| {
            const point: st.Cell = .{ .x = @intCast(x), .y = @intCast(y) };
            switch (cell) {
                st.HOLE => {
                    holes[n_holes] = point;
                    n_holes += 1;
                },
                st.LAVA => {
                    lava[n_lava] = point;
                    n_lava += 1;
                },
                st.BLOCK => {
                    stones[n_stones] = point;
                    n_stones += 1;
                    if (player != null and battle.prepared_spell == null and tactics.obstacleAttack(&ctx, point) != null) {
                        obstacle_targets[n_obstacle_targets] = point;
                        n_obstacle_targets += 1;
                    }
                },
                else => {},
            }
        }
    }
    var moments: [max_moments]MomentView = undefined;
    var staged: [max_moments][strikes.max_strikes]MomentView = undefined;
    for (battle.moments[0..battle.n_moments], 0..) |*moment, index| {
        const phases = staged[index][0..moment.strikes.len];
        for (moment.strikes, phases) |*strike, *phase| phase.* = MomentView.from(strike, &.{});
        moments[index] = MomentView.from(moment, phases);
    }
    var queue: [st.MAX_UNITS]u16 = undefined;
    const next = state.fight.up_next;
    for (next.items[0..next.len], 0..) |slot, i| queue[i] = state.units[slot].uid;
    const active = if (state.active >= 0) &state.units[@intCast(state.active)] else null;
    const aggr_target: ?u8 = if (active) |unit|
        if (combat.forcedTarget(&state, unit)) |slot| state.units[slot].uid else null
    else
        null;
    // Cowardice bars the active stack from every stack with more cumulative hp: the hover says so, as the web's does.
    var coward_targets: [st.MAX_UNITS]u16 = undefined; // u16: a u8 slice would serialize as a string
    var n_coward_targets: usize = 0;
    if (active) |unit| for (state.holderOrder()) |slot| {
        const other = &state.units[slot];
        if (other.isDead() or other.team == unit.team or !engine.cowardBarred(&state, unit, other)) continue;
        coward_targets[n_coward_targets] = other.uid;
        n_coward_targets += 1;
    };
    const gaze_target: ?u8 = if (active) |unit|
        if (state.forbids(unit, unit.forbidden)) unit.forbidden else null
    else
        null;
    var stacks_to_act: usize = 0;
    if (active) |unit| {
        for (state.holderOrder()) |slot| {
            const ally = &state.units[slot];
            if (!ally.isDead() and ally.team == unit.team and state.fight.made & engine.unitBit(slot) == 0) {
                stacks_to_act += 1;
            }
        }
    }
    var attack_modes: [@typeInfo(@FieldType(st.Unit, "possible")).array.len]u16 = undefined;
    if (active) |unit| {
        for (unit.possible[0..unit.n_possible], 0..) |mode, i| attack_modes[i] = mode;
    }
    const DamageView = struct { id: usize, name: []const u8, team: u8, amount: f64 };
    var damage: [st.MAX_UIDS]DamageView = undefined;
    var n_damage: usize = 0;
    for (battle.damage, 0..) |tally, uid| {
        const value = tally orelse continue;
        damage[n_damage] = .{ .id = uid, .name = battle.handle.names[value.name_id], .team = value.team, .amount = value.amount };
        n_damage += 1;
    }
    const TerrainTileView = struct { cell: st.Cell, laps: i16 };
    var fire_tiles: [st.MAX_FIRE]TerrainTileView = undefined;
    for (state.fight.fire[0..state.fight.n_fire], 0..) |fire, i| {
        fire_tiles[i] = .{ .cell = .{ .x = fire.x, .y = fire.y }, .laps = fire.laps };
    }
    var smoke_tiles: [st.MAX_SMOKE]TerrainTileView = undefined;
    for (state.fight.smoke[0..state.fight.n_smoke], 0..) |smoke, i| {
        smoke_tiles[i] = .{ .cell = .{ .x = smoke.x, .y = smoke.y }, .laps = smoke.laps };
    }
    var vine_tiles: [st.MAX_VINES]TerrainTileView = undefined;
    for (state.fight.vines[0..state.fight.n_vines], 0..) |vine, i| {
        vine_tiles[i] = .{ .cell = .{ .x = vine.x, .y = vine.y }, .laps = vine.laps };
    }
    const view = std.json.Stringify.valueAlloc(alloc, .{
        .size = st.GRID,
        .map = state.fight.grid_type,
        .lap = state.fight.lap,
        .active = if (active) |unit| @as(?u8, unit.uid) else null,
        .aggrTarget = aggr_target,
        .terrifyingGazeTarget = gaze_target,
        .cowardiceTargets = coward_targets[0..n_coward_targets],
        .activeTeamStacksToAct = stacks_to_act,
        .automatedTurn = state.active >= 0 and battle.automates(@intCast(state.active)),
        .mode = if (active) |unit| @as(?u8, unit.attack_type_selected) else null,
        .attackModes = attack_modes[0..if (active) |unit| unit.n_possible else 0],
        .canCycle = player != null and active.?.n_possible > 1,
        .deploying = if (battle.deploying) |slot| @as(?u8, state.units[slot].uid) else null,
        .started = state.fight.started,
        .winner = battle.winner,
        .stalled = battle.stalled,
        .stacks = stacks[0..count],
        .attacks = attacks[0..n_attacks],
        .attackOptions = attack_views[0..n_attacks],
        .rangedTargets = ranged_targets[0..n_ranged_targets],
        .canAimThrough = can_aim_through,
        .areaAims = area_aims[0..n_area_aims],
        .moves = moves[0..n_moves],
        .holes = holes[0..n_holes],
        .stones = stones[0..n_stones],
        .lava = lava[0..n_lava],
        .fireTiles = fire_tiles[0..state.fight.n_fire],
        .smokeTiles = smoke_tiles[0..state.fight.n_smoke],
        .vineTiles = vine_tiles[0..state.fight.n_vines],
        .obstacleTargets = obstacle_targets[0..n_obstacle_targets],
        .canWait = can_wait,
        .timeDenied = engine.timeDenied(&state),
        .spells = spells[0..n_spells],
        .preparedSpell = battle.prepared_spell,
        .spellCells = spell_cells[0..n_spell_cells],
        .spellTargets = spell_targets[0..n_spell_targets],
        .spellRefusals = spell_refusals[0..n_spell_refusals],
        .vineAimTargets = vine_aim_targets[0..n_vine_aim_targets],
        .meteorAims = meteor_aims[0..n_meteor_aims],
        .fireWallAims = if (is_fire_wall) fire_wall_aims[0..n_spell_cells] else @as(?[]const FireWallAimView, null),
        .queue = queue[0..next.len],
        .revision = battle.revision,
        .moments = moments[0..battle.n_moments],
        .damage = damage[0..n_damage],
    }, .{}) catch return 0;
    defer alloc.free(view);
    if (output) |buffer| {
        if (view.len <= capacity) @memcpy(buffer[0..view.len], view);
    }
    return view.len;
}

export fn hoc_macos_choose_cell(battle: *Battle, x: i32, y: i32) bool {
    const cell: st.Cell = .{ .x = x, .y = y };
    if (!engine.cellWithinGrid(cell)) return false;
    if (!battle.handle.state.fight.started) {
        const state = &battle.handle.state;
        if (ai.occupant(state, cell)) |target| {
            if ((battle.sandbox or state.units[target].team == st.Team.LEFT) and battle.deploying != target) {
                return hoc_macos_select_stack(battle, state.units[target].uid);
            }
        }
        const slot = battle.deploying orelse return false;
        const cells = tactics.placement(state, slot, cell) orelse return false;
        if (ai.sameCell(cell, engine.baseCell(&state.units[slot]))) return false;
        var next = state.*;
        engine.cleanupAll(&next, slot);
        if (!engine.occupyCells(&next, slot, cells.slice())) return false;
        engine.setPosition(&next.units[slot], engine.positionForCells(cells.slice()).?);
        state.* = next;
        battle.deploying = null;
        battle.beginUpdate();
        battle.moments[0] = .{ .kind = .place, .actor = state.units[slot].uid };
        battle.n_moments = 1;
        return true;
    }
    const slot = battle.player() orelse return false;
    if (battle.prepared_spell) |spell| {
        const action = tactics.spellAction(&battle.handle.state, slot, spell, cell, battle.fire_wall_orientation);
        return battle.commit(action orelse return false);
    }
    if (projectile.canAimThrough(&battle.handle.state, slot)) {
        const point = engine.positionForCell(@floatFromInt(x), @floatFromInt(y));
        return battle.commit(.{ .range_attack = .{ .attacker = slot, .target = 0, .free = true, .tx = point[0], .ty = point[1] } });
    }
    var scratch = battle.handle.state;
    var ctx: ai.Ctx = undefined;
    ai.initCtxInto(&ctx, &scratch, slot);
    const aiming_area = tactics.canAimAreaThrow(&scratch, slot);
    if (aiming_area and tactics.areaAim(&scratch, slot, cell, null) != null) {
        return battle.commit(.{ .area_throw_attack = .{ .attacker = slot, .target_cell = cell } });
    }
    if (scratch.grid.board[@intCast(x)][@intCast(y)] == st.BLOCK) {
        return battle.commit(tactics.obstacleAttack(&ctx, cell) orelse return false);
    }
    if (ai.occupant(&scratch, cell)) |target| {
        if (scratch.units[target].team != ctx.unit().team) return battle.commit(tactics.attack(&ctx, target) orelse return false);
    }
    if (aiming_area) return false;
    const path = tactics.movePath(&ctx) orelse return false;
    const route = path.get(pathing.key(x, y)) orelse return false;
    if (!ai.isLegalMoveRoute(&ctx, cell, path, route)) return false;
    var steps: [64]st.Cell = undefined;
    const length = path.routeCells(route, &steps);
    const cells = ai.footprintForAnchor(ctx.unit(), cell);
    return battle.commit(.{ .move_unit = .{
        .unit = slot,
        .path = steps[0..length],
        .target_cells = cells.slice(),
        .has_lava = route.has_lava,
    } });
}

export fn hoc_macos_preview_through(battle: *Battle, x: f64, y: f64, output: ?[*]u8, capacity: usize) usize {
    const slot = battle.player() orelse return 0;
    const state = &battle.handle.state;
    if (battle.prepared_spell != null or !projectile.canAimThrough(state, slot)) return 0;
    const point = (projectile.Point{ .x = x, .y = y }).world() orelse return 0;
    var hits: [st.MAX_UNITS]projectile.ShotHit = undefined;
    const ray = projectile.throughShot(state, slot, point, &hits);
    const json = std.json.Stringify.valueAlloc(alloc, ray, .{}) catch return 0;
    defer alloc.free(json);
    if (output) |buffer| {
        if (json.len <= capacity) @memcpy(buffer[0..json.len], json);
    }
    return json.len;
}

export fn hoc_macos_inspect_range(battle: *const Battle, id: u8, revision: u32, output: ?[*]u8, capacity: usize) usize {
    const state = &battle.handle.state;
    if (battle.revision != revision or !state.fight.started) return 0;
    const slot = state.slotOf(id) orelse return 0;
    var cells: [st.MAX_UNITS * 4]projectile.InspectedCell = undefined;
    const json = std.json.Stringify.valueAlloc(alloc, projectile.inspectRange(state, slot, &cells), .{}) catch return 0;
    defer alloc.free(json);
    if (output) |buffer| {
        if (json.len <= capacity) @memcpy(buffer[0..json.len], json);
    }
    return json.len;
}

export fn hoc_macos_fire_through(battle: *Battle, x: f64, y: f64) bool {
    const slot = battle.player() orelse return false;
    const state = &battle.handle.state;
    if (battle.prepared_spell != null or !projectile.canAimThrough(state, slot)) return false;
    const point = (projectile.Point{ .x = x, .y = y }).world() orelse return false;
    return battle.commit(.{ .range_attack = .{ .attacker = slot, .target = 0, .free = true, .tx = point[0], .ty = point[1] } });
}

export fn hoc_macos_select_stack(battle: *Battle, id: u8) bool {
    const state = &battle.handle.state;
    if (state.fight.started) return false;
    const slot = state.slotOf(id) orelse return false;
    if ((!battle.sandbox and state.units[slot].team != st.Team.LEFT) or state.units[slot].isDead()) return false;
    battle.beginUpdate();
    battle.deploying = slot;
    return true;
}

export fn hoc_macos_clear_deployment_selection(battle: *Battle) bool {
    if (battle.handle.state.fight.started or battle.deploying == null) return false;
    battle.beginUpdate();
    battle.deploying = null;
    return true;
}

export fn hoc_macos_attack_angle(battle: *Battle, target_id: u8, x: i32, y: i32, side: i32) bool {
    const cell: st.Cell = .{ .x = x, .y = y };
    if (battle.prepared_spell != null or side < -1 or side > 3 or !engine.cellWithinGrid(cell)) return false;
    const slot = battle.player() orelse return false;
    var scratch = battle.handle.state;
    const target = scratch.slotOf(target_id) orelse return false;
    var ctx: ai.Ctx = undefined;
    ai.initCtxInto(&ctx, &scratch, slot);
    return battle.commit(tactics.aimedAttack(&ctx, target, .{
        .cell = cell,
        .side = if (side < 0) null else @intCast(side),
    }) orelse return false);
}

export fn hoc_macos_ready(battle: *Battle) bool {
    if (battle.handle.state.fight.started) return false;
    for (battle.handle.state.holderOrder()) |slot| {
        const unit = &battle.handle.state.units[slot];
        const cells = engine.unitCells(unit);
        for (cells.slice()) |cell| if (!tactics.inDeployment(&battle.handle.state, cell, unit.team)) return false;
    }
    if (!battle.commit(.start_fight)) return false;
    battle.deploying = null;
    const state = &battle.handle.state;
    var names: [st.MAX_UNITS][]const u8 = undefined;
    for (state.units[0..state.n_units], 0..) |unit, i| names[i] = battle.handle.names[unit.name_id];
    battle.opponent_profile = v08util.Battle.fromUnits(names[0..state.n_units], battle.handle.ids, .{ 0, 0, 0 });
    battle.opponent_profile.primeProfile(state);
    return true;
}

const TurnCommand = enum(c_uint) { wait = 1, defend = 2, end_turn = 3, cycle_attack = 4, _ };

export fn hoc_macos_turn_command(battle: *Battle, command: TurnCommand) bool {
    const slot = battle.player() orelse return false;
    const action: rec.Action = switch (command) {
        .wait => .{ .wait_turn = .{ .unit = slot } },
        .defend => .{ .defend_turn = .{ .unit = slot } },
        .end_turn => .{ .end_turn = .{ .unit = slot, .reason = .manual } },
        .cycle_attack => blk: {
            const unit = &battle.handle.state.units[slot];
            if (unit.n_possible < 2) return false;
            const index = std.mem.indexOfScalar(u8, unit.possible[0..unit.n_possible], unit.attack_type_selected) orelse return false;
            break :blk .{ .select_attack_type = .{ .unit = slot, .attack_type = unit.possible[(index + 1) % unit.n_possible] } };
        },
        else => return false,
    };
    return battle.commit(action);
}

export fn hoc_macos_choose_spell(battle: *Battle, spell: i32) bool {
    const slot = battle.player() orelse return false;
    if (spell == -1) {
        battle.prepared_spell = null;
    } else {
        if (spell < 0 or spell >= st.N_CAST_SPELLS) return false;
        const id: u8 = @intCast(spell);
        const state = &battle.handle.state;
        if (!tactics.canPrepareSpell(state, slot, id)) return false;
        // Untargeted spells commit as one selection.
        if (tactics.spellAim(state, id) == .army) {
            return battle.commit(tactics.spellAction(state, slot, id, null, 0) orelse return false);
        }
        battle.prepared_spell = id;
    }
    battle.fire_wall_orientation = 0;
    battle.beginUpdate();
    return true;
}

export fn hoc_macos_rotate_fire_wall(battle: *Battle) bool {
    if (battle.player() == null or battle.prepared_spell != @backingInt(st.CastSpell.fire_wall)) return false;
    battle.fire_wall_orientation +%= 1;
    battle.beginUpdate();
    return true;
}

const OpponentTurn = struct {
    battle: *Battle,
    slot: i8,
    last_health: HealthSnapshot,
    last_board: *st.State,
    chakram_capture: chakram.Capture,
    gaze_capture: gaze.Capture,
    strike_capture: strikes.Capture,

    fn observe(context: *anyopaque, kind: ai.StepKind, action: rec.Action, seed: u32, state: *const st.State, accepted: bool, events: []const rec.Event) bool {
        const turn: *OpponentTurn = @ptrCast(@alignCast(context));
        const presentation: Presentation = .{
            .flights = turn.chakram_capture.drain(),
            .gazes = turn.gaze_capture.drain(),
            .strikes = turn.strike_capture.slice(),
            .fuses = turn.strike_capture.fuses.items,
            .gravechains = turn.strike_capture.gravechains.items,
            .mirror_hits = turn.strike_capture.mirror_hits.items,
            .fire_shield_hits = turn.strike_capture.fire_shield_hits.items,
            .sword_burns = turn.strike_capture.sword_burns.items,
            .lightning_hits = turn.strike_capture.lightning_hits.items,
            .breath_hits = turn.strike_capture.breath_hits.items,
        };
        const after = HealthSnapshot.capture(state);
        if (accepted and kind != .decide) turn.battle.journal.push(action, seed, state, events);
        if (accepted and kind == .apply) turn.battle.recordAction(action, &turn.last_health, &after, turn.last_board, presentation);
        if (accepted and kind == .advance) turn.battle.attachTransition(turn.strike_capture.poison_ticks.items, turn.strike_capture.armageddon_hits.items);
        turn.strike_capture.clear();
        turn.last_health = after;
        turn.last_board.* = state.*;
        turn.battle.recordEvents(events);
        return !state.overflow and !state.fight.finished and state.active == turn.slot;
    }
};

fn decideOpponent(state: *st.State, slot: u8, decision: *ai.Decision) void {
    if (!state.units[slot].has(.ai_driven)) {
        var candidate = state.*;
        if (v08.decideV08(&candidate, slot, decision) and !candidate.overflow) {
            state.* = candidate;
            return;
        }
    }
    ai.decideTurn(state, slot, decision);
}

const Suggestion = struct {
    kind: enum { move, melee, shot, spell, obstacle, wait, defend, end_turn },
    actor: u8,
    target: ?u8 = null,
    landing: ?st.Cell = null,
    path: []const st.Cell = &.{},
    aim: ?projectile.Point = null,
    mode: ?u8 = null,
    spell: ?u8 = null,
    rotation: u8 = 0,
};

const SuggestedMove = @FieldType(rec.Action, "move_unit");

export fn hoc_macos_suggestion_board(battle: *const Battle) ?*st.State {
    _ = battle.player() orelse return null;
    if (battle.prepared_spell != null) return null;
    const copy = alloc.create(st.State) catch return null;
    copy.* = battle.handle.state;
    return copy;
}

export fn hoc_macos_release_suggestion_board(board: *st.State) void {
    alloc.destroy(board);
}

export fn hoc_macos_suggest(initial: *const st.State, buffer: ?[*]u8, capacity: usize) usize {
    const slot: u8 = @intCast(initial.active);
    var search = initial.*;
    var decision: ai.Decision = .{};
    decideOpponent(&search, slot, &decision);

    // A player can click move-and-attack in one action. A separate move ends their turn.
    var turn: ?rec.Action = null;
    var move: ?SuggestedMove = null;
    var mode: ?u8 = null;
    for (decision.slice()) |action| {
        if (action == .end_turn and (move != null or turn != null)) continue;
        if (turn != null) return 0;
        switch (action) {
            .select_attack_type => |selection| {
                if (move != null or selection.unit != slot) return 0;
                mode = selection.attack_type;
            },
            .move_unit => |step| {
                if (move != null or step.unit != slot) return 0;
                move = step;
            },
            .melee_attack => |attack| {
                if (move) |step| {
                    var combined = attack;
                    combined.path = step.path;
                    combined.has_lava = step.has_lava;
                    turn = .{ .melee_attack = combined };
                } else turn = action;
            },
            else => {
                if (move != null) return 0;
                turn = action;
            },
        }
    }
    const action = turn orelse if (move) |step| rec.Action{ .move_unit = step } else return 0;
    search = initial.*;
    var events: engine.Events = .{};
    if (mode) |attack_type| {
        if (attack_type != search.units[slot].attack_type_selected and
            !engine.apply(&search, .{ .select_attack_type = .{ .unit = slot, .attack_type = attack_type } }, &events)) return 0;
    }
    if (!engine.apply(&search, action, &events) or search.overflow) return 0;
    var advice = describeSuggestion(initial, slot, action) orelse return 0;
    if (mode != null and mode.? != initial.units[slot].attack_type_selected) advice.mode = mode;
    const json = std.json.Stringify.valueAlloc(alloc, advice, .{ .emit_null_optional_fields = false }) catch return 0;
    defer alloc.free(json);
    if (buffer) |out| {
        if (json.len <= capacity) @memcpy(out[0..json.len], json);
    }
    return json.len;
}

fn describeSuggestion(state: *const st.State, slot: u8, action: rec.Action) ?Suggestion {
    const actor = state.units[slot].uid;
    return switch (action) {
        .move_unit => |move| if (move.path.len > 0)
            .{ .kind = .move, .actor = actor, .landing = move.path[move.path.len - 1], .path = move.path }
        else
            null,
        .melee_attack => |attack| .{ .kind = .melee, .actor = actor, .target = state.units[attack.target].uid, .landing = attack.attack_from, .path = attack.path },
        .range_attack => |shot| .{
            .kind = .shot,
            .actor = actor,
            .target = if (shot.free) null else state.units[shot.target].uid,
            .aim = if (shot.free) projectile.Point.fromWorld(.{ shot.tx, shot.ty }) else if (shot.aim_cell) |cell|
                projectile.Point.fromWorld(combat.sideCenter(cell, shot.aim_side, state.units[slot].pos_x, state.units[slot].pos_y))
            else
                null,
        },
        .area_throw_attack => |shot| .{ .kind = .shot, .actor = actor, .landing = shot.target_cell },
        .obstacle_attack => |hit| .{ .kind = .obstacle, .actor = actor, .path = hit.path, .aim = projectile.Point.fromWorld(.{ hit.target_x, hit.target_y }) },
        .cast_spell => |cast| .{ .kind = .spell, .actor = actor, .spell = cast.spell, .rotation = cast.orientation, .target = if (cast.has_target) state.units[cast.target].uid else null, .landing = if (cast.has_cell) cast.cell else null },
        .wait_turn => .{ .kind = .wait, .actor = actor },
        .defend_turn => .{ .kind = .defend, .actor = actor },
        .end_turn => .{ .kind = .end_turn, .actor = actor },
        else => null,
    };
}

export fn hoc_macos_opponent_turn(battle: *Battle, force_after_timeout: bool) bool {
    const state = &battle.handle.state;
    if (battle.stalled or state.fight.finished or state.active < 0 or (!force_after_timeout and !battle.automates(@intCast(state.active)))) return false;
    const last_board = alloc.create(st.State) catch return false;
    defer alloc.destroy(last_board);
    last_board.* = state.*;
    battle.beginUpdate();
    var turn: OpponentTurn = .{
        .battle = battle,
        .slot = state.active,
        .last_health = HealthSnapshot.capture(state),
        .last_board = last_board,
        .chakram_capture = .{ .state = state },
        .gaze_capture = .{ .state = state },
        .strike_capture = strikes.Capture.init(state, alloc),
    };
    defer turn.strike_capture.boundaries.deinit();
    const previous_strikes = strikes.current;
    strikes.current = &turn.strike_capture;
    defer strikes.current = previous_strikes;
    const previous_capture = chakram.current;
    const previous_gaze = gaze.current;
    chakram.current = &turn.chakram_capture;
    gaze.current = &turn.gaze_capture;
    defer chakram.current = previous_capture;
    defer gaze.current = previous_gaze;
    const previous = v08util.battle;
    defer v08util.battle = previous;
    v08util.battle = battle.opponent_profile;
    const end = ai.continueMatchWith(state, max_laps, .{ .ctx = &turn, .step = OpponentTurn.observe }, decideOpponent);
    if (state.overflow or (end != .observer_stop and end != .elimination)) {
        battle.stalled = true;
    } else {
        battle.findTurn();
    }
    return true;
}
