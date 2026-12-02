# NEON SWARM

A neon arcade shooter in a plain canvas: steer the ship, chain kills into a **x20 combo**, and take
on a Sentinel boss every five waves. V3 adds hitstop and damage vignette, two new enemy types,
a second Sentinel attack pattern, milestone callouts, parallax stars, a magnet pickup and a sharper
difficulty curve.

[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

## How to play

- **Move** — `ArrowLeft` / `A` and `ArrowRight` / `D`.
- **Start / restart** — `Space` or `Enter`, or click / tap.
- **Pause** — `P` or `Escape` (the game also pauses when the tab hides).

Your ship fires automatically. Kill enemies to build a combo; the chain fades if you go too long
without a kill. **Close-range kills count double** and milestone callouts fire at **x5, x10 and
x20**. Catch the falling pickups:

| Pickup | Effect |
| --- | --- |
| Diamond icon — Gem | +150 points |
| Shield icon — Shield | Absorbs one hit |
| Lightning icon — Rapid | Doubled fire rate for 6 seconds |
| Horseshoe icon — Magnet | Pulls nearby pickups to the ship for 7 seconds |

Seven ordinary enemy kinds show up over time — drones, darts, tanks, weavers, bombers, **splitters**
that burst into three minis, and **dashers** that flash a warning ring before lunging at you. A large
Sentinel joins them on waves 5, 10, 15, and so on. Wave 5/10 bosses fire aimed five-shot fans; the
alternate **Sentinel Prime** blocks (15/20, 35/40, …) fire radial bursts and summon minis. Defeat a
boss for all three classic pickup rewards. Waves 1–3 are deliberately gentle; the roster ramps up
after wave 8. Every wave is deterministic from its seed: the same seed always plays the same game.

## Screenshots

![Cover — mid-wave action with splitters, dashers, minis and a magnet pickup](screenshots/1-action.jpg)

![Sentinel Prime — radial burst and summoned minis on wave 15](screenshots/2-boss.jpg)

![Title — animated logo glow, controls diagram and saved high score](screenshots/3-title.jpg)

![Combo — x10 milestone callout, floating scores and chained kills](screenshots/4-combo.jpg)

All four V3 screenshots are native Chromium captures at 1280×720 JPEG, each under 256 KiB.

## Run it locally

The whole game is static files, no libraries, no network:

```sh
node serve.ts            # game/ on http://localhost:8080
```

Open <http://localhost:8080> in a desktop browser and play. For a reproducible scene instead of the
loop, load `?shot=action`, `?shot=boss`, `?shot=title` or `?shot=combo` (with `&seed=N`).

## Development

```sh
node --run check                    # syntax check source, tests and tools
node --test                         # 16 world and regression tests (node --test tests/ also works)
node tools/screenshot.mjs            # four native 1280x720 JPEG captures from shots.json
MAKEFUN_OUTPUT_DIR=out node main.ts  # dossier dry-run under the scorer's caps
```

The capture tool uses this VM's development-only Playwright Core and Chromium; `PLAYWRIGHT_MODULE`
and `CHROMIUM_PATH` can override their locations.

## Tech

The game is `game/` — plain HTML + ES modules drawn on a 2D canvas, with no runtime library.
Rules and state live in `game/src/world.js` with no browser in it; drawing is all in
`game/src/render.js`; the fixed 1280x720 playfield scales to any window. The deterministic
screenshot scenes live in `game/src/shots.js` and are captured by `tools/screenshot.mjs`.

## License

MIT — see [LICENSE](LICENSE).
