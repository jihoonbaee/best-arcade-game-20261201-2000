import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import {
  buildWaveQueue, createWorld, ENEMY_BOSS, ENEMY_BOMBER, ENEMY_DART, ENEMY_DASHER, ENEMY_MINI, ENEMY_SPLITTER,
  EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_PICKUP, PICKUP_MAGNET,
} from '../game/src/world.js';
import { BOSS, COMBO, DASHER, FIELD, LAYOUT, LIVES, PICKUP, STEP } from '../game/src/config.js';
import { autopilot, stageShot } from '../game/src/shots.js';

function activeEnemies(world) {
  let count = 0;
  for (const enemy of world.state.enemies) if (enemy.active) count += 1;
  return count;
}

test('same seed plays the same game', () => {
  const a = createWorld(createRandom(42));
  const b = createWorld(createRandom(42));
  for (let index = 0; index < 600; index += 1) {
    a.step(STEP, 0, false);
    b.step(STEP, 0, false);
  }
  assert.deepEqual(a.state, b.state);
});

test('world invariants hold under autopilot', () => {
  const world = createWorld(createRandom(7));
  let lastScore = 0;
  for (let index = 0; index < 60 * 300; index += 1) {
    const events = world.step(STEP, autopilot(world.state, false), false);
    const s = world.state;
    assert.ok(Number.isFinite(s.score), 'score is finite');
    assert.ok(s.score >= lastScore, `score never drops (${s.score} < ${lastScore})`);
    lastScore = s.score;
    assert.ok(s.lives >= 0 && s.lives <= LIVES, `lives in [0,${LIVES}]`);
    assert.ok(s.combo >= 1 && s.combo <= COMBO.max, `combo in [1,${COMBO.max}]`);
    assert.ok(s.player.x >= 0 && s.player.x <= FIELD.width - s.player.width, 'player inside field');
    for (const enemy of s.enemies) {
      if (!enemy.active) continue;
      assert.ok(Number.isFinite(enemy.x) && Number.isFinite(enemy.y), 'enemy coords finite');
      assert.ok(enemy.y < FIELD.height + 80, 'enemy leaves instead of lingering');
    }
    if (events & EVENT_OVER) break;
  }
});

test('game over fires when lives hit zero and only then', () => {
  const world = createWorld(createRandom(7));
  for (let index = 0; index < 60 * 300; index += 1) {
    const events = world.step(STEP, autopilot(world.state, true), false);
    if (world.state.lives === 0) {
      assert.ok(events & EVENT_OVER, 'EVENT_OVER on the losing step');
      break;
    }
    assert.ok(!(events & EVENT_OVER), 'no EVENT_OVER before losing');
  }
  assert.equal(world.state.lives, 0, 'the blind autopilot eventually loses');
});

test('title backdrop (harmless) never hurts the player', () => {
  const world = createWorld(createRandom(1));
  for (let index = 0; index < 60 * 5; index += 1) world.step(STEP, 0, true);
  assert.equal(world.state.lives, LIVES);
  assert.equal(world.state.score, 0);
  assert.ok(activeEnemies(world) >= 0);
});

test('exactly one boss is scheduled every fifth wave and is the first arrival', () => {
  const random = createRandom(91);
  for (let wave = 1; wave <= 30; wave += 1) {
    const queue = buildWaveQueue(wave, random);
    assert.equal(queue.filter((kind) => kind === ENEMY_BOSS).length, wave % 5 === 0 ? 1 : 0);
    if (wave % 5 === 0) assert.equal(queue[0], ENEMY_BOSS);
  }
  const world = createWorld(createRandom(11));
  Object.assign(world.state, { wave: 5, waveBanner: 0, spawnQueue: buildWaveQueue(5, createRandom(5)) });
  world.step(STEP, 0, false);
  assert.equal(world.state.enemies.find((e) => e.active).kind, ENEMY_BOSS);
});

test('boss hovers in the arena, fires a five-shot volley, and scales health', () => {
  const world = createWorld(createRandom(2));
  Object.assign(world.state, { wave: 10, waveBanner: 0, spawnQueue: [] });
  const boss = world.spawnEnemy(ENEMY_BOSS, 498, BOSS.hoverY - 1);
  boss.fireTimer = 0;
  world.step(STEP, 0, false);
  assert.equal(boss.y, BOSS.hoverY);
  assert.equal(boss.maxHp, 76);
  assert.equal(world.state.enemyShots.filter((s) => s.active).length, 5);
  for (let i = 0; i < 180; i += 1) world.step(STEP, 0, false);
  assert.equal(boss.y, BOSS.hoverY);
  assert.ok(boss.x >= 0 && boss.x + boss.w <= FIELD.width);
});

