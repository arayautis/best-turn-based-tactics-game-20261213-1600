// Tactics rules: movement flood-fill over terrain, attack/heal ranges,
// damage preview (hit chance, terrain cover, counterattack) and resolution.

import { CLASSES, COLS, ROWS, TERRAIN } from './data.js';
import { pushLog, unitAt } from './state.js';

export const key = (x, y) => x + ',' + y;
export const dist = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export function terrainAt(g, x, y) { return TERRAIN[g.map[y][x]]; }

function enterCost(g, unit, x, y) {
  const ch = g.map[y][x];
  if (ch === 'L') return Infinity; // nobody stands on the lighthouse
  if (CLASSES[unit.cls].flies) return 1; // wings ignore water and rock
  return TERRAIN[ch].cost;
}

// Dijkstra over terrain costs. Returns Map key -> {x, y, cost, path} for
// every tile the unit can end its move on (its own tile included, cost 0).
export function reachableTiles(g, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map([[key(unit.x, unit.y),
    { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] }]]);
  const frontier = [...best.values()];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = enterCost(g, unit, x, y);
      if (!Number.isFinite(step)) continue;
      const occupant = unitAt(g, x, y);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, [x, y]] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  // Cannot end a move sharing a tile with anyone.
  for (const [k, node] of best) {
    const occ = unitAt(g, node.x, node.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from where it stands (red overlay), and for the
// mender the ally tiles she could heal (green overlay).
export function strikeTiles(g, unit) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const out = new Map();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = dist(unit.x, unit.y, x, y);
    if (d >= lo && d <= hi) out.set(key(x, y), { x, y });
  }
  return out;
}

export function targetsInRange(g, unit, fromX = unit.x, fromY = unit.y) {
  const [lo, hi] = CLASSES[unit.cls].range;
  return g.units.filter((u) => !u.dead && u.side !== unit.side
    && dist(fromX, fromY, u.x, u.y) >= lo && dist(fromX, fromY, u.x, u.y) <= hi);
}

export function healTargets(g, unit) {
  if (unit.cls !== 'mender') return [];
  const [, hi] = CLASSES.mender.range;
  return g.units.filter((u) => !u.dead && u.side === 'hero' && u.hp < u.maxHp
    && dist(unit.x, unit.y, u.x, u.y) <= hi);
}

// The preview the player reads before committing: hit chance after terrain
// cover, expected damage, splash victims, and whether a counter comes back.
export function previewAttack(g, attacker, defender) {
  const a = CLASSES[attacker.cls], d = CLASSES[defender.cls];
  const cover = terrainAt(g, defender.x, defender.y).evade;
  const highGround = g.map[attacker.y][attacker.x] === 'h' ? 2 : 0;
  const hit = Math.max(35, Math.min(100, a.hit - cover + (highGround ? 10 : 0)));
  const dmg = Math.max(1, a.atk + highGround - d.def);
  const counterD = dist(attacker.x, attacker.y, defender.x, defender.y);
  const canCounter = defender.hp > dmg
    && counterD >= d.range[0] && counterD <= d.range[1] && defender.cls !== 'mender';
  const splash = (attacker.cls === 'tidecaller' || attacker.cls === 'bell')
    ? g.units.filter((u) => !u.dead && u.side === defender.side && u.id !== defender.id
        && dist(defender.x, defender.y, u.x, u.y) === 1)
    : [];
  return {
    hit, dmg, cover, highGround, splash,
    counter: canCounter ? Math.max(1, Math.floor((d.atk - a.def) * 0.6)) : 0,
    lethal: dmg >= defender.hp + defender.shield,
  };
}

function addFloater(g, unit, text, color, big = false) {
  g.floaters.push({ x: unit.px, y: unit.py, text, color, t: 0, big });
}

export function burst(g, unit, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const ang = g.rng() * Math.PI * 2, sp = 0.6 + g.rng() * 1.8;
    g.particles.push({
      x: unit.px, y: unit.py, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1.2,
      t: 0, life: 0.5 + g.rng() * 0.5, color,
    });
  }
}

function dealDamage(g, target, amount, source) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed; left -= absorbed;
  }
  target.hp -= left;
  target.flash = 1;
  if (source && source.side === 'hero') g.stats.dealt += amount;
  if (target.side === 'hero') g.stats.taken += amount;
  if (target.hp <= 0 && !target.dead) {
    target.hp = 0; target.dead = true;
    addFloater(g, target, 'DOWN', '#f8fafc', true);
    burst(g, target, CLASSES[target.cls].color, 26);
    pushLog(g, `${target.name} goes under the tide.`);
  }
  return left;
}

// Resolve one attack (and splash, poison, ward, counter). Returns a short
// event tag for sound: 'hit' | 'miss' | 'kill'.
export function resolveAttack(g, attacker, defender) {
  const p = previewAttack(g, attacker, defender);
  const roll = g.rng() * 100;
  attacker.lunge = 1;
  if (roll > p.hit) {
    const why = p.cover > 0 ? `MISS — ${terrainAt(g, defender.x, defender.y).name} cover!` : 'MISS!';
    addFloater(g, defender, why, '#e2e8f0');
    pushLog(g, `${attacker.name} misses ${defender.name} (${p.hit}% to hit).`);
    return 'miss';
  }
  const crit = g.rng() < 0.1;
  const dmg = crit ? Math.round(p.dmg * 1.5) : p.dmg;
  dealDamage(g, defender, dmg, attacker);
  addFloater(g, defender, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#fbbf24' : '#fecaca', crit);
  burst(g, defender, '#fca5a5', 10);
  pushLog(g, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' (critical)' : ''}.`);
  if (attacker.cls === 'wraith' && !defender.dead) {
    defender.poison = 3;
    addFloater(g, defender, 'POISONED', '#a5f3fc');
  }
  if (attacker.cls === 'keeper') {
    attacker.shield = Math.max(attacker.shield, 6);
    addFloater(g, attacker, 'WARD +6', '#fcd34d');
  }
  for (const victim of p.splash) {
    const splashDmg = Math.max(1, Math.floor(dmg / 2));
    dealDamage(g, victim, splashDmg, attacker);
    addFloater(g, victim, 'splash -' + splashDmg, '#c4b5fd');
  }
  if (!defender.dead && p.counter > 0 && g.rng() * 100 <= CLASSES[defender.cls].hit) {
    dealDamage(g, attacker, p.counter, defender);
    addFloater(g, attacker, 'counter -' + p.counter, '#fdba74');
    pushLog(g, `${defender.name} counters for ${p.counter}.`);
  }
  return defender.dead ? 'kill' : 'hit';
}

export function resolveHeal(g, mender, ally) {
  const amount = Math.min(13, ally.maxHp - ally.hp);
  ally.hp += amount;
  ally.poison = 0;
  g.stats.healed += amount;
  addFloater(g, ally, '+' + amount + ' HP', '#6ee7b7', true);
  burst(g, ally, '#6ee7b7', 12);
  pushLog(g, `${mender.name} patches ${ally.name} (+${amount} HP, poison cleansed).`);
  return amount;
}

// Poison ticks at the start of the victim's own activation.
export function tickPoison(g, unit) {
  if (unit.poison <= 0 || unit.dead) return false;
  unit.poison -= 1;
  dealDamage(g, unit, 3, null);
  addFloater(g, unit, 'poison -3', '#a5f3fc');
  pushLog(g, `Mist venom burns ${unit.name} for 3.`);
  return unit.dead;
}
