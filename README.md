# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ttksdhz/tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/ttksdhz/tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

Built for make.fun's [“Make the best turn-based tactics game” bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600) ($100 in USDC).

A single-file HTML5 canvas tactics game. No build step, no network calls:
open `game/index.html` in any browser and play — desktop or mobile.

## The game

The Wardens of the Emberline hold the pass against the Cinder Horde.
Five Wardens against five fiends on an 8×8 grid, across **3 maps** —
Emberfield Crossing, Sunken Grove and the Cinder Throne. Win all three
to take the campaign.

| Warden | Role | HP | Move | Range | Damage | Ability |
| --- | --- | --- | --- | --- | --- | --- |
| Aldric, Vanguard | front-line tank | 16 | 3 | 1 | 6 | Shield Slam — 4 dmg + shove 1 tile |
| Lyra, Ranger | long-range archer | 10 | 3 | 3 | 4 | Piercing Shot — 6 dmg, ignores cover |
| Seren, Mystic | area mage | 9 | 2 | 2 | 5 | Ember Burst — 3 dmg to target + neighbours |
| Mira, Cleric | healer | 11 | 3 | 2 | 2 | Mend — heal an ally for 6 |
| Kip, Rogue | fast striker | 10 | 4 | 1 | 4 | Shadowstep — teleport up to 3 tiles |

The Horde answers with a Brute, a Spitter, a Hexer, a Leech and a
Stalker — each with its own stats and ability, driven by a heuristic
AI that focuses kills, takes high ground and hunts your Cleric.

## How to play

- **Tap / click a Warden** to see its blue move range; tap a blue tile to move.
- **Tap a red-ringed enemy** to attack it. Every unit moves once and acts once per round.
- **Hover an enemy** while a Warden is selected: the preview shows damage, hit chance and whether the hit is lethal — before you commit.
- **End Turn** hands the round to the Horde AI, then a new round starts.
- **Terrain matters:** 🌲 Forest gives the defender +2 defence and −15% to be hit. ▲ High ground gives the attacker +1 damage and +5% hit. 🔥 Ember vents burn anyone ending a turn on them (−2). ✚ Shrines heal (+2). ⛰ Rocks block movement.
- **Missed?** The battle log tells you why — usually forest cover or a long-range shot.
- Keys: `Enter` end turn · `Esc` deselect · `M` mute · `H` help.

## Features

- 3 hand-made maps with different terrain and enemy line-ups; the final map's Horde is tougher
- Turn-order bar showing every unit's initiative, HP and acted state
- Damage + hit-chance preview with the reason behind every miss
- Five abilities with cooldowns, crits, healing, shoves and teleports
- Heuristic enemy AI: kill focus, terrain use, healer hunting, deterministic with a seeded RNG
- Star rating per map (speed + survivors), campaign total out of 9
- WebAudio sound effects with a mute toggle, touch-friendly mobile layout
- 43 headless logic tests (`node test-tactics.js`), all passing

## Layout

- `game/index.html` — the whole game (HTML, CSS, JavaScript)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` (run with
  `MAKEFUN_OUTPUT_DIR=out node main.ts`)
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged
- `screenshots/` — 3 real renders of the game in a browser:
  `1-start.png` (fresh map, Ranger selected with move range),
  `2-play.png` (mid-battle with a lethal attack preview and the miss
  reason in the log), `3-end.png` (campaign victory screen)
- `test-tactics.js` — headless logic tests, run with `node test-tactics.js`

## License

MIT — see `LICENSE`.
