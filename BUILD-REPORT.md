# BUILD-REPORT.md

Entry: **NEON SWARM** — make.fun bounty `best-arcade-game-20261201-2000`.

## V2 visual upgrade — COMPLETE, 2 December 2026

Round 2 cutoff: **2 December 2026, 15:00 WIB**. Relaunch, implementation, all four screenshot
captures and individual visual reviews, tests, browser checks, and dossier dry-run were completed
in one continuous session. Final checks were green by **12:10 WIB**, ahead of the supplied cutoff.
The earlier bounty deadline is 3 December 2026, 03:00 WIB.

### Layout and visual fixes

The old cover had a crowded wave/combo display and huge filled nebula discs across the center.
Its software screenshot canvas also failed to scale filled paths and bitmap text correctly. V2
rebuilds the renderer and uses **native Chromium Canvas 2D page captures**.

Every screen element now has a dedicated logical zone in the fixed 1280×720 field:

| Element | Bounds | Enforcement |
| --- | --- | --- |
| Main HUD | y=0–84 | Drawn after combat; never translated by shake |
| Combo | x=628–860, y=12–72 | Dedicated column and hard clip |
| Wave announcement | x=28–424, y=100–148 | Dedicated clipped status box |
| Boss health | x=460–1252, y=100–148 | Separate status box |
| Combat | y=164–678 | All enemies, effects, floating scores and shake clipped here |
| Footer | y=682–720 | Controls and active power-up indicators |

The combo cannot cross the announcement, and combat cannot paint into either zone. Native font
metrics also verify wave/combo/banner separation at **1280×720, 880×640, and 640×360** viewports.
Nebula gradients are clipped to the **outer 144 pixels on each side**: the central **992 pixels**
receive no nebula. A browser pixel check confirms the center stays identical while edge nebula
animates. Enemies have distinct outlined silhouettes and cores; the ship has a visible engine,
shield and rapid indicator. Title, pause and game-over panels were rebuilt with fitted text.

### Combat features

- **Boss every five waves:** exactly one Sentinel leads waves 5, 10, 15, etc. It hovers in the
  arena, moves laterally, fires aimed five-shot fans, and gains health in later boss waves. The
  dedicated health bar tracks real hit points. A defeated boss clears its hostile shots and
  guarantees a gem, shield and rapid pickup.
- **Power-up drops with icons:** ordinary kills drop pickups probabilistically; diamond = score,
  shield = one absorbed hit, lightning = rapid fire for six seconds. Pickups have framed icons
  and active effects also appear in the footer.
- **Explosions:** kills emit directional particles, bright sparks, floating score and expanding,
  fading shockwave rings. Boss deaths emit 110 particles and a larger shockwave.
- **Bullet trails:** player shots have fading gold tails; hostile shots have red streaks and
  bright cores. The ship has a muzzle flash and animated exhaust.
- **Screen shake:** kills and damage create a decaying camera impulse. Only the combat view
  moves. Browser pixel checks prove the entire HUD/status area stays fixed during maximum shake.

Also fixed bomber fragment spawning when a destroyed enemy's pooled slot is reused, emitted the
existing kill event, cleared the combo timer on damage, and prevented damage after a run ends.
The game remains a seeded, fixed-step simulation with no third-party runtime dependencies.

### Screenshots — all four replaced and viewed

Every final screenshot is an unedited **1280×720 native browser PNG**. Each was opened and viewed
individually at full size, then its actual **384×216 (30%)** preview was opened and viewed
individually. The first review caught a floating score crossing a pickup and a title best-score
line crossing the backdrop ship. Both were fixed, all four scenes were re-shot, and all final
images and previews were viewed again. The last cleanup capture was byte-identical to that
reviewed set, confirmed by SHA-256 hashes.

| File | Bytes | Final scene and visual verdict |
| --- | ---: | --- |
| `screenshots/1-cover.png` | 222,337 | Wave 5 Sentinel, combo x5, 13 enemies, 5 hostile shots, all 3 icon drops, 25 particles and a live shockwave. Wave, combo, ship, pickups and +60 are separate and readable. |
| `screenshots/2-gameover.png` | 105,527 | Real losing run at wave 5; final score 1,995; last-hit explosion and hostile volley remain behind the clear game-over panel. Score and retry action read at thumbnail size. |
| `screenshots/3-title.png` | 118,329 | Large NEON SWARM title, pickup legend and launch action. Supporting text fits its panel; title and launch read immediately at thumbnail size. |
| `screenshots/4-chaos.png` | 257,519 | Wave 10 Sentinel at low health, combo x8, 20 enemies, all 3 drops, 56 particles, 2 shockwaves and 2 score floats. Boss, max combo, ship and rings remain distinct at thumbnail size. |

