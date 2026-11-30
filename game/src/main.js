// Boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between five
// screens: title, play, paused, game over and the dawn of victory.
//
// ?seed=N fixes the island. ?shot=day|craft|night|dawn (with &seed=N)
// stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_COLD,
  EVENT_CRAFT,
  EVENT_DAY,
  EVENT_EAT,
  EVENT_GATHER,
  EVENT_HIT,
  EVENT_HIT_WOLF,
  EVENT_NIGHT,
  EVENT_OVER,
  EVENT_WOLF_DOWN,
  EVENT_WON,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_CRAFT_FIRE,
  ACTION_CRAFT_SHELTER,
  ACTION_CRAFT_SPEAR,
  ACTION_CRAFT_TORCH,
  ACTION_EAT,
  ACTION_PAUSE,
  ACTION_SWING,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WON,
  createRenderer,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: scene.best, toast: '', toastUntil: 0, score: world.score() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  const ui = { best, toast: '', toastUntil: 0, score: 0 };

  function announce(message) {
    status.textContent = message;
  }

  function toast(message, seconds = 3) {
    ui.toast = message;
    ui.toastUntil = world.state.elapsed + seconds;
  }

  function nightsSurvived() {
    return world.state.won ? 3 : Math.max(0, world.state.day - 1);
  }

  function bankBest() {
    const nights = nightsSurvived();
    if (nights > best) {
      best = nights;
      ui.best = best;
      saveBest(best);
    }
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    toast('Gather wood, stone and berries — night is coming', 4);
    announce('Playing. Survive three nights on Lantern Isle.');
  }

  function endGame(won) {
    bankBest();
    screen = won ? SCREEN_WON : SCREEN_OVER;
    if (won) audio.dawn();
    announce(won ? `You survived. Score ${world.score()}.` : `Game over. Score ${world.score()}. Best ${best} nights.`);
  }

  function craft(kind, label) {
    const result = world.tryCraft(kind);
    if (result === 'ok') {
      audio.craft();
      toast(`${label} built!`, 2.5);
    } else if (result === 'poor') {
      audio.denied();
      toast(`Not enough for a ${label.toLowerCase()} yet`, 2);
    } else if (result === 'have') {
      audio.denied();
      toast(`Already carrying a ${label.toLowerCase()}`, 2);
    } else if (result === 'full') {
      audio.denied();
      toast('No room for another one here', 2);
    }
  }

  function aimAngle() {
    const mouse = input.mouse();
    if (mouse === null) return world.state.player.angle;
    const point = renderer.toWorld(mouse.x, mouse.y);
    return Math.atan2(point.y - world.state.player.y, point.x - world.state.player.x);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions === 0) return;
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WON) {
      if (actions & (ACTION_CONFIRM | ACTION_SWING)) startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & (ACTION_SWING | ACTION_CONFIRM)) {
      audio.chop();
      const events = world.swing(aimAngle());
      if (events & EVENT_GATHER) audio.pickup();
      else if (events & EVENT_HIT_WOLF) audio.pickup();
      else if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    }
    if (actions & ACTION_EAT) {
      if (world.eatBerry()) {
        audio.eat();
        toast('Ate a berry (+30 hunger)', 2);
      } else {
        audio.denied();
        toast(world.state.inv.berry > 0 ? 'Already full' : 'No berries — pick a bush', 2);
      }
    }
    if (actions & ACTION_CRAFT_FIRE) craft('campfire', 'Campfire');
    if (actions & ACTION_CRAFT_TORCH) craft('torch', 'Torch');
    if (actions & ACTION_CRAFT_SPEAR) craft('spear', 'Spear');
    if (actions & ACTION_CRAFT_SHELTER) craft('shelter', 'Shelter');
  }

  function react(events) {
    if (events & EVENT_NIGHT) {
      toast('Night falls — wolves are coming!', 4);
      audio.growl();
      announce('Night. Wolves are coming.');
    }
    if (events & EVENT_DAY) {
      if (!world.state.won) {
        toast(`Day ${world.state.day} — the isle wakes`, 3);
        audio.dawn();
      }
    }
    if (events & EVENT_HIT) {
      audio.hurt();
      toast('A wolf bit you!', 2);
    }
    if (events & EVENT_WOLF_DOWN) {
      audio.wolfDown();
      toast('Wolf driven off!', 2);
    }
    if (events & EVENT_COLD) {
      // The flashing FREEZING line on the HUD carries this one.
    }
    if (events & EVENT_WON) endGame(true);
    else if (events & EVENT_OVER || world.state.over) endGame(false);
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const move = input.move();
    const mouse = input.mouse();
    let ax;
    let ay;
    if (mouse !== null) {
      const point = renderer.toWorld(mouse.x, mouse.y);
      ax = point.x;
      ay = point.y;
    } else {
      ax = world.state.player.x + Math.cos(world.state.player.angle) * 10;
      ay = world.state.player.y + Math.sin(world.state.player.angle) * 10;
    }
    world.state.moving = move.x !== 0 || move.y !== 0;
    const events = world.step(STEP, move.x, move.y, ax, ay);
    ui.score = world.score();
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      while (accumulator >= STEP) {
        world.step(STEP, 0, 0, world.state.player.x, world.state.player.y - 10);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Isle. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
