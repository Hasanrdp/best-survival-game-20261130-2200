// Lantern Isle — every tuning number and colour in one place.
// The island is a fixed 2560x1600 world; the camera shows a 1280x720
// window of it, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One full day: 62 s of day, 10 s of dusk, 36 s of night, 12 s of dawn. */
export const DAY_LENGTH = 120;
export const DAY_PHASES = { dayEnd: 62, duskEnd: 72, nightEnd: 108 };
/** Nights to live through before the dawn of the last day brings victory. */
export const NIGHTS_TO_WIN = 3;

export const PLAYER = {
  radius: 20,
  speed: 235,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drained per second; a full belly lasts about four minutes. */
  hungerDrain: 0.42,
  /** Health regained per second while well fed and out of trouble. */
  regen: 1.6,
  /** Seconds after the last hurt before health starts coming back. */
  regenDelay: 5,
  invulnerable: 0.9,
  swingCooldown: 0.34,
  swingRange: 66,
  spearRange: 92,
  /** A plain stick swing hurts a wolf this much; a spear doubles it. */
  stickDamage: 1,
  spearDamage: 2,
};

export const WOLF = {
  radius: 18,
  speed: 148,
  health: 4,
  biteDamage: 12,
  biteCooldown: 1.25,
  biteRange: 40,
  /** A wolf will not cross closer than this to a lit campfire. */
  fireKeepOut: 250,
  /** How often, at night, a new wolf pads in from the dark. */
  spawnInterval: 11,
};

export const RESOURCE = {
  tree: { hits: 3, yield: 1, yieldName: 'wood', respawn: 45 },
  rock: { hits: 4, yield: 1, yieldName: 'stone', respawn: 90 },
  bush: { hits: 2, yield: 2, yieldName: 'berry', respawn: 40 },
  grass: { hits: 1, yield: 1, yieldName: 'fiber', respawn: 25 },
};

export const COUNTS = { tree: 48, rock: 24, bush: 20, grass: 64 };

export const RECIPES = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
  torch: { wood: 2, fiber: 1, label: 'Torch', key: '2' },
  spear: { wood: 3, stone: 2, label: 'Spear', key: '3' },
  shelter: { wood: 8, fiber: 4, label: 'Shelter', key: '4' },
};

export const FIRE = { lightRadius: 300, warmRadius: 250 };
export const TORCH_LIGHT = 190;
export const PLAYER_LIGHT = 130;
/** Health lost per second to the cold at night, away from fire and torch. */
export const COLD_DRAIN = 2.2;
/** Seconds of night cold endured before the drain begins. */
export const COLD_GRACE = 5;
/** Hunger restored by one berry. */
export const BERRY_FOOD = 30;

export const PALETTE = {
  waterDeep: '#17394f',
  water: '#1f4d68',
  waterShallow: '#2a6a86',
  sand: '#d9c08a',
  sandWet: '#bfa468',
  grass: '#4d7a3a',
  grassLight: '#5d8f45',
  grassDark: '#3c6330',
  dirt: '#7a5a38',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#4c8f3d',
  rock: '#8d9299',
  rockDark: '#6b7076',
  berry: '#d93a4e',
  berryLeaf: '#2f6b2a',
  fiber: '#a8c66a',
  playerSkin: '#e8b98a',
  playerShirt: '#c96f3f',
  playerPants: '#4a5a7a',
  playerHair: '#3a2a1a',
  wolf: '#7a7568',
  wolfDark: '#57534a',
  wolfEye: '#ff4d3d',
  fireCore: '#ffd23e',
  fireMid: '#ff7b2e',
  fireOuter: '#e83e1e',
  hudPanel: 'rgba(12, 18, 26, 0.72)',
  hudText: '#f2ead8',
  hudMuted: '#b8ab8d',
  barHealth: '#e5484d',
  barHunger: '#f2a33c',
  barBack: 'rgba(0, 0, 0, 0.55)',
  nightTint: 'rgba(8, 12, 34, 0.82)',
  duskTint: 'rgba(64, 32, 48, 0.28)',
  dawnTint: 'rgba(255, 170, 90, 0.16)',
  gold: '#f2c94c',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-isle.best';
