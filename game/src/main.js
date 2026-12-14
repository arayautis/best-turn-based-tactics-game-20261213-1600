// Tidebound Lighthouse — boot, turn orchestration, animation, input.
// Five keepers, one beacon, three drowned isles, initiative turns.

import { planEnemyTurn } from './ai.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { CLASSES } from './data.js';
import { buttonsFor, render, screenToTile, VIEW_H, VIEW_W } from './render.js';
import {
  healTargets, key, reachableTiles, resolveAttack, resolveHeal,
  strikeTiles, targetsInRange, tickPoison,
} from './rules.js';
import { setupShot } from './shots.js';
import {
  activeUnit, checkBattleEnd, createGame, loadMission, makeRng,
  pushLog, rollInitiative, seedFromUrl, unitAt,
} from './state.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const g = createGame(seedFromUrl());
window.__tidebound = g; // handy for play-testing in devtools

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = Math.floor(VIEW_W * scale) + 'px';
  canvas.style.height = Math.floor(VIEW_H * scale) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// --- turn flow -------------------------------------------------------------

function refreshHighlights() {
  const active = activeUnit(g);
  g.moveTiles = new Map();
  g.attackTiles = new Map();
  g.healTiles = new Map();
  if (!active || active.side !== 'hero' || g.screen !== 'battle') return;
  if (g.phase === 'move') g.moveTiles = reachableTiles(g, active);
  // Red = foes strikeable right now; after moving, the whole strike range.
  if (g.phase === 'act') g.attackTiles = strikeTiles(g, active);
  else g.attackTiles = new Map(targetsInRange(g, active).map((u) => [key(u.x, u.y), { x: u.x, y: u.y }]));
  g.healTiles = new Map(healTargets(g, active).map((u) => [key(u.x, u.y), { x: u.x, y: u.y }]));
}

function beginActivation() {
  for (let guard = 0; guard < 64; guard++) {
    if (checkBattleEnd(g)) { announceEnd(); return; }
    if (g.turnIdx >= g.queue.length) {
      g.round += 1;
      rollInitiative(g);
      pushLog(g, `— Round ${g.round}: the tide comes again. —`);
    }
    const active = activeUnit(g);
    if (!active || active.dead) { g.turnIdx += 1; continue; }
    g.stats.turns += 1;
    g.cursor = { x: active.x, y: active.y };
    if (tickPoison(g, active)) { // venom finishes them before they act
      active.acted = true;
      g.turnIdx += 1;
      continue;
    }
    if (active.side === 'foe') {
      g.phase = 'ai';
      g.aiTimer = 0.65;
      refreshHighlights();
    } else {
      g.phase = 'move';
      refreshHighlights();
      sfx('turn');
    }
    status.textContent = `${active.name}, ${CLASSES[active.cls].label}, to act. Round ${g.round}.`;
    return;
  }
}

function finishActivation() {
  const active = activeUnit(g);
  if (active) active.acted = true;
  g.turnIdx += 1;
  g.hoverUnit = null;
  if (checkBattleEnd(g)) { announceEnd(); return; }
  beginActivation();
}

function announceEnd() {
  refreshHighlights();
  if (g.screen === 'victory' || g.screen === 'clear') sfx('win');
  if (g.screen === 'defeat') sfx('lose');
  status.textContent = g.screen === 'victory' ? 'Victory: the light holds.'
    : g.screen === 'clear' ? 'Isle held. Next isle awaits.'
    : 'Defeat: the light goes out.';
}

function startMission(idx) {
  loadMission(g, idx);
  beginActivation();
}

function restartCampaign() {
  g.rng = makeRng(g.seed);
  g.stats = { dealt: 0, taken: 0, healed: 0, turns: 0 };
  startMission(0);
}

// --- animated actions --------------------------------------------------------

function animateMove(unit, path, after) {
  if (!path || path.length < 2) { after(); return; }
  const [destX, destY] = path[path.length - 1];
  unit.x = destX; unit.y = destY;
  g.phase = 'anim';
  g.anim = { kind: 'move', unit, path, seg: 1, t: 0, after };
  sfx('move');
  refreshHighlights();
}

