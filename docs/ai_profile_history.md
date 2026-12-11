# AI profile history (v10 to v40)

Moved verbatim from the client's `AGENTS.md` on December 11, 2026. It records each adoption as it was written at the
time, including the owner's words and every failed gate. The paragraphs say "current" about the profile of their own
date. The server's [AI strategy status](../../heroes-of-crypto-server/docs/ai_strategy_status.md) names today's default
and the later profiles. Registered estimates and failed gates here are never waived, re-run or relabelled.

Current default is profile v40, revision suffix `close-screen-v1-barrel-engagement-advance-v1`. When comparing
a neutral barrel strike, a walking melee unit can use the capped move to approach the main fight. The owner
adopted the change after Hydra's detour in staging match 48e40715. The 108-fight development screen estimated
+0.69 match-score points (95% −6.25 to +7.64).

Profile v39 introduced the revision suffix `counter-model-v2-bot-ban-queen-v1-close-screen-v1`.
`a19-close-screen-v1` (common `de73f4eb`, server `984b4d7`, November 26, 2026) is the owner's request after their vs-AI
game d6d7ee8b: "split fairy into 1 units splits instead of wolfs in this specific situation to have a chance to close
ranges quickly. Wolf split because of larger size generally better in defense".

- In the split planner's screen mode, an army that holds no shooter facing a public opponent shooter screens with its
  fastest cheap body: the lowest level, a flyer first, then the most steps. One enemy next to a shooter stops it firing.
- Every other army keeps the v36 screen, so Wolves still screen in defence.
- AI seats and Premium "Arrange army" change together; the client's Premium projection follows. Switch
  `A19_CLOSE_SCREEN_<LEFT|RIGHT>`, on unless `0`.
- The owner chose "Adopt now, check after". CS1 passed on November 27 with +0.37 points (95% −0.28 to +1.03), all seven
  gates, and fewer early ranged actions on changed openings. The default records non-inferiority. Read common's
  `docs/close_screen_adoption.md`.

Profile v38, retained in v39: `a19-bot-ban-queen-v1` (server `da49bb3`, November 26, 2026; the owner approved AI bans on
November 25: "AI can ban 1 creature sure, before game. Same way how it works for humans"):

- The production v0.8 seats (default and brutal vs-AI seats, ranked bots) store the Arachna Queen as their pre-game ban
  against a human. The server's `resolveExtraRankedBan` settles it like a player's ban: 50/50 by game id against a
  different human ban.
- The older tiers and AI-against-AI games ban nothing. Switch `HOC_BOT_RANKED_BAN`, on unless `0`.
- Registered confirmation BN2, against owner-shaped opponents: +8.59 points per changed draft (95% +4.30 to +12.95; guard
  +5.58), all four gates. It is a gain against owner-shaped drafts, not a win rate against people. Read the server's
  `docs/ai_strategy_status.md`.

Profile v37 (`a19-counter-model-v2`, server `38b2bfa`, common `8d0e7a67`) refits the counter draft's matchup model.

