// Isometric renderer: the drowned-isle board, distinct unit silhouettes,
// move/attack overlays, turn-order rail, damage preview and title/end cards.
// Everything is canvas shapes — no images, no fonts, no network.

import { CLASSES, COLS, MISSIONS, ROWS, TERRAIN } from './data.js';
import { key, previewAttack, terrainAt } from './rules.js';
import { activeUnit, living, upcomingTurns } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const OX = 452, OY = 100, TW = 78, TH = 39;

export function tileToScreen(x, y) {
  return { sx: OX + (x - y) * (TW / 2), sy: OY + (x + y) * (TH / 2) };
}
export function screenToTile(mx, my) {
  const dx = (mx - OX) / (TW / 2), dy = (my - OY) / (TH / 2);
  return { x: Math.round((dx + dy) / 2), y: Math.round((dy - dx) / 2) };
}

export function buttonsFor(g) {
  if (g.screen === 'title') return [{ id: 'start', x: 490, y: 540, w: 300, h: 64, label: '▶  LIGHT THE BEACON' }];
  if (g.screen === 'clear') return [{ id: 'next', x: 490, y: 500, w: 300, h: 60, label: 'NEXT ISLE  ▶' }];
  if (g.screen === 'victory' || g.screen === 'defeat') {
    return [{ id: 'restart', x: 490, y: 510, w: 300, h: 60, label: '↻  PLAY AGAIN' }];
  }
  return [
    { id: 'wait', x: 736, y: 638, w: 140, h: 50, label: 'WAIT  ␣' },
    { id: 'mute', x: 1188, y: 12, w: 76, h: 34, label: g.muted ? 'SOUND OFF' : 'SOUND ON' },
  ];
}

function panel(ctx, x, y, w, h, fill = 'rgba(8,25,47,0.92)') {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,211,252,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#e2e8f0', align = 'left', weight = '700') {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, x, y, maxW, size, color, lineH = size + 5) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + word).width > maxW && line) {
      text(ctx, line.trim(), x, yy, size, color, 'left', '600');
      line = ''; yy += lineH;
    }
    line += word + ' ';
  }
  if (line.trim()) text(ctx, line.trim(), x, yy, size, color, 'left', '600');
  return yy;
}

function diamond(ctx, sx, sy, w = TW, h = TH) {
  ctx.beginPath();
  ctx.moveTo(sx, sy - h / 2);
  ctx.lineTo(sx + w / 2, sy);
  ctx.lineTo(sx, sy + h / 2);
  ctx.lineTo(sx - w / 2, sy);
  ctx.closePath();
}

