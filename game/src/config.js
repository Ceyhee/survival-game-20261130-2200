// Emberfall Vale — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 28,
  height: 32,
  radius: 15,
  walkSpeed: 210,
  sprintSpeed: 330,
  invulnerable: 1.2,
};

export const VITALS = {
  maxHealth: 100,
  maxHunger: 100,
  maxStamina: 100,
  hungerDrainDay: 1.0,
  hungerDrainNight: 1.5,
  hungerDrainSprint: 0.8,
  starveDrain: 2,
  regenRate: 1,
  regenHungerAbove: 60,
  staminaSprintDrain: 26,
  staminaRegen: 16,
  berryHunger: 25,
  stewHunger: 60,
};

/** One day: 60 s day, 10 s dusk warning, 60 s night, then dawn. */
export const DAY_CYCLE = { day: 60, dusk: 10, night: 60 };
export const CYCLE_LENGTH = DAY_CYCLE.day + DAY_CYCLE.dusk + DAY_CYCLE.night;

export const INVENTORY_CAPS = { wood: 20, stone: 12, berry: 10, torch: 5, stew: 5 };

export const GATHER = { range: 78, woodPerHit: 2, stonePerHit: 2, berryPerHit: 2, nodeHits: 3 };

export const CRAFT = {
  torch: { wood: 2 },
  campfire: { wood: 4, stone: 2 },
  fence: { wood: 3 },
  stew: { berry: 2, wood: 1 },
};

export const FIRE = {
  campfireRadius: 175,
  torchRadius: 95,
  torchScareRange: 280,
  torchScareSeconds: 3,
};

export const FENCE = { radius: 26, hp: 3 };

export const WOLF = {
  biteDamage: 18,
  biteRange: 32,
  biteCooldown: 1.0,
  baseSpeed: 145,
  speedPerDay: 12,
  maxSpeed: 230,
  fleeSpeed: 190,
};

export const BAT = {
  biteDamage: 8,
  biteRange: 28,
  baseSpeed: 250,
  spawnFromDay: 2,
};

export const PALETTE = {
  backdrop: '#0d0f1a',
  skyDay: '#8ec9e8',
  skyDusk: '#e08a4c',
  skyNight: '#0e1526',
  meadowDay: '#5da24a',
  meadowDusk: '#6b7a3d',
  meadowNight: '#1d3320',
  player: '#f2c94c',
  playerDark: '#8a6d1f',
  tree: '#2e6b34',
  treeDark: '#173d1e',
  rock: '#8b93a3',
  bush: '#3f8f4f',
  berry: '#d94f6a',
  wolf: '#c65a2e',
  wolfEye: '#ffd23e',
  bat: '#7a4fd0',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  fence: '#a67c52',
  panel: '#1c2233',
  text: '#f4ead8',
  muted: '#b8b09a',
  health: '#e5534b',
  hunger: '#f2a541',
  stamina: '#4fc3f7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall-vale.best';
