# Animation and art release

The release of November 7, 2026 published the approved creature animations, combat effects, grayscale turn presentation,
flag/morale pops, shadows and editor defaults for both sandbox and ranked playback. Game art stays
outside Git. Production builds and the deploy readiness check verify all required runtime files
against `game/core/animation-release.json` before copying assets. A stale shared Drive folder fails
with the missing or mismatched filenames instead of silently building old animations.

## Intended combat timing — retain main behavior

The opening attack and its recorded retaliation start in the same presentation frame, including
lethal exchanges. Melee damage is shown at the opening impact; ranged damage is shown at each
projectile's own contact. Never move damage behind completion of the attack clip or serialize the
opening counterattack. A unit's incoming hit animation waits only for its own outgoing animation,
so it cannot cancel an authored shot. Extra blows wait for both opening attacks and their reactions.

These are intentional presentation rules for already-authoritative results, not changes to damage,
retaliation eligibility, ammunition or turn order. Optional status/popup art cannot hold up an attack.
For a mortally wounded melee actor, shorten the remaining counter animation by 40%, capped at 300 ms,
while retaining its current frame phase, all remaining cels and completion callback. An authored
counter's completion starts death immediately; the exchange's generic lunge hold must not delay it.
A missed retaliation keeps its MISS label without replacing an unfinished outgoing attack or cast
with a dodge pose. In particular, Scavenger must retain its attack completion callback rather than
holding the turn until the safety timeout; passive recipients still play the approved full dodge.
Secondary Petrifying Gaze damage does not create a new hit sequence or cosmetic pause in combat;
the archived preview remains available in the animation lab. Pegasus keeps main's final hit multiplier,
and Wandering Mage keeps main's 720 ms authored melee duration in all three directions.

Craft retains the anvil and striking hammer above its caster's live flag. A recorded cast starts the
forge with its cast animation and sound, even if local re-application is rejected. Only recorded
outcomes announce recipient buffs; the forge adds no extra turn hold. Armed Craft can warm its two
textures, and pending downloads survive ordinary animation ticks and ranked board hydration. Full
scene cleanup cancels them. The generic Craft atlas remains available for explicit lab previews.

`combat_exchange.test.ts`, `CombatExchangePlayback.test.ts`, `CombatExchangeAuthoredTiming.test.ts`,
`RankedCombatTiming.test.ts`, the frozen 57-creature `MainCombatTimingParity.test.ts` fixture, and the
Chakram and Fire Shield regressions lock this behavior with controlled
completion gates and clocks. Preserve these assertions during synchronization or conflict resolution.

## Drive image verification — 2026-11-08

All 5,504 pinned runtime files (4,907,751,704 bytes) were verified by size and SHA-256 against the
shared Drive. No approved artwork was changed.

The restored floor image uses `images/background_stone_tiles_sinister_16x16_original_restored.webp` as
its existing shared source. Its former `background_stone_tiles_sinister_16x16.webp` alias was retired;
the surviving filename has the exact same approved hash.

## Canonical icon pins — 2026-11-18

Fourteen shared ability/spell icon pins now match the approved canonical Drive files and the fifteen
website exports published by `0420d78e`. The catalog test checks shared icons against the versioned game-art
pins even when CI has no private art directory. Website exports and shared artwork are unchanged;
the existing animation and portrait pins remain intact.

## Half-size body atlases — 2026-11-20

Large creature body atlases (frames of 768 px and more) were decoded at half size in the browser, so a
cold match still downloaded the lossless full-size sheets: about 300 MB, 195 MB of it in sheets that were
halved on arrival. The release now also carries a half-size copy of each, under
`animations/output/half_body_atlases_v1/<key>/atlas/<key>.webp`, derived from the pinned master with
Lanczos-3 and the sidebar pages' Q93 recipe (alpha exact). The owner approved the quality on
2026-11-20. The Wyvern lab walk and melee-attack sheets stay lossless: their palette shader tests source
colour with a hard threshold.

Tsar Cannon, Troll and Leprechaun-lab helpers slice their body atlases in fixed full-size pixels, so
their half copies are for transport only: the scene decoder resamples them back to the authored size off
the main thread before upload (`isRestoredHalfAtlasUrl`). Their download shrinks; their GPU size and every
helper's pixel geometry are unchanged. Their full-size Q93 copies are no longer made. `game/core/src/pixi/halfBodyAtlases.json` pins each copy; the atlas copy step ships it in
place of its master, and the runtime slices frames from the measured size. A sheet below 30 dB stays at
full size and is halved in the browser, as before. Masters are unchanged.

Rebuild or extend the set with

```sh
bun game/core/scripts/build_half_body_atlases.ts --assets=/path/to/heroesofcrypto-assets \
    --catalog=game/core/src/pixi/halfBodyAtlases.json --release=game/core/animation-release.json
```

The command verifies every master against `animation-release.json`, reuses existing copies whose master
and recipe are unchanged, refuses to overwrite a different file, and pins new copies in
`animation-release.json`.

## Full-size Q93 atlases — 2026-11-20

The remaining lossless animation atlases (frames under 768 px, effect sheets, and the creatures whose
helpers slice fixed pixel rectangles: Tsar Cannon, Troll, Leprechaun lab) ship a same-size copy encoded
with the same owner-approved Q93 recipe, under `animations/output/q93_atlases_v1/<key>/atlas/<key>.webp`.
Dimensions are unchanged. `game/core/src/pixi/q93Atlases.json` pins each copy; the shared installer ships
it in place of its master. A copy below 30 dB, or no smaller than its master, is not made. Sheets read by
a colour-threshold shader (`COLOUR_THRESHOLD_ATLAS_KEYS`), sidebar portrait masters, and names that occur
twice in the release keep their lossless masters.