function shootTarget(world, enemy) {
  world.state.player.fireTimer = 10;
  const bullet = world.state.bullets.find((b) => !b.active);
  Object.assign(bullet, { active: true, x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h / 2 + 15, age: 0 });
  enemy.hp = 1;
  return world.step(STEP, 0, false);
}

test('a boss kill scores, clears its projectiles, drops all icons and triggers effects', () => {
  const world = createWorld(createRandom(5));
  Object.assign(world.state, { wave: 5, waveBanner: 0, spawnQueue: [] });
  const boss = world.spawnEnemy(ENEMY_BOSS, 498, BOSS.hoverY);
  Object.assign(world.state.enemyShots[0], { active: true, x: 100, y: 300, vx: 0, vy: 190 });
  const events = shootTarget(world, boss);
  assert.ok(events & EVENT_KILL);
  assert.equal(boss.active, false);
  assert.equal(world.state.bossesDefeated, 1);
  assert.ok(world.state.score >= 2400);
  assert.deepEqual(world.state.pickups.filter((p) => p.active).map((p) => p.kind).sort(), [0, 1, 2]);
  assert.equal(world.state.enemyShots.filter((s) => s.active).length, 0);
  assert.ok(world.state.particles.filter((p) => p.active).length >= 100);
  assert.ok(world.state.shockwaves.some((r) => r.active && r.radius > 6));
  assert.ok(world.state.shake > 0);
  const radius = world.state.shockwaves.find((r) => r.active).radius;
  for (let i = 0; i < 10; i += 1) world.step(STEP, 0, false);
  assert.ok(world.state.shockwaves.find((r) => r.active).radius > radius);
  for (let i = 0; i < 100; i += 1) world.step(STEP, 0, false);
  assert.equal(world.state.shake, 0);
  assert.ok(world.state.shockwaves.every((r) => !r.active));
});

test('bomber fragments keep the original position when its pool slot is reused', () => {
  const world = createWorld(createRandom(6));
  Object.assign(world.state, { waveBanner: 0, spawnQueue: [] });
  const bomber = world.spawnEnemy(ENEMY_BOMBER, 400, 300);
  shootTarget(world, bomber);
  const darts = world.state.enemies.filter((e) => e.active && e.kind === ENEMY_DART);
  assert.equal(darts.length, 2);
  assert.ok(darts.some((d) => d.x < 400));
  assert.ok(darts.some((d) => d.x > 440));
});

test('all three pickup kinds apply their advertised effects', () => {
  for (let kind = 0; kind < 3; kind += 1) {
    const world = createWorld(createRandom(3));
    const p = world.state.player;
    world.spawnPickup(kind, p.x + 10, p.y);
    assert.ok(world.step(STEP, 0, false) & EVENT_PICKUP);
    if (kind === 0) assert.equal(world.state.score, PICKUP.gemPoints);
    if (kind === 1) assert.equal(p.shield, 1);
    if (kind === 2) assert.equal(p.rapid, PICKUP.rapidSeconds);
  }
});

test('boss projectiles consume shields, respect invulnerability, and end a run once', () => {
  const world = createWorld(createRandom(8));
  const s = world.state;
  s.spawnQueue = [];
  s.player.shield = 1;
  const fireAtPlayer = () => {
    const shot = s.enemyShots.find((item) => !item.active);
    Object.assign(shot, { active: true, x: s.player.x + 20, y: s.player.y + 15, vx: 0, vy: 0 });
    return world.step(STEP, 0, false);
  };
  assert.ok(fireAtPlayer() & EVENT_HIT);
  assert.equal(s.player.shield, 0);
  assert.equal(s.lives, LIVES);
  assert.equal(fireAtPlayer() & EVENT_HIT, 0);
  s.player.invulnerable = 0;
  s.lives = 1;
  const events = fireAtPlayer();
  assert.ok(events & EVENT_HIT);
  assert.ok(events & EVENT_OVER);
  assert.equal(s.lives, 0);
  assert.equal(world.step(STEP, 0, false), 0);
  assert.equal(s.lives, 0);
  world.reset();
  assert.equal(s.lives, LIVES);
  assert.equal(s.shake, 0);
  assert.ok(s.enemyShots.every((shot) => !shot.active));
  assert.ok(s.shockwaves.every((ring) => !ring.active));
});

