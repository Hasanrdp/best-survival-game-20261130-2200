// The screenshot scenes behind ?shot=day|craft|night|dawn. Each one
// plays the real rules forward from a fresh world — an autopilot walks,
// chops and crafts, or the scene is staged through the world's own
// craft and spawn calls — so the frame is what a real game looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_WON } from './world.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './render.js';

const DAY_SECONDS = 24;

function nearestResource(state, kinds) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const r of state.resources) {
    if (r.gone || (kinds && !kinds.includes(r.kind))) continue;
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { bestD = d; best = r; }
  }
  return best === null ? null : { resource: best, distance: bestD };
}

/** Walk toward the nearest tree, bush or tuft and work it when close. */
function gatherPilot(world) {
  const state = world.state;
  const p = state.player;
  const found = nearestResource(state, ['tree', 'bush', 'grass', 'rock']);
  if (found === null) return { mx: 0, my: 0, ax: p.x, ay: p.y - 10 };
  const r = found.resource;
  const dx = r.x - p.x;
  const dy = r.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  if (found.distance < 62) {
    world.swing(Math.atan2(dy, dx));
    return { mx: 0, my: 0, ax: r.x, ay: r.y };
  }
  return { mx: dx / d, my: dy / d, ax: r.x, ay: r.y };
}

function stepPilot(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const move = pilot(world);
    const events = world.step(STEP, move.mx, move.my, move.ax, move.ay);
    if (events & (EVENT_OVER | EVENT_WON)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Any other name stages the title screen's day backdrop.
 */
export function stageShot(name, world) {
  const state = world.state;
  const p = state.player;
  world.reset();
  if (name === 'day') {
    stepPilot(world, DAY_SECONDS, gatherPilot);
    const found = nearestResource(state, ['tree', 'bush']);
    if (found !== null) {
      world.swing(Math.atan2(found.resource.y - p.y, found.resource.x - p.x));
      world.step(STEP, 0, 0, found.resource.x, found.resource.y);
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'craft') {
    state.inv.wood = 22;
    state.inv.stone = 9;
    state.inv.fiber = 8;
    state.inv.berry = 4;
    p.angle = -Math.PI / 2;
    world.tryCraft('campfire');
    p.angle = Math.PI / 2 + 0.7;
    world.tryCraft('shelter');
    p.angle = -Math.PI / 2;
    world.tryCraft('torch');
    world.tryCraft('spear');
    state.time = 57;
    stepPilot(world, 2, () => ({ mx: 0, my: 0, ax: p.x, ay: p.y - 10 }));
    const found = nearestResource(state, ['tree']);
    if (found !== null) world.swing(Math.atan2(found.resource.y - p.y, found.resource.x - p.x));
    world.step(STEP, 0, 0, p.x, p.y - 10);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    state.inv.wood = 12;
    state.inv.stone = 8;
    state.inv.fiber = 6;
    state.inv.berry = 3;
    p.angle = Math.PI / 2;
    world.tryCraft('campfire');
    world.tryCraft('torch');
    world.tryCraft('spear');
    state.time = 80;
    state.wolfTimer = 999;
    const fire = state.fires[0];
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI / 2 + (i - 1) * 0.9;
      state.wolves.push({ x: p.x + Math.cos(a) * 260, y: p.y + Math.sin(a) * 260, health: 4, biteCooldown: 0, angle: a, pace: i * 2 });
    }
    stepPilot(world, 2.2, (w) => {
      const s = w.state;
      const pl = s.player;
      let wolf = null;
      let wolfD = Infinity;
      for (const wo of s.wolves) {
        const d = Math.hypot(wo.x - pl.x, wo.y - pl.y);
        if (d < wolfD) { wolfD = d; wolf = wo; }
      }
      if (wolf !== null && wolfD < 130) {
        w.swing(Math.atan2(wolf.y - pl.y, wolf.x - pl.x));
        return { mx: 0, my: 0, ax: wolf.x, ay: wolf.y };
      }
      const dx = (fire ? fire.x : pl.x) - pl.x;
      const dy = (fire ? fire.y : pl.y) - pl.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > 90) return { mx: dx / d, my: dy / d, ax: fire.x, ay: fire.y };
      return { mx: 0, my: 0, ax: wolf ? wolf.x : pl.x, ay: wolf ? wolf.y : pl.y - 10 };
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'dawn') {
    state.inv.wood = 12;
    state.inv.stone = 6;
    state.inv.fiber = 4;
    state.inv.berry = 2;
    p.angle = -Math.PI / 2;
    world.tryCraft('campfire');
    world.tryCraft('torch');
    world.tryCraft('spear');
    state.stats.gathered = 46;
    state.stats.crafted = 3;
    state.stats.wolvesSlain = 4;
    state.stats.berriesEaten = 6;
    state.day = 3;
    state.time = 117;
    stepPilot(world, 4, () => ({ mx: 0, my: 0, ax: p.x, ay: p.y - 10 }));
    return { screen: state.won ? SCREEN_WON : SCREEN_PLAY, best: 3 };
  }
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, 0, 0, p.x, p.y - 10);
  return { screen: SCREEN_TITLE, best: 0 };
}