function animateAttack(attacker, defender, after) {
  g.phase = 'anim';
  const ranged = Math.abs(attacker.x - defender.x) + Math.abs(attacker.y - defender.y) > 1;
  if (ranged) {
    g.projectiles.push({
      x0: attacker.px, y0: attacker.py, x1: defender.px, y1: defender.py, t: 0,
      color: attacker.cls === 'tidecaller' || attacker.cls === 'bell' ? '#38bdf8'
        : attacker.side === 'hero' ? '#fde68a' : '#5eead4',
    });
    g.anim = { kind: 'shoot', attacker, defender, t: 0, after, resolved: false };
  } else {
    const result = resolveAttack(g, attacker, defender);
    sfx(result === 'miss' ? 'miss' : result === 'kill' ? 'kill' : 'hit');
    if (result !== 'miss') g.shake = 0.7;
    g.anim = { kind: 'pause', t: 0, dur: 0.55, after };
  }
  refreshHighlights();
}

function heroAttack(defender) {
  const active = activeUnit(g);
  animateAttack(active, defender, finishActivation);
}

function heroHeal(ally) {
  const active = activeUnit(g);
  resolveHeal(g, active, ally);
  sfx('heal');
  g.phase = 'anim';
  g.anim = { kind: 'pause', t: 0, dur: 0.55, after: finishActivation };
  refreshHighlights();
}

function runEnemyTurn() {
  const unit = activeUnit(g);
  if (!unit || unit.dead) { finishActivation(); return; }
  const plan = planEnemyTurn(g, unit);
  animateMove(unit, plan.path, () => {
    if (plan.target && !plan.target.dead
      && targetsInRange(g, unit).some((u) => u.id === plan.target.id)) {
      if (unit.cls === 'bell') sfx('bell');
      animateAttack(unit, plan.target, finishActivation);
    } else {
      pushLog(g, `${unit.name} shambles closer through the surf.`);
      g.phase = 'anim';
      g.anim = { kind: 'pause', t: 0, dur: 0.35, after: finishActivation };
    }
  });
}

// --- update loop -------------------------------------------------------------

function update(dt) {
  if (g.frozen) return;
  g.time += dt;
  g.shake = Math.max(0, g.shake - dt * 2.2);
  for (const u of g.units) {
    u.flash = Math.max(0, u.flash - dt * 2.5);
    u.lunge = Math.max(0, u.lunge - dt * 2.4);
  }
  for (const f of g.floaters) f.t += dt;
  g.floaters = g.floaters.filter((f) => f.t < 1.5);
  for (const p of g.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt;
  }
  g.particles = g.particles.filter((p) => p.t < p.life);
  for (const p of g.projectiles) p.t += dt * 2.4;
  g.projectiles = g.projectiles.filter((p) => p.t < 1.05);

  if (g.screen !== 'battle') return;
  if (g.phase === 'ai') {
    g.aiTimer -= dt;
    if (g.aiTimer <= 0) runEnemyTurn();
    return;
  }
  const anim = g.anim;
  if (!anim) return;
  if (anim.kind === 'move') {
    anim.t += dt * 4.6; // tiles per second along the path
    while (anim.t >= 1 && anim.seg < anim.path.length) {
      anim.t -= 1;
      anim.seg += 1;
    }
    if (anim.seg >= anim.path.length) {
      anim.unit.px = anim.unit.x; anim.unit.py = anim.unit.y;
      const after = anim.after;
      g.anim = null;
      after();
    } else {
      const [x0, y0] = anim.path[anim.seg - 1];
      const [x1, y1] = anim.path[anim.seg];
      anim.unit.px = x0 + (x1 - x0) * anim.t;
      anim.unit.py = y0 + (y1 - y0) * anim.t;
    }
  } else if (anim.kind === 'shoot') {
    anim.t += dt;
    if (!anim.resolved && anim.t >= 0.42) {
      anim.resolved = true;
      const result = resolveAttack(g, anim.attacker, anim.defender);
      sfx(anim.attacker.cls === 'tidecaller' ? 'splash'
        : result === 'miss' ? 'miss' : result === 'kill' ? 'kill' : 'hit');
      if (result !== 'miss') g.shake = 0.6;
    }
    if (anim.t >= 0.95) {
      const after = anim.after;
      g.anim = null;
      after();
    }
  } else if (anim.kind === 'pause') {
    anim.t += dt;
    if (anim.t >= anim.dur) {
      const after = anim.after;
      g.anim = null;
      after();
    }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render(ctx, g);
  requestAnimationFrame(frame);
}

// --- input -------------------------------------------------------------------

function toGameCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    mx: (event.clientX - rect.left) * (VIEW_W / rect.width),
    my: (event.clientY - rect.top) * (VIEW_H / rect.height),
  };
}

