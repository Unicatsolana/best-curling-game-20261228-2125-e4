# Call the Button — 8-end curling where every stone is declared first

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/Unicatsolana/best-curling-game-20261228-2125-e4/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/Unicatsolana/best-curling-game-20261228-2125-e4/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

A complete curling match in the browser: eight ends, eight stones a side,
hammer and last-stone advantage, and a scorecard that fills in end by end.
The twist is the declaration. Before every stone, the thrower calls the shot
— BUTTON, GUARD, TAKEOUT or FREEZE — and a marker goes down on the ice where
the promise lives. Keep the call and your team banks Momentum. Spend it to
bend physics: TRUE LINE kills the curl for one stone, HEAVY HAND drives
through contact instead of dying on the hit. The rival skip calls too, so
every end is a duel of declarations, not just of aim.

## The rival skips

Pick one of three skips, each with a different plan and different favourite
calls: Mara Voss the Draw Artist (BUTTON and FREEZE), Dario Flint the Hitter
(TAKEOUT), Ines Halden the Guard Builder (GUARD early, FREEZE late). A skip
plans by throwing candidate draws, guards, takeouts and freezes through the
same physics the live game uses, valuing the board each one leaves, and
playing the best line its style allows.

## Playing

- `1`–`4` or click: declare BUTTON / GUARD / TAKEOUT / FREEZE
- Mouse: aim line (the dotted path is the stone's real predicted slide)
- `W` / `S` or wheel: weight, against GUARD / DRAW / TAKEOUT landmarks
- `A` / `D`: turn direction; the stone curls late, harder as it slows
- `Q` / `E`: arm a Momentum spend (TRUE LINE for 1, HEAVY HAND for 2)
- `SPACE`: release; hold `SPACE` or the mouse while it slides to sweep —
  sweeping carries the stone farther and straightens its line, and leaves a
  brush trail on the ice
- `SPACE` again at the end-score card; `R` for a new match

Draws, guards, freezes and takeouts all come from line, weight and turn.
Stones that stop short of the hog line come off the ice. Only the team
holding shot stone scores; a blank end keeps the hammer where it was.

## Layout

- `game/index.html` — the page; static, no network, no build step
- `game/src/rink-geometry.js` — sheet dimensions and coordinate transforms
- `game/src/stone-physics.js` — slide, curl, sweeping, collisions, prediction
- `game/src/called-shots.js` — the four calls, judging, Momentum bank/spend
- `game/src/end-scoring.js` — end scoring, hammer, throwing order
- `game/src/rival-skips.js` — the three skips and their shot planning
- `game/src/match-state.js` — the 8-end match state machine
- `game/src/render-sheet.js` — ice, house, stones, marker, brush trail
- `game/src/render-panels.js` — score strip, rails, shot desk, overlays
- `game/src/input-controls.js` — keyboard and mouse
- `game/src/demo-scenes.js` — seeded boards reached by throwing real stones
- `tests/run-tests.mjs` — logic tests: `node tests/run-tests.mjs`

Serve `game/` with any static server and open it in a desktop browser.
