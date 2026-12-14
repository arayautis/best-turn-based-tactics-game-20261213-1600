// Tidebound Lighthouse — classes, terrain and the three drowned-isle missions.
// One idea: five lighthouse keepers hold a sinking archipelago against the
// drowned tide, one initiative turn at a time, while the beacon sweeps.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter (Infinity = blocked), evade bonus for the
// defender standing there, and the label the preview panel explains.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, evade: 0, top: '#57a75a', side: '#3d7d43' },
  s: { name: 'Wet sand', cost: 1, evade: 0, top: '#e3c98a', side: '#c2a468' },
  f: { name: 'Pine wood', cost: 2, evade: 20, top: '#3f7d4e', side: '#2c5c39' },
  h: { name: 'Beacon hill', cost: 2, evade: 10, top: '#9db36a', side: '#77894d' },
  '^': { name: 'Black rock', cost: Infinity, evade: 0, top: '#6b7280', side: '#4b5563' },
  '~': { name: 'Tide water', cost: Infinity, evade: 0, top: '#2e7fb8', side: '#1f5f8a' },
  '=': { name: 'Rope bridge', cost: 1, evade: 0, top: '#b08954', side: '#87663c' },
  L: { name: 'The Lighthouse', cost: Infinity, evade: 0, top: '#d8d3c3', side: '#a8a28e' },
};

// Unit classes. range is [min, max] in Manhattan tiles. ability is the one
// special rule each class bends; the preview panel states it in plain words.
export const CLASSES = {
  keeper: {
    label: 'Lantern Keeper', side: 'hero', hp: 34, atk: 12, def: 3, move: 4,
    range: [1, 2], spd: 7, hit: 90, color: '#f59e0b', dark: '#92400e',
    ability: 'Lantern Ward: attacking raises a 6-point shield',
    glyph: 'K',
  },
  harpooner: {
    label: 'Harpooner', side: 'hero', hp: 25, atk: 11, def: 1, move: 4,
    range: [2, 3], spd: 8, hit: 88, color: '#0ea5e9', dark: '#075985',
    ability: 'Long harpoon: strikes from 2-3 tiles, never countered up close',
    glyph: 'H',
  },
  tidecaller: {
    label: 'Tidecaller', side: 'hero', hp: 23, atk: 13, def: 0, move: 3,
    range: [1, 2], spd: 6, hit: 85, color: '#8b5cf6', dark: '#5b21b6',
    ability: 'Tide splash: half damage to every foe beside the target',
    glyph: 'T',
  },
  mender: {
    label: 'Salt Mender', side: 'hero', hp: 24, atk: 7, def: 1, move: 4,
    range: [1, 3], spd: 9, hit: 100, color: '#34d399', dark: '#065f46',
    ability: 'Salt poultice: click a hurt ally to heal 13 instead of attacking',
    glyph: 'M',
  },
  gullrider: {
    label: 'Gull Rider', side: 'hero', hp: 27, atk: 10, def: 2, move: 6,
    range: [1, 1], spd: 11, hit: 92, color: '#f8fafc', dark: '#64748b',
    ability: 'On the wing: flies over water and rock, lands anywhere',
    glyph: 'G', flies: true,
  },
  husk: {
    label: 'Drowned Husk', side: 'foe', hp: 22, atk: 8, def: 2, move: 4,
    range: [1, 1], spd: 5, hit: 85, color: '#475569', dark: '#1e293b',
    ability: 'Drags itself ashore, barnacles and all', glyph: 'h',
  },
  spitter: {
    label: 'Brine Spitter', side: 'foe', hp: 18, atk: 9, def: 0, move: 3,
    range: [2, 3], spd: 7, hit: 84, color: '#14b8a6', dark: '#115e59',
    ability: 'Spits brine from 2-3 tiles', glyph: 's',
  },
  brute: {
    label: 'Anchor Brute', side: 'foe', hp: 36, atk: 12, def: 4, move: 3,
    range: [1, 1], spd: 4, hit: 82, color: '#7c3aed', dark: '#3b0764',
    ability: 'An anchor for a fist: slow, huge, hits like a wreck', glyph: 'B',
  },
  wraith: {
    label: 'Mist Wraith', side: 'foe', hp: 19, atk: 8, def: 1, move: 5,
    range: [1, 1], spd: 10, hit: 90, color: '#a5f3fc', dark: '#155e75',
    ability: 'Mist venom: its hits poison for 3 damage a turn', glyph: 'w',
    flies: true,
  },
  bell: {
    label: 'Bell Revenant', side: 'foe', hp: 24, atk: 10, def: 2, move: 3,
    range: [1, 2], spd: 6, hit: 86, color: '#f43f5e', dark: '#881337',
    ability: 'Sunken bell: its toll splashes foes beside the target', glyph: 'b',
  },
};