Profile v36, retained in v38: `a19-shield-screen-v1` refines v35's split screen at the owner's request ("it is always better to split mermaid if we
have it, because it takes two shots to kill her"): in screen mode a splittable Water Shield stack (Mermaid) is the screen
body before any other, so every spare slot becomes a one-model Mermaid that takes two attacks to kill (switch
`A19_SHIELD_SCREEN_<LEFT|RIGHT>`, on unless `0`; the server's split plan and the Premium projection read it). The owner
chose "Both now" (AI seats and Premium at once), ahead of its registered non-inferiority check. That check, SH1, passed
on November 26, 2026: +1.20 points per game (95% −0.19 to +2.63; mirror +0.76, owner-shaped +1.64), all five gates. The
profile now records `non-inferiority-confirmed` (common `9faeeb92`). It is not a measured strength gain. Read common's
`docs/shield_screen_adoption.md`.

Profile v35, retained in v36: the owner asked for three behaviour fixes on November 24, 2026. Each had measured flat in development, so the owner chose to check each one first.
One registered non-inferiority confirmation, OA, checked all three against one production control: the 95% lower bound
may not fall below −2 points per game. The rules that passed were adopted on November 25, 2026. Read common's
`docs/owner_asks_adoption.md`.

- **v35, `a19-split-screen-v1`** ("wolf is much better to split to cover, as it is 1x2 unit"; owner decision "AI seats +
  Premium, after a check"): the split plan reserves no shooter cover split, lets 1x2/2x1 stacks split, and spends every
  slot left after the aura, support and shield splits on one-model screen splits of the cheapest body (common
  `src/ai/split_screen.ts`, common `src/ai/tactical_split_placement.ts`); the server's split plan uses it on the default
  v0.8 planner (production bot seats and Premium "Arrange army") and the client's Premium projection follows (switch
  `A19_SPLIT_SCREEN_<LEFT|RIGHT>`, on unless `0`). OA: +0.87 points (95% −0.15 to +1.88; mirror +1.54, owner-shaped
  +0.20, the owner's 10 games +0.94).
- **Not adopted: `a19-flyer-dive-guard-v1`** (the flyer-dive guard) failed OA gate FD1 (lower bound): −0.91 points (95%
  −2.00 to +0.15; mirror −1.22, owner-shaped −0.92, the owner's 10 games +0.31). It stays recorded as failed.
- **Not adopted: `a19-troll-gift-split-v1`** (the Troll gift split) failed OA gate TG2 (populations): +0.99 points (95%
  −0.11 to +2.11; mirror +0.21, owner-shaped −2.58, the owner's 10 games −1.04, Troll bank mirror +2.53, Troll bank
  owner-shaped +1.44). It stays recorded as failed.

These are non-inferiority results, not strength gains, and not a win rate against people. The owner population is a
floor: the AI plays the owner's seat, and it punishes lone arrivals less than the owner does.

Profile v34, retained in v35: revision suffix `queen-counter-v1-closing-pick-synergy-v1`. `a19-closing-pick-synergy-v1`
(closing pick v2) was adopted on November 24, 2026, under the owner's standing instruction, for the owner's request for
"a stronger AI that is able to catch and close picks": at the level-4 pick, while the counter draft's gate is shut but
the seat sees an opposing creature, the matchup model's best offer (with a synergy bonus) replaces the earlier layers'
choice when it is at least 0.05 better; the server's draft decider applies it before the Queen counter, and Premium
draft advice follows it. Read common's `docs/closing_pick_adoption.md`. Registered confirmation CPC on the six human
setups where it changes v33's pick: +5.99 points (95% +0.52 to +11.33; two of the six lose, so the gain is an average);
AI vs AI +7.23 points per changed draft (95% +0.59 to +14.01). Replicated on the real games' terrain (registered CPC-R;
CPC's replay adapter had used sim stones on the two Block boards): +15.36 (95% +9.64 to +20.96). Not a win rate against
people.

Profile v33, retained in v34: revision suffix `carrier-cohesion-v2-queen-counter-v1`. `a19-queen-counter-v1` was
adopted on November 24, 2026, at the owner's request ("They never pick tsar cannon, magic dragon, zena or anything to
counterbalance me"): at a level-4 pick, once the opposing Arachna Queen is visible to the seat (doctrine reveals and
hidden-pick collisions only), it takes Magic Dragon when Magic Dragon is offered; the server's draft decider applies it
after every other layer, and Premium draft advice follows it. Read common's `docs/queen_counter_adoption.md`. Registered
confirmation QV on the owner's exact Queen setups: +58.98 points (95% +49.61 to +68.36; held-out game b2016809 18.8% →
71.9%); AI-vs-AI drafts where the opponent takes the Queen +1.00 (95% −1.33 to +3.33). Not a win rate against people.

Profile v32, retained in v33: revision suffix `wait-clock-v1-carrier-cohesion-v2`. `a19-carrier-cohesion-v2` was adopted
on November 24, 2026, at the owner's request after test game e94392e8, where the AI's Crusader walked away from its army
in lap 2 and died with its blessing: in laps 1–3 a principal blessing carrier that walks does not move from at most 3
cells of its nearest ally to at least 4 cells (the move becomes a wait, else a defend); flying carriers and striker-rush
seats are exempt. Read common's `docs/carrier_cohesion_adoption.md`. A non-inferiority result, not a strength gain:
registered confirmation CF on v30 +0.41 points (95% −0.33 to +1.24). The first version, which held flying carriers too,
failed confirmation CC and is not adopted.

Profile v31, retained in v32: revision suffix `stock-deadline-v1-wait-clock-v1`. `a19-wait-clock-v1` was adopted on
November 24, 2026, at the owner's request ("Keep v29, confirm cap"): a bot seat's stock and deep searches run their WAIT
comparisons under the same deadline as every other comparison, so no move outruns the owner's 4 s. Read common's
`docs/wait_clock_adoption.md`. Registered non-inferiority confirmation WC, a real-time clash at production speed: 49.05%
head to head against v30 (95% 47.89 to 50.19; 1,080 fresh tasks from both seats); longest move 4.09 s and none over 4.5 s,
against 7.22% over 4.5 s and a longest 11.0 s for v30. Not a strength gain, and not a win rate against people.

Profile v30, retained in v31: revision suffix `deep-fit-4000-v1-stock-deadline-v1`. `a19-stock-deadline-v1` was adopted
on November 24, 2026, under the standing instruction ("53.2 is strong, we need to lock in those wins"): a bot seat's stock
search gets a 2,500 ms live deadline instead of 1,000 ms, which on the production host cut it on about one decision in
eight. Read common's `docs/stock_deadline_adoption.md`. Registered confirmation SD, a real-time clash at production speed:
53.12% head to head against v29 (95% 51.56 to 54.76; 720 fresh tasks from both seats). Not a win rate against people.

Profile v29, retained in v30: revision suffix `valkyrie-striker-v1-deep-fit-4000-v1`. `a19-deep-fit-4000-v1` was adopted
on November 23, 2026, under the standing instruction: a bot seat's deep search now fits 4,000 rollout turns instead of
2,800, with the same 4,000 ms think deadline. Read common's `docs/deep_fit_4000_adoption.md`. Registered confirmation U on
fresh sealed drafts: +2.48 points per task (95% +1.67 to +3.28; 7,950 tasks; owner-shaped rush +0.98). It is a
turn-budget estimate: the slow production host cuts many deep searches at the deadline. Not a win rate against people.

Profile v28, retained in v29: revision suffix `lava-map-v1-valkyrie-striker-v1`. `a19-valkyrie-striker-v1` was adopted
on November 23, 2026, under the standing instruction, after the owner saw a rushing AI leave its Valkyries at the back
(game b02a58ce). The striker-rush formation now moves Valkyrie with the strikers. Read common's
`docs/valkyrie_striker_adoption.md`. Registered confirmation S on fresh sealed families: on rush armies with a Valkyrie
+7.36 points per task (95% +4.72 to +10.02). Confirmation P, which also put flyers in the middle rows, failed and is not
adopted. Not a win rate against people.

Profile v27, retained in v28: revision suffix `counter-draft-v1-lava-map-v1`. `a19-lava-map-artifact-v1` was adopted
on November 22, 2026, under the standing instruction, after the owner saw the AI suggest Lava Striders on a map without
lava. With the map public at the Tier-2 pick, Lava Striders is never taken without lava while a usable artifact is
offered. Read common's `docs/lava_map_artifact_adoption.md`. Registered confirmation V on a fresh sealed bank: without
lava +0.48 points per task (95% +0.24 to +0.73); the owner-rush guard passed. Its lava-map rule (a striker army takes
Lava Striders) failed its strength gate (+0.09, 95% −0.32 to +0.51) and is not adopted. Not a win rate against people.

Profile v26, retained in v27: revision suffix `decoy-aware-v1-counter-draft-v1`. `a19-counter-draft-v1` was adopted on
November 22, 2026, under the standing instruction, for the owner's goal of a draft that reads the opponent and counters
from what is available. Once a default seat sees two opposing creatures that read melee, it drafts with a matchup model
of creature counters fitted on 40,040 production games; against shooter armies the striker draft keeps the rush. Read
common's `docs/counter_draft_adoption.md`. Registered confirmation Z on a fresh sealed bank: against the default AI
+5.30 points (95% +1.19 to +9.35); the owner-rush (−0.31), decoy-fort (+0.62), Queen-fort (+1.75) and caster (+2.01)
guards passed. Not a win rate against people.

Profile v25, retained in v26: revision suffix `deep-fit-v1-wild-regen-v1-decoy-aware-v1`. `a19-decoy-aware-v1` was
adopted on November 22, 2026, under the standing instruction ("always lock in wins please"). The owner beat the brutal
AI with a checkerboard wall of one-creature Fairy splits in front of a two-shooter corner fort (game 9a1003ec). A melee
unit no longer strikes a one-model decoy (a one-creature stack whose creature has a bigger living stack) while it can
strike a real stack. Read common's `docs/decoy_aware_adoption.md`. Registered confirmation Y on a fresh sealed bank:
against the checkerboard decoy-fort layout +6.33 points (95% +2.59 to +10.05); the ring-fort (+8.33), mirror (+1.62)
and owner-shaped (+0.75) guards passed. The estimate is against AI-played armies, not a win rate against people.

Profile v24, retained in v25: revision suffix
`rejection-fixes-v1-deep-fit-v1-wild-regen-v1`. `a19-wild-regen-gift-v1` was adopted on November 22, 2026, by the
owner's explicit decision: the Troll's one-way Wild Regeneration gift goes only to an ally whose creatures have more max
HP than the caster's (the owner saw a Troll give it to a one-creature Fairy split instead of the Griffin). Read common's
`docs/wild_regen_gift_adoption.md`. Registered confirmation W: +0.05 points (95% −1.97 to +2.09), gifts to weaker
creatures 526 → 0. Its owner guard failed (−2.34) and stays recorded as failed; no strength gain is claimed.

Profile v23, retained in v24: revision suffix `keep-attack-v1-rejection-fixes-v1-deep-fit-v1`. `a19-deep-fit-v1` was
adopted on November 22, 2026, under the standing instruction at the owner-approved think budget ("4s is fine"). A bot seat runs the deep A19 search (8
rollouts, shortlist 10, max melee 16) after the stock search whenever both fit 2,800 rollout turns (about 4 s).
Premium advice keeps the stock search. Read common's `docs/deep_fit_adoption.md`. Registered confirmation M: mirror
+5.35 points (95% +2.72 to +8.06), owner-shaped guard +3.67. Its quality gate failed (10 candidate games against
6, all refusal causes that v22 fixes) and stays recorded as failed. Confirmation K, the same rule at 1,400 turns,
failed its strength gate.

Profile v22, retained in v24: revision suffix `tier2-striker-v1-keep-attack-v1-rejection-fixes-v1`.
`a19-rejection-fixes-v1` was adopted on November 21, 2026, at the owner's request ("Need to fix all rejection causes"). Read common's
`docs/rejection_fixes_adoption.md`. In production code every refused AI action had one of three causes, and all
three are fixed. In common: the native decision no longer moves and then strikes from the old cell
(`a19CoherentMeleeApproach`), and a v0.1 move route, which mindless units follow, must end in the engine's
zone-of-control-aware paths. In the server: the turn advance no longer gives up after a run of skipped turns.
The registered non-inferiority confirmation passed all six gates. Mirror +0.06 points (95%
−0.94 to +1.07); owner-shaped guard +0.10; entrant refusals 5 → 0.

Profile v21, retained in v22: `a19-keep-attack-v1` was adopted on November 21,
2026, at the owner's request: units sometimes moved up to an enemy and did not attack. A melee unit's
search no longer lets a non-attacking challenger replace a native melee attack, and while any scored
candidate attacks, a plain move that ends next to an enemy cannot win (`SEARCH_A19_KEEP_MELEE_ATTACK`,
`SEARCH_A19_KEEP_CONTACT_ATTACK`, sealed on in common's search rules). Read common's
`docs/keep_attack_adoption.md`. It was registered as a non-inferiority check on a fresh sealed bank
and all six gates passed. Mirror +1.34 points (95% −0.39 to +3.05); owner-shaped guard +2.15; plain
moves into contact 3,499 → 84. Do not report it as a strength gain. Rule 1 alone (confirmation J,
+0.33) failed its strength gate and stays recorded as failed.

Profile v20, retained in v21: `a19-tier2-striker-v1` was adopted on
November 21, 2026, under the same standing instruction: an army with fewer than two ranged stacks takes
Crown of Command as its Tier-2 artifact when it is offered and the opponent's melee probability is below
0.8, and otherwise prefers an established artifact to the five that artifact-fit-v8 scores with a
forecast (`HOC_A19_TIER2_STRIKER`). Such armies used to read the v0.7 melee table, where Crown is the
lowest entry. Read common's `docs/tier2_striker_adoption.md`. Preserve the registered +7.06-point
estimate (95% +4.39 to +9.76; 1,693 changed games on a fresh sealed bank); its quality gate (G4: two
candidate games against one with a declined scripted melee proposal) failed and stays recorded as
failed: do not waive, re-run or relabel it. Premium's Tier-2 advice follows the same rule. New default
comparisons use v20.

Profile v19, retained in v20: `a19-striker-rush-one-shooter-v1` was adopted on November 20, 2026,
under the same standing instruction: an army with exactly four strikers is rushed from one shooter
instead of two; casters do not count (`HOC_A19_STRIKER_RUSH_ONE_SHOOTER`). Read common's
`docs/striker_rush_one_shooter_adoption.md`. Preserve the registered +4.64-point estimate (95% +0.91
to +8.40; 927 changed games on a fresh sealed bank); its quality gate (G4: two candidate games
against one with a declined scripted melee proposal) failed and stays recorded as failed: do not
waive, re-run or relabel it.

Profile v18, retained in v19:
`a19-striker-rush-mixed-v1` was adopted on November 20, 2026, under the user's standing instruction
of November 19: “always lock in wins and continue”. Read common's
`docs/striker_rush_mixed_adoption.md`. The striker rush used to stop at three enemy strikers; it now
also covers an army with exactly four strikers and at least two shooters, the army shape people
bring most (`HOC_A19_STRIKER_RUSH_MIXED`; it also goes off with the striker rush). Do not widen it:
“any army with four strikers” was registered first and failed its mirror guard. Preserve the
registered +9.20-point estimate against mixed armies (95% +6.81 to +11.68; 576 sealed tasks)
together with its failed quality gate, four candidate games against one with a declined scripted
melee proposal: do not pass, waive or re-run it. The estimate is against mixed armies drafted by
the AI, not a win rate against people.

`a19-striker-matchup-v1` was adopted on November 20, 2026, as profile v17, retained in v18, under
the same standing instruction. Read common's `docs/striker_matchup_adoption.md`.
Every striker has two measured values, one for a rush against an army that is not melee and one for
a fight against a melee army; after the striker rush head a default seat takes the striker on offer
worth most for the probability that the opponent ends with four or more strikers, computed only from
the opposing creatures the seat may legally see (`HOC_A19_STRIKER_MATCHUP`; it also goes off with the
striker rush). The values are fitted on exploration drafts with random striker picks: a changed
value is a new candidate and needs its own confirmation. Preserve the registered +28.06-point
estimate against v16 (95% +22.96 to +33.06; 540 sealed tasks, all three maps positive, all six
registered gates passed) with its meaning: it is against a default that does not adapt, two matchup
seats meet at 50%, and it is not a win rate against people; against v14 the draft measured +3.52
(95% −0.83 to +7.96), not worse, gain not established.

`a19-shooterless-movement-v1` was adopted on November 20, 2026, as profile v16, retained in v18,
under the same standing instruction. Read common's
`docs/shooterless_movement_adoption.md`. A seat without a ranged creature spends the Sniper point of
its upgrade plan on Movement, because Sniper does nothing for such an army; only seven-point plans
hold that point, and a rush or funded delivery plan is left as it is
(`HOC_A19_SHOOTERLESS_MOVEMENT`). Preserve the registered +8.06-point estimate (95% +3.89 to +12.04;
540 sealed tasks; all five registered gates passed) with its scope: a seven-point seat against v15,
a melee mirror. One default seat in three has seven points, games the seat rushes are unchanged, and
it is not a win rate against people. Armor 3 and Might 3 stay first: do not extend the rule to five-
and six-point plans.

`a19-striker-rush-v1` and the Tier-2 beneficiary rule (`artifact-fit-v8`) were adopted on November 20,
2026, as profile v15, retained in v18, under the same standing instruction. Read
common's `docs/striker_rush_adoption.md`, `docs/striker_rush_research.md` and
`docs/artifact_beneficiary_rule.md`. Default seats draft melee strikers and, with both rosters public
and at least four strikers facing at most three (v18 adds exactly four with two shooters), buy
Placement 2 and Movement 2 and start their real striker stacks on the edge of the zone nearest the
enemy; against a melee army they keep their native setup. The draft head and the setup rule are one policy with one switch (`HOC_A19_STRIKER_RUSH`): the
draft head alone measured +0.0. Preserve the registered +28.80-point estimate against v14 (95% +23.52
to +34.07; 540 sealed tasks, all three maps positive) together with its two failed registered gates,
quality and cost: do not pass, waive or re-run them. Each searched decision costs about 39% more CPU
offline and live latency under the decision deadline is unmeasured. The estimate is against a default
that fields shooters; it is not a win rate against people. The artifact rule rests on a 239-pair
changed-case diagnostic, not on a registered confirmation. A19 search, weights, models and budgets are
unchanged. Frozen studies and seed exclusions remain unchanged.

The user adopted `a19-neutral-barrel-deliberation-v1` on November 19, 2026, as profile v14, revision
suffix `delivery-v1-sniper-v1-neutral-barrel-v1`, retained in v18. Read common's
`docs/neutral_barrel_deliberation_adoption.md`. On Cemetery, A19 now searches a scripted strike on a
neutral barrel against the other legal actions instead of returning it. Preserve the +3.58-point
held-out estimate against v13 (95% +2.44 to +4.75) together with its two failed registered gates,
quality and serial cost: the adoption did not pass, waive or re-run them. The estimate changes one
seat on Cemetery only and is not a global win rate. Keep the native cleanup, forecasts,
deployment-barrel handling and other maps unchanged.

The user adopted the confirmed `a19-preserve-sniper-20261118` checkpoint on November 18, 2026,
establishing profile v13, retained in v18. Read common's
`docs/sniper_donor_adoption.md`. Preserve the conditional +8.10-point held-out evidence and exact
eligibility: protect native Sniper >= 2 before delivery previews in public complete funded setup,
with an unused delivery draft budget and standard own draft quantities. Keep A19 combat and V3/contextual
draft intact, preserve older funded plans through restart, and retain Premium apply/undo. Frozen
studies and seed exclusions remain unchanged.

The user explicitly adopted the separate revealed-ranged draft/setup candidates on November 18, 2026 UTC.
This established profile v12, `revealed-ranged-exclusive-delivery-v1`, retained in v18: after consuming
its delivery draft override, a seat keeps native setup; otherwise the funded delivery setup can apply.
Read common's `docs/revealed_ranged_delivery_adoption.md`. Keep the uncertain +7.407407 pp and +9.259259 pp
component results, failed −1.851852 pp combination, immutable checkpoints and exclusions intact.
The estimates are not additive or fresh qualification. Preserve public visibility, persisted independent
budgets, Premium routing and atomic collision/restart behavior. The wire default remains v0.8 with
locked V3/contextual draft and A19 combat.

The user adopted `public-terrain-formation-reflection-v1` on November 17, 2026, establishing profile
v11; that layer remains part of current v18 with locked V3/contextual draft and A19 combat. Read common's
`docs/terrain_placement_adoption.md` before changing it. Preserve its +7.638889-point exploratory
estimate and 95% interval 0 to +16.666667 as uncertain evidence, not a passed qualification.
The serving rule covers default AI and Premium formation, uses only public neutral barrels,
and leaves normal/lava placement unchanged.

The user explicitly adopted `nightmare-wall-movement-coverage-v1` into the A19-backed v0.8 default
on November 17, 2026, establishing profile v10 before the terrain adoption above. The locked V3/contextual draft and accepted
neural models retain their identities. Read
`game/heroes-of-crypto-common/docs/nightmare_wall_movement_adoption.md` before iterating on it.
Preserve the exact ground-wall plus omitted-movement comparison policy and its original failed
qualification evidence. New experiments compare against the adopted default; already-running frozen
studies keep their registered comparator. That adoption's revision ended in `barrel-v1-nightmare-v1`;
the current v18 revision ends in `shooterless-v1-matchup-v1-rush-mixed-v1`.