function drawBackdrop(ctx, g) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0b2447');
  grad.addColorStop(0.55, '#0e3a5d');
  grad.addColorStop(1, '#082f49');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Moon and stars.
  ctx.fillStyle = '#fef9c3';
  ctx.beginPath(); ctx.arc(118, 86, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b2447';
  ctx.beginPath(); ctx.arc(132, 76, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 173) % VIEW_W, y = (i * 97) % 300;
    ctx.fillRect(x, y, i % 5 === 0 ? 3 : 2, 2);
  }
  // Animated tide lines around the isle.
  ctx.strokeStyle = 'rgba(125,211,252,0.35)';
  ctx.lineWidth = 3;
  for (let r = 0; r < 4; r++) {
    ctx.beginPath();
    for (let x = 0; x <= 900; x += 24) {
      const y = 492 + r * 16 + Math.sin(x / 60 + g.time * 1.6 + r) * 4;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawTileDecor(ctx, g, ch, sx, sy, x, y) {
  if (ch === 'f') { // pine wood
    for (const [dx, dy, s] of [[-14, 2, 1], [12, -2, 1.2], [0, 8, 0.8]]) {
      ctx.fillStyle = '#14532d';
      ctx.beginPath();
      ctx.moveTo(sx + dx, sy + dy - 30 * s);
      ctx.lineTo(sx + dx + 11 * s, sy + dy + 4);
      ctx.lineTo(sx + dx - 11 * s, sy + dy + 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#166534';
      ctx.beginPath();
      ctx.moveTo(sx + dx, sy + dy - 38 * s);
      ctx.lineTo(sx + dx + 8 * s, sy + dy - 12 * s);
      ctx.lineTo(sx + dx - 8 * s, sy + dy - 12 * s);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === '^') { // black rock
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(sx - 24, sy + 8); ctx.lineTo(sx - 4, sy - 34); ctx.lineTo(sx + 8, sy - 12);
    ctx.lineTo(sx + 22, sy + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(sx - 10, sy - 24); ctx.lineTo(sx - 4, sy - 34); ctx.lineTo(sx + 2, sy - 22);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'h') { // beacon hill contour
    ctx.strokeStyle = 'rgba(254,249,195,0.65)';
    ctx.lineWidth = 2;
    diamond(ctx, sx, sy - 2, TW * 0.55, TH * 0.55);
    ctx.stroke();
    text(ctx, '▲', sx, sy - 4, 15, '#fef08a', 'center');
  } else if (ch === '=') { // rope bridge planks
    ctx.strokeStyle = '#6b4f2a';
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(sx + i * 12 - 8, sy + i * 6 - 6);
      ctx.lineTo(sx + i * 12 + 8, sy + i * 6 + 6);
      ctx.stroke();
    }
  } else if (ch === '~') { // water sparkle
    const tw = Math.sin(g.time * 2 + x * 1.7 + y * 2.3);
    if (tw > 0.35) {
      ctx.strokeStyle = 'rgba(186,230,253,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy); ctx.quadraticCurveTo(sx, sy - 5, sx + 12, sy);
      ctx.stroke();
    }
  } else if (ch === 's') {
    ctx.fillStyle = 'rgba(146,110,52,0.5)';
    ctx.beginPath(); ctx.ellipse(sx - 10, sy + 3, 5, 2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + 14, sy - 2, 4, 2, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLighthouse(ctx, g, sx, sy) {
  // Rotating beam first, under the tower.
  const ang = g.time * 0.45;
  const grad = ctx.createRadialGradient(sx, sy - 92, 4, sx, sy - 92, 300);
  grad.addColorStop(0, 'rgba(254,240,138,0.5)');
  grad.addColorStop(1, 'rgba(254,240,138,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(sx, sy - 92);
  ctx.arc(sx, sy - 92, 300, ang - 0.16, ang + 0.16);
  ctx.closePath(); ctx.fill();
  // Striped tower.
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#dc2626' : '#f8fafc';
    const wTop = 15 - i * 1.5, wBot = 17 - i * 1.5, y0 = sy - 18 - i * 19;
    ctx.beginPath();
    ctx.moveTo(sx - wBot, y0); ctx.lineTo(sx + wBot, y0);
    ctx.lineTo(sx + wTop, y0 - 19); ctx.lineTo(sx - wTop, y0 - 19);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(sx - 13, sy - 108, 26, 14);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath(); ctx.arc(sx, sy - 101, 8 + Math.sin(g.time * 3) * 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.moveTo(sx - 16, sy - 108); ctx.lineTo(sx, sy - 126); ctx.lineTo(sx + 16, sy - 108);
  ctx.closePath(); ctx.fill();
}

function drawBoard(ctx, g) {
  const active = activeUnit(g);
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) tiles.push([x, y]);
  tiles.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]) || a[0] - b[0]);
  for (const [x, y] of tiles) {
    const ch = g.map[y][x];
    const t = TERRAIN[ch];
    const { sx, sy } = tileToScreen(x, y);
    if (ch !== '~') { // extruded island side
      ctx.fillStyle = t.side;
      ctx.beginPath();
      ctx.moveTo(sx - TW / 2, sy); ctx.lineTo(sx, sy + TH / 2); ctx.lineTo(sx + TW / 2, sy);
      ctx.lineTo(sx + TW / 2, sy + 11); ctx.lineTo(sx, sy + TH / 2 + 11); ctx.lineTo(sx - TW / 2, sy + 11);
      ctx.closePath(); ctx.fill();
    }
    diamond(ctx, sx, sy);
    ctx.fillStyle = (x + y) % 2 ? t.top : shade(t.top, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,47,73,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Overlays: blue move, red strike, green heal — never hiding the tile.
    const k = key(x, y);
    let overlay = null;
    if (g.screen === 'battle' && active && active.side === 'hero') {
      // Move tiles are bright sky-blue with a white core dot so they can
      // never be mistaken for tide water; strike tiles burn red.
      if (g.phase === 'move' && g.moveTiles.has(k)) overlay = 'rgba(56,189,248,0.82)';
      if (g.attackTiles.has(k)) overlay = 'rgba(239,68,68,0.78)';
      if (g.healTiles.has(k)) overlay = 'rgba(52,211,153,0.82)';
    }
    if (overlay) {
      diamond(ctx, sx, sy, TW - 4, TH - 3);
      ctx.fillStyle = overlay;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    drawTileDecor(ctx, g, ch, sx, sy, x, y);
    if (ch === 'L') drawLighthouse(ctx, g, sx, sy);
  }
  // Hovered move path as dotted route.
  if (g.hover && g.phase === 'move' && g.moveTiles.has(key(g.hover.x, g.hover.y))) {
    const path = g.moveTiles.get(key(g.hover.x, g.hover.y)).path;
    ctx.fillStyle = '#ffffff';
    for (const [px, py] of path.slice(1)) {
      const { sx, sy } = tileToScreen(px, py);
      ctx.beginPath(); ctx.arc(sx, sy, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hover + keyboard cursor outlines.
  for (const [tile, color, dash] of [[g.hover, '#ffffff', []], [g.cursor, '#fde68a', [6, 4]]]) {
    if (!tile || tile.x < 0 || tile.y < 0 || tile.x >= COLS || tile.y >= ROWS) continue;
    const { sx, sy } = tileToScreen(tile.x, tile.y);
    diamond(ctx, sx, sy, TW - 2, TH - 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, (n >> 16) + amt));
  const g = Math.min(255, Math.max(0, ((n >> 8) & 255) + amt));
  const b = Math.min(255, Math.max(0, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

// One silhouette per class: lantern, harpoon, tide staff, mender cross,
// gull wings, husk seaweed, spitter throat, brute anchor, wraith mist, bell.
function drawUnitBody(ctx, g, u, sx, sy) {
  const c = CLASSES[u.cls];
  const scale = u.cls === 'brute' ? 1.28 : u.cls === 'bell' ? 1.15 : 1;
  const bob = u.cls === 'gullrider' || u.cls === 'wraith'
    ? Math.sin(g.time * 3 + u.id) * 4 - 6 : Math.sin(g.time * 2 + u.id * 1.3) * 1.5;
  const lungeX = u.lunge > 0 ? Math.sin(u.lunge * Math.PI) * 10 * (u.side === 'hero' ? 1 : -1) : 0;
  const cx = sx + lungeX, base = sy + 8 + bob;
  ctx.save();
  ctx.translate(cx, base);
  ctx.scale(scale, scale);
  if (u.cls === 'wraith') ctx.globalAlpha = 0.82;
  if (u.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(g.time * 24));
  // Cloak / body
  ctx.fillStyle = u.flash > 0.4 ? '#ffffff' : c.color;
  ctx.beginPath();
  ctx.moveTo(-13, 0); ctx.quadraticCurveTo(-11, -30, 0, -34);
  ctx.quadraticCurveTo(11, -30, 13, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.dark;
  ctx.beginPath();
  ctx.moveTo(-13, 0); ctx.quadraticCurveTo(0, -8, 13, 0);
  ctx.quadraticCurveTo(0, 3, -13, 0); ctx.fill();
  // Head
  ctx.fillStyle = u.side === 'hero' ? '#fcd9b8' : '#cbd5e1';
  ctx.beginPath(); ctx.arc(0, -40, 9, 0, Math.PI * 2); ctx.fill();
  // Eyes
  ctx.fillStyle = u.side === 'hero' ? '#1e293b' : '#f43f5e';
  ctx.beginPath(); ctx.arc(-3.5, -40, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.5, -40, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = c.dark;
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  if (u.cls === 'keeper') { // raised lantern, glowing
    ctx.beginPath(); ctx.moveTo(9, -24); ctx.lineTo(20, -34); ctx.stroke();
    const glow = ctx.createRadialGradient(23, -38, 1, 23, -38, 22);
    glow.addColorStop(0, 'rgba(253,224,71,0.95)');
    glow.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(23, -38, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(18, -44, 10, 12);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(20, -42, 6, 8);
    ctx.fillStyle = '#92400e'; // keeper cap
    ctx.beginPath(); ctx.arc(0, -46, 10, Math.PI, 0); ctx.fill();
  } else if (u.cls === 'harpooner') { // long harpoon
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(26, -46); ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(26, -46); ctx.lineTo(19, -44); ctx.lineTo(24, -38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0369a1';
    ctx.beginPath(); ctx.arc(0, -46, 10, Math.PI, 0); ctx.fill();
  } else if (u.cls === 'tidecaller') { // wave staff
    ctx.strokeStyle = '#5b21b6'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(16, -48); ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.arc(16, -52, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath(); ctx.arc(13, -55, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4c1d95'; // pointed hood
    ctx.beginPath(); ctx.moveTo(-10, -44); ctx.lineTo(0, -62); ctx.lineTo(10, -44); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'mender') { // salt cross satchel
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-7, -30, 14, 14);
    ctx.fillStyle = '#059669';
    ctx.fillRect(-2, -29, 4, 12); ctx.fillRect(-6, -25, 12, 4);
    ctx.fillStyle = '#065f46';
    ctx.beginPath(); ctx.arc(0, -46, 10, Math.PI, 0); ctx.fill();
  } else if (u.cls === 'gullrider') { // gull wings + beak cap
    ctx.fillStyle = '#f1f5f9';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -26);
      ctx.quadraticCurveTo(dir * 30, -44 + Math.sin(g.time * 6) * 5, dir * 34, -24);
      ctx.quadraticCurveTo(dir * 18, -18, dir * 6, -16);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.moveTo(6, -42); ctx.lineTo(16, -39); ctx.lineTo(6, -36); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'husk') { // seaweed hair, hunched arms
    ctx.strokeStyle = '#166534'; ctx.lineWidth = 3;
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath(); ctx.moveTo(dx, -48);
      ctx.quadraticCurveTo(dx + 4, -38, dx - 2, -30); ctx.stroke();
    }
    ctx.strokeStyle = c.dark;
    ctx.beginPath(); ctx.moveTo(-10, -22); ctx.lineTo(-20, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(10, -22); ctx.lineTo(20, -6); ctx.stroke();
  } else if (u.cls === 'spitter') { // swollen brine throat
    ctx.fillStyle = '#5eead4';
    ctx.beginPath(); ctx.arc(0, -30, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.beginPath(); ctx.arc(0, -40, 5, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'brute') { // anchor over the shoulder
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, -52); ctx.lineTo(14, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2, -44); ctx.lineTo(26, -44); ctx.stroke();
    ctx.beginPath(); ctx.arc(14, -14, 13, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath(); ctx.arc(0, -48, 4, 0, Math.PI * 2); ctx.fill();
  } else if (u.cls === 'wraith') { // mist tail, no feet
    ctx.fillStyle = 'rgba(165,243,252,0.7)';
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    for (let i = 0; i <= 4; i++) ctx.lineTo(-13 + i * 6.5, i % 2 ? 4 : -4);
    ctx.lineTo(13, -20); ctx.lineTo(-13, -20); ctx.closePath(); ctx.fill();
  } else if (u.cls === 'bell') { // the sunken bell itself
    ctx.fillStyle = '#be123c';
    ctx.beginPath();
    ctx.moveTo(-15, -4); ctx.quadraticCurveTo(-13, -34, 0, -38);
    ctx.quadraticCurveTo(13, -34, 15, -4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-15, -8, 30, 5);
    ctx.fillStyle = '#881337';
    ctx.beginPath(); ctx.arc(0, -2, 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawUnits(ctx, g) {
  const active = activeUnit(g);
  const sorted = g.units.filter((u) => !u.dead)
    .sort((a, b) => (a.px + a.py) - (b.px + b.py));
  for (const u of sorted) {
    const { sx, sy } = tileToScreen(u.px, u.py);
    // Base ring: gold heroes, red drowned; active pulses.
    const isActive = active && u.id === active.id && g.screen === 'battle';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 9, isActive ? 27 + Math.sin(g.time * 5) * 3 : 23, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2,20,40,0.45)';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#fde047' : u.side === 'hero' ? '#2dd4bf' : '#fb7185';
    ctx.lineWidth = isActive ? 4 : 2.5;
    ctx.stroke();
    if (u.acted && !isActive && g.screen === 'battle') ctx.globalAlpha = 0.72;
    drawUnitBody(ctx, g, u, sx, sy);
    ctx.globalAlpha = 1;
    if (isActive) {
      const bounce = Math.abs(Math.sin(g.time * 4)) * 7;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(sx - 10, sy - 86 - bounce); ctx.lineTo(sx + 10, sy - 86 - bounce);
      ctx.lineTo(sx, sy - 70 - bounce); ctx.closePath(); ctx.fill();
    }
    // HP bar with shield + poison markers.
    const w = 46, frac = Math.max(0, u.hp / u.maxHp);
    ctx.fillStyle = 'rgba(2,20,40,0.85)';
    ctx.fillRect(sx - w / 2 - 1, sy - 66, w + 2, 9);
    ctx.fillStyle = frac > 0.5 ? '#4ade80' : frac > 0.25 ? '#facc15' : '#f87171';
    ctx.fillRect(sx - w / 2, sy - 65, w * frac, 7);
    if (u.shield > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(sx - w / 2, sy - 65, Math.min(w, u.shield * 3), 3);
    }
    text(ctx, `${u.hp}`, sx, sy - 61, 10, '#ffffff', 'center', '800');
    if (u.poison > 0) text(ctx, '☠', sx + w / 2 + 8, sy - 61, 14, '#a5f3fc', 'center');
    // Strikeable foes wear a red crosshair ring no body can hide.
    if (g.screen === 'battle' && u.side === 'foe' && g.attackTiles.has(key(u.x, u.y))) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(sx, sy + 9, 30, 13, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 36, sy - 34); ctx.lineTo(sx - 24, sy - 34);
      ctx.moveTo(sx + 24, sy - 34); ctx.lineTo(sx + 36, sy - 34);
      ctx.moveTo(sx, sy - 62); ctx.lineTo(sx, sy - 50);
      ctx.stroke();
    }
    text(ctx, u.side === 'hero' ? u.name : CLASSES[u.cls].label.replace('Drowned ', '').replace('Mist ', ''),
      sx, sy + 24, 12, u.side === 'hero' ? '#fef9c3' : '#fecdd3', 'center', '800');
  }
}

function drawEffects(ctx, g) {
  for (const p of g.projectiles) {
    const a = tileToScreen(p.x0, p.y0), b = tileToScreen(p.x1, p.y1);
    const t = Math.min(1, p.t);
    const sx = a.sx + (b.sx - a.sx) * t;
    const sy = a.sy - 40 + (b.sy - a.sy) * t - Math.sin(t * Math.PI) * 46;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(sx, sy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(sx - 2, sy - 2, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of g.particles) {
    const { sx, sy } = tileToScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(sx, sy - 26, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of g.floaters) {
    const { sx, sy } = tileToScreen(f.x, f.y);
    const yy = sy - 84 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
    ctx.font = `900 ${f.big ? 24 : 18}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(2,20,40,0.9)';
    ctx.strokeText(f.text, sx, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, yy);
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, g) {
  panel(ctx, 12, 10, 1256, 46, 'rgba(8,25,47,0.88)');
  text(ctx, '🗼 TIDEBOUND LIGHTHOUSE', 28, 33, 21, '#fde68a');
  text(ctx, MISSIONS[g.mission].name, 640, 33, 19, '#e0f2fe', 'center');
  text(ctx, `Round ${g.round}   ·   Drowned left: ${living(g, 'foe').length}`, 1150, 33, 17, '#fecdd3', 'right');
}

function drawTurnRail(ctx, g) {
  panel(ctx, 908, 66, 360, 638);
  text(ctx, 'TURN ORDER', 1088, 92, 22, '#fde68a', 'center', '900');
  text(ctx, 'fastest acts first · heroes win ties', 1088, 116, 13, '#94a3b8', 'center', '600');
  const order = upcomingTurns(g, 8);
  order.forEach((u, i) => {
    const y = 150 + i * 47;
    const isNow = i === 0 && g.screen === 'battle';
    if (isNow) {
      ctx.beginPath(); ctx.roundRect(922, y - 20, 332, 42, 10);
      ctx.fillStyle = 'rgba(253,224,71,0.22)'; ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = CLASSES[u.cls].color;
    ctx.beginPath(); ctx.arc(950, y, 16, 0, Math.PI * 2); ctx.fill();
    text(ctx, CLASSES[u.cls].glyph, 950, y + 1, 16, u.cls === 'gullrider' ? '#334155' : '#ffffff', 'center', '900');
    text(ctx, u.name, 976, y - 8, 16, u.side === 'hero' ? '#fef9c3' : '#fecdd3');
    text(ctx, CLASSES[u.cls].label, 976, y + 11, 12, '#94a3b8', 'left', '600');
    // mini HP
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(1136, y - 5, 76, 9);
    ctx.fillStyle = u.side === 'hero' ? '#4ade80' : '#fb7185';
    ctx.fillRect(1136, y - 5, 76 * Math.max(0, u.hp / u.maxHp), 9);
    text(ctx, `${u.hp}/${u.maxHp}`, 1174, y + 13, 11, '#cbd5e1', 'center', '700');
    if (isNow) text(ctx, 'NOW ▶', 1228, y - 9, 13, '#fde047', 'center', '900');
    text(ctx, 'SPD ' + CLASSES[u.cls].spd, 1228, y + 11, 11, '#94a3b8', 'center', '700');
  });
  const oy = 150 + 8 * 47 + 12;
  text(ctx, 'OBJECTIVE', 1088, oy, 17, '#7dd3fc', 'center', '900');
  wrap(ctx, 'Defeat every drowned thing on the isle. If all five keepers fall, the light goes out.',
    934, oy + 26, 310, 14, '#e2e8f0', 19);
  text(ctx, '🌲 Pine: +20 evade, slow    ▲ Hill: +2 dmg', 934, oy + 92, 13, '#a7f3d0', 'left', '600');
  text(ctx, '🌉 Bridge crosses tide    🌊 Only wings cross water', 934, oy + 114, 13, '#a7f3d0', 'left', '600');
}

function phaseHint(g, active) {
  if (!active) return '';
  if (active.side === 'foe') return `The tide moves: ${active.name} is acting…`;
  if (g.phase === 'move') {
    return active.cls === 'mender'
      ? 'Click a BLUE tile to move · click a hurt ally (green) to heal · click a red foe to strike'
      : 'Click a BLUE tile to move · or click a RED foe to strike from here';
  }
  if (g.phase === 'act') return 'Moved. Click a RED foe to strike, a green ally to heal — or WAIT.';
  return '…';
}

function drawBottomPanel(ctx, g) {
  panel(ctx, 16, 512, 876, 192);
  const active = activeUnit(g);
  if (!active) return;
  const c = CLASSES[active.cls];
  ctx.fillStyle = c.color;
  ctx.beginPath(); ctx.arc(72, 572, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, c.glyph, 72, 574, 36, active.cls === 'gullrider' ? '#334155' : '#ffffff', 'center', '900');
  text(ctx, `${active.name} — ${c.label}`, 126, 540, 24, active.side === 'hero' ? '#fef9c3' : '#fecdd3', 'left', '900');
  text(ctx, `HP ${active.hp}/${active.maxHp}${active.shield ? '  🛡' + active.shield : ''}${active.poison ? '  ☠ poisoned' : ''}`
    + `   MOVE ${c.move}   RANGE ${c.range[0]}-${c.range[1]}   ATK ${c.atk}   DEF ${c.def}`,
    126, 570, 16, '#e0f2fe');
  wrap(ctx, '★ ' + c.ability, 126, 596, 420, 15, '#a7f3d0', 19);
  text(ctx, phaseHint(g, active), 28, 684, 16, '#fde68a');

  // Preview box (right half) or the battle log.
  const hover = g.hoverUnit;
  if (hover && active.side === 'hero' && hover.side === 'foe' && g.screen === 'battle') {
    const p = previewAttack(g, active, hover);
    panel(ctx, 560, 528, 316, 96, 'rgba(69,10,10,0.92)');
    text(ctx, `${active.name} → ${hover.name}`, 576, 550, 17, '#fecaca', 'left', '900');
    text(ctx, `${p.hit}% hit · ${p.dmg} damage${p.lethal ? ' · LETHAL!' : ''}`, 576, 576, 17, '#ffffff');
    const bits = [];
    if (p.cover) bits.push(`cover -${p.cover}% (${terrainAt(g, hover.x, hover.y).name})`);
    if (p.highGround) bits.push('high ground +2');
    if (p.splash.length) bits.push(`splash ${p.splash.length} beside`);
    bits.push(p.counter ? `counter ${p.counter} back` : 'no counter');
    wrap(ctx, bits.join(' · '), 576, 600, 288, 14, '#fda4af', 18);
  } else if (hover && active.cls === 'mender' && hover.side === 'hero' && hover.hp < hover.maxHp) {
    panel(ctx, 560, 528, 316, 96, 'rgba(6,50,38,0.92)');
    text(ctx, `${active.name} → heal ${hover.name}`, 576, 550, 17, '#a7f3d0', 'left', '900');
    text(ctx, `+${Math.min(13, hover.maxHp - hover.hp)} HP · cleanses poison`, 576, 580, 17, '#ffffff');
  } else {
    const lines = g.log.slice(-3);
    lines.forEach((line, i) => text(ctx, '· ' + line, 560, 548 + i * 26, 14.5, '#cbd5e1', 'left', '600'));
  }
}

function drawButtons(ctx, g) {
  for (const b of buttonsFor(g)) {
    ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fillStyle = b.id === 'mute' ? 'rgba(30,58,95,0.95)' : '#b45309';
    ctx.fill();
    ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, b.id === 'mute' ? 12 : 20, '#fff7ed', 'center', '900');
  }
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(4,18,38,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'TIDEBOUND', 640, 150, 84, '#fde68a', 'center', '900');
  text(ctx, 'L I G H T H O U S E', 640, 222, 54, '#e0f2fe', 'center', '900');
  text(ctx, 'Five keepers. One last light. The drowned tide is coming ashore.',
    640, 282, 24, '#fef9c3', 'center', '700');
  panel(ctx, 330, 316, 620, 196);
  text(ctx, 'HOW TO HOLD THE ISLE', 640, 346, 20, '#7dd3fc', 'center', '900');
  const lines = [
    'Turns run by speed — watch the TURN ORDER rail.',
    'Click a blue tile to move, then a red foe to strike.',
    'The preview shows hit %, damage, splash and counter.',
    'Pine wood hides you · hills hit harder · wings cross water.',
    'Three isles. Defeat every drowned thing on each.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 382 + i * 27, 18, '#e2e8f0', 'center', '600'));
  text(ctx, 'Mouse or WASD/arrows + Enter · Space = wait · M = mute · R = restart',
    640, 660, 16, '#94a3b8', 'center', '600');
}

function drawEndCard(ctx, g) {
  ctx.fillStyle = 'rgba(4,18,38,0.68)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 340, 150, 600, 430);
  if (g.screen === 'victory') {
    text(ctx, '🌅 THE LIGHT HOLDS', 640, 230, 46, '#fde68a', 'center', '900');
    wrap(ctx, 'Dawn breaks over Gullrock. The tide gives back its dead, the bell sinks silent, and the beacon still turns. The keepers did it — one turn at a time.',
      400, 292, 480, 19, '#e2e8f0', 26);
  } else if (g.screen === 'clear') {
    text(ctx, '🗼 ISLE HELD!', 640, 230, 46, '#fde68a', 'center', '900');
    text(ctx, MISSIONS[g.mission].name + ' — cleared', 640, 286, 20, '#a7f3d0', 'center');
    text(ctx, 'The crew rows to the next isle, lanterns lit.', 640, 322, 19, '#e2e8f0', 'center', '600');
  } else {
    text(ctx, '🌑 THE LIGHT GOES OUT', 640, 230, 42, '#fecdd3', 'center', '900');
    wrap(ctx, 'The last keeper falls and the tide takes the isle. Somewhere under the water, a bell is tolling. Try the isle again — the preview panel never lies.',
      400, 292, 480, 19, '#e2e8f0', 26);
  }
  text(ctx, `Dealt ${g.stats.dealt}  ·  taken ${g.stats.taken}  ·  healed ${g.stats.healed}  ·  activations ${g.stats.turns}`,
    640, 440, 17, '#7dd3fc', 'center');
  text(ctx, `Seed ${g.seed} — share ?seed=${g.seed} to replay this tide`, 640, 472, 15, '#94a3b8', 'center', '600');
}

export function render(ctx, g) {
  ctx.save();
  if (g.shake > 0) {
    ctx.translate((Math.random() - 0.5) * g.shake * 10, (Math.random() - 0.5) * g.shake * 8);
  }
  drawBackdrop(ctx, g);
  drawBoard(ctx, g);
  drawUnits(ctx, g);
  drawEffects(ctx, g);
  ctx.restore();
  if (g.screen === 'battle') {
    drawTopBar(ctx, g);
    drawTurnRail(ctx, g);
    drawBottomPanel(ctx, g);
  }
  if (g.screen === 'title') drawTitle(ctx, g);
  if (g.screen === 'clear' || g.screen === 'victory' || g.screen === 'defeat') drawEndCard(ctx, g);
  drawButtons(ctx, g);
}
