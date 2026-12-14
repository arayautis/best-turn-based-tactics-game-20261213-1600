// Deterministic screenshot scenes (?shot=play|start|deep|end&seed=1):
// real mid-battle states of the game's own code, frozen for the camera.

import { healTargets, key, reachableTiles, targetsInRange } from './rules.js';
import { loadMission } from './state.js';

function place(g, cls, x, y, hp = null, nth = 0) {
  const u = g.units.filter((unit) => unit.cls === cls)[nth];
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== null) u.hp = hp;
  return u;
}

function makeActive(g, unit, hoverUnit) {
  g.queue = [unit.id, ...g.queue.filter((id) => id !== unit.id)];
  g.turnIdx = 0;
  g.phase = 'move';
  g.moveTiles = reachableTiles(g, unit);
  g.attackTiles = new Map(targetsInRange(g, unit).map((u) => [key(u.x, u.y), { x: u.x, y: u.y }]));
  g.healTiles = new Map(healTargets(g, unit).map((u) => [key(u.x, u.y), { x: u.x, y: u.y }]));
  g.hoverUnit = hoverUnit;
  g.hover = hoverUnit ? { x: hoverUnit.x, y: hoverUnit.y } : null;
  g.cursor = g.hover ? { ...g.hover } : { x: unit.x, y: unit.y };
}

export function setupShot(g, shot) {
  g.time = 1.35;
  g.frozen = true;
  if (shot === 'start') {
    loadMission(g, 0);
    g.screen = 'title';
    return;
  }
  if (shot === 'deep') {
    loadMission(g, 1);
    g.round = 3;
    const tide = place(g, 'tidecaller', 5, 4, 16);
    place(g, 'keeper', 4, 4, 22);
    place(g, 'harpooner', 3, 2, 18);
    place(g, 'mender', 2, 4, 21);
    place(g, 'gullrider', 6, 6, 20);
    const bell = place(g, 'bell', 7, 4, 19);
    place(g, 'husk', 7, 3, 14, 0);
    place(g, 'brute', 8, 4, 30);
    place(g, 'spitter', 9, 2, 18, 0);
    place(g, 'wraith', 8, 6, 12);
    g.log = ['Ilya calls the tide up the causeway…', 'The sunken bell tolls under the bridge.'];
    g.floaters = [{ x: 8, y: 6, text: '-8', color: '#fecaca', t: 0.4, big: false }];
    makeActive(g, tide, bell);
    return;
  }
  if (shot === 'end') {
    loadMission(g, 2);
    g.round = 6;
    place(g, 'keeper', 5, 5, 18);
    place(g, 'harpooner', 4, 6, 14);
    place(g, 'tidecaller', 6, 6, 11);
    place(g, 'mender', 5, 7, 21);
    place(g, 'gullrider', 6, 4, 17);
    for (const u of g.units) if (u.side === 'foe') { u.dead = true; u.hp = 0; }
    g.stats = { dealt: 214, taken: 96, healed: 52, turns: 47 };
    g.screen = 'victory';
    g.phase = 'over';
    return;
  }
  // Default 'play': the cover — Mara on the rope bridge, blue move tiles,
  // the Anchor Brute in lantern range, preview panel open, turn rail live.
  loadMission(g, 0);
  g.round = 2;
  const keeper = place(g, 'keeper', 5, 4, 24);
  keeper.shield = 6;
  place(g, 'harpooner', 4, 3, 19);
  place(g, 'tidecaller', 4, 5, 20);
  place(g, 'mender', 3, 4, 21);
  place(g, 'gullrider', 6, 6, 24);
  const brute = place(g, 'brute', 7, 4, 31);
  place(g, 'husk', 8, 3, 12, 0);
  place(g, 'husk', 9, 4, 20, 1);
  place(g, 'spitter', 9, 5, 18);
  const wraith = place(g, 'wraith', 8, 6, 13);
  wraith.poison = 0;
  place(g, 'husk', 11, 3, 20, 2);
  g.log = ['Joss harpoons the Husk for 8.', 'Mist venom burns Suki for 3.', 'Mara raises her lantern ward.'];
  g.floaters = [
    { x: 8, y: 3, text: '-8', color: '#fecaca', t: 0.35, big: false },
    { x: 5, y: 4, text: 'WARD +6', color: '#fcd34d', t: 0.55, big: false },
  ];
  g.stats = { dealt: 58, taken: 21, healed: 13, turns: 14 };
  makeActive(g, keeper, brute);
}