Cover/chaos are explicitly composed deterministic fixtures using real game spawners, bullets,
collisions and simulated effects. Their opening scores are staged values. Game over is an actual
losing autopilot run; title is the game's actual title screen. No screenshot compositing is used.

Detailed review: `visual-review/REVIEW.md`. Browser version, dimensions, image hashes, scene state
and effect counts: `visual-review/capture-manifest.json`. Previews are outside `screenshots/`.
The four base64 twins are in `screenshots-b64/` and decode byte-for-byte to the reviewed PNGs.

### Verification

- **Syntax:** every game module, test, development tool, `serve.ts` and `main.ts` passes
  `node --check` through `node --run check`.
- **World tests:** `node --test` passes **12/12**: full-state seeded determinism; a 300-second
  autopilot invariant run; exact game-over signaling; harmless title backdrop; fifth-wave boss
  cadence and arrival; hovering/health/volleys; boss defeat/drop/effect cleanup; bomber pool reuse;
  all pickup effects; hostile damage/shields/invulnerability/reset; disjoint layout zones; and
  peak fixtures containing live bosses, drops, bullets, particles and shockwaves.
- **Native browser:** launch, visible keyboard steering, frozen paused pixels, keyboard and
  pointer resume; actual font-bound separation at three viewport sizes; animated nebula edges
  with unchanged center; stationary HUD during maximum shake; correct MIME types; blocked
  traversal; no page errors; no external network requests. Evidence: `visual-review/browser-checks.json`.
- **Dossier:** `MAKEFUN_OUTPUT_DIR=out node main.ts` exits successfully with **four screenshots
  and zero refusals**. `node tools/verify.mjs` confirms canonical equality with the scorer's
  `buildDossier`, exact source/output file equality, all screenshot hashes and embedded image
  bytes, PNG signatures/dimensions, base64 twin equality and all caps.
- **Packaging cleanup:** seven stale v1 JPG/base64 artifacts initially survived inside
  `screenshots/` and caused the first dry-run refusal. Removed those known artifacts; capture
  now removes them on regeneration. The final screenshot directory contains exactly four PNGs.
  A failed dossier build also no longer logs a false success message.

| Final measurement | Actual | Cap |
| --- | ---: | ---: |
| Game files / entries including `src/` | 8 / 9 | 993 entries |
| Game bytes | 57,730 | 50,331,648 |
| `index.html` bytes | 814 | 1,048,576 |
| Screenshots | 4 | 4 |
| Largest screenshot | 257,519 | 262,144 |
| Dossier text bytes | 58,330 | 163,840 |
| Complete dossier bytes | 998,810 | 4,194,304 |

Canonical output: **`out/dossier.json`**, with `out/game/` and `out/screenshots/` matching the
reviewed source and images. Machine-readable result: `visual-review/verification.json`.

### Continuous-session checkpoints

1. **Inspection written:** inspected restored source, all four original PNGs, capture tool and
   dossier builder; baseline **4/4 tests passed**. Marked DONE.md as v2 in progress and continued.
2. **Implementation written:** documented dedicated zones, edge clipping, Sentinel, pickups and
   combat effects; **12/12 tests passed**. Continued directly to capture and visual review.
3. **Visual review written:** regenerated and opened all four final PNGs and all four 30%
   previews; recorded per-scene findings and byte sizes. Continued directly to final validation.
4. **Completion written:** browser checks and canonical dossier verification pass; stale capture
   artifacts removed; README, this v2 report, verification evidence and DONE.md finalized.

### Reproduce

```sh
node serve.ts                       # game at http://localhost:8080
node --run check                    # syntax for source, tests and tools
node --test                         # 12 world/regression tests
node tools/screenshot.mjs            # four native PNGs, base64 twins, thumbnails, manifest
node tools/smoke.mjs                 # controls, renderer boundaries, offline and serving checks
MAKEFUN_OUTPUT_DIR=out node main.ts  # build the dossier under the scorer's caps
node tools/verify.mjs                # canonical dossier and file/image/hash checks
node tools/analyze.mjs               # summarize captured scene density/effects
```

The game needs only a browser. Node 22+ runs the development commands (this VM: Node 24.22.1).
Capture/smoke use a development-only Playwright Core install and Chromium. The tools discover this
VM's existing installation; `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` can override their locations.

## Earlier build baseline

V1 shipped the eight-file canvas shooter, five ordinary enemy kinds, x8 combo, probabilistic
gem/shield/rapid drops, three lives, seeded waves, title/pause/game-over screens and saved best
score. The initial polish staged denser wave-5/wave-9 frames, but the restored screenshots still
had nebula and text defects. V2 above replaces those visuals and screenshots and adds the actual
boss mechanics and combat effects requested for Round 2.
