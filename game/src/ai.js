// Enemy brain: each drowned unit scores every tile it can reach against
// every keeper it could strike from there, preferring kills, then the
// mender, then raw expected damage — and otherwise shambles toward the
// nearest keeper so the tide always closes in.

import { dist, previewAttack, reachableTiles, targetsInRange } from './rules.js';
import { living } from './state.js';

export function planEnemyTurn(g, unit) {
  const reach = reachableTiles(g, unit);
  let best = null;
  for (const node of reach.values()) {
    for (const target of targetsInRange(g, unit, node.x, node.y)) {
      // Preview from the destination tile, not from where it stands now.
      const saved = { x: unit.x, y: unit.y };
      unit.x = node.x; unit.y = node.y;
      const p = previewAttack(g, unit, target);
      unit.x = saved.x; unit.y = saved.y;
      let score = (p.hit / 100) * p.dmg + p.splash.length * 4 - p.counter * 0.7;
      if (p.lethal) score += 40;
      if (target.cls === 'mender') score += 7; // drown the healer first
      if (target.cls === 'tidecaller') score += 4;
      score -= node.cost * 0.15;
      if (!best || score > best.score) best = { score, node, target };
    }
  }
  if (best) return { path: best.node.path, target: best.target };

  // No strike available: close on the nearest keeper, preferring cover.
  const heroes = living(g, 'hero');
  let bestNode = null, bestScore = -Infinity;
  for (const node of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => dist(node.x, node.y, h.x, h.y)));
    const cover = g.map[node.y][node.x] === 'f' ? 1.5 : 0;
    const score = -nearest * 3 + cover - node.cost * 0.1;
    if (score > bestScore) { bestScore = score; bestNode = node; }
  }
  return { path: bestNode ? bestNode.path : [[unit.x, unit.y]], target: null };
}
