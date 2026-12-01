// Drawing only: the world's state and the current screen in, pixels out. The camera shows a
// 1280x720 window of the world, centred on the player; the HUD is drawn in window space so it
// stays readable at any zoom. Flat shapes and canvas text, in the same palette as the HUD.
import { BUILD, FIELD, NIGHT_END, NIGHT_START, PALETTE, PLAYER, WOLF, WORLD } from './config.js';
import { KIND_BUSH, KIND_FLOWER, KIND_POND, KIND_ROCK, KIND_TREE, KIND_TUFT, objective } from './world.js';
import { FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const TAU = Math.PI * 2;
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function hashTile(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  return ((h * 1274126177) | 0) >>> 0;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: WORLD.width / 2, y: WORLD.height / 2 };
  const fonts = new Map();
  const labels = new Map();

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

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function label(prefix, value) {
    const key = prefix + value;
    if (!labels.has(key)) labels.set(key, prefix + value);
    return labels.get(key);
  }

  function circle(x, y, r, color) {
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, r, 0, TAU);
    context.fill();
  }

  function rect(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  // ---- world ----

  function drawGround(state) {
    const left = Math.max(0, Math.floor((camera.x - FIELD.width / 2) / 80) * 80);
    const top = Math.max(0, Math.floor((camera.y - FIELD.height / 2) / 80) * 80);
    const right = Math.min(WORLD.width, camera.x + FIELD.width / 2 + 80);
    const bottom = Math.min(WORLD.height, camera.y + FIELD.height / 2 + 80);
    for (let ty = top; ty < bottom; ty += 80) {
      for (let tx = left; tx < right; tx += 80) {
        const h = hashTile(tx / 80, ty / 80) % 3;
        rect(tx, ty, 80, 80, h === 0 ? PALETTE.grassA : h === 1 ? PALETTE.grassB : PALETTE.grassC);
        // A few grass blades per tile, fixed by the tile hash.
        context.fillStyle = 'rgba(0,0,0,0.12)';
        const blades = (hashTile(tx / 80 + 7, ty / 80 + 3) % 4) + 2;
        for (let b = 0; b < blades; b += 1) {
          const bx = tx + 12 + ((hashTile(tx + b * 31, ty + b * 17) % 56));
          const by = ty + 12 + ((hashTile(tx + b * 13, ty + b * 41) % 56));
          context.fillRect(bx, by, 2, 7);
        }
      }
    }
    // The world's edge: dark forest hemming the clearing in.
    context.strokeStyle = 'rgba(20, 40, 20, 0.9)';
    context.lineWidth = 26;
    context.strokeRect(13, 13, WORLD.width - 26, WORLD.height - 26);
  }

  function drawPond(r) {
    context.fillStyle = PALETTE.waterDeep;
    context.beginPath();
    context.ellipse(r.x, r.y, 150, 96, 0, 0, TAU);
    context.fill();
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.ellipse(r.x, r.y, 132, 80, 0, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(r.x - 20, r.y - 12, 60, 26, 0, 0.2, 2.4);
    context.stroke();
    context.beginPath();
    context.ellipse(r.x + 30, r.y + 18, 44, 18, 0, 0.4, 2.8);
    context.stroke();
  }

  function drawTree(r, time) {
    const sway = Math.sin(time * 0.9 + r.sway) * 2;
    context.fillStyle = PALETTE.trunk;
    context.fillRect(r.x - 5, r.y - 6, 10, 22);
    const pine = r.variant !== 2;
    if (pine) {
      context.fillStyle = PALETTE.pineDark;
      context.beginPath();
      context.moveTo(r.x + sway - 30, r.y - 6);
      context.lineTo(r.x + sway, r.y - 62);
      context.lineTo(r.x + sway + 30, r.y - 6);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.pine;
      context.beginPath();
      context.moveTo(r.x + sway - 22, r.y - 22);
      context.lineTo(r.x + sway, r.y - 74);
      context.lineTo(r.x + sway + 22, r.y - 22);
      context.closePath();
      context.fill();
    } else {
      circle(r.x + sway - 16, r.y - 34, 20, PALETTE.oakDark);
      circle(r.x + sway + 16, r.y - 34, 20, PALETTE.oakDark);
      circle(r.x + sway, r.y - 48, 24, PALETTE.oak);
      circle(r.x + sway - 8, r.y - 30, 16, PALETTE.oak);
    }
    if (r.hp < r.maxHp) {
      context.fillStyle = '#fff';
      context.font = `bold 15px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('✕'.repeat(r.maxHp - r.hp), r.x, r.y - 78);
    }
  }

  function drawRock(r) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.moveTo(r.x - 26, r.y + 8);
    context.lineTo(r.x - 18, r.y - 20);
    context.lineTo(r.x + 8, r.y - 26);
    context.lineTo(r.x + 26, r.y + 2);
    context.lineTo(r.x + 12, r.y + 10);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.moveTo(r.x - 18, r.y - 14);
    context.lineTo(r.x + 4, r.y - 20);
    context.lineTo(r.x + 18, r.y - 2);
    context.lineTo(r.x - 6, r.y + 4);
    context.closePath();
    context.fill();
    if (r.hp < r.maxHp) {
      context.fillStyle = '#fff';
      context.font = `bold 15px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('✕'.repeat(r.maxHp - r.hp), r.x, r.y - 34);
    }
  }

  function drawBush(r) {
    circle(r.x - 12, r.y - 8, 14, PALETTE.bush);
    circle(r.x + 12, r.y - 8, 14, PALETTE.bush);
    circle(r.x, r.y - 16, 16, '#356b31');
    if (r.regrow <= 0) {
      circle(r.x - 10, r.y - 18, 5, PALETTE.berry);
      circle(r.x + 8, r.y - 22, 5, PALETTE.berry);
      circle(r.x + 2, r.y - 10, 5, PALETTE.berry);
      circle(r.x - 2, r.y - 26, 4, '#e87a95');
    }
  }

  function drawTuft(r) {
    context.strokeStyle = PALETTE.fiber;
    context.lineWidth = 3;
    context.beginPath();
    for (let i = -2; i <= 2; i += 1) {
      context.moveTo(r.x + i * 6, r.y + 4);
      context.lineTo(r.x + i * 7, r.y - 14 - Math.abs(i) * -2);
    }
    context.stroke();
  }

  function drawFence(f) {
    context.strokeStyle = PALETTE.fence;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(f.x - 16, f.y + 12);
    context.lineTo(f.x + 16, f.y - 14);
    context.moveTo(f.x + 16, f.y + 12);
    context.lineTo(f.x - 16, f.y - 14);
    context.stroke();
    context.strokeStyle = '#6b4f2c';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(f.x - 18, f.y + 2);
    context.lineTo(f.x + 18, f.y + 2);
    context.stroke();
  }

  function drawFire(f, time) {
    // Stone ring.
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      circle(f.x + Math.cos(a) * 20, f.y + Math.sin(a) * 14, 5, PALETTE.rockDark);
    }
    if (f.fuel <= 0) {
      context.fillStyle = '#2c2c2c';
      context.beginPath();
      context.ellipse(f.x, f.y, 12, 6, 0, 0, TAU);
      context.fill();
      return;
    }
    const flick = Math.sin(time * 9 + f.x) * 3 + Math.sin(time * 17) * 2;
    context.fillStyle = PALETTE.fireOut;
    context.beginPath();
    context.moveTo(f.x - 14, f.y + 4);
    context.quadraticCurveTo(f.x - 6, f.y - 26 - flick, f.x, f.y - 34 - flick);
    context.quadraticCurveTo(f.x + 8, f.y - 24 - flick, f.x + 14, f.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(f.x - 9, f.y + 4);
    context.quadraticCurveTo(f.x - 3, f.y - 18 - flick, f.x, f.y - 24 - flick);
    context.quadraticCurveTo(f.x + 4, f.y - 16 - flick, f.x + 9, f.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.ellipse(f.x, f.y - 2, 4.5, 8 + flick * 0.4, 0, 0, TAU);
    context.fill();
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return;
    // Shadow and a soft ring so the player is easy to find in a busy frame.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 16, 6, 0, 0, TAU);
    context.fill();
    context.strokeStyle = 'rgba(242, 201, 76, 0.55)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(p.x, p.y + 10, 22, 9, 0, 0, TAU);
    context.stroke();
    // Cloak body.
    context.fillStyle = PALETTE.playerDark;
    context.beginPath();
    context.moveTo(p.x - 13, p.y + 12);
    context.quadraticCurveTo(p.x - 15, p.y - 8 + bob, p.x, p.y - 12 + bob);
    context.quadraticCurveTo(p.x + 15, p.y - 8 + bob, p.x + 13, p.y + 12);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(p.x, p.y - 2 + bob, 10, 0, TAU);
    context.fill();
    // Face and hood.
    circle(p.x + p.faceX * 4, p.y - 4 + bob, 7, '#f0c98f');
    context.fillStyle = '#3a2a1a';
    circle(p.x + p.faceX * 6, p.y - 6 + bob, 1.6, '#3a2a1a');
    // Axe: held at the side, swung in an arc while attacking.
    const swing = p.swing > 0 ? 1 - p.swing / 0.28 : 0;
    const axeAngle = p.swingAngle - 1.4 + swing * 2.4;
    const hx = p.x + Math.cos(axeAngle) * 20;
    const hy = p.y + Math.sin(axeAngle) * 20 + bob;
    context.strokeStyle = '#8a6b3f';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(p.x + p.faceX * 8, p.y + 2 + bob);
    context.lineTo(hx, hy);
    context.stroke();
    context.fillStyle = '#c9ced6';
    context.beginPath();
    context.arc(hx, hy, 6, 0, TAU);
    context.fill();
  }

  function drawWolf(w, time) {
    const bob = Math.sin(time * 6 + w.phase) * 2;
    const s = 1.18; // Wolves read bigger than the player at a glance.
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(w.x, w.y + 12, 15 * s, 5 * s, 0, 0, TAU);
    context.fill();
    const dir = w.x < camera.x + 200 ? 1 : -1;
    // Body, head, ears, tail.
    context.fillStyle = WOLF.health > 0 ? PALETTE.wolf : PALETTE.wolf;
    context.beginPath();
    context.ellipse(w.x, w.y + bob, 18 * s, 11 * s, 0, 0, TAU);
    context.fill();
    circle(w.x + dir * 18 * s, w.y - 4 + bob, 10 * s, PALETTE.wolfDark);
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(w.x + dir * 14 * s, w.y - 12 + bob);
    context.lineTo(w.x + dir * 18 * s, w.y - 20 * s + bob);
    context.lineTo(w.x + dir * 22 * s, w.y - 11 + bob);
    context.closePath();
    context.fill();
    // Tail.
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(w.x - dir * 17 * s, w.y + bob);
    context.quadraticCurveTo(w.x - dir * 28 * s, w.y - 6 + bob, w.x - dir * 26 * s, w.y - 14 + bob);
    context.stroke();
    // Eyes glow red at night.
    circle(w.x + dir * 21 * s, w.y - 6 + bob, 2.6, PALETTE.wolfEye);
    circle(w.x + dir * 16 * s, w.y - 7 + bob, 2, PALETTE.wolfEye);
    if (w.health < WOLF.health) {
      rect(w.x - 16, w.y - 30, 32, 5, 'rgba(0,0,0,0.5)');
      rect(w.x - 16, w.y - 30, 32 * (w.health / WOLF.health), 5, PALETTE.hp);
    }
  }

  function drawParticles(state) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      circle(p.x, p.y, p.size, p.color);
    }
    context.globalAlpha = 1;
  }

  function drawRain(state) {
    context.strokeStyle = 'rgba(180, 200, 230, 0.4)';
    context.lineWidth = 2;
    context.beginPath();
    for (let i = 0; i < 40; i += 1) {
      const x = ((i * 173 + state.elapsed * 900) % (FIELD.width + 40)) - 20 + camera.x - FIELD.width / 2;
      const y = ((i * 97 + state.elapsed * 1400) % (FIELD.height + 40)) - 20 + camera.y - FIELD.height / 2;
      context.moveTo(x, y);
      context.lineTo(x - 8, y + 18);
    }
    context.stroke();
  }

  function drawLighting(state, daylight) {
    const dark = 1 - daylight;
    if (dark <= 0.02 && !state.raining) return;
    context.save();
    context.fillStyle = state.raining ? 'rgba(10, 14, 34, 0.5)' : PALETTE.night;
    context.globalAlpha = state.raining ? 0.55 : dark;
    context.fillRect(camera.x - FIELD.width / 2, camera.y - FIELD.height / 2, FIELD.width, FIELD.height);
    context.restore();
    // Warm pools of light around each lit fire and a small one around the player.
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (let i = 0; i < state.fires.length; i += 1) {
      const f = state.fires[i];
      if (f.fuel <= 0) continue;
      const g = context.createRadialGradient(f.x, f.y, 10, f.x, f.y, BUILD.campfireLight);
      g.addColorStop(0, 'rgba(255, 170, 60, 0.34)');
      g.addColorStop(0.6, 'rgba(255, 140, 40, 0.14)');
      g.addColorStop(1, 'rgba(255, 120, 30, 0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(f.x, f.y, BUILD.campfireLight, 0, TAU);
      context.fill();
    }
    const p = state.player;
    const g = context.createRadialGradient(p.x, p.y, 8, p.x, p.y, 150);
    g.addColorStop(0, 'rgba(200, 210, 255, 0.12)');
    g.addColorStop(1, 'rgba(200, 210, 255, 0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(p.x, p.y, 150, 0, TAU);
    context.fill();
    context.restore();
  }

  // ---- HUD ----

  function bar(x, y, w, h, frac, fill, back, labelText, valueText) {
    rect(x, y, w, h, back);
    if (frac > 0) rect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4, fill);
    context.strokeStyle = 'rgba(0,0,0,0.55)';
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(labelText, x + 10, y + h / 2 + 1, 17, '#fff', 'left', 'middle');
    text(valueText, x + w - 10, y + h / 2 + 1, 17, '#fff', 'right', 'middle');
  }

  function clockDial(cx, cy, time) {
    circle(cx, cy, 34, 'rgba(0,0,0,0.45)');
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, cy, 34, 0, TAU);
    context.stroke();
    // Day arc (top) and night arc (bottom).
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 5;
    context.beginPath();
    context.arc(cx, cy, 28, Math.PI * (1 + NIGHT_START), Math.PI * (1 + NIGHT_END), false);
    context.stroke();
    context.strokeStyle = '#7a86c8';
    context.beginPath();
    context.arc(cx, cy, 28, Math.PI * (1 + NIGHT_END), Math.PI * (1 + NIGHT_START + 1), false);
    context.stroke();
    // The sun/moon marker rides the dial.
    const a = Math.PI * (1 + time);
    const mx = cx + Math.cos(a) * 28;
    const my = cy + Math.sin(a) * 28;
    const night = time >= NIGHT_START && time < NIGHT_END;
    circle(mx, my, 9, night ? '#dfe6ff' : PALETTE.gold);
    if (night) circle(mx + 3, my - 2, 7, 'rgba(0,0,0,0.45)');
  }

  function invIcon(kind, x, y) {
    if (kind === 'wood') {
      rect(x - 11, y - 5, 22, 10, '#8a6b3f');
      rect(x - 11, y - 5, 22, 4, '#a8874f');
      circle(x + 11, y, 5, '#c9a86a');
    } else if (kind === 'stone') {
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x - 10, y + 7);
      context.lineTo(x - 7, y - 9);
      context.lineTo(x + 6, y - 10);
      context.lineTo(x + 11, y + 4);
      context.closePath();
      context.fill();
    } else if (kind === 'berry') {
      circle(x - 5, y - 3, 6, PALETTE.berry);
      circle(x + 6, y + 2, 6, '#e87a95');
      circle(x + 1, y - 8, 4, '#e87a95');
    } else if (kind === 'fiber') {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 3;
      context.beginPath();
      for (let i = -2; i <= 2; i += 1) {
        context.moveTo(x + i * 5, y + 8);
        context.lineTo(x + i * 6, y - 9);
      }
      context.stroke();
    } else {
      context.fillStyle = '#c98f5f';
      context.beginPath();
      context.ellipse(x, y, 11, 7, -0.4, 0, TAU);
      context.fill();
      circle(x + 9, y - 6, 3, '#f2ead8');
    }
  }

  function drawHud(state, daylightValue) {
    const p = state.player;
    const inv = state.inventory;
    // Top-left: health and hunger.
    rect(16, 14, 300, 86, PALETTE.panel);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(16, 14, 300, 86);
    bar(28, 26, 276, 24, p.health / PLAYER.maxHealth, PALETTE.hp, PALETTE.hpBack, 'HEALTH', label('', Math.ceil(p.health)));
    bar(28, 58, 276, 24, p.hunger / PLAYER.maxHunger, PALETTE.food, PALETTE.foodBack, 'HUNGER', label('', Math.ceil(p.hunger)));
    // Top-centre: day + clock.
    const dayText = `DAY ${state.day}`;
    text(dayText, FIELD.width / 2, 30, 26, PALETTE.text, 'center', 'top');
    const phase = state.night ? 'NIGHT — wolves hunt' : state.time < 0.15 ? 'DAWN' : state.time > 0.45 ? 'DUSK' : 'DAYLIGHT';
    text(phase, FIELD.width / 2, 58, 16, state.night ? '#ffb3ad' : PALETTE.muted, 'center', 'top');
    clockDial(FIELD.width / 2 + 150, 46, state.time);
    // Top-right: score and nights.
    rect(FIELD.width - 316, 14, 300, 86, PALETTE.panel);
    context.strokeRect(FIELD.width - 316, 14, 300, 86);
    text(`SCORE ${state.score}`, FIELD.width - 28, 38, 22, PALETTE.gold, 'right', 'top');
    text(`Nights survived ${state.nightsSurvived}  •  Wolves down ${state.wolvesDown}`, FIELD.width - 28, 66, 16, PALETTE.muted, 'right', 'top');
    // Objective line under the clock.
    text(objective(state), FIELD.width / 2, 108, 17, '#e8d8a8', 'center', 'top');
    // Bottom-centre: inventory hotbar.
    const slots = [
      ['wood', inv.wood],
      ['stone', inv.stone],
      ['berry', inv.berry],
      ['fiber', inv.fiber],
      ['meat', inv.meat],
    ];
    const slotW = 86;
    const totalW = slots.length * slotW + (slots.length - 1) * 8;
    let sx = (FIELD.width - totalW) / 2;
    const sy = FIELD.height - 66;
    const names = { wood: 'WOOD', stone: 'STONE', berry: 'BERRY', fiber: 'FIBER', meat: 'MEAT' };
    for (let i = 0; i < slots.length; i += 1) {
      rect(sx, sy, slotW, 54, PALETTE.panel);
      context.strokeStyle = PALETTE.panelEdge;
      context.lineWidth = 2;
      context.strokeRect(sx, sy, slotW, 54);
      invIcon(slots[i][0], sx + 24, sy + 27);
      text(String(slots[i][1]), sx + 44, sy + 27, 22, PALETTE.text, 'left', 'middle');
      text(names[slots[i][0]], sx + slotW / 2, sy + 48, 11, PALETTE.muted, 'center', 'middle');
      sx += slotW + 8;
    }
    // Controls hint, bottom-left, two short lines so it never runs under the hotbar.
    text('WASD move  •  Click chop / attack  •  E gather  •  F eat', 16, FIELD.height - 34, 13, PALETTE.muted, 'left', 'bottom');
    text('B campfire  •  V spike fence  •  P pause', 16, FIELD.height - 16, 13, PALETTE.muted, 'left', 'bottom');
    // Toast message.
    if (state.messageTimer > 0 && state.message) {
      const w = context.measureText(state.message).width + 36;
      context.font = `bold 17px ${FONT}`;
      const mw = context.measureText(state.message).width + 36;
      rect((FIELD.width - mw) / 2, FIELD.height - 132, mw, 34, PALETTE.panel);
      context.strokeStyle = PALETTE.panelEdge;
      context.strokeRect((FIELD.width - mw) / 2, FIELD.height - 132, mw, 34);
      text(state.message, FIELD.width / 2, FIELD.height - 115, 17, PALETTE.text, 'center', 'middle');
      void w;
    }
    // Low-health vignette.
    if (p.health < 30) {
      const g = context.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 200, FIELD.width / 2, FIELD.height / 2, 620);
      g.addColorStop(0, 'rgba(200,0,0,0)');
      g.addColorStop(1, `rgba(200,0,0,${0.35 * (1 - p.health / 30)})`);
      context.fillStyle = g;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 46, PALETTE.gold, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.text, 'center');
  }

  /** Paint one frame: the world through the camera, then the HUD or a panel. */
  function draw(state, screen, best, daylightValue) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Camera follows the player, clamped to the world.
    camera.x = Math.max(FIELD.width / 2, Math.min(WORLD.width - FIELD.width / 2, state.player.x));
    camera.y = Math.max(FIELD.height / 2, Math.min(WORLD.height - FIELD.height / 2, state.player.y));
    const ox = view.x - (camera.x - FIELD.width / 2) * view.scale;
    const oy = view.y - (camera.y - FIELD.height / 2) * view.scale;
    context.setTransform(view.scale, 0, 0, view.scale, ox, oy);
    drawGround(state);
    // Depth order: everything standing on the ground sorts by its feet.
    const drawables = [];
    for (let i = 0; i < state.resources.length; i += 1) {
      const r = state.resources[i];
      if (r.kind === KIND_POND) drawPond(r);
      else if (r.kind === KIND_FLOWER) {
        circle(r.x, r.y, 4, PALETTE.flower);
        circle(r.x + 6, r.y + 3, 3, '#f2c94c');
      } else drawables.push({ y: r.y, draw: () => {
        if (r.kind === KIND_TREE) drawTree(r, state.elapsed);
        else if (r.kind === KIND_ROCK) drawRock(r);
        else if (r.kind === KIND_BUSH) drawBush(r);
        else drawTuft(r);
      } });
    }
    for (let i = 0; i < state.fences.length; i += 1) {
      const f = state.fences[i];
      drawables.push({ y: f.y, draw: () => drawFence(f) });
    }
    for (let i = 0; i < state.fires.length; i += 1) {
      const f = state.fires[i];
      drawables.push({ y: f.y, draw: () => drawFire(f, state.elapsed) });
    }
    for (let i = 0; i < state.wolves.length; i += 1) {
      const w = state.wolves[i];
      drawables.push({ y: w.y, draw: () => drawWolf(w, state.elapsed) });
    }
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, state.elapsed) });
    drawables.sort((a, b) => a.y - b.y);
    for (let i = 0; i < drawables.length; i += 1) drawables[i].draw();
    drawParticles(state);
    drawLighting(state, daylightValue);
    if (state.raining) drawRain(state);
    // HUD in window space.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'EMBER VALE',
        [
          'A survival game: gather by day, survive the night.',
          'Chop trees, break rocks, pick emberberries —',
          'build a campfire before dark, or the wolves will find you.',
          `Best: ${best} night${best === 1 ? '' : 's'} survived`,
        ],
        'Press Space or click to start',
      );
      return;
    }
    drawHud(state, daylightValue);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The vale waits for you.', 'Your fire keeps burning.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        state.overReason === 'starved' ? 'You starved' : 'The wolves got you',
        [
          `You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} and ${state.nightsSurvived} night${state.nightsSurvived === 1 ? '' : 's'}.`,
          `Gathered ${state.gathered} resources  •  Built ${state.built} things  •  Wolves down ${state.wolvesDown}`,
          `Final score ${state.score}  •  Best ${best} night${best === 1 ? '' : 's'}`,
        ],
        'Press Space or click to try again',
      );
    } else if (screen === SCREEN_WON) {
      drawPanel(
        'You survived!',
        [
          `Three nights in Ember Vale — and dawn still finds you standing.`,
          `Score ${state.score}  •  Gathered ${state.gathered}  •  Built ${state.built}`,
          'The vale is yours now. Keep playing, if you like.',
        ],
        'Press Space to keep surviving',
      );
    }
  }

  /** Convert a field-space point (mouse) to a world point through the camera. */
  function fieldToWorld(fx, fy) {
    return { x: camera.x - FIELD.width / 2 + fx, y: camera.y - FIELD.height / 2 + fy };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, fieldToWorld };
}
