// Deterministic screenshot fixtures use the actual spawners, collisions and fixed-step effects.
// Cover/chaos compose a peak fight; game over is reached by playing a real losing run.
import { COMBO, DASHER, ENEMIES, FIELD, PICKUP, PLAYER, STEP } from './config.js';
import {
  ENEMY_BOSS, ENEMY_DASHER, ENEMY_MINI, ENEMY_SPLITTER, ENEMY_WEAVER, EVENT_OVER,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;
const HORIZON = 0.85;
const SWEEP_HALF = 1.2;
const MAX_SECONDS = 300;

function enemyAt(enemy, t) {
  if (enemy.kind === ENEMY_BOSS) return { x: enemy.x, y: Math.min(190, enemy.y + enemy.vy * t) };
  if (enemy.kind === ENEMY_WEAVER) {
    const spec = ENEMIES[enemy.kind];
    return { x: enemy.baseX + Math.sin(enemy.phase + t * 3.2) * spec.amp, y: enemy.y + enemy.vy * t };
  }
  let x = enemy.x + enemy.vx * t;
  if (x < 0) x = -x;
  else if (x + enemy.w > FIELD.width) x = 2 * (FIELD.width - enemy.w) - x;
  return { x, y: enemy.y + enemy.vy * t };
}

/** How many seconds until the ship centred on `center` would touch any enemy; Infinity when never. */
function safeTime(state, center, horizon) {
  const p = state.player;
  const half = p.width / 2;
  for (let t = 0; t <= horizon + 1e-6; t += SAMPLE) {
    const px = Math.max(half, Math.min(FIELD.width - half, center));
    for (const enemy of state.enemies) {
      if (!enemy.active) continue;
      const e = enemyAt(enemy, t);
      if (e.y + enemy.h <= p.y || e.y >= p.y + p.height) continue;
      if (e.x < px + half + 5 && e.x + enemy.w > px - half - 5) return t;
    }
    for (const shot of state.enemyShots) {
      if (!shot.active) continue;
      const x = shot.x + shot.vx * t;
      const y = shot.y + shot.vy * t;
      if (y > p.y - 8 && y < p.y + p.height + 8 && Math.abs(x - px) < half + 12) return t;
    }
  }
  return Infinity;
}

/** How many enemy hit points sit in the firing column above the ship centred on `center`. */
function columnTargets(state, center) {
  let total = 0;
  for (const enemy of state.enemies) {
    if (!enemy.active || enemy.y + enemy.h > state.player.y) continue;
    const cx = enemy.x + enemy.w / 2;
    if (Math.abs(cx - center) < 22) total += enemy.hp;
  }
  return total;
}

/**
 * The direction (-1, 0, 1) a careful player steers: never into danger, and usually under an enemy
 * so the gun is busy. `weak` replaces that with a blind full-width sweep, which loses lives on
 * purpose for the game-over scene.
 */
export function autopilot(state, weak) {
  if (weak) return Math.floor(state.elapsed / SWEEP_HALF) % 2 === 0 ? -1 : 1;
  const p = state.player;
  const center = p.x + p.width / 2;
  const reach = PLAYER.speed * HORIZON;
  let lowestPickup = null;
  for (const pickup of state.pickups) {
    if (pickup.active && (lowestPickup === null || pickup.y > lowestPickup.y)) lowestPickup = pickup;
  }
  const pull = lowestPickup ? lowestPickup.x + PICKUP.size / 2 : FIELD.width / 2;
  const low = Math.max(p.width / 2, center - reach);
  const high = Math.min(FIELD.width - p.width / 2, center + reach);
  const targets = new Set();
  for (const enemy of state.enemies) {
    if (!enemy.active || enemy.y + enemy.h > p.y) continue;
    const cx = enemy.x + enemy.w / 2;
    if (cx >= low && cx <= high) targets.add(cx);
  }
  const candidates = [];
  for (let c = low; c <= high + 1e-6; c += 44) candidates.push(c);
  for (const cx of targets) candidates.push(cx);
  let target = center;
  let bestScore = -Infinity;
  for (const c of candidates) {
    const safe = safeTime(state, c, HORIZON);
    const aimed = columnTargets(state, c);
    const score = (safe >= HORIZON ? 1e12 : safe * 1e6) + aimed * 1000 - Math.abs(c - pull) * 0.5;
    if (score > bestScore) {
      bestScore = score;
      target = c;
    }
  }
  const delta = target - center;
  if (delta > 6) return 1;
  if (delta < -6) return -1;
  return 0;
}

function composeFight(world, chaos) {
  world.reset();
  const s = world.state;
  s.wave = chaos ? 10 : 5;
  s.elapsed = chaos ? 97.4 : 48.2;
  s.score = chaos ? 48320 : 18420;
  s.kills = chaos ? 216 : 87;
  s.bossesDefeated = chaos ? 1 : 0;
  s.spawnQueue = [];
  s.waveBanner = 1.2; // Deliberately present alongside combo: this is the overlap regression scene.
  s.player.x = chaos ? 770 : 610;
  s.player.shield = 1;
  s.player.rapid = chaos ? 5.8 : 4.2;
  const boss = world.spawnEnemy(ENEMY_BOSS, 498, 190);
  boss.phase = chaos ? 0.55 : -0.55;
  boss.hp = Math.round(boss.maxHp * (chaos ? 0.31 : 0.68));
  boss.fireTimer = 0;
  const formation = chaos ? [
    [2, 83, 218], [1, 244, 222], [3, 1104, 238], [4, 978, 292],
    [0, 54, 366], [4, 217, 338], [1, 375, 363], [2, 534, 356], [3, 1028, 396], [2, 1162, 366],
    [3, 110, 482], [1, 285, 472], [4, 446, 513], [0, 662, 484], [1, 1118, 512],
    [0, 195, 570], [2, 1003, 565],
  ] : [
    [2, 80, 238], [1, 254, 216], [0, 999, 236], [3, 1155, 255],
    [0, 172, 355], [3, 353, 350], [4, 885, 359], [2, 1102, 376],
    [1, 66, 469], [2, 278, 468], [0, 945, 486], [1, 1168, 530],
  ];
  for (const [kind, x, y] of formation) world.spawnEnemy(kind, x, y);
  // A real shot destroys this target; the capture catches its shockwave and sparks in expansion.
  const target = world.spawnEnemy(chaos ? 4 : 0, s.player.x + 15, 490);
  target.hp = 1;
  for (let i = 0; i < 26; i += 1) world.step(STEP, 0, false);
  const drops = chaos ? [[430, 435], [640, 445], [1120, 470]] : [[430, 425], [760, 446], [1060, 500]];
  for (let kind = 0; kind < 3; kind += 1) world.spawnPickup(kind, ...drops[kind]);
  // A second impact away from the first keeps floating scores and explosions legible.
  if (chaos) {
    const target2 = world.spawnEnemy(0, 897, 448);
    const bullet = s.bullets.find((item) => !item.active);
    Object.assign(bullet, { active: true, x: target2.x + 13, y: target2.y + 34, age: 0.16 });
    for (let i = 0; i < 6; i += 1) world.step(STEP, 0, false);
  }
  s.combo = chaos ? 8 : 5;
  s.comboTimer = COMBO.window * 0.84;
  s.waveBanner = 0.8;
  return { screen: SCREEN_PLAY, best: s.score };
}


function strike(world, enemy, frames = 6) {
  const bullet = world.state.bullets.find((item) => !item.active);
  if (!bullet) return;
  Object.assign(bullet, { active: true, x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2 + 12, age: 0.12 });
  enemy.hp = 1;
  for (let frame = 0; frame < frames; frame += 1) world.step(STEP, 0, false);
}

function seedBullets(world, count) {
  const s = world.state;
  const bullets = s.bullets.filter((item) => !item.active).slice(0, count);
  const center = s.player.x + s.player.width / 2;
  for (let index = 0; index < bullets.length; index += 1) {
    Object.assign(bullets[index], {
      active: true,
      x: center - 3 + ((index % 3) - 1) * 24,
      y: s.player.y - 24 - index * 34,
      age: 0.05 + (index % 4) * 0.04,
    });
  }
}

function seedShots(world, count, speed) {
  const shots = world.state.enemyShots.filter((item) => !item.active).slice(0, count);
  for (let index = 0; index < shots.length; index += 1) {
    const angle = Math.PI * (0.18 + index * 0.64 / Math.max(1, shots.length - 1));
    Object.assign(shots[index], {
      active: true,
      x: 300 + index * 46,
      y: 210 + (index % 3) * 24,
      vx: Math.cos(angle) * speed * 0.5,
      vy: Math.abs(Math.sin(angle)) * speed,
    });
  }
}

function composeAction(world) {
  world.reset();
  const s = world.state;
  s.wave = 6;
  s.elapsed = 36.4;
  s.score = 21460;
  s.kills = 112;
  s.bossesDefeated = 1;
  s.spawnQueue = [];
  s.waveBanner = 0.9;
  s.player.x = 566;
  s.player.shield = 1;
  s.player.rapid = 4.6;
  s.player.magnet = 6.4;
  const formation = [
    [6, 122, 232], [6, 1052, 296], [7, 342, 246], [7, 884, 318],
    [0, 214, 382], [1, 470, 328], [2, 764, 352], [3, 1000, 414],
    [4, 590, 286], [0, 152, 472], [4, 1118, 492], [3, 318, 518],
  ];
  for (const [kind, x, y] of formation) {
    const enemy = world.spawnEnemy(kind, x, y);
    if (enemy && kind === ENEMY_DASHER) {
      if (x < FIELD.width / 2) {
        enemy.mode = 1;
        enemy.timer = 0.85;
      } else {
        enemy.mode = 2;
        enemy.timer = 0.55;
        enemy.vx = -210;
        enemy.vy = DASHER.lungeSpeed;
      }
    }
  }
  const burst = world.spawnEnemy(ENEMY_SPLITTER, s.player.x + 118, 510);
  if (burst) strike(world, burst, 7);
  world.spawnPickup(3, 438, 494);
  world.spawnPickup(0, 742, 468);
  seedShots(world, 5, 180);
  seedBullets(world, 7);
  s.combo = 7;
  s.comboTimer = COMBO.window * 0.82;
  s.waveBanner = 0.9;
  s.announcer = { text: '', sub: '', life: 0, maxLife: 1 };
  return { screen: SCREEN_PLAY, best: s.score };
}

function composeBoss(world) {
  world.reset();
  const s = world.state;
  s.wave = 15;
  s.elapsed = 143.7;
  s.score = 78640;
  s.kills = 401;
  s.bossesDefeated = 2;
  s.spawnQueue = [];
  s.waveBanner = 0;
  s.player.x = 606;
  s.player.shield = 1;
  s.player.rapid = 5.9;
  s.player.magnet = 5.2;
  const boss = world.spawnEnemy(ENEMY_BOSS, 498, 190);
  if (boss) {
    boss.pattern = 1;
    boss.hp = Math.round(boss.maxHp * 0.42);
    boss.fireTimer = 0;
    boss.summonTimer = 99;
  }
  for (let frame = 0; frame < 3; frame += 1) world.step(STEP, 0, false);
  for (const [kind, x, y] of [[ENEMY_MINI, 282, 276], [ENEMY_MINI, 1020, 306], [ENEMY_SPLITTER, 140, 360],
    [ENEMY_DASHER, 1104, 390], [0, 346, 430], [2, 858, 444], [1, 472, 340], [3, 730, 388]]) {
    const enemy = world.spawnEnemy(kind, x, y);
    if (enemy && kind === ENEMY_DASHER) { enemy.mode = 1; enemy.timer = 0.7; }
  }
  const target = world.spawnEnemy(4, 812, 522);
  if (target) strike(world, target, 5);
  world.spawnPickup(2, 512, 500);
  world.spawnPickup(3, 772, 540);
  seedBullets(world, 6);
  s.combo = 11;
  s.comboTimer = COMBO.window * 0.75;
  s.announcer = { text: '', sub: '', life: 0, maxLife: 1 };
  return { screen: SCREEN_PLAY, best: s.score };
}

function composeCombo(world) {
  world.reset();
  const s = world.state;
  s.wave = 8;
  s.elapsed = 78.3;
  s.score = 43820;
  s.kills = 274;
  s.bossesDefeated = 1;
  s.spawnQueue = [];
  s.waveBanner = 0;
  s.player.x = 588;
  s.player.shield = 1;
  s.player.rapid = 3.8;
  s.player.magnet = 4.4;
  for (const [kind, x, y] of [[6, 118, 246], [6, 1048, 294], [7, 326, 250], [7, 902, 322],
    [0, 200, 388], [1, 448, 336], [2, 782, 366], [3, 1010, 428], [4, 572, 300], [0, 148, 492]]) {
    const enemy = world.spawnEnemy(kind, x, y);
    if (enemy && kind === ENEMY_DASHER && x > FIELD.width / 2) { enemy.mode = 1; enemy.timer = 0.75; }
  }
  const blastA = world.spawnEnemy(ENEMY_SPLITTER, s.player.x - 118, 500);
  if (blastA) strike(world, blastA, 7);
  const blastB = world.spawnEnemy(4, s.player.x + 152, 470);
  if (blastB) strike(world, blastB, 4);
  world.spawnPickup(0, 420, 452);
  world.spawnPickup(3, 792, 430);
  seedShots(world, 4, 170);
  seedBullets(world, 8);
  s.combo = 10;
  s.comboTimer = COMBO.window * 0.9;
  s.waveBanner = 0;
  s.announcer = { text: 'x10', sub: 'ON FIRE', life: 1.18, maxLife: 1.45 };
  return { screen: SCREEN_PLAY, best: s.score };
}

/**
 * Set `world` to the named scene (cover, gameover, title or chaos; any other name is title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name === 'cover' || name === 'chaos') return composeFight(world, name === 'chaos');
  if (name === 'action') return composeAction(world);
  if (name === 'boss') return composeBoss(world);
  if (name === 'combo') return composeCombo(world);
  if (name !== 'cover' && name !== 'gameover' && name !== 'chaos') {
    for (let index = 0; index < 4.5 / STEP; index += 1) world.step(STEP, 0, true);
    for (const [kind, x, y] of [[2, 62, 270], [1, 1148, 214], [3, 80, 529], [4, 1154, 515]]) world.spawnEnemy(kind, x, y);
    return { screen: SCREEN_TITLE, best: 52840 };
  }
  const steps = Math.round(MAX_SECONDS / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilot(world.state, true), false);
    if (events & EVENT_OVER) {
      for (let frame = 0; frame < 8; frame += 1) world.step(STEP, 0, true);
      return { screen: SCREEN_OVER, best: world.state.score };
    }
  }
  throw new Error('The deterministic game-over run did not end within its time limit.');
}