test('combo, announcement, boss health and arena use disjoint zones', () => {
  const intersects = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  const zones = [LAYOUT.combo, LAYOUT.banner, LAYOUT.boss, LAYOUT.arena, LAYOUT.footer];
  for (let i = 0; i < zones.length; i += 1) for (let j = i + 1; j < zones.length; j += 1) assert.equal(intersects(zones[i], zones[j]), false);
});

test('peak fixtures retain bosses, icon drops, trails and live explosion effects', () => {
  for (const [shot, seed, wave, combo] of [['cover', 7, 5, 5], ['chaos', 18, 10, 8]]) {
    const world = createWorld(createRandom(seed));
    const scene = stageShot(shot, world);
    const s = world.state;
    assert.equal(scene.screen, 'play');
    assert.equal(s.wave, wave);
    assert.equal(s.combo, combo);
    assert.ok(s.waveBanner > 0, 'banner and combo are present together');
    assert.equal(s.enemies.filter((e) => e.active && e.kind === ENEMY_BOSS).length, 1);
    assert.deepEqual(s.pickups.filter((p) => p.active).map((p) => p.kind).sort(), [0, 1, 2]);
    for (const pool of [s.bullets, s.enemyShots, s.particles, s.shockwaves, s.floats]) assert.ok(pool.some((item) => item.active));
  }
});

test('splitter bursts into minis and dashers telegraph before lunging', () => {
  const world = createWorld(createRandom(12));
  Object.assign(world.state, { waveBanner: 0, spawnQueue: [] });
  const splitter = world.spawnEnemy(ENEMY_SPLITTER, 400, 300);
  shootTarget(world, splitter);
  const minis = world.state.enemies.filter((e) => e.active && e.kind === ENEMY_MINI);
  assert.equal(minis.length, 3);

  const dasherWorld = createWorld(createRandom(13));
  Object.assign(dasherWorld.state, { waveBanner: 0, spawnQueue: [] });
  const dasher = dasherWorld.spawnEnemy(ENEMY_DASHER, 400, 300);
  dasher.timer = 0;
  dasherWorld.step(STEP, 0, false);
  assert.equal(dasher.mode, 1, 'wind-up mode is visible');
  dasher.timer = 0;
  dasherWorld.step(STEP, 0, false);
  assert.equal(dasher.mode, 2, 'then the dasher commits');
  assert.ok(dasher.vy >= DASHER.lungeSpeed * 0.99);
});

test('second boss pattern alternates every ten waves and fires a radial burst', () => {
  const world = createWorld(createRandom(14));
  Object.assign(world.state, { wave: 15, waveBanner: 0, spawnQueue: [] });
  const boss = world.spawnEnemy(ENEMY_BOSS, 498, BOSS.hoverY);
  assert.equal(boss.pattern, 1);
  boss.fireTimer = 0;
  world.step(STEP, 0, false);
  assert.equal(world.state.enemyShots.filter((shot) => shot.active).length, BOSS.radialShots);

  const early = createWorld(createRandom(15));
  Object.assign(early.state, { wave: 10, waveBanner: 0, spawnQueue: [] });
  assert.equal(early.spawnEnemy(ENEMY_BOSS, 498, BOSS.hoverY).pattern, 0);
});

test('magnet pickup activates and pulls a nearby gem toward the ship', () => {
  const world = createWorld(createRandom(16));
  const s = world.state;
  world.spawnPickup(PICKUP_MAGNET, s.player.x + 10, s.player.y);
  assert.ok(world.step(STEP, 0, false) & EVENT_PICKUP);
  assert.equal(s.player.magnet, PICKUP.magnetSeconds);
  const gem = world.spawnPickup(0, s.player.x + 150, s.player.y - 150);
  const before = Math.abs(gem.x - (s.player.x + s.player.width / 2));
  world.step(STEP, 0, false);
  const after = Math.abs(gem.x - (s.player.x + s.player.width / 2));
  assert.ok(after < before, 'the gem moves inward');
});

test('waves 1-3 stay light and the roster ramps after wave 8', () => {
  const w1 = buildWaveQueue(1, createRandom(1)).length;
  const w3 = buildWaveQueue(3, createRandom(1)).length;
  const w8 = buildWaveQueue(8, createRandom(1)).length;
  const w9 = buildWaveQueue(9, createRandom(1)).length;
  assert.ok(w1 <= 6 && w3 <= 7 && w3 >= w1);
  assert.ok(w9 > w8, `${w9} should exceed ${w8}`);
});
