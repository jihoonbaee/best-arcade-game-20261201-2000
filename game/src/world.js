// The game's rules and state, with no drawing and no browser in it: the player's ship, the pools
// of enemies, bullets, pickups and particles, wave building, spawning, collisions, combo, score,
// shield, lives and the wave banner. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound. Nothing
// here allocates after createWorld returns, and every decision comes from the injected random, so
// the same seed always plays the same game.

import {
  BULLET, COMBO, ENEMIES, FIELD, FLOAT, LIVES, PICKUP, PLAYER, POOL_SIZE, SPEED_SCALE, WAVE,
} from './config.js';

export const ENEMY_DRONE = 0;
export const ENEMY_DART = 1;
export const ENEMY_TANK = 2;
export const ENEMY_WEAVER = 3;
export const ENEMY_BOMBER = 4;

export const PICKUP_GEM = 0;
export const PICKUP_SHIELD = 1;
export const PICKUP_RAPID = 2;

export const EVENT_KILL = 1;
export const EVENT_HIT = 2;
export const EVENT_OVER = 4;
export const EVENT_PICKUP = 8;

/** The spawn weights for one wave, by kind: drones fall off, the exotic kinds arrive later. */
function waveWeights(wave) {
  return [
    10,
    2 + Math.min(wave, 6),
    wave >= 3 ? wave - 1 : 0,
    wave >= 4 ? wave - 2 : 0,
    wave >= 6 ? wave - 5 : 0,
  ];
}

/** The wave's roster, drawn by weight: earlier entries are the gentle kinds, later ones the tanky. */
export function buildWaveQueue(wave, random) {
  const count = Math.min(WAVE.maxCount, 6 + wave * 3);
  const weights = waveWeights(wave);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const queue = [];
  for (let index = 0; index < count; index += 1) {
    let roll = random() * total;
    let kind = ENEMY_DRONE;
    for (let entry = 0; entry < weights.length; entry += 1) {
      roll -= weights[entry];
      if (roll <= 0) {
        kind = entry;
        break;
      }
    }
    queue.push(kind);
  }
  return queue;
}

