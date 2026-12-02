// Browser-native Canvas renderer. Screen furniture never shares a zone with combat or camera shake.
import { BULLET, COMBO, ENEMIES, FIELD, FONT, LAYOUT, LIVES, PALETTE, PICKUP } from './config.js';
import {
  ENEMY_BOSS, ENEMY_BOMBER, ENEMY_DART, ENEMY_DASHER, ENEMY_DRONE, ENEMY_MINI, ENEMY_SPLITTER, ENEMY_TANK, ENEMY_WEAVER,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CYAN = '#67efff';
const WHITE = '#eefaff';
const MUTED = '#91a8c5';
const INK = '#070e1b';
const PINK = '#ff617e';
function starLayer(count, seed, speed, size, alpha, color) {
  return Array.from({ length: count }, (_, i) => ({
    x: (i * 7919 + seed * 109) % 1277,
    y: (i * 3571 + seed * 41) % 510,
    speed,
    size,
    alpha: alpha * (0.72 + (i % 5) * 0.07),
    color,
  }));
}
const STAR_LAYERS = [
  starLayer(64, 1, 7, 1, 0.26, '#68809f'),
  starLayer(40, 3, 16, 1, 0.42, '#8aacd5'),
  starLayer(20, 7, 29, 2, 0.66, '#cfe4ff'),
];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size = 18, color = WHITE, align = 'left', weight = 600) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(String(value), x, y);
  }

  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function poly(points, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function plate(x, y, w, h, fill, stroke = '#20364d', cut = 10) {
    poly([x + cut, y, x + w, y, x + w, y + h - cut, x + w - cut, y + h, x, y + h, x, y + cut], fill, stroke, 1);
  }

  function circle(x, y, r, fill, stroke, width = 2) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function glow(x, y, r, color, alpha = 0.3) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'transparent');
    ctx.globalAlpha = alpha;
    circle(x, y, r, gradient);
    ctx.globalAlpha = 1;
  }

  function drawBackdrop(state) {
    const elapsed = state.elapsed;
    ctx.fillStyle = '#070d19';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Hard clipping is deliberate: nebula pixels can never reach the central combat corridor.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, LAYOUT.arena.y, LAYOUT.nebulaEdge, LAYOUT.arena.height);
    ctx.rect(FIELD.width - LAYOUT.nebulaEdge, LAYOUT.arena.y, LAYOUT.nebulaEdge, LAYOUT.arena.height);
    ctx.clip();
    glow(-45, 310 + Math.sin(elapsed * 0.2) * 25, 280, '#076177', 0.48);
    glow(1335, 460 + Math.cos(elapsed * 0.16) * 24, 300, '#74335d', 0.4);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, LAYOUT.arena.y, FIELD.width, LAYOUT.arena.height);
    ctx.clip();
    // The grid pulses once when a wave begins, then settles back into the quiet floor.
    const pulse = Math.max(0, Math.min(1, state.gridPulse / 1.4));
    for (let x = 32; x < FIELD.width; x += 64) line(x, 164, x, 678, '#101d2e');
    for (let y = 164; y < 680; y += 64) line(0, y, FIELD.width, y, '#101d2e');
    if (pulse > 0) {
      ctx.globalAlpha = pulse * 0.5;
      for (let x = 32; x < FIELD.width; x += 64) line(x, 164, x, 678, '#2b6d8a');
      for (let y = 164; y < 680; y += 64) line(0, y, FIELD.width, y, '#25617d');
      ctx.globalAlpha = 1;
    }
    // Three parallax layers drift at different speeds so the arena feels alive.
    for (const layer of STAR_LAYERS) {
      for (let index = 0; index < layer.length; index += 1) {
        const star = layer[index];
        const y = 164 + ((star.y + elapsed * star.speed) % 510);
        const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 2.1 + index * 1.7);
        ctx.globalAlpha = star.alpha * twinkle;
        ctx.fillStyle = star.color;
        ctx.fillRect(star.x, y, star.size, star.size);
        if (star.size === 2) {
          ctx.globalAlpha = star.alpha * twinkle * 0.3;
          ctx.fillRect(star.x - 3, y, 8, 1);
          ctx.fillRect(star.x, y - 3, 1, 8);
        }
      }
    }
    ctx.globalAlpha = 1;
    for (let y = 182; y < 662; y += 32) {
      line(12, y, y % 64 === 22 ? 28 : 20, y, '#315067');
      line(1252, y, 1268, y, '#315067');
    }
    ctx.restore();
    line(28, 164, 1252, 164, '#1c344a');
    line(28, 678, 1252, 678, '#274559');
  }

  function drawEnemy(e, elapsed) {
    if (e.kind === ENEMY_BOSS) { drawBoss(e, elapsed); return; }
    const { x, y, w, h, kind } = e;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const color = ENEMIES[kind].color;
    glow(cx, cy, w * 0.95, color, 0.18);
    line(cx, y - 16, cx, y - 3, color, 2);
    if (kind === ENEMY_DRONE) {
      poly([x, y, cx, y + 6, x + w, y, cx + 9, y + h - 6, cx, y + h, cx - 9, y + h - 6], '#361c2d', color);
      poly([cx - 7, y + 8, cx + 7, y + 8, cx, y + h - 5], color);
      line(x + 3, y + 2, cx - 9, y + 10, '#ffb7aa', 2);
      line(x + w - 3, y + 2, cx + 9, y + 10, '#ffb7aa', 2);
    } else if (kind === ENEMY_DART) {
      poly([cx, y, x + w, y + h - 5, cx + 3, y + h - 11, cx, y + h, cx - 3, y + h - 11, x, y + h - 5], '#38213d', color);
      line(cx, y + 7, cx, y + h - 9, '#ffe6ff', 3);
    } else if (kind === ENEMY_TANK) {
      plate(x, y + 6, w, h - 12, '#172e49', color, 8);
      plate(x + 9, y, w - 18, h, '#16283b', color, 9);
      ctx.fillStyle = color;
      ctx.fillRect(x + 3, y + 15, 5, 16);
      ctx.fillRect(x + w - 8, y + 15, 5, 16);
      poly([cx, cy - 11, cx + 11, cy, cx, cy + 11, cx - 11, cy], '#85d9ff', '#d2f8ff');
    } else if (kind === ENEMY_WEAVER) {
      poly([cx, y, x + w, cy, cx, y + h, x, cy], '#16332c', color);
      poly([cx, y + 8, cx + 8, cy, cx, y + h - 8, cx - 8, cy], color, '#daffca', 1);
      line(x - 5, cy - 5, x - 5, cy + 5, color);
      line(x + w + 5, cy - 5, x + w + 5, cy + 5, color);
    } else if (kind === ENEMY_BOMBER) {
      circle(cx, cy, w / 2, '#332d18', color, 3);
      circle(cx, cy, w / 2 - 6, null, '#8e7734', 1);
      poly([cx, cy - 8, cx + 8, cy, cx, cy + 8, cx - 8, cy], '#ffeaa1');
      for (let i = 0; i < 4; i += 1) {
        const angle = i * Math.PI / 2 + elapsed;
        line(cx + Math.cos(angle) * 19, cy + Math.sin(angle) * 19, cx + Math.cos(angle) * 26, cy + Math.sin(angle) * 26, color, 2);
      }
    } else if (kind === ENEMY_SPLITTER) {
      poly([cx, y, x + w, y + h * 0.3, x + w * 0.78, y + h, cx, y + h - 3, x + w * 0.22, y + h, x, y + h * 0.3], '#2b1b3f', color, 3);
      circle(cx, cy, w * 0.19, '#5a2d7a', '#f0d5ff', 1);
      for (let shard = 0; shard < 3; shard += 1) {
        const angle = shard * Math.PI * 2 / 3 + elapsed * 1.6;
        circle(cx + Math.cos(angle) * 11, cy + Math.sin(angle) * 11, 3, color);
      }
      line(cx - 14, y + h - 4, cx, y + h + 7, color, 2);
      line(cx + 14, y + h - 4, cx, y + h + 7, color, 2);
    } else if (kind === ENEMY_DASHER) {
      poly([cx, y, x + w, y + h * 0.5, cx + w * 0.22, y + h, cx - w * 0.22, y + h, x, y + h * 0.5], '#3a2a14', color, 2);
      line(cx, y + 7, cx, y + h - 7, '#ffe6b0', 2);
      if (e.mode === 1) {
        const warn = 0.5 + 0.5 * Math.sin(elapsed * 22);
        ctx.globalAlpha = 0.55 + warn * 0.45;
        circle(cx, cy, w * 0.95, null, '#ffb26b', 2);
        line(x - 14, cy, x - 4, cy, '#ffb26b', 2);
        line(x + w + 4, cy, x + w + 14, cy, '#ffb26b', 2);
        ctx.globalAlpha = 1;
      } else if (e.mode === 2) {
        for (let trail = 1; trail <= 3; trail += 1) {
          line(cx - enemyTrail(trail), y - trail * 7, cx + enemyTrail(trail), y - trail * 4, '#ffd08a', 2);
        }
      }
    } else if (kind === ENEMY_MINI) {
      poly([cx, y, x + w, cy, cx, y + h, x, cy], '#402039', color, 2);
      line(cx, y + 4, cx, y + h - 4, '#ffe6ff', 2);
    }
    if (e.maxHp > 1) {
      ctx.fillStyle = '#223248';
      ctx.fillRect(x, y - 8, w, 3);
      ctx.fillStyle = color;
      ctx.fillRect(x, y - 8, w * e.hp / e.maxHp, 3);
    }
    if (e.flash > 0) {
      ctx.save();
      ctx.globalAlpha = e.flash / 0.09;
      line(cx - 12, cy, cx + 12, cy, WHITE, 3);
      line(cx, cy - 12, cx, cy + 12, WHITE, 3);
      ctx.restore();
    }
  }

  function enemyTrail(step) {
    return step * 2.5;
  }

  function drawBoss(e, elapsed) {
    const { x, y, w, h } = e;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const prime = e.pattern === 1;
    const accent = prime ? '#a78bfa' : PINK;
    const accent2 = prime ? '#7cf5c8' : '#ff9aab';
    glow(cx, cy, 130, accent, prime ? 0.26 : 0.2);
    circle(cx, cy, 72, null, prime ? '#3d2a54' : '#54223d', 1);
    ctx.strokeStyle = prime ? '#6f5b96' : '#963a57';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 72, elapsed * 0.4, elapsed * 0.4 + 1.4);
    ctx.arc(cx, cy, 72, elapsed * 0.4 + Math.PI, elapsed * 0.4 + Math.PI + 1.4);
    ctx.stroke();
    poly([x, y + 12, x + 78, y + 23, cx, y, x + w - 78, y + 23, x + w, y + 12,
      x + w - 15, y + 75, x + w - 70, y + 92, cx + 32, y + h, cx - 32, y + h, x + 70, y + 92, x + 15, y + 75], prime ? '#241b38' : '#301b30', accent, 3);
    poly([x + 13, y + 23, x + 76, y + 34, x + 91, y + 70, x + 26, y + 62], prime ? '#382a58' : '#542438', prime ? '#8b7bff' : '#d9496c');
    poly([x + w - 13, y + 23, x + w - 76, y + 34, x + w - 91, y + 70, x + w - 26, y + 62], prime ? '#382a58' : '#542438', prime ? '#8b7bff' : '#d9496c');
    for (const wing of [x + 28, x + w - 60]) {
      line(wing, y + 39, wing + 32, y + 44, accent2, 4);
      line(wing + 5, y + 49, wing + 29, y + 53, accent, 2);
    }
    poly([cx, y + 10, cx + 52, cy, cx + 30, y + h - 8, cx - 30, y + h - 8, cx - 52, cy], '#121d30', accent2, 2);
    glow(cx, cy, 48, accent, 0.55);
    circle(cx, cy, 27, prime ? '#3f2a68' : '#68263d', prime ? '#c9b6ff' : '#ff8ca1', 3);
    poly([cx, cy - 23, cx + 16, cy, cx, cy + 25, cx - 16, cy], prime ? '#8b7bff' : '#ff6584', '#ffe3db', 2);
    line(cx, cy - 12, cx, cy + 12, '#fff5d9', 5);
    if (prime) {
      ctx.strokeStyle = '#7cf5c8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 88, -elapsed * 1.3, -elapsed * 1.3 + 1.1);
      ctx.arc(cx, cy, 88, Math.PI - elapsed * 1.3, Math.PI - elapsed * 1.3 + 1.1);
      ctx.stroke();
      for (let dot = 0; dot < 3; dot += 1) {
        const angle = elapsed * 0.9 + dot * Math.PI * 2 / 3;
        circle(cx + Math.cos(angle) * 88, cy + Math.sin(angle) * 88, 4, '#c9b6ff');
      }
    }
    for (const gunX of [cx - 73, cx + 73]) {
      plate(gunX - 9, y + 78, 18, 32, '#142338', prime ? '#8b7bff' : '#e47b92', 4);
      ctx.fillStyle = prime ? '#b9a8ff' : '#ffb68f';
      ctx.fillRect(gunX - 4, y + 100, 8, 12);
    }
    if (e.flash > 0) {
      line(cx - 35, cy, cx + 35, cy, WHITE, 3);
      line(cx, cy - 35, cx, cy + 35, WHITE, 3);
    }
  }

  function drawShip(x, y, w, h, elapsed = 0, shield = false) {
    const cx = x + w / 2;
    glow(cx, y + h / 2, w, CYAN, 0.24);
    const flame = 13 + Math.sin(elapsed * 42) * 5;
    poly([cx - 10, y + h - 5, cx, y + h + flame, cx + 10, y + h - 5], '#2b91ca');
    poly([cx - 4, y + h - 5, cx, y + h + flame - 4, cx + 4, y + h - 5], '#c4ffff');
    poly([cx, y, cx + 12, y + 23, x + w, y + h, cx + 9, y + h - 7, cx, y + h - 1,
      cx - 9, y + h - 7, x, y + h, cx - 12, y + 23], '#17415b', CYAN, 2);
    poly([cx, y + 6, cx + 7, y + 30, cx, y + 35, cx - 7, y + 30], '#e0ffff');
    line(x + 7, y + h - 4, cx - 12, y + 27, '#b4faff', 3);
    line(x + w - 7, y + h - 4, cx + 12, y + 27, '#b4faff', 3);
    if (shield) {
      circle(cx, y + h / 2, w * 0.72, null, '#6dcfff', 2);
      circle(cx, y + h / 2, w * 0.8, null, '#234d70', 1);
    }
  }

  function pickupIcon(kind, cx, cy, size = 16) {
    const color = [PALETTE.gem, '#83d5ff', '#c7a1ff', '#7cf5c8'][kind];
    if (kind === 0) {
      poly([cx, cy - size, cx + size * 0.7, cy, cx, cy + size, cx - size * 0.7, cy], color, '#fff4bd', 1);
      line(cx, cy - size + 3, cx - size * 0.35, cy, '#fffbe0', 2);
    } else if (kind === 1) {
      poly([cx - size * 0.7, cy - size * 0.7, cx, cy - size, cx + size * 0.7, cy - size * 0.7,
        cx + size * 0.6, cy + size * 0.3, cx, cy + size, cx - size * 0.6, cy + size * 0.3], '#18334a', color, 2);
      poly([cx, cy - size * 0.6, cx, cy + size * 0.55, cx + size * 0.37, cy + size * 0.1, cx + size * 0.42, cy - size * 0.4], color);
    } else if (kind === 2) {
      poly([cx + 4, cy - size, cx - size * 0.7, cy + 2, cx - 1, cy + 2, cx - 4, cy + size,
        cx + size * 0.7, cy - 3, cx + 1, cy - 3], color, '#f2dfff', 1);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, size * 0.24);
      ctx.beginPath();
      ctx.arc(cx, cy + 1, size * 0.62, Math.PI, 0);
      ctx.stroke();
      line(cx - size * 0.62, cy + 1, cx - size * 0.62, cy + size * 0.55, color, Math.max(2, size * 0.24));
      line(cx + size * 0.62, cy + 1, cx + size * 0.62, cy + size * 0.55, color, Math.max(2, size * 0.24));
      ctx.fillStyle = '#eafff8';
      ctx.fillRect(cx - size * 0.66, cy + size * 0.5, size * 0.1, size * 0.1);
      ctx.fillRect(cx + size * 0.58, cy + size * 0.5, size * 0.1, size * 0.1);
    }
  }

  function drawPickup(p, elapsed) {
    const cx = p.x + PICKUP.size / 2;
    const cy = p.y + PICKUP.size / 2;
    const color = [PALETTE.gem, '#83d5ff', '#c7a1ff', '#7cf5c8'][p.kind];
    glow(cx, cy, 38, color, 0.26);
    plate(cx - 23, cy - 23, 46, 46, '#101c2b', color, 8);
    pickupIcon(p.kind, cx, cy, 14);
    ctx.globalAlpha = 0.35;
    line(cx - 10, cy - 31 - Math.sin(elapsed * 4) * 2, cx + 10, cy - 31 - Math.sin(elapsed * 4) * 2, color);
    ctx.globalAlpha = 1;
  }

  function drawCombat(state) {
    for (const ring of state.shockwaves) {
      if (!ring.active) continue;
      ctx.globalAlpha = ring.life / ring.maxLife * 0.85;
      circle(ring.x, ring.y, ring.radius, null, ring.color, 2 + ring.life * 3);
      ctx.globalAlpha *= 0.35;
      circle(ring.x, ring.y, ring.radius * 0.78, null, '#fffbdd', 1);
      ctx.globalAlpha = 1;
    }
    for (const bullet of state.bullets) {
      if (!bullet.active) continue;
      const length = Math.min(82, 20 + bullet.age * BULLET.speed);
      const gradient = ctx.createLinearGradient(0, bullet.y, 0, bullet.y + length);
      gradient.addColorStop(0, '#ffd978aa');
      gradient.addColorStop(1, '#ffd97800');
      ctx.fillStyle = gradient;
      ctx.fillRect(bullet.x - 1, bullet.y, BULLET.width + 2, length);
      ctx.fillStyle = '#fff9c5';
      ctx.fillRect(bullet.x + 1, bullet.y, BULLET.width - 2, BULLET.height);
      glow(bullet.x + 3, bullet.y + 8, 14, '#ffe9a6', 0.34);
    }
    for (const shot of state.enemyShots) {
      if (!shot.active) continue;
      line(shot.x - shot.vx * 0.11, shot.y - shot.vy * 0.11, shot.x, shot.y, '#a9405b', 3);
      glow(shot.x, shot.y, 17, PINK, 0.38);
      circle(shot.x, shot.y, 5, '#ff7d88', '#ffddc4', 1);
    }
    for (const enemy of state.enemies) if (enemy.active) drawEnemy(enemy, state.elapsed);
    for (const pickup of state.pickups) if (pickup.active) drawPickup(pickup, state.elapsed);
    const p = state.player;
    if (!(p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0 && p.shield === 0)) {
      drawShip(p.x, p.y, p.width, p.height, state.elapsed, p.shield > 0);
      if (p.rapid > 0) {
        ctx.strokeStyle = '#bc98ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x + p.width / 2, p.y + p.height / 2, 53, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      if (state.bullets.some((b) => b.active && b.y > p.y - 110)) {
        glow(p.x + p.width / 2, p.y - 4, 23, '#ffe8a6', 0.55);
        line(p.x + p.width / 2, p.y - 15, p.x + p.width / 2, p.y + 2, '#fff3c9', 3);
      }
    }
    for (const particle of state.particles) {
      if (!particle.active) continue;
      ctx.globalAlpha = Math.min(1, particle.life / particle.maxLife * 1.5);
      line(particle.x - particle.vx * 0.026, particle.y - particle.vy * 0.026,
        particle.x, particle.y, particle.color, Math.max(1.5, particle.size * 0.55));
      ctx.fillStyle = '#fff2d4';
      ctx.fillRect(particle.x, particle.y, particle.size * 0.5, particle.size * 0.5);
    }
    ctx.globalAlpha = 1;
    for (const f of state.floats) {
      if (!f.active) continue;
      ctx.globalAlpha = Math.min(1, f.life / f.maxLife * 1.5);
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.font = `800 21px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.strokeText(f.text, f.x, f.y);
      text(f.text, f.x, f.y, 21, '#ffe59c', 'center', 800);
    }
    ctx.globalAlpha = 1;
    const announcer = state.announcer;
    if (announcer && announcer.life > 0 && announcer.text) {
      const fade = Math.min(1, announcer.life * 2.4);
      const pop = 0.86 + Math.min(1, (announcer.maxLife - announcer.life) * 7) * 0.2;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(640, 298);
      ctx.scale(pop, pop);
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.font = `900 92px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.strokeText(announcer.text, 0, 0);
      text(announcer.text, 0, 0, 92, WHITE, 'center', 900);
      text(announcer.sub, 0, 33, 18, '#ffc7d3', 'center', 800);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  function drawDamageFlash(state) {
    const strength = Math.min(0.62, state.damageFlash * 1.5);
    if (strength <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(LAYOUT.arena.x, LAYOUT.arena.y, LAYOUT.arena.width, LAYOUT.arena.height);
    ctx.clip();
    const gradient = ctx.createRadialGradient(640, 421, 150, 640, 421, 620);
    gradient.addColorStop(0, 'rgba(255,32,64,0)');
    gradient.addColorStop(0.6, 'rgba(255,32,64,0)');
    gradient.addColorStop(1, 'rgba(255,32,64,' + strength.toFixed(3) + ')');
    ctx.fillStyle = gradient;
    ctx.fillRect(LAYOUT.arena.x, LAYOUT.arena.y, LAYOUT.arena.width, LAYOUT.arena.height);
    ctx.strokeStyle = 'rgba(255,80,105,' + (strength * 0.8).toFixed(3) + ')';
    ctx.lineWidth = 5;
    ctx.strokeRect(LAYOUT.arena.x + 3, LAYOUT.arena.y + 3, LAYOUT.arena.width - 6, LAYOUT.arena.height - 6);
    ctx.restore();
  }

  function drawHud(state) {
    ctx.fillStyle = '#0c1625';
    ctx.fillRect(0, 0, FIELD.width, LAYOUT.hud.height);
    ctx.fillStyle = CYAN;
    ctx.fillRect(28, 19, 4, 47);
    text('NEON SWARM', 44, 29, 14, CYAN, 'left', 800);
    text(String(state.score).padStart(7, '0'), 42, 66, 34, WHITE, 'left', 800);
    for (const x of [300, 594, 900]) line(x, 18, x, 67, '#25364c');
    text('SECTOR', 332, 29, 13, MUTED);
    text('WAVE ' + String(state.wave).padStart(2, '0'), 330, 65, 30, WHITE, 'left', 800);
    // Combo stays wholly inside its dedicated top-row box, regardless of banner or boss state.
    ctx.save();
    ctx.beginPath();
    ctx.rect(LAYOUT.combo.x, LAYOUT.combo.y, LAYOUT.combo.width, LAYOUT.combo.height);
    ctx.clip();
    text('KILL CHAIN', 628, 29, 13, MUTED);
    text('x' + state.combo, 624, 68, 43, state.combo > 1 ? PINK : MUTED, 'left', 800);
    ctx.fillStyle = '#263044';
    ctx.fillRect(728, 40, 124, 5);
    ctx.fillStyle = PINK;
    ctx.fillRect(728, 40, 124 * Math.max(0, state.comboTimer / COMBO.window), 5);
    const nextMilestone = state.combo < 5 ? 5 : state.combo < 10 ? 10 : 20;
    text(state.combo === COMBO.max ? 'MAX COMBO' : 'CHAIN TO x' + nextMilestone, 728, 66, 12, state.combo === COMBO.max ? '#ffb1bd' : MUTED);
    ctx.restore();
    text('HULL INTEGRITY', 936, 29, 13, MUTED);
    for (let i = 0; i < LIVES; i += 1) {
      poly([936 + i * 32, 44, 958 + i * 32, 44, 954 + i * 32, 64, 932 + i * 32, 64], i < state.lives ? CYAN : '#243246');
    }
    text(String(state.lives).padStart(2, '0'), 1101, 65, 30, state.lives ? WHITE : PINK, 'right', 800);
    text('AUTO', 1252, 29, 13, CYAN, 'right');
    text('FIRE ON', 1252, 63, 16, WHITE, 'right', 700);
    line(0, 83, FIELD.width, 83, '#2b465f');
  }

  function drawStatus(state) {
    const boss = state.enemies.find((e) => e.active && e.kind === ENEMY_BOSS);
    const zone = LAYOUT.banner;
    ctx.save();
    ctx.beginPath(); ctx.rect(zone.x, zone.y, zone.width, zone.height); ctx.clip();
    plate(zone.x, zone.y, zone.width, zone.height, boss ? '#2b1829' : '#0e2031', boss ? '#87344e' : '#28516a');
    ctx.fillStyle = boss ? PINK : CYAN;
    ctx.fillRect(zone.x, zone.y + 10, 3, 28);
    const label = boss ? 'BOSS WAVE ' : state.waveBanner > 0 ? 'INCOMING WAVE ' : 'WAVE ';
    text(label + String(state.wave).padStart(2, '0'), zone.x + 20, zone.y + 32, 24, boss ? '#ff9aae' : CYAN, 'left', 800);
    ctx.restore();
    if (boss) {
      const b = LAYOUT.boss;
      plate(b.x, b.y, b.width, b.height, '#151928', '#5e3047');
      const prime = boss.pattern === 1;
      text(prime ? 'SENTINEL PRIME' : 'SENTINEL', b.x + 18, b.y + 21, 14, prime ? '#c9b6ff' : '#ff9aae', 'left', 800);
      text((prime ? 'RADIAL' : 'CLASS ') + String(state.wave).padStart(2, '0'), b.x + b.width - 18, b.y + 21, 12, MUTED, 'right');
      ctx.fillStyle = prime ? '#272040' : '#332133';
      ctx.fillRect(b.x + 18, b.y + 30, b.width - 36, 7);
      ctx.fillStyle = prime ? '#a78bfa' : PINK;
      ctx.fillRect(b.x + 18, b.y + 30, (b.width - 36) * Math.max(0, boss.hp / boss.maxHp), 7);
    } else {
      text(state.waveBanner > 0 ? 'CLEAR THE SECTOR. KEEP THE CHAIN.' : 'CLOSE-RANGE KILLS SCORE DOUBLE', 1252, 130, 14, MUTED, 'right');
    }
  }

  function drawFooter(state) {
    text('A / D  MOVE', 28, 706, 13, MUTED);
    text('P  PAUSE', 183, 706, 13, MUTED);
    if (state.player.shield > 0) {
      pickupIcon(1, 514, 700, 10); text('SHIELD', 534, 706, 12, '#83d5ff');
    }
    if (state.player.rapid > 0) {
      pickupIcon(2, 667, 700, 10); text('RAPID ' + state.player.rapid.toFixed(1) + 's', 687, 706, 12, '#c7a1ff');
    }
    if (state.player.magnet > 0) {
      pickupIcon(3, 842, 700, 10); text('MAGNET ' + state.player.magnet.toFixed(1) + 's', 862, 706, 12, '#7cf5c8');
    }
    text('BOSS EVERY 5 WAVES', 1252, 706, 13, MUTED, 'right');
  }

  function keycap(x, y, w, h, label, accent = CYAN) {
    plate(x, y, w, h, '#102434', accent, 6);
    text(label, x + w / 2, y + h / 2 + 5, 15, WHITE, 'center', 800);
  }

  function drawTitle(best, elapsed) {
    ctx.fillStyle = '#070d19d9';
    ctx.fillRect(0, 0, 1280, 720);
    plate(156, 64, 968, 580, '#0b1626f2', '#29485e', 26);
    ctx.fillStyle = '#070d19';
    ctx.fillRect(540, 630, 200, 34);
    line(200, 108, 298, 108, CYAN, 3);
    line(982, 108, 1080, 108, PINK, 3);
    text('S U R V I V E   T H E   S I G N A L', 640, 114, 16, CYAN, 'center', 700);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
    glow(640, 238, 265, '#2ec6ee', 0.09 + pulse * 0.09);
    glow(640, 300, 170, '#ff4d8d', 0.05 + pulse * 0.07);
    text('NEON', 640, 220, 94, WHITE, 'center', 900);
    text('SWARM', 640, 312, 94, CYAN, 'center', 900);
    line(500 - pulse * 18, 330, 780 + pulse * 18, 330, '#2f6f8f', 2);
    text('ONE SHIP. ENDLESS WAVES.', 640, 358, 20, '#c1d5e9', 'center', 700);
    text('Chain kills to x20. Face a boss every five waves.', 640, 389, 16, MUTED, 'center', 500);
    const labels = ['GEM', 'SHIELD', 'RAPID', 'MAGNET'];
    for (let i = 0; i < 4; i += 1) {
      const x = 424 + i * 144;
      pickupIcon(i, x, 431, 13);
      text(labels[i], x + 20, 437, 13, i === 3 ? '#7cf5c8' : '#c3d8e7');
    }
    plate(398, 464, 484, 56, '#143646', CYAN, 12);
    text('PRESS SPACE TO LAUNCH', 640, 501, 23, WHITE, 'center', 800);
    keycap(402, 538, 38, 28, 'A');
    keycap(446, 538, 38, 28, 'D');
    text('MOVE', 494, 557, 12, MUTED);
    keycap(574, 538, 120, 28, 'SPACE');
    text('FIRE / START', 706, 557, 12, MUTED);
    keycap(854, 538, 34, 28, 'P');
    text('PAUSE', 896, 557, 12, MUTED);
    plate(430, 588, 420, 44, '#0d2233', '#274a60', 10);
    text('HIGH SCORE', 456, 615, 13, MUTED, 'left');
    text(best.toLocaleString('en-US'), 824, 617, 19, WHITE, 'right', 800);
    drawShip(248, 300, 90, 64, elapsed, true);
    drawShip(943, 300, 90, 64, elapsed, false);
  }

  function drawOverlay(state, screen, best) {
    ctx.fillStyle = '#030911c4';
    ctx.fillRect(0, LAYOUT.arena.y, FIELD.width, FIELD.height - LAYOUT.arena.y);
    const over = screen === SCREEN_OVER;
    plate(312, 188, 656, 424, '#0b1728fa', over ? '#a84a64' : '#42718c', 20);
    text(over ? 'SIGNAL LOST' : 'SIGNAL HELD', 640, 231, 15, over ? '#ff9aae' : CYAN, 'center', 700);
    text(over ? 'GAME OVER' : 'PAUSED', 640, 301, 55, over ? WHITE : CYAN, 'center', 900);
    text(over ? 'FINAL SCORE' : 'THE SWARM CAN WAIT.', 640, 344, 15, MUTED, 'center');
    if (over) {
      text(state.score.toLocaleString('en-US'), 640, 404, 54, CYAN, 'center', 800);
      line(374, 431, 906, 431, '#29405a');
      text('BEST  ' + best.toLocaleString('en-US'), 382, 466, 17, '#c9dbea');
      text('WAVE  ' + String(state.wave).padStart(2, '0'), 898, 466, 17, '#c9dbea', 'right');
    } else {
      drawShip(609, 373, 62, 44, state.elapsed, true);
      text('Keep your chain alive.', 640, 469, 19, MUTED, 'center');
    }
    plate(374, 506, 532, 58, '#153446', CYAN, 10);
    text(over ? 'SPACE  /  TRY AGAIN' : 'P  /  RESUME', 640, 543, 23, WHITE, 'center', 800);
    if (over) text(state.kills + ' ELIMINATED  •  ' + state.bossesDefeated + ' BOSSES DOWN', 640, 591, 13, MUTED, 'center');
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#03070f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackdrop(state);
    // Clip before translating: explosions, floats and shake cannot paint into any HUD/status zone.
    ctx.save();
    ctx.beginPath();
    ctx.rect(LAYOUT.arena.x, LAYOUT.arena.y, LAYOUT.arena.width, LAYOUT.arena.height);
    ctx.clip();
    if (screen === SCREEN_PLAY) ctx.translate(Math.sin(state.elapsed * 113) * state.shake, Math.cos(state.elapsed * 97) * state.shake * 0.6);
    drawCombat(state);
    ctx.restore();
    if (screen === SCREEN_PLAY) drawDamageFlash(state);
    if (screen === SCREEN_TITLE) { drawTitle(best, state.elapsed); return; }
    drawHud(state);
    drawStatus(state);
    drawFooter(state);
    if (screen === SCREEN_OVER || screen === SCREEN_PAUSED) drawOverlay(state, screen, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
