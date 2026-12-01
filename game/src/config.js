// Every tuning number and colour in one place. The camera shows a 1280x720 window onto a
// larger world; the renderer scales that window to the browser, so no rule below depends on
// the screen size.
export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (dawn to dawn), in seconds of play. */
export const DAY_LENGTH = 90;
/** timeOfDay at which night begins and ends (0 = dawn, 1 = next dawn). */
export const NIGHT_START = 0.55;
export const NIGHT_END = 0.93;

export const PLAYER = {
  radius: 16,
  speed: 230,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second; a full belly lasts about two and a half minutes. */
  hungerDrain: 0.65,
  /** Health lost per second while starving. */
  starveDamage: 2.5,
  /** Health regained per second while fed and warm (near a lit campfire). */
  warmRegen: 2,
  attackRange: 78,
  attackArc: 1.9,
  attackDamage: 25,
  attackCooldown: 0.35,
  gatherRange: 84,
  invulnerable: 0.8,
};

export const WOLF = {
  radius: 15,
  speed: 165,
  speedNight: 185,
  health: 50,
  biteDamage: 12,
  biteCooldown: 1.1,
  /** Wolves will not step inside this radius of a lit campfire. */
  fireKeepOut: 150,
  /** Wolves give up and melt back into the dark past this distance from the player. */
  leash: 700,
};

export const RESOURCE = {
  treeChops: 3,
  woodPerChop: 1,
  woodBonus: 2,
  rockHits: 3,
  stonePerHit: 1,
  stoneBonus: 2,
  berriesPerBush: 3,
  bushRegrow: 30,
  fiberPerTuft: 2,
};

export const BUILD = {
  campfireWood: 4,
  campfireStone: 2,
  campfireFuel: 90,
  campfireRefuel: 30,
  campfireLight: 230,
  campfireHealRadius: 200,
  fenceWood: 3,
  fenceHealth: 30,
};

export const FOOD = { berryHunger: 25, meatHunger: 35, meatHealth: 8 };

/** Survive this many nights and the game is won (play may continue). */
export const WIN_NIGHTS = 3;

export const SCORE = { day: 100, gather: 2, build: 25, wolf: 30, night: 50 };

export const PALETTE = {
  backdrop: '#0d1420',
  grassA: '#4a7c3a',
  grassB: '#557f41',
  grassC: '#3f6d33',
  dirt: '#8a6b48',
  dirtDark: '#6e5439',
  water: '#3f7d9e',
  waterDeep: '#2e5f7d',
  pine: '#1f4d2e',
  pineDark: '#173d24',
  oak: '#2f6b34',
  oakDark: '#26592c',
  trunk: '#6b4a2f',
  rock: '#8d9299',
  rockDark: '#6e737a',
  berry: '#c94f6d',
  bush: '#2e5d2a',
  fiber: '#b8c96a',
  flower: '#e8a7c3',
  player: '#e8b34b',
  playerDark: '#b98a2e',
  wolf: '#7a828e',
  wolfDark: '#565e68',
  wolfEye: '#ff5a4e',
  fireCore: '#ffd23e',
  fireMid: '#ff8c2e',
  fireOut: '#e5532e',
  fence: '#8a6b3f',
  panel: 'rgba(16, 22, 32, 0.88)',
  panelEdge: '#3a4a63',
  text: '#f2ead8',
  muted: '#b9c0a8',
  gold: '#f2c94c',
  hp: '#e5534b',
  hpBack: '#3a1d1d',
  food: '#e8912d',
  foodBack: '#3a2a1d',
  night: 'rgba(6, 10, 28, 0.62)',
  dusk: 'rgba(60, 30, 60, 0.28)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best (most nights survived) kept between visits, this browser only. */
export const BEST_KEY = 'ember-vale.best-nights';
