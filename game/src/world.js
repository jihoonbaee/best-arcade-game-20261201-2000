// The game's rules and state, with no drawing and no browser in it: the player's ship, the pools
// of enemies, bullets, pickups and particles, wave building, spawning, collisions, combo, score,
// shield, lives and the wave banner. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound. Nothing
// Every gameplay decision comes from the injected random, so the same seed always plays the same game.

import {
  BOSS, BULLET, COMBO, DASHER, ENEMIES, FIELD, FLOAT, LIVES, PICKUP, PLAYER, POOL_SIZE, SPEED_SCALE, WAVE,
} from './config.js';

export const ENEMY_DRONE = 0;
export const ENEMY_DART = 1;
export const ENEMY_TANK = 2;
export const ENEMY_WEAVER = 3;
export const ENEMY_BOMBER = 4;
export const ENEMY_BOSS = 5;
export const ENEMY_SPLITTER = 6;
export const ENEMY_DASHER = 7;
export const ENEMY_MINI = 8;

export const PICKUP_GEM = 0;
export const PICKUP_SHIELD = 1;
export const PICKUP_RAPID = 2;
export const PICKUP_MAGNET = 3;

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
    0,
    wave >= 3 ? Math.min(7, wave - 2) : 0,
    wave >= 5 ? Math.min(8, wave - 4) : 0,
    0,
  ];
}

/**
 * The wave's roster, drawn by weight: earlier entries are the gentle kinds, later ones the tanky.
 * Waves 1-3 stay light; wave 8 is the last comfortable step; after it the roster climbs faster.
 */
