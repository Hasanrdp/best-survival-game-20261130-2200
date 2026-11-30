// Drawing only: the world's state and the current screen in, pixels
// out. The island is painted in world coordinates under a camera that
// follows the player; the HUD and panels are painted in screen space.
// Night is a dark veil with holes punched out around every light — the
// player, a torch, a campfire — so the dark itself shows where safety is.

import {
  DAY_LENGTH,
  DAY_PHASES,
  FIRE,
  FONT,
  NIGHTS_TO_WIN,
  PALETTE,
  PLAYER,
  PLAYER_LIGHT,
  RECIPES,
  TORCH_LIGHT,
  VIEW,
  WORLD,
} from './config.js';
import {
  KIND_BUSH,
  KIND_GRASS,
  KIND_ROCK,
  KIND_TREE,
  darknessOf,
  islandDistance,
  phaseOf,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

const ISLAND = { cx: WORLD.width / 2, cy: WORLD.height / 2, rx: 1180, ry: 720 };

function hashCell(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (((h ^ (h >>> 16)) >>> 0) % 1000) / 1000;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightContext = lightCanvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, width: 0, height: 0, ratio: 1 };
  const camera = { x: 0, y: 0 };
  const fonts = new Map();

  function font(size, bold) {
    const key = `${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? '700 ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    lightCanvas.width = width;
    lightCanvas.height = height;
    view.width = width;
    view.height = height;
    view.ratio = ratio;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', bold = false) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function worldTransform() {
    context.setTransform(view.scale, 0, 0, view.scale, view.x - camera.x * view.scale, view.y - camera.y * view.scale);
  }

  function screenTransform() {
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
  }

  function updateCamera(player) {
    camera.x = Math.min(WORLD.width - VIEW.width, Math.max(0, player.x - VIEW.width / 2));
    camera.y = Math.min(WORLD.height - VIEW.height, Math.max(0, player.y - VIEW.height / 2));
  }

  function ellipse(cx, cy, rx, ry) {
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawWater(state) {
    const t = state.elapsed;
    context.fillStyle = PALETTE.waterDeep;
    context.fillRect(camera.x - 20, camera.y - 20, VIEW.width + 40, VIEW.height + 40);
    context.fillStyle = PALETTE.water;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 130, ISLAND.ry + 130);
    context.fillStyle = PALETTE.waterShallow;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx + 30, ISLAND.ry + 30);
    // Waves lapping the shore: small arcs riding the ellipse, animated.
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.lineWidth = 3;
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2;
      const wobble = Math.sin(t * 1.4 + i * 1.7) * 10;
      const x = ISLAND.cx + Math.cos(a) * (ISLAND.rx + 34 + wobble);
      const y = ISLAND.cy + Math.sin(a) * (ISLAND.ry + 34 + wobble * 0.6);
      if (x < camera.x - 40 || x > camera.x + VIEW.width + 40 || y < camera.y - 40 || y > camera.y + VIEW.height + 40) continue;
      context.beginPath();
      context.arc(x, y, 16 + Math.sin(t + i) * 4, a - 0.5, a + 0.5);
      context.stroke();
    }
  }

  function drawLand(state) {
    context.fillStyle = PALETTE.sand;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx, ISLAND.ry);
    context.fillStyle = PALETTE.sandWet;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 26, ISLAND.ry - 22);
    context.fillStyle = PALETTE.grass;
    ellipse(ISLAND.cx, ISLAND.cy, ISLAND.rx - 52, ISLAND.ry - 44);
    // Soft patches of lighter and darker grass, hashed per grid cell so
    // they never move between frames.
    const cell = 170;
    const x0 = Math.floor((camera.x - cell) / cell);
    const x1 = Math.floor((camera.x + VIEW.width + cell) / cell);
    const y0 = Math.floor((camera.y - cell) / cell);
    const y1 = Math.floor((camera.y + VIEW.height + cell) / cell);
    for (let gx = x0; gx <= x1; gx += 1) {
      for (let gy = y0; gy <= y1; gy += 1) {
        const h = hashCell(gx, gy);
        if (h < 0.45) continue;
        const px = gx * cell + hashCell(gx, gy + 9) * cell;
        const py = gy * cell + hashCell(gx + 4, gy) * cell;
        if (islandDistance(px, py) > 0.9) continue;
        context.fillStyle = h < 0.72 ? PALETTE.grassLight : PALETTE.grassDark;
        context.globalAlpha = 0.5;
        ellipse(px, py, 70 + h * 60, 44 + h * 36);
        context.globalAlpha = 1;
      }
    }
    // A worn dirt clearing where the castaway washed up.
    context.fillStyle = PALETTE.dirt;
    context.globalAlpha = 0.55;
    ellipse(ISLAND.cx, ISLAND.cy, 120, 84);
    context.globalAlpha = 1;
    for (const d of state.decor) {
      if (d.x < camera.x - 30 || d.x > camera.x + VIEW.width + 30 || d.y < camera.y - 30 || d.y > camera.y + VIEW.height + 30) continue;
      if (d.kind === 'tuft') {
        context.strokeStyle = PALETTE.grassLight;
        context.lineWidth = 2;
        for (let b = -1; b <= 1; b += 1) {
          context.beginPath();
          context.moveTo(d.x + b * 4, d.y);
          context.lineTo(d.x + b * 6, d.y - d.size - 3);
          context.stroke();
        }
      } else if (d.kind === 'flower') {
        context.fillStyle = d.shade < 0.5 ? '#e8e06a' : '#e87ab0';
        context.beginPath();
        context.arc(d.x, d.y - 3, 3.5, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = PALETTE.grassDark;
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(d.x, d.y);
        context.lineTo(d.x, d.y - 3);
        context.stroke();
      } else {
        context.fillStyle = PALETTE.rockDark;
        context.beginPath();
        context.arc(d.x, d.y, d.size * 0.6, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawResource(r, state) {
    if (r.gone) return;
    if (r.x < camera.x - 90 || r.x > camera.x + VIEW.width + 90 || r.y < camera.y - 90 || r.y > camera.y + VIEW.height + 90) return;
    const sway = Math.sin(state.elapsed * 1.2 + r.sway) * 2;
    const worn = r.hits / r.maxHits;
    if (r.kind === KIND_TREE) {
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(r.x - 6, r.y - 8, 12, 34);
      context.fillStyle = worn < 0.7 ? PALETTE.treeLeaf : PALETTE.treeLeafLight;
      context.beginPath();
      context.arc(r.x + sway, r.y - 26, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.treeLeaf;
      context.beginPath();
      context.arc(r.x - 16 + sway, r.y - 12, 20, 0, Math.PI * 2);
      context.arc(r.x + 16 + sway, r.y - 12, 20, 0, Math.PI * 2);
      context.fill();
      if (worn < 0.6) {
        context.strokeStyle = 'rgba(255,255,255,0.7)';
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(r.x - 12, r.y - 30);
        context.lineTo(r.x + 8, r.y - 18);
        context.stroke();
      }
    } else if (r.kind === KIND_ROCK) {
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(r.x - 24, r.y + 12);
      context.lineTo(r.x - 14, r.y - 18);
      context.lineTo(r.x + 10, r.y - 22);
      context.lineTo(r.x + 24, r.y + 12);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(r.x - 16, r.y + 8);
      context.lineTo(r.x - 10, r.y - 12);
      context.lineTo(r.x + 8, r.y - 14);
      context.lineTo(r.x + 16, r.y + 8);
      context.closePath();
      context.fill();
      if (worn < 0.6) {
        context.fillStyle = PALETTE.rockDark;
        context.beginPath();
        context.arc(r.x - 6, r.y - 4, 5, 0, Math.PI * 2);
        context.fill();
      }
    } else if (r.kind === KIND_BUSH) {
      context.fillStyle = PALETTE.berryLeaf;
      context.beginPath();
      context.arc(r.x, r.y - 6, 22, 0, Math.PI * 2);
      context.arc(r.x - 16, r.y + 4, 14, 0, Math.PI * 2);
      context.arc(r.x + 16, r.y + 4, 14, 0, Math.PI * 2);
      context.fill();
      const berries = Math.ceil(r.hits / r.maxHits * 5);
      context.fillStyle = PALETTE.berry;
      for (let i = 0; i < berries; i += 1) {
        const a = (i / 5) * Math.PI * 2 + r.sway;
        context.beginPath();
        context.arc(r.x + Math.cos(a) * 14, r.y - 6 + Math.sin(a) * 10, 4, 0, Math.PI * 2);
        context.fill();
      }
    } else {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2.5;
      for (let b = -2; b <= 2; b += 1) {
        context.beginPath();
        context.moveTo(r.x + b * 5, r.y + 6);
        context.quadraticCurveTo(r.x + b * 7, r.y - 8, r.x + b * 10, r.y - 14 - Math.abs(b));
        context.stroke();
      }
    }
  }

  function drawShelter(s, state) {
    context.fillStyle = 'rgba(0,0,0,0.25)';
    ellipse(s.x, s.y + 16, 52, 14);
    context.fillStyle = '#8a5a34';
    context.beginPath();
    context.moveTo(s.x - 52, s.y + 14);
    context.lineTo(s.x, s.y - 44);
    context.lineTo(s.x + 52, s.y + 14);
    context.closePath();
    context.fill();
    context.fillStyle = '#a9743f';
    context.beginPath();
    context.moveTo(s.x - 52, s.y + 14);
    context.lineTo(s.x, s.y - 44);
    context.lineTo(s.x - 6, s.y + 14);
    context.closePath();
    context.fill();
    context.fillStyle = '#241a12';
    context.beginPath();
    context.moveTo(s.x - 14, s.y + 14);
    context.lineTo(s.x, s.y - 18);
    context.lineTo(s.x + 14, s.y + 14);
    context.closePath();
    context.fill();
    context.strokeStyle = '#5d3a1e';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(s.x, s.y - 44);
    context.lineTo(s.x, s.y - 62);
    context.stroke();
    context.fillStyle = PALETTE.gold;
    context.beginPath();
    context.moveTo(s.x, s.y - 62);
    context.lineTo(s.x + 16, s.y - 56);
    context.lineTo(s.x, s.y - 50);
    context.closePath();
    context.fill();
  }

  function drawFire(f, state) {
    const flicker = Math.sin(state.elapsed * 11 + f.x) * 0.5 + Math.sin(state.elapsed * 23 + f.y) * 0.5;
    const glow = context.createRadialGradient(f.x, f.y, 8, f.x, f.y, 120);
    glow.addColorStop(0, 'rgba(255, 190, 60, 0.35)');
    glow.addColorStop(1, 'rgba(255, 190, 60, 0)');
    context.fillStyle = glow;
    context.fillRect(f.x - 120, f.y - 120, 240, 240);
    context.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(f.x + Math.cos(a) * 26, f.y + Math.sin(a) * 18, 6, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = PALETTE.treeTrunk;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(f.x - 16, f.y + 8);
    context.lineTo(f.x + 16, f.y - 4);
    context.moveTo(f.x + 16, f.y + 8);
    context.lineTo(f.x - 16, f.y - 4);
    context.stroke();
    const h = 30 + flicker * 3;
    context.fillStyle = PALETTE.fireOuter;
    context.beginPath();
    context.moveTo(f.x - 15, f.y + 4);
    context.quadraticCurveTo(f.x - 12, f.y - h, f.x + flicker * 3, f.y - h - 6);
    context.quadraticCurveTo(f.x + 12, f.y - h, f.x + 15, f.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(f.x - 9, f.y + 4);
    context.quadraticCurveTo(f.x - 7, f.y - h * 0.66, f.x + flicker * 2, f.y - h * 0.7);
    context.quadraticCurveTo(f.x + 7, f.y - h * 0.66, f.x + 9, f.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(f.x + flicker, f.y - 6, 6 + flicker, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(200, 200, 200, 0.35)';
    for (let i = 0; i < 3; i += 1) {
      const rise = ((state.elapsed * 22 + i * 26 + f.x) % 70);
      context.beginPath();
      context.arc(f.x + Math.sin(i * 2.4) * 8, f.y - 30 - rise, 5 + rise * 0.08, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawWolf(w, state) {
    const night = phaseOf(state.time) === 'night';
    context.fillStyle = 'rgba(0,0,0,0.28)';
    ellipse(w.x, w.y + 14, 24, 8);
    context.save();
    context.translate(w.x, w.y);
    context.rotate(w.angle);
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.ellipse(0, 0, 26, 15, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.moveTo(16, -10);
    context.lineTo(24, -18);
    context.lineTo(28, -6);
    context.closePath();
    context.moveTo(16, 10);
    context.lineTo(24, 18);
    context.lineTo(28, 6);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolf;
    context.beginPath();
    context.arc(26, 0, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.arc(32, 0, 6, 0, Math.PI * 2);
    context.fill();
    context.restore();
    const ex = w.x + Math.cos(w.angle) * 30;
    const ey = w.y + Math.sin(w.angle) * 30;
    const px = -Math.sin(w.angle);
    const py = Math.cos(w.angle);
    context.fillStyle = night ? PALETTE.wolfEye : '#3a2a1a';
    context.beginPath();
    context.arc(ex + px * 5, ey + py * 5, 2.6, 0, Math.PI * 2);
    context.arc(ex - px * 5, ey - py * 5, 2.6, 0, Math.PI * 2);
    context.fill();
    if (night) {
      const glow = context.createRadialGradient(ex, ey, 1, ex, ey, 26);
      glow.addColorStop(0, 'rgba(255, 77, 61, 0.65)');
      glow.addColorStop(1, 'rgba(255, 77, 61, 0)');
      context.fillStyle = glow;
      context.fillRect(ex - 26, ey - 26, 52, 52);
    }
    if (w.health < 4) {
      context.fillStyle = PALETTE.barBack;
      context.fillRect(w.x - 20, w.y - 30, 40, 5);
      context.fillStyle = PALETTE.barHealth;
      context.fillRect(w.x - 20, w.y - 30, 40 * (w.health / 4), 5);
    }
  }

  function drawPlayer(p, state) {
    const t = state.elapsed;
    const bob = Math.sin(t * 9) * 1.5;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    ellipse(p.x, p.y + 18, 20, 7);
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return;
    const moving = state.moving;
    context.save();
    context.translate(p.x, p.y + (moving ? bob : 0));
    context.fillStyle = PALETTE.playerPants;
    context.fillRect(-9, 2, 7, 14);
    context.fillRect(2, 2, 7, 14);
    context.fillStyle = PALETTE.playerShirt;
    context.beginPath();
    context.arc(0, -2, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(0, -20, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerHair;
    context.beginPath();
    context.arc(0, -22, 11, Math.PI, Math.PI * 2);
    context.fill();
    context.fillStyle = '#d9b96a';
    context.beginPath();
    context.ellipse(0, -22, 16, 5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#c9a854';
    context.beginPath();
    context.arc(0, -26, 7, Math.PI, Math.PI * 2);
    context.fill();
    if (p.spear) {
      const a = p.angle;
      const hx = Math.cos(a) * 16;
      const hy = Math.sin(a) * 16 - 4;
      context.strokeStyle = '#7a5a38';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(hx - Math.cos(a) * 22, hy - Math.sin(a) * 22);
      context.lineTo(hx + Math.cos(a) * 26, hy + Math.sin(a) * 26);
      context.stroke();
      context.fillStyle = '#c8ccd2';
      context.beginPath();
      context.moveTo(hx + Math.cos(a) * 34, hy + Math.sin(a) * 34);
      context.lineTo(hx + Math.cos(a) * 24 - Math.sin(a) * 4, hy + Math.sin(a) * 24 + Math.cos(a) * 4);
      context.lineTo(hx + Math.cos(a) * 24 + Math.sin(a) * 4, hy + Math.sin(a) * 24 - Math.cos(a) * 4);
      context.closePath();
      context.fill();
    }
    if (p.torch) {
      const a = p.angle + 0.9;
      const hx = Math.cos(a) * 18;
      const hy = Math.sin(a) * 18 - 2;
      context.strokeStyle = '#6b4a2b';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(hx, hy);
      context.lineTo(hx + 8, hy - 10);
      context.stroke();
      context.fillStyle = PALETTE.fireMid;
      context.beginPath();
      context.arc(hx + 8 + Math.sin(t * 13) * 1.5, hy - 14, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.arc(hx + 8, hy - 14, 3, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    if (p.swingTimer > 0) {
      const prog = 1 - p.swingTimer / 0.22;
      const a0 = p.swingAngle - 1.1 + prog * 2.2;
      context.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      context.lineWidth = 5;
      context.beginPath();
      context.arc(p.x, p.y - 4, p.spear ? 58 : 46, a0 - 0.5, a0 + 0.5);
      context.stroke();
    }
  }

  function drawRain(state) {
    if (!state.rain) return;
    context.strokeStyle = 'rgba(200, 220, 255, 0.28)';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 137 + state.elapsed * 700) % (VIEW.width + 60)) - 30;
      const y = ((i * 251 + state.elapsed * 1500) % (VIEW.height + 60)) - 30;
      context.moveTo(x + camera.x, y + camera.y);
      context.lineTo(x + camera.x - 6, y + camera.y + 16);
    }
    context.stroke();
  }

  function drawClouds(state) {
    context.fillStyle = 'rgba(255, 255, 255, 0.10)';
    for (const c of state.clouds) {
      if (c.x + c.scale < camera.x || c.x - c.scale > camera.x + VIEW.width) continue;
      ellipse(c.x, c.y, c.scale, c.scale * 0.36);
      ellipse(c.x - c.scale * 0.5, c.y + 8, c.scale * 0.6, c.scale * 0.28);
      ellipse(c.x + c.scale * 0.5, c.y + 6, c.scale * 0.55, c.scale * 0.26);
    }
  }

  function punchLight(x, y, radius, strength) {
    const sx = (x - camera.x) * view.scale + view.x;
    const sy = (y - camera.y) * view.scale + view.y;
    const r = radius * view.scale;
    const g = lightContext.createRadialGradient(sx, sy, r * 0.1, sx, sy, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(0.75, `rgba(0,0,0,${strength * 0.6})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lightContext.fillStyle = g;
    lightContext.beginPath();
    lightContext.arc(sx, sy, r, 0, Math.PI * 2);
    lightContext.fill();
  }

  function drawLighting(state) {
    const dark = darknessOf(state.time);
    if (dark <= 0.02) return;
    const p = state.player;
    lightContext.setTransform(1, 0, 0, 1, 0, 0);
    lightContext.globalCompositeOperation = 'source-over';
    lightContext.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.fillStyle = `rgba(7, 10, 30, ${dark * 0.86})`;
    lightContext.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.globalCompositeOperation = 'destination-out';
    punchLight(p.x, p.y - 4, p.torch ? TORCH_LIGHT : PLAYER_LIGHT, 0.95);
    for (const f of state.fires) punchLight(f.x, f.y, FIRE.lightRadius, 1);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(lightCanvas, 0, 0);
  }

  function drawBar(x, y, width, height, frac, color) {
    context.fillStyle = PALETTE.barBack;
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (width - 4) * Math.min(1, Math.max(0, frac))), height - 4);
  }

  function drawHeart(x, y, size) {
    context.fillStyle = PALETTE.barHealth;
    context.beginPath();
    context.moveTo(x, y + size * 0.3);
    context.bezierCurveTo(x, y, x - size * 0.5, y - size * 0.2, x - size * 0.5, y + size * 0.2);
    context.bezierCurveTo(x - size * 0.5, y + size * 0.6, x, y + size * 0.9, x, y + size * 0.9);
    context.bezierCurveTo(x, y + size * 0.9, x + size * 0.5, y + size * 0.6, x + size * 0.5, y + size * 0.2);
    context.bezierCurveTo(x + size * 0.5, y - size * 0.2, x, y, x, y + size * 0.3);
    context.fill();
  }

  function drawDrumstick(x, y, size) {
    context.strokeStyle = PALETTE.barHunger;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + size * 0.55, y + size * 0.55);
    context.stroke();
    context.fillStyle = PALETTE.barHunger;
    context.beginPath();
    context.arc(x - size * 0.1, y - size * 0.1, size * 0.42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2ead8';
    context.beginPath();
    context.arc(x + size * 0.6, y + size * 0.6, size * 0.16, 0, Math.PI * 2);
    context.fill();
  }

  function phaseName(time) {
    const phase = phaseOf(time);
    return phase === 'day' ? 'Daylight' : phase === 'dusk' ? 'Dusk' : phase === 'night' ? 'Night' : 'Dawn';
  }

  function drawResourceIcon(kind, x, y, size) {
    if (kind === 'wood') {
      context.fillStyle = '#8a5a34';
      context.fillRect(x - size / 2, y - size / 4, size, size / 2);
      context.fillStyle = '#c9a06a';
      context.beginPath();
      context.arc(x + size / 2, y, size / 4, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'stone') {
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(x - size / 2, y + size / 3);
      context.lineTo(x - size / 4, y - size / 2);
      context.lineTo(x + size / 4, y - size / 3);
      context.lineTo(x + size / 2, y + size / 3);
      context.closePath();
      context.fill();
    } else if (kind === 'berry') {
      context.fillStyle = PALETTE.berry;
      context.beginPath();
      context.arc(x - size / 5, y, size / 4, 0, Math.PI * 2);
      context.arc(x + size / 5, y + size / 6, size / 4, 0, Math.PI * 2);
      context.fill();
    } else if (kind === 'fiber') {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2.5;
      for (let b = -1; b <= 1; b += 1) {
        context.beginPath();
        context.moveTo(x + b * 6, y + size / 2);
        context.lineTo(x + b * 8, y - size / 2);
        context.stroke();
      }
    }
  }

  function drawHud(state, ui) {
    const p = state.player;
    const inv = state.inv;
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(16, 14, 300, 108);
    drawHeart(40, 26, 22);
    drawBar(58, 26, 200, 18, p.health / PLAYER.maxHealth, PALETTE.barHealth);
    text(`${Math.ceil(p.health)}`, 264, 41, 16, PALETTE.hudText, 'left', true);
    drawDrumstick(40, 56, 20);
    drawBar(58, 56, 200, 18, p.hunger / PLAYER.maxHunger, PALETTE.barHunger);
    text(`${Math.ceil(p.hunger)}`, 264, 71, 16, PALETTE.hudText, 'left', true);
    const phase = phaseOf(state.time);
    const sun = phase === 'night' ? '☾' : '☀';
    text(`${sun}  Day ${state.day} — ${phaseName(state.time)}`, 32, 106, 18, PALETTE.hudText, 'left', true);
    const prog = state.time / DAY_LENGTH;
    context.fillStyle = PALETTE.barBack;
    context.fillRect(32, 114, 268, 5);
    context.fillStyle = PALETTE.gold;
    context.fillRect(32, 114, 268 * prog, 5);

    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(VIEW.width - 236, 14, 220, 64);
    text(`Score ${ui.score}`, VIEW.width - 28, 40, 20, PALETTE.hudText, 'right', true);
    text(`Wolves driven off ${state.stats.wolvesSlain}`, VIEW.width - 28, 64, 15, PALETTE.hudMuted, 'right');

    if (ui.toast && state.elapsed < ui.toastUntil) {
      context.font = font(20, true);
      const w = context.measureText(ui.toast).width;
      context.fillStyle = PALETTE.hudPanel;
      context.fillRect(VIEW.width / 2 - w / 2 - 18, 18, w + 36, 38);
      text(ui.toast, VIEW.width / 2, 45, 20, PALETTE.gold, 'center', true);
    }
    if (state.coldTimer > 2 && phase === 'night') {
      const blink = Math.floor(state.elapsed * 3) % 2 === 0;
      if (blink) text('FREEZING — reach a campfire or light a torch', VIEW.width / 2, 100, 20, '#9ecfff', 'center', true);
    }
    if (state.rain) text('Rain — hunger drains faster', VIEW.width / 2, 124, 15, '#9ecfff', 'center');

    const slots = [
      { kind: 'wood', count: inv.wood, label: 'Wood' },
      { kind: 'stone', count: inv.stone, label: 'Stone' },
      { kind: 'berry', count: inv.berry, label: 'Berry · Q to eat' },
      { kind: 'fiber', count: inv.fiber, label: 'Fiber' },
    ];
    const barW = 4 * 92 + 2 * 92 + 24;
    const barX = (VIEW.width - barW) / 2;
    const barY = VIEW.height - 64;
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(barX - 12, barY - 12, barW + 24, 64);
    for (let i = 0; i < slots.length; i += 1) {
      const x = barX + i * 92 + 46;
      drawResourceIcon(slots[i].kind, x - 18, barY + 8, 26);
      text(`${slots[i].count}`, x + 2, barY + 16, 20, PALETTE.hudText, 'left', true);
      text(slots[i].label.split(' · ')[0], x - 18, barY + 40, 12, PALETTE.hudMuted, 'left');
    }
    const toolX = barX + 4 * 92;
    text(p.torch ? 'Torch ✓' : 'Torch —', toolX + 46, barY + 16, 16, p.torch ? PALETTE.gold : PALETTE.hudMuted, 'center', true);
    text(p.spear ? 'Spear ✓' : 'Spear —', toolX + 138, barY + 16, 16, p.spear ? PALETTE.gold : PALETTE.hudMuted, 'center', true);
    text('1 fire · 2 torch · 3 spear · 4 shelter', toolX + 92, barY + 40, 12, PALETTE.hudMuted, 'center');

    text('WASD / arrows move · click or Space swing · Q eat berry · 1–4 craft · P pause', 20, VIEW.height - 84, 14, PALETTE.hudMuted, 'left');
    if (state.day <= NIGHTS_TO_WIN) {
      text(`Survive ${NIGHTS_TO_WIN} nights — night ${state.day} of ${NIGHTS_TO_WIN}`, VIEW.width - 20, VIEW.height - 16, 14, PALETTE.hudMuted, 'right');
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 720;
    const height = 150 + lines.length * 36;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(8, 12, 20, 0.82)';
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent || PALETTE.gold;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    text(title, VIEW.width / 2, y + 72, 46, PALETTE.hudText, 'center', true);
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 122 + i * 36, 20, PALETTE.hudMuted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 28, 22, PALETTE.gold, 'center', true);
  }

  function draw(state, screen, ui) {
    const p = state.player;
    updateCamera(p);
    worldTransform();
    drawWater(state);
    drawLand(state);
    const sorted = [...state.resources].sort((a, b) => a.y - b.y);
    for (const r of sorted) drawResource(r, state);
    for (const s of state.shelters) drawShelter(s, state);
    for (const f of state.fires) drawFire(f, state);
    const actors = [];
    for (const w of state.wolves) actors.push({ y: w.y, draw: () => drawWolf(w, state) });
    actors.push({ y: p.y, draw: () => drawPlayer(p, state) });
    actors.sort((a, b) => a.y - b.y);
    for (const a of actors) a.draw();
    drawClouds(state);
    drawRain(state);
    drawLighting(state);
    screenTransform();
    const vignette = context.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.28)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    if (screen === SCREEN_TITLE) {
      drawPanel('LANTERN ISLE', [
        'Washed up alone. Three nights to live through.',
        'Gather wood, stone, berries and fibre. Build a fire before dark.',
        'Wolves hunt at night — a torch warms you, a spear defends you.',
        ui.best > 0 ? `Best run: survived ${ui.best} night${ui.best === 1 ? '' : 's'}` : 'No nights survived yet — the isle is waiting.',
      ], 'Press Space or click to begin');
      return;
    }
    drawHud(state, ui);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The isle waits for you.'], 'Press P to carry on', PALETTE.hudMuted);
    } else if (screen === SCREEN_OVER) {
      drawPanel('The isle claims another', [
        `You lived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · Score ${ui.score}`,
        `Gathered ${state.stats.gathered} · built ${state.stats.crafted} · wolves driven off ${state.stats.wolvesSlain}`,
      ], 'Press Space or click to try again', PALETTE.barHealth);
    } else if (screen === SCREEN_WON) {
      drawPanel('DAWN OF THE FOURTH DAY', [
        'Three nights survived. The rescue smoke is already rising.',
        `Score ${ui.score} · gathered ${state.stats.gathered} · built ${state.stats.crafted} · wolves driven off ${state.stats.wolvesSlain}`,
      ], 'Press Space or click to play again', PALETTE.gold);
    }
  }

  /** A point in canvas CSS pixels (a mouse position) in world coordinates. */
  function toWorld(sx, sy) {
    return {
      x: camera.x + (sx * view.ratio - view.x) / view.scale,
      y: camera.y + (sy * view.ratio - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toWorld };
}
