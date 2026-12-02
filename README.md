# NEON SWARM

A neon arcade shooter in a plain canvas: steer the ship, chain kills into a x8 combo, and take on
a Sentinel boss every five waves. V2 adds a clear arena, separate wave/combo zones, icon drops,
particle explosions, expanding shockwaves, bullet trails and camera shake.

[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

## How to play

- **Move** — `ArrowLeft` / `A` and `ArrowRight` / `D`.
- **Start / restart** — `Space` or `Enter`, or click / tap.
- **Pause** — `P` or `Escape` (the game also pauses when the tab hides).

Your ship fires automatically. Kill enemies to build a **x8 combo**; the combo fades if you go too
long without a kill. **Close-range kills count double.** Catch the falling pickups:

| Pickup | Effect |
| --- | --- |
| Diamond icon — Gem | +150 points |
| Shield icon — Shield | Absorbs one hit |
| Lightning icon — Rapid | Doubled fire rate for 6 seconds |

Five ordinary enemy kinds show up over time — drones, darts, tanks, weavers and bombers. A large
Sentinel joins them on waves 5, 10, 15, and so on, with aimed volleys and a dedicated health bar.
Defeat it for all three pickup rewards. Every wave is deterministic from its seed: the same seed
always plays the same game.

## Screenshots

![Cover — wave 5 Sentinel boss, combo x5, icon drops and live shockwave](screenshots/1-cover.png)

![Game over — final score](screenshots/2-gameover.png)

![Title](screenshots/3-title.png)

![Chaos — wave 10 Sentinel boss, combo x8, two explosions](screenshots/4-chaos.png)

All four v2 screenshots are native browser captures at 1280×720 and were individually viewed at
full size and at 384×216. Review notes and previews are in [visual-review/](visual-review/REVIEW.md).

## Run it locally

The whole game is static files, no libraries, no network:

```sh
node serve.ts            # game/ on http://localhost:8080
```

Open <http://localhost:8080> in a desktop browser and play. For a reproducible scene instead of the
loop, load `?shot=cover&seed=7` (also `gameover`, `title`, `chaos`).

## Development

```sh
node --run check                    # syntax check source, tests and tools
node --test                         # 12 world and regression tests
node tools/screenshot.mjs            # four native 1280x720 PNGs, .b64 twins and 30% previews
node tools/smoke.mjs                 # controls, layout, nebula and screen-shake checks
MAKEFUN_OUTPUT_DIR=out node main.ts  # dossier dry-run under the scorer's caps
node tools/verify.mjs                # canonical dossier, file equality, image/base64 hashes
```

## Tech

The game is `game/` — plain HTML + ES modules drawn on a 2D canvas, with no runtime library.
Rules and state live in `game/src/world.js` with no browser in it; drawing is all in
`game/src/render.js`; the fixed 1280x720 playfield scales to any window.

Node 22+ runs the tests/server/dossier (verified here on Node 24.22.1). Screenshot and browser checks
use development-only Playwright Core and Chromium. The tools discover this VM's existing install;
set `PLAYWRIGHT_MODULE` to the package's `index.mjs` and `CHROMIUM_PATH` to a browser binary elsewhere.
Cover and chaos are composed deterministic fixtures with real game objects and collision effects;
their initial scores are staged. Game over comes from an actual losing run.

## License

MIT — see [LICENSE](LICENSE).
