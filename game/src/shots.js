// The screenshot scenes behind ?shot=cover|gameover|title|chaos. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a deterministic autopilot
// (look ahead each way the ship could be, stay in the safest column, favour a column that shoots),
// so the frame is what a real game looks like and the same seed always gives the same frame. The
// cover and chaos scenes then compose their frame: once the run has reached the target wave and
// combo, a wall of mixed enemies is spawned with the game's own spawner so the screenshot shows a
// dense mid-fight, plus a short burst of real play for the bullets, muzzle flash, hit sparks and
// floating score text to be in flight.
import { COMBO, ENEMIES, FIELD, PLAYER, STEP } from './config.js';
import { ENEMY_WEAVER, EVENT_OVER, PICKUP_SHIELD } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;
const HORIZON = 0.85;
const SWEEP_HALF = 1.2;
const MAX_SECONDS = 300;
const COMPOSE_SECONDS = 0.34;

/** A deterministic 0..1 that looks random, so the composed wall never repeats yet is seeded. */
function jitter(index) {
  let t = (index * 2654435761) >>> 0;
  t = (t ^ (t >>> 15)) >>> 0;
  return ((t * 9301 + 49297) % 233280) / 233280;
}

function enemyAt(enemy, t) {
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
  const pull = lowestPickup ? lowestPickup.x + 13 : FIELD.width / 2;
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

/** Spawn `mix` enemies (a list of kinds) as a dense wall across the playfield, kept clear of the HUD and the ship. */
function addWall(world, mix, rows) {
  const rowGap = 116;
  const top = 122;
  const margin = 26;
  const per = Math.ceil(mix.length / rows);
  for (let row = 0; row < rows; row += 1) {
    const slice = mix.slice(row * per, row * per + per);
    const n = slice.length;
    for (let i = 0; i < n; i += 1) {
      const kind = slice[i];
      const spec = ENEMIES[kind];
      const slot = row * per + i;
      const x = margin + (i * (FIELD.width - 2 * margin - spec.w)) / Math.max(1, n - 1) + (jitter(slot * 7 + 3) - 0.5) * 80;
      const y = top + row * rowGap + (jitter(slot * 13 + 1) - 0.5) * 30;
      world.spawnEnemy(kind, Math.max(2, Math.min(FIELD.width - spec.w - 2, x)), y);
    }
  }
}

/**
 * A short burst of real play after the wall: a small column of 1hp drones hangs in the gun's lane
 * above the ship so the burst kills them mid-frame, leaving their floating score text, particles
 * and hit flashes, then the lane is clear again so a bullet is in flight and the muzzle flash is
 * on at the moment the frame is drawn. A bomber for the chaos scene hangs higher and bursts before
 * the drones die. A tank sits out of the lane as lasting density. Nothing ever reaches the player.
 */
function addNearAction(world, state, bomber) {
  const cx = state.player.x + state.player.width / 2;
  const top = state.player.y - 170;
  world.spawnEnemy(2, Math.max(0, cx - 74), top);
  if (bomber) world.spawnEnemy(4, Math.max(0, cx - 34), top);
  world.spawnEnemy(0, Math.max(0, cx - 8), top + 40);
  world.spawnEnemy(0, Math.max(0, cx + 6), top + 72);
}

/**
 * Step a few frames until a bullet is in flight again: right after the burst every shot flies free
 * for a beat, so the composed frame reliably shows the muzzle flash and a bullet, not an empty gun.
 */
function settleShot(world) {
  for (let index = 0; index < 10; index += 1) {
    for (const bullet of world.state.bullets) if (bullet.active) return;
    world.step(STEP, 0, false);
  }
}

/**
 * Set `world` to the named scene (cover, gameover, title or chaos; any other name is title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name !== 'cover' && name !== 'gameover' && name !== 'chaos') {
    for (let index = 0; index < 4.5 / STEP; index += 1) world.step(STEP, 0, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const weak = name === 'gameover';
  const steps = Math.round(MAX_SECONDS / STEP);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(STEP, autopilot(world.state, weak), false);
    if (events & EVENT_OVER) break;
    if (name === 'cover' && world.state.wave >= 5 && world.state.combo >= 5 && world.state.waveBanner <= 0) break;
    if (name === 'chaos' && world.state.wave >= 9 && world.state.combo >= 8 && world.state.waveBanner <= 0) break;
  }
  const over = world.state.lives === 0;
  if (!over && name === 'cover') {
    addNearAction(world, world.state, false);
    addWall(world, [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], 3);
    for (let index = 0; index < Math.round(COMPOSE_SECONDS / STEP); index += 1) world.step(STEP, 0, false);
    settleShot(world);
    world.state.combo = 5;
    world.state.comboTimer = COMBO.window;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (!over && name === 'chaos') {
    addNearAction(world, world.state, true);
    addWall(world, [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 0, 1, 2, 4], 3);
    world.spawnPickup(PICKUP_SHIELD, world.state.player.x + world.state.player.width / 2 - 13, world.state.player.y - 46);
    for (let index = 0; index < Math.round(COMPOSE_SECONDS / STEP); index += 1) world.step(STEP, 0, false);
    settleShot(world);
    world.state.combo = 8;
    world.state.comboTimer = COMBO.window;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