function overlaps(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2 - PLAYER.width / 2,
    y: PLAYER.y,
    width: PLAYER.width,
    height: PLAYER.height,
    invulnerable: 0,
    shield: 0,
    rapid: 0,
    fireTimer: 0,
  };
  const enemies = [];
  for (let index = 0; index < POOL_SIZE.enemies; index += 1) {
    enemies.push({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, hp: 0, w: 0, h: 0, baseX: 0, phase: 0, points: 0, flash: 0 });
  }
  const bullets = [];
  for (let index = 0; index < POOL_SIZE.bullets; index += 1) {
    bullets.push({ active: false, x: 0, y: 0 });
  }
  const pickups = [];
  for (let index = 0; index < POOL_SIZE.pickups; index += 1) {
    pickups.push({ active: false, kind: 0, x: 0, y: 0 });
  }
  const particles = [];
  for (let index = 0; index < POOL_SIZE.particles; index += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 0, size: 0, color: '#fff' });
  }
  const floats = [];
  for (let index = 0; index < POOL_SIZE.floats; index += 1) {
    floats.push({ active: false, x: 0, y: 0, life: 0, maxLife: 0, text: '' });
  }
  const state = {
    player,
    enemies,
    bullets,
    pickups,
    particles,
    floats,
    score: 0,
    kills: 0,
    lives: LIVES,
    wave: 0,
    waveBanner: 0,
    spawnQueue: [],
    spawnTimer: 0,
    combo: 1,
    comboTimer: 0,
    elapsed: 0,
    waveClearDelay: 0,
  };

  function reset() {
    player.x = FIELD.width / 2 - player.width / 2;
    player.invulnerable = 0;
    player.shield = 0;
    player.rapid = 0;
    player.fireTimer = 0;
    for (const pool of [enemies, bullets, pickups, particles, floats]) for (const item of pool) item.active = false;
    state.score = 0;
    state.kills = 0;
    state.lives = LIVES;
    state.wave = 0;
    state.waveBanner = 0;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.elapsed = 0;
    state.waveClearDelay = 0;
    startWave(1);
  }

  function freeEnemy() {
    for (let index = 0; index < enemies.length; index += 1) if (!enemies[index].active) return enemies[index];
    return null;
  }

  function spawnEnemy(kind, x, y) {
    const enemy = freeEnemy();
    if (enemy === null) return;
    const spec = ENEMIES[kind];
    const scale = Math.min(SPEED_SCALE.max, 1 + (state.wave - 1) * SPEED_SCALE.perWave);
    enemy.active = true;
    enemy.kind = kind;
    enemy.w = spec.w;
    enemy.h = spec.h;
    enemy.hp = spec.hp;
    enemy.points = spec.points;
    enemy.vx = kind === ENEMY_DART ? (random() < 0.5 ? -1 : 1) * spec.vx : 0;
    enemy.vy = spec.vy * scale;
    enemy.baseX = x;
    enemy.x = x;
    enemy.y = y;
    enemy.phase = random() * Math.PI * 2;
    return enemy;
  }

  function spawnFromQueue(kind) {
    const spec = ENEMIES[kind];
    return spawnEnemy(kind, random() * (FIELD.width - spec.w), -spec.h);
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (particle.active) continue;
      particle.active = true;
      particle.x = x;
      particle.y = y;
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.35 + random() * 0.65);
      particle.vx = Math.cos(angle) * velocity;
      particle.vy = Math.sin(angle) * velocity;
      particle.maxLife = 0.3 + random() * 0.45;
      particle.life = particle.maxLife;
      particle.size = 2 + random() * 4;
      particle.color = color;
      if (count === 1) return;
      count -= 1;
    }
  }

  function freePickup() {
    for (let index = 0; index < pickups.length; index += 1) if (!pickups[index].active) return pickups[index];
    return null;
  }

  /** A staged scene (or any caller) may drop a named pickup at a spot without consuming randomness. */
  function spawnPickup(kind, x, y) {
    const pickup = freePickup();
    if (pickup === null) return;
    pickup.active = true;
    pickup.kind = kind;
    pickup.x = Math.max(0, Math.min(FIELD.width - PICKUP.size, x));
    pickup.y = y;
  }

  function freeFloat() {
    for (let index = 0; index < floats.length; index += 1) if (!floats[index].active) return floats[index];
    return null;
  }

  function popFloat(x, y, text) {
    const float = freeFloat();
    if (float === null) return;
    float.active = true;
    float.x = x;
    float.y = y;
    float.text = text;
    float.maxLife = FLOAT.life;
    float.life = float.maxLife;
  }

  function dropPickup(x, y) {
    if (random() > PICKUP.dropChance) return;
    const pickup = freePickup();
    if (pickup === null) return;
    const roll = random();
    pickup.active = true;
    pickup.kind = roll < 0.42 ? PICKUP_GEM : roll < 0.75 ? PICKUP_SHIELD : PICKUP_RAPID;
    pickup.x = Math.max(0, Math.min(FIELD.width - PICKUP.size, x));
    pickup.y = y;
  }

  function freeBullet() {
    for (let index = 0; index < bullets.length; index += 1) if (!bullets[index].active) return bullets[index];
    return null;
  }

  function activeEnemyExists() {
    for (let index = 0; index < enemies.length; index += 1) if (enemies[index].active) return true;
    return false;
  }

  function fire() {
    const bullet = freeBullet();
    if (bullet === null) return;
    bullet.active = true;
    bullet.x = player.x + player.width / 2 - BULLET.width / 2;
    bullet.y = player.y - BULLET.height;
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveBanner = WAVE.banner;
    state.spawnQueue = buildWaveQueue(wave, random);
    state.spawnTimer = 0;
  }

  function killEnemy(enemy) {
    enemy.active = false;
    state.kills += 1;
    const spec = ENEMIES[enemy.kind];
    const close = enemy.y + enemy.h >= player.y - COMBO.closeRange;
    const gain = close ? 2 : 1;
    state.combo = Math.min(COMBO.max, state.combo + gain);
    state.comboTimer = COMBO.window;
    const mult = close ? 2 : 1;
    const added = spec.points * state.combo * mult;
    state.score += added;
    popFloat(enemy.x + enemy.w / 2 - 18, enemy.y + 4, '+' + added);
    burst(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, spec.color, 14, 240);
    if (enemy.kind === ENEMY_BOMBER) {
      const left = spawnEnemy(ENEMY_DART, enemy.x - 8, enemy.y);
      if (left !== null) left.vx = -1 * ENEMIES[ENEMY_DART].vx;
      const right = spawnEnemy(ENEMY_DART, enemy.x + enemy.w + 8, enemy.y);
      if (right !== null) right.vx = ENEMIES[ENEMY_DART].vx;
    }
    dropPickup(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2);
  }

  function hitPlayer(enemy) {
    enemy.active = false;
    if (player.shield > 0) {
      player.shield -= 1;
      player.invulnerable = PLAYER.shieldInvulnerable;
      burst(player.x + player.width / 2, player.y, PALETTE_SHIELD, 12, 200);
      return;
    }
    player.invulnerable = PLAYER.invulnerable;
    state.lives -= 1;
    state.combo = 1;
    burst(player.x + player.width / 2, player.y, '#ff6b6b', 18, 260);
  }

  const PALETTE_SHIELD = '#74c0fc';

  function collectPickup(pickup) {
    pickup.active = false;
    if (pickup.kind === PICKUP_GEM) {
      state.score += PICKUP.gemPoints;
      popFloat(pickup.x - 18, pickup.y, '+' + PICKUP.gemPoints);
      burst(pickup.x, pickup.y, '#ffd43b', 8, 150);
    } else if (pickup.kind === PICKUP_SHIELD) {
      player.shield = Math.min(PICKUP.maxShield, player.shield + 1);
      burst(pickup.x, pickup.y, '#74c0fc', 10, 170);
    } else {
      player.rapid = PICKUP.rapidSeconds;
      burst(pickup.x, pickup.y, '#b197fc', 10, 170);
    }
  }

  /**
   * One fixed step. `direction` is -1, 0 or 1 (left, still, right). With `harmless` set (the title
   * screen's backdrop) a few drones drift down as decoration: no waves, no bullets, no touching.
   */
  function step(dt, direction, harmless) {
    let events = 0;
    state.elapsed += dt;

    player.x = Math.min(FIELD.width - player.width, Math.max(0, player.x + direction * PLAYER.speed * dt));
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapid > 0) player.rapid = Math.max(0, player.rapid - dt);

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    if (harmless) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy(ENEMY_DRONE, random() * (FIELD.width - ENEMIES[ENEMY_DRONE].w), -ENEMIES[ENEMY_DRONE].h);
        state.spawnTimer += 0.7;
      }
    } else {
      stepWave(dt);
      player.fireTimer -= dt;
      const interval = player.rapid > 0 ? PLAYER.rapidInterval : PLAYER.fireInterval;
      if (player.fireTimer <= 0) {
        player.fireTimer = interval;
        fire();
      }
      stepBullets(dt);
    }

    stepEnemies(dt);
    if (stepPickups(dt)) events |= EVENT_PICKUP;
    stepParticles(dt);
    stepFloats(dt);

    for (let index = 0; index < enemies.length; index += 1) {
      const enemy = enemies[index];
      if (!enemy.active) continue;
      if (enemy.y > FIELD.height + 80) {
        enemy.active = false;
            continue;
      }
      if (harmless) continue;
      if (overlaps(player.x, player.y, player.width, player.height, enemy.x, enemy.y, enemy.w, enemy.h)) {
        if (player.invulnerable === 0) {
          hitPlayer(enemy);
          events |= EVENT_HIT;
          if (state.lives <= 0) {
            events |= EVENT_OVER;
            break;
          }
        } else {
          enemy.active = false;
        }
      }
    }

    if (!harmless && state.waveBanner <= 0 && state.spawnQueue.length === 0 && !activeEnemyExists()) {
      state.waveClearDelay -= dt;
      if (state.waveClearDelay <= 0) startWave(state.wave + 1);
    } else {
      state.waveClearDelay = WAVE.clearDelay;
    }
    return events;
  }

  function stepWave(dt) {
    if (state.waveBanner > 0) {
      state.waveBanner -= dt;
      return;
    }
    if (state.spawnQueue.length === 0) return;
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      const kind = state.spawnQueue.shift();
      spawnFromQueue(kind);
      const interval = Math.max(0.3, 0.9 - state.wave * 0.03);
      state.spawnTimer = interval + random() * interval * 0.6;
    }
  }

  function stepBullets(dt) {
    for (let index = 0; index < bullets.length; index += 1) {
      const bullet = bullets[index];
      if (!bullet.active) continue;
      bullet.y -= BULLET.speed * dt;
      if (bullet.y + BULLET.height < 0) {
        bullet.active = false;
        continue;
      }
      for (let other = 0; other < enemies.length; other += 1) {
        const enemy = enemies[other];
        if (!enemy.active) continue;
        if (overlaps(bullet.x, bullet.y, BULLET.width, BULLET.height, enemy.x, enemy.y, enemy.w, enemy.h)) {
          bullet.active = false;
          enemy.hp -= 1;
          enemy.flash = 0.09;
          if (enemy.hp <= 0) killEnemy(enemy);
          break;
        }
      }
    }
  }

  function stepEnemies(dt) {
    for (let index = 0; index < enemies.length; index += 1) {
      const enemy = enemies[index];
      if (!enemy.active) continue;
      if (enemy.kind === ENEMY_WEAVER) {
        enemy.phase += dt * 3.2;
        enemy.x = enemy.baseX + Math.sin(enemy.phase) * ENEMIES[ENEMY_WEAVER].amp;
      } else {
        enemy.x += enemy.vx * dt;
        if (enemy.x < 0) {
          enemy.x = 0;
          enemy.vx = Math.abs(enemy.vx);
        } else if (enemy.x + enemy.w > FIELD.width) {
          enemy.x = FIELD.width - enemy.w;
          enemy.vx = -Math.abs(enemy.vx);
        }
      }
      enemy.y += enemy.vy * dt;
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt);
    }
  }

  function stepPickups(dt) {
    let collected = false;
    for (let index = 0; index < pickups.length; index += 1) {
      const pickup = pickups[index];
      if (!pickup.active) continue;
      pickup.y += PICKUP.speed * dt;
      if (pickup.y > FIELD.height + 40) {
        pickup.active = false;
        continue;
      }
      if (overlaps(player.x, player.y, player.width, player.height, pickup.x, pickup.y, PICKUP.size, PICKUP.size)) {
        collectPickup(pickup);
        collected = true;
      }
    }
    return collected;
  }

  function stepParticles(dt) {
    for (let index = 0; index < particles.length; index += 1) {
      const particle = particles[index];
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 140 * dt;
    }
  }

  function stepFloats(dt) {
    for (let index = 0; index < floats.length; index += 1) {
      const float = floats[index];
      if (!float.active) continue;
      float.life -= dt;
      if (float.life <= 0) {
        float.active = false;
        continue;
      }
      float.y -= FLOAT.rise * dt;
    }
  }

  reset();
  return { state, reset, step, spawnEnemy, spawnPickup, buildWaveQueue };
}
