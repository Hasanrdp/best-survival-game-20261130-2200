# Lantern Isle — survive three nights

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Hasanrdp/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Hasanrdp/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

A complete survival game that runs offline in a desktop browser from
static files. You are **Nara**, a castaway washed up on a small island
with nothing but a straw hat and a sharp stick. Three nights stand
between you and the dawn of the fourth day — gather by daylight, build
before dark, and keep the wolves, the hunger and the cold off you.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts`
and open http://localhost:8080). No network, no build step, no account.

- **Move:** WASD or arrow keys; the mouse aims your swing
- **Swing / gather / fight:** click or Space — chop trees, mine rock,
  pick berries, cut fibre, and drive wolves off
- **Eat a berry:** Q (restores 30 hunger)
- **Craft:** `1` campfire (5 wood, 3 stone), `2` torch (2 wood, 1 fibre),
  `3` spear (3 wood, 2 stone), `4` shelter (8 wood, 4 fibre)
- **Pause:** P or Esc

## The loop

**Day** is for gathering: trees give wood, rocks give stone, bushes
give berries, grass gives fibre. Everything you cut grows back, so
the island never runs dry — but daylight is short. **Dusk** is the
warning: build a campfire and light a torch before the dark comes.
**Night** brings wolves with red eyes and a cold that drains your
health away from firelight. A campfire's glow holds the wolves at the
edge of its light; a torch keeps the cold off you while you move; a
spear turns a swing from a shove into a wound. A shelter is the one
place where hunger stops draining and health comes back twice as
fast. **Dawn** of the fourth day is the win: three nights survived.

## What is in the game

- A living island: beach, grass, dirt clearing, drifting clouds, rain
  showers, animated waves, and a day–night cycle with dusk and dawn
- Health and hunger bars, a day clock, a score, and an inventory bar
  with wood, stone, berries, fibre, torch and spear
- Four craftables that answer a danger each: fire against wolves and
  cold, torch against the dark, spear against teeth, shelter for rest
- Wolves that hunt at night, circle a lit campfire, and flee at dawn
- Synthesised sound effects (WebAudio, no audio files) and a title,
  pause, game-over and victory screen
- Screenshots staged by the game's own code (`?shot=day|craft|night|dawn`)

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the kit's library
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `game/index.html` — the page; `game/src/` holds one file per job:
  `config.js` (tuning), `random.js` (seeded RNG), `world.js` (rules),
  `input.js` (keyboard and mouse), `render.js` (canvas drawing and
  lighting), `audio.js` (synthesised sounds), `shots.js` (screenshot
  scenes), `main.js` (boot and the game loop)
- `screenshots/` — four real renders of the game's own code
- `serve.ts` — a tiny static server for local play; `shoot.mjs` takes
  the screenshots through headless Chrome
