# Dusk Canyon GP — Sunset Desert Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/SARIP-afk/dusk-canyon-gp/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/SARIP-afk/dusk-canyon-gp/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down circuit racer built for the Make.fun "Make the best racing game"
bounty. Eight cars, three laps around a desert canyon circuit at sunset.
You start last on the grid and fight your way to the front.

## How to play

- **Arrow keys / WASD** — steer, throttle, brake/reverse
- **Space** — handbrake / drift (dust + smoke, faster cornering, less grip)
- **P** — pause, **R** — restart, **Enter** / click — start
- On-screen buttons (bottom corners) work with mouse or touch too.

## Features

- Closed-loop canyon circuit with a hairpin, an S-curve and a sweeping bowl;
  red/white curbs, checkered start/finish line, grandstand, rocks and cacti
- 7 AI rivals on a racing line with different skill levels and lanes
- Live position (1st–8th), lap counter, speed in km/h, race clock,
  last/best lap times, minimap with live car dots
- 3-2-1-GO countdown, checkpoint anti-cheat (a lap only counts after every
  sector), off-track sand slowdown, wall and car-to-car collisions
- Drift smoke and dust particles, camera shake on impacts
- Engine hum, skid noise and a synthwave bass loop — all generated with
  WebAudio in code, no audio files
- Results screen with the full finishing table, total times and best laps

## Screenshots

`shots.json` lists the staged shots; each one is a real render of the
game's own code (`?shot=...&seed=1`), driven by the same autopilot that
drives the AI cars.

## Run it

```
node serve.ts   # http://localhost:8080
```

No build step, no network requests: `game/index.html` plus its ES modules.