export function buildWaveQueue(wave, random) {
  const count = Math.min(
    WAVE.maxCount,
    wave <= 3 ? 4 + wave : wave <= 8 ? 2 * wave + 2 : 18 + (wave - 8) * 3,
  );
  const weights = waveWeights(wave);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const queue = [];
  if (wave % WAVE.bossEvery === 0) queue.push(ENEMY_BOSS);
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
    magnet: 0,
    fireTimer: 0,
  };
  const enemies = [];
  for (let index = 0; index < POOL_SIZE.enemies; index += 1) {
    enemies.push({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, hp: 0, maxHp: 0, w: 0, h: 0, baseX: 0, phase: 0, points: 0, flash: 0, fireTimer: 0, mode: 0, timer: 0, pattern: 0, summonTimer: 0 });
  }
  const bullets = [];
  for (let index = 0; index < POOL_SIZE.bullets; index += 1) {
    bullets.push({ active: false, x: 0, y: 0, age: 0 });
  }
  const enemyShots = Array.from({ length: POOL_SIZE.enemyShots }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0 }));
  const shockwaves = Array.from({ length: POOL_SIZE.shockwaves }, () => ({ active: false, x: 0, y: 0, radius: 0, maxRadius: 0, life: 0, maxLife: 0, color: '#fff' }));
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
    enemyShots,
    shockwaves,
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
    shake: 0,
    hitstop: 0,
    damageFlash: 0,
    gridPulse: 0,
    announcer: { text: '', sub: '', life: 0, maxLife: 1 },
    bossesDefeated: 0,
  };

  function reset() {
    player.x = FIELD.width / 2 - player.width / 2;
    player.invulnerable = 0;
    player.shield = 0;
    player.rapid = 0;
    player.magnet = 0;
    player.fireTimer = 0;
    for (const pool of [enemies, bullets, enemyShots, pickups, particles, floats, shockwaves]) for (const item of pool) item.active = false;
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
    state.shake = 0;
    state.hitstop = 0;
    state.damageFlash = 0;
    state.gridPulse = 0;
    state.announcer = { text: '', sub: '', life: 0, maxLife: 1 };
    state.bossesDefeated = 0;
    startWave(1);
  }

  function freeEnemy() {
    for (let index = 0; index < enemies.length; index += 1) if (!enemies[index].active) return enemies[index];
    return null;
  }

  function spawnEnemy(kind, x, y) {
    const enemy = freeEnemy();
    if (enemy === null) return null;
    const spec = ENEMIES[kind];
    const scale = Math.min(SPEED_SCALE.max, 1 + (state.wave - 1) * SPEED_SCALE.perWave);
    enemy.active = true;
    enemy.kind = kind;
    enemy.w = spec.w;
    enemy.h = spec.h;
    enemy.hp = spec.hp + (kind === ENEMY_BOSS ? Math.floor(state.wave / WAVE.bossEvery) * 12 : 0);
    enemy.maxHp = enemy.hp;
    enemy.points = spec.points;
    enemy.vx = kind === ENEMY_DART ? (random() < 0.5 ? -1 : 1) * spec.vx : 0;
    enemy.vy = spec.vy * scale;
    enemy.baseX = x;
    enemy.x = x;
    enemy.y = y;
    enemy.phase = random() * Math.PI * 2;
    enemy.flash = 0;
    enemy.fireTimer = BOSS.fireInterval;
    enemy.mode = 0;
    enemy.timer = kind === ENEMY_DASHER ? DASHER.approach + random() * 0.6 : 0;
    enemy.pattern = kind === ENEMY_BOSS
      ? Math.floor((state.wave - WAVE.bossEvery) / (WAVE.bossEvery * 2)) % 2
      : 0;
    enemy.summonTimer = BOSS.summonInterval;
    return enemy;
  }

  function spawnFromQueue(kind) {
    const spec = ENEMIES[kind];
    if (kind === ENEMY_BOSS) return spawnEnemy(kind, (FIELD.width - spec.w) / 2, -spec.h);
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

  function shockwave(x, y, color, maxRadius = 76) {
    const ring = shockwaves.find((item) => !item.active);
    if (!ring) return;
    Object.assign(ring, { active: true, x, y, color, radius: 6, maxRadius, maxLife: 0.6, life: 0.6 });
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
    return pickup;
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
    pickup.kind = roll < 0.36 ? PICKUP_GEM : roll < 0.64 ? PICKUP_SHIELD : roll < 0.86 ? PICKUP_RAPID : PICKUP_MAGNET;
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
    bullet.age = 0;
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveBanner = WAVE.banner;
    state.spawnQueue = buildWaveQueue(wave, random);
    state.spawnTimer = 0;
    state.gridPulse = 1.4;
  }

  function announceCombo(milestone) {
    const sub = milestone >= 20 ? 'UNSTOPPABLE' : milestone >= 10 ? 'ON FIRE' : 'CHAIN MASTER';
    state.announcer = { text: 'x' + milestone, sub, life: 1.45, maxLife: 1.45 };
  }

  function killEnemy(enemy) {
    // Cache the destroyed enemy before its pooled slot can be reused by bomber fragments.
    const { kind, x, y, w, h } = enemy;
    enemy.active = false;
    state.kills += 1;
    const spec = ENEMIES[kind];
    const close = y + h >= player.y - COMBO.closeRange;
    const gain = close ? 2 : 1;
    const before = state.combo;
    state.combo = Math.min(COMBO.max, state.combo + gain);
    state.comboTimer = COMBO.window;
    for (const milestone of COMBO.milestones) {
      if (before < milestone && state.combo >= milestone) announceCombo(milestone);
    }
    const mult = close ? 2 : 1;
    const added = spec.points * state.combo * mult;
    state.score += added;
    popFloat(x + w / 2 - 18, y + 4, '+' + added);
    burst(x + w / 2, y + h / 2, spec.color, kind === ENEMY_BOSS ? 110 : 32, kind === ENEMY_BOSS ? 420 : 280);
    shockwave(x + w / 2, y + h / 2, spec.color, kind === ENEMY_BOSS ? 240 : 72);
    state.shake = Math.max(state.shake, kind === ENEMY_BOSS ? 16 : kind === ENEMY_BOMBER ? 7 : kind === ENEMY_SPLITTER ? 5 : 3);
    state.hitstop = Math.max(state.hitstop, kind === ENEMY_BOSS ? 0.14 : kind === ENEMY_SPLITTER ? 0.06 : 0.045);
    if (kind === ENEMY_BOMBER) {
      const left = spawnEnemy(ENEMY_DART, x - 8, y);
      if (left !== null) left.vx = -1 * ENEMIES[ENEMY_DART].vx;
      const right = spawnEnemy(ENEMY_DART, x + w + 8, y);
      if (right !== null) right.vx = ENEMIES[ENEMY_DART].vx;
    }
    if (kind === ENEMY_SPLITTER) {
      for (let shard = 0; shard < 3; shard += 1) {
        const mini = spawnEnemy(ENEMY_MINI, x + shard * (w / 2), y + h * 0.4);
        if (mini !== null) {
          mini.vx = (shard - 1) * 95;
          mini.vy = ENEMIES[ENEMY_MINI].vy * (0.85 + shard * 0.12);
        }
      }
    }
    if (kind === ENEMY_BOSS) {
      state.bossesDefeated += 1;
      for (const shot of enemyShots) shot.active = false;
      spawnPickup(PICKUP_GEM, x + w / 2 - 72, y + h / 2);
      spawnPickup(PICKUP_SHIELD, x + w / 2 - 13, y + h / 2);
      spawnPickup(PICKUP_RAPID, x + w / 2 + 46, y + h / 2);
    } else dropPickup(x + w / 2, y + h / 2);
  }

  function hitPlayer(enemy) {
    enemy.active = false;
    state.damageFlash = Math.max(state.damageFlash, player.shield > 0 ? 0.24 : 0.5);
    state.shake = Math.max(state.shake, player.shield > 0 ? 7 : 13);
    shockwave(player.x + player.width / 2, player.y + player.height / 2, player.shield > 0 ? PALETTE_SHIELD : '#ff617e', 128);
    if (player.shield > 0) {
      player.shield -= 1;
      player.invulnerable = PLAYER.shieldInvulnerable;
      burst(player.x + player.width / 2, player.y, PALETTE_SHIELD, 12, 200);
      return;
    }
    player.invulnerable = PLAYER.invulnerable;
    state.lives -= 1;
    state.combo = 1;
    state.comboTimer = 0;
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
    } else if (pickup.kind === PICKUP_RAPID) {
      player.rapid = PICKUP.rapidSeconds;
      burst(pickup.x, pickup.y, '#b197fc', 10, 170);
    } else {
      player.magnet = PICKUP.magnetSeconds;
      burst(pickup.x, pickup.y, '#7cf5c8', 10, 170);
    }
    shockwave(pickup.x + PICKUP.size / 2, pickup.y + PICKUP.size / 2,
      ['#ffd43b', '#74c0fc', '#b197fc', '#7cf5c8'][pickup.kind], 52);
  }

  function stepShockwaves(dt) {
    for (const ring of shockwaves) {
      if (!ring.active) continue;
      ring.life = Math.max(0, ring.life - dt);
      ring.radius = 6 + (ring.maxRadius - 6) * (1 - ring.life / ring.maxLife);
      ring.active = ring.life > 0;
    }
  }

  /**
   * One fixed step. `direction` is -1, 0 or 1 (left, still, right). With `harmless` set (the title
   * screen's backdrop) a few drones drift down as decoration: no waves, no bullets, no touching.
   */
  function step(dt, direction, harmless) {
    if (state.lives === 0 && !harmless) return 0;
    let events = 0;
    state.elapsed += dt;
    state.shake = Math.max(0, state.shake - dt * 24);
    if (state.gridPulse > 0) state.gridPulse = Math.max(0, state.gridPulse - dt);
    if (state.damageFlash > 0) state.damageFlash = Math.max(0, state.damageFlash - dt * 2.1);
    if (state.announcer.life > 0) state.announcer.life = Math.max(0, state.announcer.life - dt);
    if (state.hitstop > 0) {
      // A short freeze on impacts: effects crawl, the world waits, then the action resumes.
      state.hitstop = Math.max(0, state.hitstop - dt);
      stepParticles(dt * 0.34);
      stepFloats(dt * 0.34);
      stepShockwaves(dt * 0.5);
      for (const enemy of enemies) if (enemy.active && enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt);
      return 0;
    }

    player.x = Math.min(FIELD.width - player.width, Math.max(0, player.x + direction * PLAYER.speed * dt));
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.rapid > 0) player.rapid = Math.max(0, player.rapid - dt);
    if (player.magnet > 0) player.magnet = Math.max(0, player.magnet - dt);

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
      events |= stepBullets(dt);
    }

    stepEnemies(dt);
    if (!harmless) events |= stepEnemyShots(dt);
    if (stepPickups(dt)) events |= EVENT_PICKUP;
    stepParticles(dt);
    stepFloats(dt);
    stepShockwaves(dt);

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
      if (spawnFromQueue(kind) === null) {
        state.spawnQueue.unshift(kind);
        return;
      }
      const interval = Math.max(0.3, 0.9 - state.wave * 0.03);
      state.spawnTimer = interval + random() * interval * 0.6;
    }
  }

  function stepBullets(dt) {
    let events = 0;
    for (let index = 0; index < bullets.length; index += 1) {
      const bullet = bullets[index];
      if (!bullet.active) continue;
      bullet.age += dt;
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
          if (enemy.kind === ENEMY_BOSS) {
            state.shake = Math.max(state.shake, 4.5);
            state.hitstop = Math.max(state.hitstop, 0.028);
          }
          if (enemy.hp <= 0) {
            killEnemy(enemy);
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    return events;
  }

  function stepEnemies(dt) {
    for (let index = 0; index < enemies.length; index += 1) {
      const enemy = enemies[index];
      if (!enemy.active) continue;
      if (enemy.kind === ENEMY_BOSS) {
        enemy.phase += dt * 0.8;
        enemy.x = (FIELD.width - enemy.w) / 2 + Math.sin(enemy.phase) * 290;
        enemy.y = Math.min(BOSS.hoverY, enemy.y + enemy.vy * dt);
        enemy.fireTimer -= dt;
        if (enemy.y >= BOSS.hoverY && enemy.fireTimer <= 0) {
          if (enemy.pattern === 0) {
            enemy.fireTimer = Math.max(0.55, BOSS.fireInterval - state.wave * 0.015);
            const aim = Math.atan2(player.y - enemy.y - enemy.h, player.x + player.width / 2 - enemy.x - enemy.w / 2);
            for (let ray = -2; ray <= 2; ray += 1) {
              const shot = enemyShots.find((item) => !item.active);
              if (!shot) break;
              Object.assign(shot, { active: true, x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h,
                vx: Math.cos(aim + ray * 0.21) * BOSS.shotSpeed, vy: Math.sin(aim + ray * 0.21) * BOSS.shotSpeed });
            }
          } else {
            enemy.fireTimer = Math.max(0.85, BOSS.fireInterval * 1.55 - state.wave * 0.01);
            const base = enemy.phase * 0.65;
            for (let ray = 0; ray < BOSS.radialShots; ray += 1) {
              const shot = enemyShots.find((item) => !item.active);
              if (!shot) break;
              const angle = base + ray * Math.PI * 2 / BOSS.radialShots;
              Object.assign(shot, { active: true, x: enemy.x + enemy.w / 2, y: enemy.y + enemy.h * 0.7,
                vx: Math.cos(angle) * BOSS.radialSpeed, vy: Math.sin(angle) * BOSS.radialSpeed });
            }
          }
        }
        if (enemy.pattern === 1 && enemy.y >= BOSS.hoverY) {
          enemy.summonTimer -= dt;
          if (enemy.summonTimer <= 0) {
            enemy.summonTimer = Math.max(2.4, BOSS.summonInterval - state.wave * 0.012);
            for (const side of [-1, 0, 1]) {
              const mini = spawnEnemy(ENEMY_MINI, enemy.x + enemy.w / 2 + side * 86, enemy.y + enemy.h * 0.55);
              if (mini !== null) {
                mini.vx = side * 70;
                mini.vy = ENEMIES[ENEMY_MINI].vy;
              }
            }
            shockwave(enemy.x + enemy.w / 2, enemy.y + enemy.h * 0.6, '#a78bfa', 120);
          }
        }
      } else if (enemy.kind === ENEMY_WEAVER) {
        enemy.phase += dt * 3.2;
        enemy.x = enemy.baseX + Math.sin(enemy.phase) * ENEMIES[ENEMY_WEAVER].amp;
        enemy.y += enemy.vy * dt;
      } else if (enemy.kind === ENEMY_SPLITTER) {
        enemy.phase += dt * 2.4;
        enemy.x = enemy.baseX + Math.sin(enemy.phase) * 28;
        enemy.y += enemy.vy * dt;
      } else if (enemy.kind === ENEMY_DASHER) {
        enemy.timer -= dt;
        if (enemy.mode === 0) {
          enemy.y += enemy.vy * dt;
          if (enemy.timer <= 0 && enemy.y < player.y - 150) {
            enemy.mode = 1;
            enemy.timer = DASHER.telegraph;
          } else if (enemy.y >= player.y - 150) {
            enemy.timer = Math.max(enemy.timer, 0.25);
          }
        } else if (enemy.mode === 1) {
          if (enemy.timer <= 0) {
            enemy.mode = 2;
            enemy.timer = DASHER.lungeTime;
            const deltaX = player.x + player.width / 2 - (enemy.x + enemy.w / 2);
            enemy.vx = Math.max(-DASHER.lungeSpeed, Math.min(DASHER.lungeSpeed, deltaX / DASHER.lungeTime));
            enemy.vy = DASHER.lungeSpeed;
            state.shake = Math.max(state.shake, 2.5);
          }
        } else if (enemy.mode === 2) {
          enemy.x += enemy.vx * dt;
          enemy.y += enemy.vy * dt;
          if (enemy.timer <= 0) {
            enemy.mode = 3;
            enemy.vy = ENEMIES[ENEMY_DASHER].vy * 0.7;
          }
        } else {
          enemy.x += enemy.vx * dt * 0.25;
          enemy.y += enemy.vy * dt;
        }
      } else {
        enemy.x += enemy.vx * dt;
        if (enemy.x < 0) {
          enemy.x = 0;
          enemy.vx = Math.abs(enemy.vx);
        } else if (enemy.x + enemy.w > FIELD.width) {
          enemy.x = FIELD.width - enemy.w;
          enemy.vx = -Math.abs(enemy.vx);
        }
        enemy.y += enemy.vy * dt;
      }
      if (enemy.flash > 0) enemy.flash = Math.max(0, enemy.flash - dt);
    }
  }

  function stepEnemyShots(dt) {
    let events = 0;
    for (const shot of enemyShots) {
      if (!shot.active) continue;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (shot.x < -24 || shot.x > FIELD.width + 24 || shot.y > FIELD.height + 24) shot.active = false;
      if (player.invulnerable === 0 && state.lives > 0 && overlaps(shot.x - 5, shot.y - 5, 10, 10, player.x, player.y, player.width, player.height)) {
        hitPlayer(shot);
        events |= EVENT_HIT;
        if (state.lives === 0) events |= EVENT_OVER;
      }
    }
    return events;
  }

  function stepPickups(dt) {
    let collected = false;
    for (let index = 0; index < pickups.length; index += 1) {
      const pickup = pickups[index];
      if (!pickup.active) continue;
      let pulled = false;
      if (player.magnet > 0) {
        const px = player.x + player.width / 2;
        const py = player.y + player.height / 2;
        const dx = px - (pickup.x + PICKUP.size / 2);
        const dy = py - (pickup.y + PICKUP.size / 2);
        const distance = Math.hypot(dx, dy);
        if (distance > 2 && distance < PICKUP.magnetRadius) {
          pickup.x += dx / distance * PICKUP.magnetSpeed * dt;
          pickup.y += dy / distance * PICKUP.magnetSpeed * dt;
          pulled = true;
        }
      }
      if (!pulled) pickup.y += PICKUP.speed * dt;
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