```sh
bun game/core/scripts/build_q93_atlases.ts --assets=/path/to/heroesofcrypto-assets \
    --catalog=game/core/src/pixi/q93Atlases.json --release=game/core/animation-release.json
```

## Portrait baseline — main retained

PR #205 retains the portraits from client main `c8284894ac22e0049336a0e05de9ddc1b63a7995`. Roster and draft cards
use main's existing artwork, mirroring, framing, faction backgrounds and shading. Animated sidebar
portraits retain main's original master sheets, playback and 1,084 Q93 pages; the newer frontal card
replacements, revised sidebar contours and Hydra palette are not selected.

These exact portrait masters, metadata and pages are pinned like all other art. Keep the original
`animations/output/sidebar_portraits_paged_v1` folder available. Later repair recipes are not applied.

## Where the art lives

All runtime art is in the [shared heroesofcrypto folder](https://drive.google.com/drive/folders/1K0HdVnGuX3HJqMX7zPKKy19nrZMrcMo9)
as normal files: static images in `images/`, animation sheets and their metadata in `animations/output/`.
Keep both folders available offline in Google Drive, or download them with their directory structure
intact. A build needs nothing else.

Until December 26, 2026 the Drive also held this art a second time: eleven `resources-*.zip` archives, two code
snapshots and the level-one and creature packages in `animation-releases/`, and 963 animation sheets
in `images/`, which every build overwrote with the sheets from `animations/output/`. They were removed, with the
restore script that unpacked the archives. Put an animation sheet into `animations/output/<name>/atlas/` only,
never into `images/`: a second copy there goes stale without anybody noticing.

## Files follow the creature's name — 2026-12-26

The Wandering Mage's files were called `ash_moth_*` and the Scavenger's first set `thief_*`, after the creatures'
earlier names. They are now `wandering_mage_*` and `scavenger_original_*`. No picture changed; five metadata
files have the new names inside. A checkout from before this change cannot build from the renamed folder and must be updated
first. The old and new path of every file are in `image-sources/renamed-20261226/` on the Drive, next to the 18
pictures under the old names that no build used.

## Approved files

Do not substitute differently hashed source atlases for the approved rendered copies. In particular,
the Nightmare quarter-resolution attacks and Troglodyte walk variants intentionally retain the
approved bytes that the running local sandbox used.

The Ember Covenant icon and ring are included in this release with their approved hashes.

The 2026-10-24 cleanup removes 452 retired runtime images, including superseded UI and environment
exports, old creature thumbnails, and five unused artifact icons. Authoring packages may still contain
these files; the image, animation-copy, and CI import generators exclude the exact filenames recorded in
`game/core/src/build/retiredImageAssets.json`. Source artwork remains available.

## Build and publish

Initialize the client's pinned submodule, point the two variables at the shared folder or your download
of it, and run from the client repository:

```sh
export HOC_IMAGES_LOC="$HOME/Google Drive/My Drive/heroesofcrypto/images"
export HOC_ANIMATIONS_LOC="$HOME/Google Drive/My Drive/heroesofcrypto/animations"
bun install --frozen-lockfile
bun --cwd game/core check:animation-release
bun --cwd game/core build:images
bun run check
bun --cwd game/core build:test
```

`game/core/animation-release.json` pins every required canonical runtime file by path, size and SHA-256. The
check, which every image build starts with, names each missing or different file and stops before anything
is copied.

The 1,084 sidebar portrait pages are pinned files too. If some are missing from a copy of the art,
`bun game/core/scripts/restore_sidebar_portrait_pages.ts /path/to/heroesofcrypto` rebuilds them from their masters
with main's Q93 recipe and must reproduce every checksum. Authored frame sequences, previews and unused source materials
are not needed to build or run this release.

Site exports are versioned with the client. Browsers load bundled URLs; Drive is needed only for building and handoff.

## Parity and release sequence

Local and published builds use the same approved animation bytes. Production-only lossy animation
encoding is removed; static portrait preparation remains shared. Native portrait geometry, playback,
palette, framing and gameplay range are preserved. Approved safe browser preferences and card/stat
order are embedded for a fresh browser. Explicit existing browser preferences remain respected.
More time uses the rounded gold button from the test server. AI results no longer wait for a ranked
reward record.

Review and merge the coordinated common, server and client PRs, then publish the test environment
through the guarded deployment commands. Fetch and verify the published revisions immediately before
building and uploading. The client submodule and server package/lockfile must pin the same common
commit. This handoff does not authorize a production deployment.

Validation covers sandbox, draft levels 1–4, artifacts, augments, placement, server-driven human and
AI combat, results, site pages and browser logs. Core tests run in a few long-lived sharded processes
(`game/core/scripts/run_tests.ts`). Large game images are hashed
and copied to the build output sequentially after bundling, preserving their bytes without retaining
the complete art package in the bundler heap. The final real-art build peaked at about 1.43 GiB.

## Champion aura default — 2026-11-08

Champion remains a local `Tie up the Horses Aura` source. The user changed its default range from two
to three cells in both main and #205; its fixed +2 movement still affects walking allies only. Keep
the client gitlink and server package/lockfile on the same common revision above. Main's separate
unit-count/split inputs, Clone/Accept/Split/Delete actions and Start over controls remain in place.
