import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_OVER } from '../game/src/world.js';
import { COMBO, FIELD, LIVES, STEP } from '../game/src/config.js';
import { autopilot } from '../game/src/shots.js';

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
  assert.equal(a.state.score, b.state.score);
  assert.equal(a.state.wave, b.state.wave);
  assert.deepEqual(a.state.player.x, b.state.player.x);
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
