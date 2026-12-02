# EMBER COAST GP — Top-Down Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/xenopatijaya/best-racing-game-20261202-v1/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/xenopatijaya/best-racing-game-20261202-v1/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Entry for [make.fun — "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000) (`best-racing-game-20261202-2000`, $100, top 50 paid).

**EMBER COAST GP** is a complete top-down grand prix that runs offline in a desktop browser from its own files — no build step, no network, no external assets. You race 3 laps against 7 AI rivals on circuits you can read at a glance: the full track shape lives in the corner minimap and on the menu cards, while the camera chases your car through sweepers, esses and a hairpin that punishes late braking.

## The race

- **Two circuits that play differently.** *Ember Coast GP* is a fast coastal loop — sea on the east, a long main straight, the Esses and the Ember Hairpin. *Quarry Switchbacks* is tight and dusty, all switchbacks and a chicane where braking early is the whole game.
- **Three cars that play differently.** KESTREL GT (balanced), VIPER F (open-wheel top speed, nervous grip) and BADGER R (rally launch and drift grip), each with its own silhouette and stat trade-offs.
- **A field that stays close.** Seven named rivals brake for corners, fight for the racing line, swing out to overtake and rubber-band gently so the pack is still with you on the final lap.
- **Corners reward braking early.** Real grip physics: carry too much speed in and the car slides wide onto the runoff, loses grip and time. The handbrake drift, slipstream boost and nitro meter pay for clean, brave driving.
- **A start that feels like a start.** Grid formation, three red lights, and a launch rev meter — hold the rev in the green for a perfect launch, over-rev and you wheelspin.
- **A finish line that means something.** Checkered start/finish, live position tower with gaps, lap and best-lap clocks, final-lap call, and a full results table with times and gaps.

## Controls

| Input | Action |
| --- | --- |
| W / ↑ | Accelerate (hold during the lights for the launch) |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer |
| SPACE | Handbrake — drift |
| SHIFT / N | Nitro boost |
| R | Reset car to the track |
| P / ESC | Pause |
| M | Mute |
| ENTER / click | Start, confirm, race again |
| Mouse | Click cars, circuits and buttons; hold and move to steer |

## Screens and HUD

Title menu with car and circuit cards over the live circuit, countdown grid, race HUD (position `3/8`, lap `2/3`, race clock, last/best lap, speedometer in km/h, nitro bar, position tower, full-track minimap), pause, and a results table. Speed reads in the frame: tyre smoke and skid marks on drifts, dust off-track, sparks on scrapes, speed streaks and a camera that eases out as velocity climbs. Sound is fully synthesised (engine, tyres, lights, jingles) with a mute toggle.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand-in check:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html` plus ES modules in `game/src/` (`config`, `track`, `input`, `audio`, `race`, `render`, `hud`, `shots`, `main`), hand-written canvas 2D, no library.
- `screenshots/` — four real 1280×720 renders of the game (cover battle, menu, countdown grid, results).
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged).
- `serve.ts` — local static server for `game/`.

Original idea, art, sounds and names. MIT licensed — see `LICENSE`.
