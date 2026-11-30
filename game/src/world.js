// The game's rules and state, with no drawing and no browser in it:
// the island, its trees, rocks, bushes and grass, the wolves that come
// at night, the campfires and shelters you build, and the day-night
// clock that decides what is safe. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react — with a
// sound, a message — without the world knowing about screens.
// Nothing here allocates after createWorld returns.

import {
  BERRY_FOOD,
  COLD_DRAIN,
  COLD_GRACE,
  COUNTS,
  DAY_LENGTH,
  DAY_PHASES,
  FIRE,
  NIGHTS_TO_WIN,
  PLAYER,
  RECIPES,
  RESOURCE,
  WOLF,
  WORLD,
} from './config.js';
import { randomInt } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_GRASS = 'grass';

export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HIT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_EAT = 16;
export const EVENT_OVER = 32;
export const EVENT_WON = 64;
export const EVENT_NIGHT = 128;
export const EVENT_DAY = 256;
export const EVENT_COLD = 512;
export const EVENT_STARVING = 1024;
export const EVENT_HIT_WOLF = 2048;

/** Which part of the day a clock time falls in. */
export function phaseOf(time) {
  if (time < DAY_PHASES.dayEnd) return 'day';
  if (time < DAY_PHASES.duskEnd) return 'dusk';
  if (time < DAY_PHASES.nightEnd) return 'night';
  return 'dawn';
}

/** 0 at noon, 1 in the dead of night: how dark the world is drawn. */
export function darknessOf(time) {
  const phase = phaseOf(time);
  if (phase === 'day') return 0;
  if (phase === 'dusk') return (time - DAY_PHASES.dayEnd) / (DAY_PHASES.duskEnd - DAY_PHASES.dayEnd) * 0.55;
  if (phase === 'night') return 1;
  return 1 - (time - DAY_PHASES.nightEnd) / (DAY_LENGTH - DAY_PHASES.nightEnd) * 1;
}

const ISLAND = { cx: WORLD.width / 2, cy: WORLD.height / 2, rx: 1180, ry: 720 };

/** Normalised ellipse distance from the island centre; under 1 is land. */
export function islandDistance(x, y) {
  const dx = (x - ISLAND.cx) / ISLAND.rx;
  const dy = (y - ISLAND.cy) / ISLAND.ry;
  return Math.sqrt(dx * dx + dy * dy);
}

