# NEON SWARM

A neon arcade shooter in a plain canvas: steer the ship, chain kills into a x8 combo, and survive
the swarm one wave at a time.

[![make.fun](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/jihoonbaee/best-arcade-game-20261201-2000/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

## How to play

- **Move** — `ArrowLeft` / `A` and `ArrowRight` / `D` (or drag on touch screens).
- **Start / restart** — `Space` or `Enter`, or click / tap.
- **Pause** — `P` or `Escape` (the game also pauses when the tab hides).

Your ship fires automatically. Kill enemies to build a **x8 combo**; the combo fades if you go too
long without a kill. **Close-range kills count double.** Catch the falling pickups:

| Pickup | Effect |
| --- | --- |
| Gem | +150 points |
| Shield | Absorbs one hit |
| Rapid | Doubled fire rate for 6 seconds |

Five enemy kinds show up over time — drones, darts, tanks, weavers and bombers. Every wave is
deterministic from its seed: the same seed always plays the same game.

## Screenshots

![Cover — wave 5 mid-fight, combo x5](screenshots/1-cover.png)

![Game over — final score](screenshots/2-gameover.png)

![Title](screenshots/3-title.png)

![Chaos — wave 9, combo x8](screenshots/4-chaos.png)

## Run it locally

The whole game is static files, no libraries, no network:

```sh
node serve.ts            # game/ on http://localhost:8080
```

Open <http://localhost:8080> in a desktop browser and play. For a reproducible scene instead of the
loop, load `?shot=cover&seed=7` (also `gameover`, `title`, `chaos`).

## Development

```sh
node --check game/src/*.js   # syntax check every module
node --test                  # world-logic tests (determinism, invariants, game over)
node tools/screenshot.mjs    # regenerate the four 880x640 PNGs + .b64 twins
```

## Tech

Node 22+ standard library only. The game is `game/` — plain HTML + ES modules drawn on a 2D canvas.
Rules and state live in `game/src/world.js` with no browser in it; drawing is all in
`game/src/render.js`; the fixed 1280x720 playfield scales to any window.

## License

MIT — see [LICENSE](LICENSE).
