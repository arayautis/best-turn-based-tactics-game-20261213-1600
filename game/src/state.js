// Battle state: seeded random, unit creation, the initiative queue that
// drives the turn-order panel, and mission setup / win-lose checks.

import { CLASSES, HERO_NAMES, MISSIONS } from './data.js';

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromUrl() {
  const raw = new URLSearchParams(location.search).get('seed');
  const n = Number(raw);
  return Number.isFinite(n) && raw !== null ? Math.floor(Math.abs(n)) : 20261214;
}

let nextId = 1;
export function makeUnit(cls, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, side: c.side, x, y,
    name: c.side === 'hero' ? HERO_NAMES[cls] : c.label,
    hp: c.hp, maxHp: c.hp, shield: 0, poison: 0,
    px: x, py: y, // animated position in tile space
    lunge: 0, flash: 0, dead: false, acted: false,
  };
}

export function createGame(seed) {
  return {
    seed, rng: makeRng(seed),
    screen: 'title', // title | battle | clear | victory | defeat
    mission: 0, map: MISSIONS[0].map, units: [],
    queue: [], turnIdx: 0, round: 1,
    phase: 'move', // move | act | anim | ai | over
    moveTiles: new Map(), attackTiles: new Map(), healTiles: new Map(),
    hover: null, cursor: { x: 3, y: 4 }, hoverUnit: null,
    log: [], floaters: [], particles: [], projectiles: [],
    anim: null, aiTimer: 0, time: 0, frozen: false,
    message: '', stats: { dealt: 0, taken: 0, healed: 0, turns: 0 },
    muted: false, shake: 0,
  };
}

export function loadMission(g, idx) {
  const m = MISSIONS[idx];
  g.mission = idx;
  g.map = m.map;
  g.units = [
    ...m.heroes.map(([cls, x, y]) => makeUnit(cls, x, y)),
    ...m.foes.map(([cls, x, y]) => makeUnit(cls, x, y)),
  ];
  g.round = 1;
  g.floaters = []; g.particles = []; g.projectiles = [];
  g.anim = null; g.hover = null; g.hoverUnit = null;
  g.log = [m.brief];
  rollInitiative(g);
  g.screen = 'battle';
  g.message = m.name;
  return m;
}

// Initiative: fastest first, heroes win ties so the player opens the story.
export function rollInitiative(g) {
  g.queue = g.units.filter((u) => !u.dead)
    .sort((a, b) => CLASSES[b.cls].spd - CLASSES[a.cls].spd
      || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  g.turnIdx = 0;
  for (const u of g.units) u.acted = false;
}

export function unitById(g, id) { return g.units.find((u) => u.id === id) || null; }
export function activeUnit(g) { return unitById(g, g.queue[g.turnIdx]); }
export function unitAt(g, x, y) {
  return g.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
}
export function living(g, side) {
  return g.units.filter((u) => !u.dead && u.side === side);
}

// Upcoming activations for the turn-order panel, wrapping into next round.
export function upcomingTurns(g, count) {
  const out = [];
  const alive = g.queue.map((id) => unitById(g, id)).filter((u) => u && !u.dead);
  for (let i = g.turnIdx; i < alive.length && out.length < count; i++) out.push(alive[i]);
  if (out.length < count) {
    const next = [...alive].sort((a, b) => CLASSES[b.cls].spd - CLASSES[a.cls].spd);
    for (const u of next) { if (out.length >= count) break; out.push(u); }
  }
  return out;
}

export function checkBattleEnd(g) {
  if (living(g, 'foe').length === 0) {
    g.screen = g.mission >= MISSIONS.length - 1 ? 'victory' : 'clear';
    g.phase = 'over';
    return true;
  }
  if (living(g, 'hero').length === 0) {
    g.screen = 'defeat';
    g.phase = 'over';
    return true;
  }
  return false;
}

export function pushLog(g, line) {
  g.log.push(line);
  if (g.log.length > 5) g.log.shift();
}