function pressButton(id) {
  if (id === 'start') restartCampaign();
  else if (id === 'next') startMission(g.mission + 1);
  else if (id === 'restart') {
    if (g.screen === 'defeat') startMission(g.mission);
    else restartCampaign();
  } else if (id === 'wait') {
    const active = activeUnit(g);
    if (g.screen === 'battle' && active && active.side === 'hero'
      && (g.phase === 'move' || g.phase === 'act')) {
      pushLog(g, `${active.name} holds position, lantern high.`);
      finishActivation();
    }
  } else if (id === 'mute') {
    g.muted = !g.muted;
    setMuted(g.muted);
  }
}

function clickTile(x, y) {
  if (g.screen !== 'battle') return;
  const active = activeUnit(g);
  if (!active || active.side !== 'hero') return;
  if (g.phase !== 'move' && g.phase !== 'act') return;
  g.cursor = { x, y };
  const clicked = unitAt(g, x, y);
  if (clicked && clicked.side === 'foe'
    && targetsInRange(g, active).some((u) => u.id === clicked.id)) {
    heroAttack(clicked);
    return;
  }
  if (clicked && clicked.side === 'hero'
    && healTargets(g, active).some((u) => u.id === clicked.id)) {
    heroHeal(clicked);
    return;
  }
  if (clicked && clicked.id === active.id && g.phase === 'move') {
    g.phase = 'act'; // stay put and strike / heal / wait
    refreshHighlights();
    sfx('select');
    return;
  }
  if (g.phase === 'move' && g.moveTiles.has(key(x, y))) {
    const node = g.moveTiles.get(key(x, y));
    animateMove(active, node.path, () => {
      g.phase = 'act';
      refreshHighlights();
      // Nobody to hit and nothing to heal: end cleanly instead of stalling.
      if (targetsInRange(g, active).length === 0 && healTargets(g, active).length === 0) {
        pushLog(g, `${active.name} takes the ground and waits.`);
        finishActivation();
      }
    });
    return;
  }
  sfx('select');
}

canvas.addEventListener('mousemove', (event) => {
  const { mx, my } = toGameCoords(event);
  const tile = screenToTile(mx, my);
  g.hover = tile;
  g.hoverUnit = unitAt(g, tile.x, tile.y);
});

canvas.addEventListener('click', (event) => {
  const { mx, my } = toGameCoords(event);
  for (const b of buttonsFor(g)) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = screenToTile(mx, my);
  clickTile(tile.x, tile.y);
});

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') { pressButton('mute'); return; }
  if (k === 'r' && g.screen === 'battle') { startMission(g.mission); return; }
  if (g.screen === 'title' && (k === 'enter' || k === ' ')) { pressButton('start'); return; }
  if (g.screen === 'clear' && k === 'enter') { pressButton('next'); return; }
  if ((g.screen === 'victory' || g.screen === 'defeat') && k === 'enter') { pressButton('restart'); return; }
  if (g.screen !== 'battle') return;
  const moves = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    event.preventDefault();
    g.cursor.x = Math.max(0, Math.min(11, g.cursor.x + moves[k][0]));
    g.cursor.y = Math.max(0, Math.min(8, g.cursor.y + moves[k][1]));
    g.hover = { ...g.cursor };
    g.hoverUnit = unitAt(g, g.cursor.x, g.cursor.y);
  } else if (k === 'enter') {
    clickTile(g.cursor.x, g.cursor.y);
  } else if (k === ' ') {
    event.preventDefault();
    pressButton('wait');
  }
});

// --- boot ----------------------------------------------------------------------

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  setupShot(g, shot);
} else {
  loadMission(g, 0);
  g.screen = 'title';
  refreshHighlights();
}
status.textContent = 'Tidebound Lighthouse. Press Enter or click Light the Beacon to play.';
requestAnimationFrame(frame);