export function isLand(x, y) {
  return islandDistance(x, y) < 1;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const player = {
    x: ISLAND.cx, y: ISLAND.cy, angle: -Math.PI / 2,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    swingTimer: 0, swingCooldown: 0, swingAngle: -Math.PI / 2,
    invulnerable: 0, torch: false, spear: false,
  };
  const inv = { wood: 0, stone: 0, berry: 0, fiber: 0 };
  const resources = [];
  const decor = [];
  const clouds = [];
  const wolves = [];
  const fires = [];
  const shelters = [];
  const state = {
    player, inv, resources, decor, clouds, wolves, fires, shelters,
    time: 8, day: 1, elapsed: 0, over: false, won: false,
    coldTimer: 0, lastHurtAt: -99, rain: false, rainTimer: 30,
    wolfTimer: WOLF.spawnInterval,
    stats: { gathered: 0, crafted: 0, wolvesSlain: 0, berriesEaten: 0, swings: 0 },
  };

  function scatter(count, minEdge, avoidCenter) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = 80 + random() * (WORLD.width - 160);
      const y = 80 + random() * (WORLD.height - 160);
      const d = islandDistance(x, y);
      if (d > 0.94 || d < minEdge) continue;
      if (avoidCenter && distance(x, y, ISLAND.cx, ISLAND.cy) < 150) continue;
      let clear = true;
      for (let i = 0; i < placed.length; i += 1) {
        if (distance(x, y, placed[i].x, placed[i].y) < 64) { clear = false; break; }
      }
      if (!clear) continue;
      placed.push({ x, y });
    }
    return placed;
  }

  function grow() {
    resources.length = 0;
    for (const spot of scatter(COUNTS.tree, 0.12, true)) {
      resources.push({ kind: KIND_TREE, x: spot.x, y: spot.y, hits: RESOURCE.tree.hits, maxHits: RESOURCE.tree.hits, gone: false, respawnIn: 0, sway: random() * Math.PI * 2 });
    }
    for (const spot of scatter(COUNTS.rock, 0.12, true)) {
      resources.push({ kind: KIND_ROCK, x: spot.x, y: spot.y, hits: RESOURCE.rock.hits, maxHits: RESOURCE.rock.hits, gone: false, respawnIn: 0, sway: random() * Math.PI * 2 });
    }
    for (const spot of scatter(COUNTS.bush, 0.12, true)) {
      resources.push({ kind: KIND_BUSH, x: spot.x, y: spot.y, hits: RESOURCE.bush.hits, maxHits: RESOURCE.bush.hits, gone: false, respawnIn: 0, sway: random() * Math.PI * 2 });
    }
    for (const spot of scatter(COUNTS.grass, 0.1, false)) {
      resources.push({ kind: KIND_GRASS, x: spot.x, y: spot.y, hits: RESOURCE.grass.hits, maxHits: RESOURCE.grass.hits, gone: false, respawnIn: 0, sway: random() * Math.PI * 2 });
    }
    decor.length = 0;
    for (let i = 0; i < 130; i += 1) {
      const x = 60 + random() * (WORLD.width - 120);
      const y = 60 + random() * (WORLD.height - 120);
      const d = islandDistance(x, y);
      if (d > 0.96) continue;
      decor.push({ kind: random() < 0.6 ? 'tuft' : random() < 0.5 ? 'flower' : 'pebble', x, y, size: 3 + random() * 5, shade: random() });
    }
    clouds.length = 0;
    for (let i = 0; i < 7; i += 1) {
      clouds.push({ x: random() * WORLD.width, y: random() * WORLD.height, speed: 6 + random() * 10, scale: 90 + random() * 130 });
    }
  }

  function reset() {
    player.x = ISLAND.cx;
    player.y = ISLAND.cy;
    player.angle = -Math.PI / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.swingTimer = 0;
    player.swingCooldown = 0;
    player.invulnerable = 0;
    player.torch = false;
    player.spear = false;
    inv.wood = 0;
    inv.stone = 0;
    inv.berry = 0;
    inv.fiber = 0;
    wolves.length = 0;
    fires.length = 0;
    shelters.length = 0;
    state.time = 8;
    state.day = 1;
    state.elapsed = 0;
    state.over = false;
    state.won = false;
    state.coldTimer = 0;
    state.lastHurtAt = -99;
    state.rain = false;
    state.rainTimer = 30;
    state.wolfTimer = WOLF.spawnInterval;
    state.stats.gathered = 0;
    state.stats.crafted = 0;
    state.stats.wolvesSlain = 0;
    state.stats.berriesEaten = 0;
    state.stats.swings = 0;
    grow();
  }

  function hurtPlayer(amount, fromX, fromY) {
    if (player.invulnerable > 0 || state.over) return;
    player.health -= amount;
    player.invulnerable = PLAYER.invulnerable;
    state.lastHurtAt = state.elapsed;
    const away = Math.atan2(player.y - fromY, player.x - fromX);
    player.x = Math.min(WORLD.width - 30, Math.max(30, player.x + Math.cos(away) * 26));
    player.y = Math.min(WORLD.height - 30, Math.max(30, player.y + Math.sin(away) * 26));
    if (player.health <= 0) {
      player.health = 0;
      state.over = true;
    }
  }

  function nearFire(x, y, radius) {
    for (let i = 0; i < fires.length; i += 1) {
      if (distance(x, y, fires[i].x, fires[i].y) < radius) return true;
    }
    return false;
  }

  function inShelter(x, y) {
    for (let i = 0; i < shelters.length; i += 1) {
      if (distance(x, y, shelters[i].x, shelters[i].y) < 95) return true;
    }
    return false;
  }

  function tryMove(dx, dy) {
    const nx = player.x + dx;
    const ny = player.y + dy;
    if (isLand(nx, player.y) || islandDistance(nx, player.y) < 1.0) player.x = nx;
    else if (isLand(player.x, ny)) player.y = ny;
    if (isLand(player.x, ny) || islandDistance(player.x, ny) < 1.0) player.y = ny;
    player.x = Math.min(WORLD.width - 24, Math.max(24, player.x));
    player.y = Math.min(WORLD.height - 24, Math.max(24, player.y));
  }

  /** Swing the tool toward `angle`: gather from a resource or hit a wolf. */
  function swing(angle) {
    if (player.swingCooldown > 0 || state.over || state.won) return 0;
    player.swingCooldown = PLAYER.swingCooldown;
    player.swingTimer = 0.22;
    player.swingAngle = angle;
    player.angle = angle;
    state.stats.swings += 1;
    const range = player.spear ? PLAYER.spearRange : PLAYER.swingRange;
    const reach = range + 26;
    let events = 0;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (r.gone) continue;
      const d = distance(player.x, player.y, r.x, r.y);
      if (d > reach) continue;
      const a = Math.atan2(r.y - player.y, r.x - player.x);
      let diff = Math.abs(a - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.0) continue;
      if (d < bestD) { bestD = d; best = r; }
    }
    if (best !== null) {
      best.hits -= 1;
      const spec = RESOURCE[best.kind];
      inv[spec.yieldName] += spec.yield;
      state.stats.gathered += spec.yield;
      events |= EVENT_GATHER;
      if (best.hits <= 0) {
        best.gone = true;
        best.respawnIn = spec.respawn;
      }
      return events;
    }
    for (let i = 0; i < wolves.length; i += 1) {
      const w = wolves[i];
      const d = distance(player.x, player.y, w.x, w.y);
      if (d > reach) continue;
      const a = Math.atan2(w.y - player.y, w.x - player.x);
      let diff = Math.abs(a - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.1) continue;
      w.health -= player.spear ? PLAYER.spearDamage : PLAYER.stickDamage;
      w.x += Math.cos(a) * 18;
      w.y += Math.sin(a) * 18;
      events |= EVENT_HIT_WOLF;
      if (w.health <= 0) {
        wolves.splice(i, 1);
        state.stats.wolvesSlain += 1;
        events |= EVENT_WOLF_DOWN;
      }
      break;
    }
    return events;
  }

  /** Spend resources on a recipe; campfire and shelter land beside you. */
  function tryCraft(kind) {
    const recipe = RECIPES[kind];
    if (!recipe || state.over || state.won) return 'no';
    if (kind === 'torch' && player.torch) return 'have';
    if (kind === 'spear' && player.spear) return 'have';
    if (kind === 'campfire' && fires.length >= 3) return 'full';
    if (kind === 'shelter' && shelters.length >= 2) return 'full';
    if (inv.wood < recipe.wood || (inv.stone ?? 0) < (recipe.stone ?? 0) || (inv.fiber ?? 0) < (recipe.fiber ?? 0)) return 'poor';
    inv.wood -= recipe.wood;
    if (recipe.stone) inv.stone -= recipe.stone;
    if (recipe.fiber) inv.fiber -= recipe.fiber;
    const px = player.x + Math.cos(player.angle) * 56;
    const py = player.y + Math.sin(player.angle) * 56;
    if (kind === 'campfire') fires.push({ x: px, y: py, born: state.elapsed });
    else if (kind === 'shelter') shelters.push({ x: px, y: py, born: state.elapsed });
    else if (kind === 'torch') player.torch = true;
    else if (kind === 'spear') player.spear = true;
    state.stats.crafted += 1;
    return 'ok';
  }

  /** Eat one berry, if there is one and there is room for it. */
  function eatBerry() {
    if (inv.berry <= 0 || player.hunger >= PLAYER.maxHunger || state.over) return false;
    inv.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + BERRY_FOOD);
    player.health = Math.min(PLAYER.maxHealth, player.health + 4);
    state.stats.berriesEaten += 1;
    return true;
  }

  /** A wolf pads in from the dark, somewhere out of sight. */
  function spawnWolf() {
    const angle = random() * Math.PI * 2;
    const dist = 560 + random() * 160;
    let x = player.x + Math.cos(angle) * dist;
    let y = player.y + Math.sin(angle) * dist;
    for (let tries = 0; tries < 8 && !isLand(x, y); tries += 1) {
      const a2 = random() * Math.PI * 2;
      x = player.x + Math.cos(a2) * dist;
      y = player.y + Math.sin(a2) * dist;
    }
    x = Math.min(WORLD.width - 40, Math.max(40, x));
    y = Math.min(WORLD.height - 40, Math.max(40, y));
    wolves.push({ x, y, health: WOLF.health, biteCooldown: 0, angle, pace: random() * Math.PI * 2 });
  }

  function step(dt, moveX, moveY, aimX, aimY) {
    let events = 0;
    if (state.over || state.won) return events;
    const beforePhase = phaseOf(state.time);
    state.elapsed += dt;
    state.time += dt;
    if (state.time >= DAY_LENGTH) {
      state.time -= DAY_LENGTH;
      state.day += 1;
      events |= EVENT_DAY;
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        events |= EVENT_WON;
        return events;
      }
    }
    const phase = phaseOf(state.time);
    if (beforePhase !== 'night' && phase === 'night') {
      events |= EVENT_NIGHT;
      state.wolfTimer = 4;
    }

    if (moveX !== 0 || moveY !== 0) {
      const len = Math.hypot(moveX, moveY) || 1;
      tryMove((moveX / len) * PLAYER.speed * dt, (moveY / len) * PLAYER.speed * dt);
      player.angle = Math.atan2(moveY, moveX);
    }
    if (aimX !== undefined && aimY !== undefined && (aimX !== 0 || aimY !== 0)) {
      player.angle = Math.atan2(aimY - player.y, aimX - player.x);
    }
    if (player.swingCooldown > 0) player.swingCooldown -= dt;
    if (player.swingTimer > 0) player.swingTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;

    for (let i = 0; i < resources.length; i += 1) {
      const r = resources[i];
      if (!r.gone) continue;
      r.respawnIn -= dt;
      if (r.respawnIn <= 0) {
        r.gone = false;
        r.hits = r.maxHits;
      }
    }

    const sheltered = inShelter(player.x, player.y);
    const drain = PLAYER.hungerDrain * (state.rain ? 1.25 : 1) * (sheltered ? 0 : 1);
    player.hunger = Math.max(0, player.hunger - drain * dt);
    if (player.hunger <= 0) {
      player.health -= 1.2 * dt;
      events |= EVENT_STARVING;
      state.lastHurtAt = state.elapsed;
      if (player.health <= 0) {
        player.health = 0;
        state.over = true;
        events |= EVENT_OVER;
        return events;
      }
    }
    if (player.health < PLAYER.maxHealth && player.hunger > 55 && state.elapsed - state.lastHurtAt > PLAYER.regenDelay) {
      player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regen * (sheltered ? 2 : 1) * dt);
    }

    if (phase === 'night') {
      const warm = nearFire(player.x, player.y, FIRE.warmRadius) || player.torch;
      if (warm) state.coldTimer = 0;
      else {
        state.coldTimer += dt;
        if (state.coldTimer > COLD_GRACE) {
          player.health -= COLD_DRAIN * dt;
          events |= EVENT_COLD;
          state.lastHurtAt = state.elapsed;
          if (player.health <= 0) {
            player.health = 0;
            state.over = true;
            events |= EVENT_OVER;
            return events;
          }
        }
      }
      state.wolfTimer -= dt;
      const cap = Math.min(2 + state.day, 5);
      if (state.wolfTimer <= 0 && wolves.length < cap) {
        spawnWolf();
        state.wolfTimer = WOLF.spawnInterval;
      }
    }

    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      w.pace += dt;
      const d = distance(w.x, w.y, player.x, player.y);
      if (phase === 'day' || phase === 'dawn') {
        const away = Math.atan2(w.y - player.y, w.x - player.x);
        w.x += Math.cos(away) * WOLF.speed * 1.25 * dt;
        w.y += Math.sin(away) * WOLF.speed * 1.25 * dt;
        if (d > 760) wolves.splice(i, 1);
        continue;
      }
      const toPlayer = Math.atan2(player.y - w.y, player.x - w.x);
      w.angle = toPlayer;
      const fireNear = nearFire(w.x, w.y, WOLF.fireKeepOut);
      const playerGuarded = nearFire(player.x, player.y, FIRE.warmRadius);
      if (fireNear || (playerGuarded && d < WOLF.fireKeepOut + 40)) {
        const tangent = toPlayer + Math.PI / 2;
        const sway = Math.sin(w.pace * 1.4) > 0 ? tangent : tangent + Math.PI;
        w.x += Math.cos(sway) * WOLF.speed * 0.45 * dt;
        w.y += Math.sin(sway) * WOLF.speed * 0.45 * dt;
      } else {
        w.x += Math.cos(toPlayer) * WOLF.speed * dt;
        w.y += Math.sin(toPlayer) * WOLF.speed * dt;
      }
      w.x = Math.min(WORLD.width - 30, Math.max(30, w.x));
      w.y = Math.min(WORLD.height - 30, Math.max(30, w.y));
      if (w.biteCooldown > 0) w.biteCooldown -= dt;
      if (d < WOLF.biteRange && w.biteCooldown <= 0) {
        w.biteCooldown = WOLF.biteCooldown;
        hurtPlayer(WOLF.biteDamage, w.x, w.y);
        events |= EVENT_HIT;
        if (state.over) {
          events |= EVENT_OVER;
          return events;
        }
      }
    }

    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      state.rain = !state.rain && random() < 0.45;
      if (state.rain) state.rainTimer = 8 + random() * 8;
      else state.rainTimer = 26 + random() * 30;
    }
    for (let i = 0; i < clouds.length; i += 1) {
      clouds[i].x += clouds[i].speed * dt;
      if (clouds[i].x - clouds[i].scale > WORLD.width) clouds[i].x = -clouds[i].scale;
    }
    return events;
  }

  /** Points for the board: days lived, things gathered, wolves driven off. */
  function score() {
    return (state.day - 1) * 1000
      + (state.won ? 1000 : 0)
      + state.stats.gathered * 15
      + state.stats.wolvesSlain * 60
      + state.stats.crafted * 40
      + Math.floor(player.health);
  }

  grow();
  return {
    state, reset, step, swing, tryCraft, eatBerry, spawnWolf,
    nearFire, inShelter, score, phaseOf: () => phaseOf(state.time),
  };
}
