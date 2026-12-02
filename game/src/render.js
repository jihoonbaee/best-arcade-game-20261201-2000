// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Flat neon
// shapes, canvas text for the HUD, and the wave banner. Text that holds a number is rebuilt only
// when the number changes, so a frame allocates nothing.
import { BULLET, COMBO, ENEMIES, FIELD, FONT, LIVES, PALETTE, PICKUP, WAVE } from './config.js';
import { ENEMY_BOMBER, ENEMY_DART, ENEMY_DRONE, ENEMY_TANK, ENEMY_WEAVER, PICKUP_GEM, PICKUP_RAPID, PICKUP_SHIELD } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 80 };
const LIFE_SIZE = 18;
const LIFE_GAP = 9;
const COMBO_BAR = { width: 130, height: 6 };
const PICKUP_SIZE = PICKUP.size;
const BULLET_WIDTH = BULLET.width;
const BULLET_HEIGHT = BULLET.height;
const WAVE_BANNER = WAVE.banner;

/** A small fixed starfield so the backdrop is never empty, and is always the same. */
const STARS = (() => {
  const stars = [];
  for (let index = 0; index < 90; index += 1) {
    const seed = index * 2654435761 % 4294967296;
    let t = seed ^ (seed >>> 15);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    let u = (t * 9301 + 49297) % 233280;
    const s = u / 233280;
    stars.push({ x: (r * 997) % FIELD.width, y: (s * 577) % FIELD.height, s: 1 + ((index * 7) % 3) });
  }
  return stars;
})();

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const comboLabel = cachedLabel('x');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawBackdrop(elapsed) {
    context.fillStyle = PALETTE.deep;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const NEBULA = [
      { cx: 0.2, cy: 0.3, r: 300, c: PALETTE.player, phase: 0.4 },
      { cx: 0.8, cy: 0.22, r: 250, c: PALETTE.banner, phase: 2.1 },
      { cx: 0.5, cy: 0.78, r: 340, c: PALETTE.gem, phase: 3.7 },
    ];
    for (const blob of NEBULA) {
      const cx = blob.cx * FIELD.width + Math.sin(elapsed * 0.18 + blob.phase) * 26;
      const cy = blob.cy * FIELD.height + Math.cos(elapsed * 0.14 + blob.phase) * 20;
      context.globalAlpha = 0.05 + 0.02 * Math.sin(elapsed * 1.2 + blob.phase);
      context.fillStyle = blob.c;
      context.beginPath();
      context.arc(cx, cy, blob.r, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(cx, cy, blob.r * 0.55, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 0.55 + 0.2 * Math.sin(elapsed * 1.8);
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 64) {
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
    }
    for (let y = 0; y <= FIELD.height; y += 64) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();
    context.globalAlpha = 1;
    context.fillStyle = '#9db4ff';
    for (const star of STARS) {
      context.globalAlpha = 0.35 + (star.s - 1) * 0.2;
      context.fillRect(star.x, star.y, star.s, star.s);
    }
    context.globalAlpha = 1;
  }

  function drawShip(ctx, x, y, w, h, fill, core) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = core;
    ctx.fillRect(x + w / 2 - 2, y + 8, 4, h - 12);
  }

  function drawEnemy(kind, x, y, w, h) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const color = ENEMIES[kind].color;
    if (kind === ENEMY_DRONE) {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(cx, y + h);
      context.lineTo(x, y);
      context.lineTo(x + w, y);
      context.closePath();
      context.fill();
    } else if (kind === ENEMY_DART) {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(cx, y + h);
      context.lineTo(x, y + h - 10);
      context.lineTo(cx, y);
      context.lineTo(x + w, y + h - 10);
      context.closePath();
      context.fill();
    } else if (kind === ENEMY_TANK) {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(cx, y);
      context.lineTo(x + w - 8, y + 6);
      context.lineTo(x + w, y + h / 2);
      context.lineTo(x + w - 8, y + h - 6);
      context.lineTo(cx, y + h);
      context.lineTo(x + 8, y + h - 6);
      context.lineTo(x, y + h / 2);
      context.lineTo(x + 8, y + 6);
      context.closePath();
      context.fill();
      context.fillStyle = '#0a0f1e';
      context.fillRect(cx - 6, cy - 6, 12, 12);
      context.fillStyle = '#e7f5ff';
      context.fillRect(cx - 2, cy - 2, 4, 4);
    } else if (kind === ENEMY_WEAVER) {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(cx, y);
      context.lineTo(x + w, cy);
      context.lineTo(cx, y + h);
      context.lineTo(x, cy);
      context.closePath();
      context.fill();
      context.fillStyle = '#0a0f1e';
      context.beginPath();
      context.moveTo(cx, y + 8);
      context.lineTo(cx + 7, cy);
      context.lineTo(cx, y + h - 8);
      context.lineTo(cx - 7, cy);
      context.closePath();
      context.fill();
    } else if (kind === ENEMY_BOMBER) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(cx, cy, w / 2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#0a0f1e';
      context.beginPath();
      context.arc(cx, cy, w / 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff3bf';
      context.fillRect(cx - 5, cy - 5, 10, 10);
    }
  }

  function drawPlayer(p) {
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0 && p.shield === 0) return;
    drawShip(context, p.x, p.y, p.width, p.height, PALETTE.player, PALETTE.playerCore);
    if (p.shield > 0) {
      context.strokeStyle = PALETTE.shield;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x + p.width / 2, p.y + p.height / 2, p.width / 2 + 6, 0, Math.PI * 2);
      context.stroke();
    }
    if (p.rapid > 0) {
      context.strokeStyle = PALETTE.rapid;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(p.x + p.width / 2, p.y + p.height / 2, p.width / 2 + 11, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawField(state) {
    drawBackdrop(state.elapsed);

    for (const pickup of state.pickups) {
      if (!pickup.active) continue;
      const cx = pickup.x + PICKUP_SIZE / 2;
      const cy = pickup.y + PICKUP_SIZE / 2;
      if (pickup.kind === PICKUP_GEM) {
        context.fillStyle = PALETTE.gem;
        context.beginPath();
        context.moveTo(cx, pickup.y);
        context.lineTo(pickup.x + PICKUP_SIZE, cy);
        context.lineTo(cx, pickup.y + PICKUP_SIZE);
        context.lineTo(pickup.x, cy);
        context.closePath();
        context.fill();
      } else if (pickup.kind === PICKUP_SHIELD) {
        context.fillStyle = PALETTE.shield;
        context.beginPath();
        context.arc(cx, cy, PICKUP_SIZE / 2 - 2, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = PALETTE.deep;
        context.beginPath();
        context.arc(cx, cy, 5, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = PALETTE.rapid;
        context.beginPath();
        context.moveTo(cx + 6, pickup.y);
        context.lineTo(pickup.x + PICKUP_SIZE, cy - 2);
        context.lineTo(cx + 2, cy - 2);
        context.lineTo(cx - 2, pickup.y + PICKUP_SIZE);
        context.lineTo(pickup.x + PICKUP_SIZE - 8, cy + 2);
        context.lineTo(cx + 8, cy + 2);
        context.closePath();
        context.fill();
      }
    }

    let firing = false;
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      if (bullet.y > state.player.y - 160) firing = true;
      context.fillStyle = PALETTE.bullet;
      context.fillRect(bullet.x, bullet.y, BULLET_WIDTH, BULLET_HEIGHT);
      context.globalAlpha = 0.35;
      context.fillRect(bullet.x + 1, bullet.y - 6, BULLET_WIDTH - 2, BULLET_HEIGHT + 6);
      context.globalAlpha = 1;
    }
    if (firing) {
      const noseX = state.player.x + state.player.width / 2;
      const noseY = state.player.y - 6;
      context.globalAlpha = 0.5;
      context.fillStyle = PALETTE.bullet;
      context.beginPath();
      context.arc(noseX, noseY, 10, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.9;
      context.fillRect(noseX - 2, noseY - 12, 4, 16);
      context.globalAlpha = 1;
    }

    for (const enemy of state.enemies) {
      if (!enemy.active) continue;
      const color = ENEMIES[enemy.kind].color;
      const cx = enemy.x + enemy.w / 2;
      const cy = enemy.y + enemy.h / 2;
      context.globalAlpha = 0.14;
      context.fillStyle = color;
      context.beginPath();
      context.arc(cx, cy, enemy.w * 0.95, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 0.08;
      context.fillRect(cx - 3, enemy.y - 10, 6, 10);
      context.fillRect(cx - 2, enemy.y - 17, 4, 7);
      if (enemy.flash > 0) {
        context.globalAlpha = Math.min(1, enemy.flash / 0.09);
        context.fillStyle = '#ffffff';
        context.fillRect(cx - 7, cy - 4, 3, 3);
        context.fillRect(cx + 5, cy + 3, 3, 3);
        context.fillRect(cx - 3, cy - 8, 3, 3);
        context.fillRect(cx + 2, cy + 6, 3, 3);
        context.fillRect(cx, cy - 1, 3, 3);
      }
      context.globalAlpha = 1;
      drawEnemy(enemy.kind, enemy.x, enemy.y, enemy.w, enemy.h);
    }

    drawPlayer(state.player);

    for (const particle of state.particles) {
      if (!particle.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      context.fillStyle = particle.color;
      context.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    context.globalAlpha = 1;

    for (const float of state.floats) {
      if (!float.active) continue;
      context.globalAlpha = Math.max(0, Math.min(1, float.life / float.maxLife));
      context.textBaseline = 'alphabetic';
      text(float.text, float.x, float.y, 22, PALETTE.gem, 'left');
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 20, 18, 26, PALETTE.text, 'left');
    text('WAVE ' + state.wave, FIELD.width / 2, 18, 26, PALETTE.text, 'center');
    if (state.combo > 1) {
      text(comboLabel(state.combo), FIELD.width / 2, 48, 30, PALETTE.banner, 'center');
      const fraction = Math.max(0, state.comboTimer / COMBO.window);
      context.fillStyle = PALETTE.grid;
      context.fillRect(FIELD.width / 2 - COMBO_BAR.width / 2, 84, COMBO_BAR.width, COMBO_BAR.height);
      context.fillStyle = PALETTE.banner;
      context.fillRect(FIELD.width / 2 - COMBO_BAR.width / 2, 84, COMBO_BAR.width * fraction, COMBO_BAR.height);
    }
    const firstLife = FIELD.width - 18 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('Lives', firstLife - 14, 18, 24, PALETTE.muted, 'right');
    for (let life = 0; life < LIVES; life += 1) {
      context.fillStyle = life < state.lives ? PALETTE.lives : PALETTE.grid;
      context.fillRect(firstLife + life * (LIFE_SIZE + LIFE_GAP), 24, LIFE_SIZE, LIFE_SIZE);
    }
  }

  function drawBanner(state, now) {
    if (state.waveBanner <= 0) return;
    const t = 1 - state.waveBanner / WAVE_BANNER;
    const fade = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
    context.globalAlpha = Math.max(0, Math.min(1, fade));
    context.textBaseline = 'alphabetic';
    text('WAVE ' + state.wave, FIELD.width / 2, 300, 88, PALETTE.banner, 'center');
    context.globalAlpha = Math.max(0, Math.min(1, fade * 0.6));
    context.fillStyle = PALETTE.banner;
    context.fillRect(FIELD.width / 2 - 160, 320, 320, 3);
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.player;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 92, 56, PALETTE.player, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gem, 'center');
  }

  const TITLE_LINES = ['Survive the swarm. Chain kills to build a x8 combo.', 'Close-range kills count double. Catch the pickups.', ''];
  const PAUSED_LINES = ['The swarm waits for no one, but it will wait for you.'];
  const OVER_LINES = ['', '', ''];

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[2] = bestLabel(best);
      drawPanel('NEON SWARM', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    drawBanner(state, 0);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      OVER_LINES[0] = finalLabel(state.score);
      OVER_LINES[1] = bestLabel(best);
      OVER_LINES[2] = 'Combo chain survived until wave ' + state.wave;
      drawPanel('GAME OVER', OVER_LINES, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
