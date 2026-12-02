// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// These zones are shared by the renderer and its layout checks. The HUD, wave announcement,
// boss health bar and action each have separate bounds, even while the camera shakes.
export const LAYOUT = {
  hud: { x: 0, y: 0, width: 1280, height: 84 },
  combo: { x: 628, y: 12, width: 232, height: 60 },
  banner: { x: 28, y: 100, width: 396, height: 48 },
  boss: { x: 460, y: 100, width: 792, height: 48 },
  arena: { x: 0, y: 164, width: 1280, height: 514 },
  footer: { x: 0, y: 682, width: 1280, height: 38 },
  nebulaEdge: 144,
};

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 62,
  height: 44,
  speed: 440,
  y: 616,
  invulnerable: 1.8,
  shieldInvulnerable: 0.7,
  fireInterval: 0.15,
  rapidInterval: 0.075,
};

export const LIVES = 3;

export const BULLET = { width: 6, height: 18, speed: 920 };

/** The combo ladder: a kill at xN moves it to x(N+1); a close-range kill counts double. */
export const COMBO = { max: 20, window: 2.6, closeRange: 175, milestones: [5, 10, 20] };

export const PICKUP = {
  gemPoints: 150,
  rapidSeconds: 6,
  magnetSeconds: 7,
  maxShield: 1,
  dropChance: 0.18,
  size: 26,
  speed: 120,
  magnetRadius: 300,
  magnetSpeed: 430,
};

export const WAVE = { banner: 1.7, clearDelay: 0.9, maxCount: 42, bossEvery: 5 };

/** Dasher timeline: slow approach, a visible wind-up, then a fast lunge and recovery. */
export const DASHER = { approach: 1.25, telegraph: 0.6, lungeSpeed: 540, lungeTime: 0.5 };

export const BOSS = {
  hoverY: 190,
  fireInterval: 1.15,
  shotSpeed: 195,
  radialShots: 14,
  radialSpeed: 155,
  summonInterval: 4.2,
};

/** Floating "+score" text that rises off a kill and fades, for the action's score feedback. */
export const FLOAT = { life: 0.85, rise: 62 };

/** Enemy kinds, fixed indices: drone, dart, tank, weaver, bomber, sentinel boss, splitter, dasher, mini. */
export const ENEMIES = [
  { name: 'drone', w: 34, h: 26, hp: 1, points: 10, vy: 100, color: '#ff5252' },
  { name: 'dart', w: 26, h: 30, hp: 1, points: 15, vy: 210, vx: 130, color: '#ff7bd5' },
  { name: 'tank', w: 64, h: 46, hp: 5, points: 40, vy: 55, color: '#4dabf7' },
  { name: 'weaver', w: 38, h: 34, hp: 2, points: 25, vy: 95, amp: 95, color: '#63e06e' },
  { name: 'bomber', w: 40, h: 34, hp: 2, points: 30, vy: 68, color: '#ffd43b' },
  { name: 'sentinel', w: 284, h: 112, hp: 52, points: 1200, vy: 160, color: '#ff617e' },
  { name: 'splitter', w: 46, h: 42, hp: 3, points: 35, vy: 72, color: '#c77dff' },
  { name: 'dasher', w: 30, h: 40, hp: 2, points: 30, vy: 82, color: '#ffa94d' },
  { name: 'mini', w: 18, h: 16, hp: 1, points: 8, vy: 155, color: '#ff7bd5' },
];

/** How enemy fall speeds grow with the wave; the last wave is not a ceiling, just gentler. */
export const SPEED_SCALE = { perWave: 0.03, max: 1.35 };

export const POOL_SIZE = { enemies: 48, bullets: 48, enemyShots: 96, pickups: 16, particles: 384, floats: 24, shockwaves: 24 };

export const PALETTE = {
  backdrop: '#070a12',
  deep: '#0a0f1e',
  grid: '#141d33',
  player: '#5ef2ff',
  playerCore: '#f2fbff',
  bullet: '#ffe066',
  lives: '#5ef2ff',
  gem: '#ffd43b',
  shield: '#74c0fc',
  rapid: '#b197fc',
  magnet: '#7cf5c8',
  text: '#f1f3f5',
  muted: '#8d99ae',
  panel: '#10152a',
  banner: '#ff4d6d',
};

export const FONT = '"DejaVu Sans", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-swarm.best';
