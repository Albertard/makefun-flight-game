# Ember Sky — Canyon Courier

[![Best Flight Game](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/Albertard/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/Albertard/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete chase-view flight game that plays offline in a desktop browser from static files. Fly jet **07** down Ember Canyon at sunset: thread the ember rings, dodge the balloons, mind your fuel — then put her down on runway 27 at night.

## The game

Three sorties, one canyon, different goals:

1. **Canyon Rings** — thread 12 ember rings. Green fuel rings top up your tanks.
2. **Storm Run** — 10 rings in 100 seconds, balloons everywhere. Do not dawdle.
3. **Night Courier** — collect 8 cargo crates under the stars, then land on runway 27. Slow, level, gentle.

Flying rewards throttle and turn discipline: speed comes from throttle, climbing costs speed, slow flight stalls, and a ring flown past breaks your combo. Fuel drains with throttle and boost — a fuel ring is worth more than a fast line. Balloons cost hull; three strikes ends the sortie. A soft landing pays 400 points.

## Controls

- **Arrows / WASD** — bank, turn, climb, dive
- **Shift / Ctrl** — throttle up / down
- **Space** — boost (burns fuel)
- **Mouse** — steers toward the cursor; **touch drag** — steers both axes
- **P** — pause, **R** — restart sortie, **M** — mute, **Enter** — confirm

## The cockpit

The HUD shows altitude, speed and heading on a compass strip, plus a lit instrument panel: artificial horizon, altimeter, airspeed dial, fuel and throttle bars, hull pips and the sortie goal. Warnings flash for stall, low fuel and pull-up.

## Sound

Everything is synthesised with WebAudio — an engine hum that follows throttle and speed, ring chimes, cargo blips, warnings and a landing fanfare. No audio files.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/index.html` and its modules under `game/` are all it loads.

## Files

- `game/` — the playable game (`index.html`, `src/config.js`, `src/random.js`, `src/world.js`, `src/render.js`, `src/input.js`, `src/audio.js`, `src/shots.js`, `src/main.js`)
- `screenshots/` — real renders of the game's own code, staged by the autopilot in `src/shots.js` (`?shot=start|play|storm|end`)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged

## License

MIT — see [LICENSE](LICENSE).