export const HERO_NAMES = {
  keeper: 'Mara', harpooner: 'Joss', tidecaller: 'Ilya',
  mender: 'Pell', gullrider: 'Suki',
};

// Three missions across the archipelago. Map rows are COLS wide, ROWS tall;
// placements are [class, x, y]. The lighthouse tile is scenery and a wall:
// the tide wants the light, the keepers are what stand in the way.
export const MISSIONS = [
  {
    name: 'Mission 1 — First Tide at Gullrock',
    brief: 'The drowned are walking out of the surf. Hold the bridge, keep the light.',
    map: [
      '~~~~..ff..~~',
      '~~..s.f...~~',
      '~..ss..hh.~^',
      '..ss.L.hh...',
      'ssss===..f..',
      '~..ss..ff...',
      '~~..s....h~~',
      '~~~....ff~~~',
      '~~~~..~~~~~~',
    ],
    heroes: [
      ['keeper', 3, 4], ['harpooner', 2, 3], ['tidecaller', 2, 5],
      ['mender', 1, 4], ['gullrider', 3, 6],
    ],
    foes: [
      ['husk', 8, 4], ['husk', 9, 3], ['spitter', 10, 5],
      ['wraith', 8, 6], ['brute', 9, 4], ['husk', 11, 3],
    ],
  },
  {
    name: 'Mission 2 — The Sunken Causeway',
    brief: 'A drowned bell tolls under the causeway. Cross it, or be crossed out.',
    map: [
      '..ff.~~~~.ff',
      '.f...~~...f.',
      '...h.==.h...',
      'ss...==...ss',
      's.L..==..^.s',
      'ss...==...ss',
      '...h.==.h...',
      '.f...~~...f.',
      '..ff.~~~~.ff',
    ],
    heroes: [
      ['keeper', 3, 4], ['harpooner', 2, 2], ['tidecaller', 2, 6],
      ['mender', 1, 4], ['gullrider', 3, 7],
    ],
    foes: [
      ['husk', 8, 4], ['spitter', 9, 2], ['bell', 9, 6],
      ['wraith', 7, 3], ['brute', 8, 5], ['spitter', 10, 4], ['husk', 9, 7],
    ],
  },
  {
    name: 'Mission 3 — The Last Light',
    brief: 'High tide, full moon, every wreck in the bay. Keep the light burning.',
    map: [
      '~.ff..^^..f~',
      '..f..hhhh.f.',
      '.ss..hLLh.ss',
      'ss...hhhh...',
      '~..f..==..f~',
      '..ss..==.ss.',
      '.f....==..f.',
      '~~.s..~~.s~~',
      '~~~~.~~.~~~~',
    ],
    heroes: [
      ['keeper', 5, 5], ['harpooner', 3, 6], ['tidecaller', 7, 6],
      ['mender', 5, 7], ['gullrider', 2, 4],
    ],
    foes: [
      ['brute', 5, 4], ['bell', 8, 3], ['wraith', 3, 3], ['wraith', 8, 5],
      ['spitter', 9, 6], ['husk', 2, 6], ['brute', 6, 3],
    ],
  },
];
