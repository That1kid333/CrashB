// 28 stages across three islands, following the structure of the original game.
// Each stage is assembled from a deterministic mix of hand-tuned segment types.
// mix: [segment type, weight] — run, gap, stairs, narrow, bridge, islands, sidepath, moving, tunnel
// enemies: crab | lizard | plant | snake | hog | drone
// hazards: boulder (rolling), rain, dark, slippery

const defaults = {
  length: 150,
  seed: 1,
  mix: [['run', 3], ['gap', 1], ['stairs', 1], ['sidepath', 1], ['narrow', 1]],
  enemies: ['crab'],
  crateChance: 0.75,
  fruitDensity: 1,
  boulders: false,
  slippery: false,
  dark: false,
  rain: false,
};

const raw = [
  // ───────────── ISLAND 1 · N. SANITY ISLAND ─────────────
  {
    name: 'N. Sanity Beach', island: 1, theme: 'beach', length: 128, seed: 101,
    mix: [['run', 4], ['gap', 2], ['stairs', 1], ['sidepath', 2]],
    enemies: ['crab'],
  },
  {
    name: 'Jungle Rollers', island: 1, theme: 'jungle', length: 138, seed: 102,
    mix: [['run', 3], ['gap', 1], ['stairs', 1], ['sidepath', 1], ['islands', 2]],
    enemies: ['crab', 'lizard'],
  },
  {
    name: 'The Great Gate', island: 1, theme: 'jungle', length: 145, seed: 103, crateChance: 0.95,
    mix: [['run', 3], ['tunnel', 2], ['stairs', 2], ['gap', 1], ['narrow', 1]],
    enemies: ['crab', 'lizard'],
  },
  {
    name: 'Boulders', island: 1, theme: 'canyon', length: 150, seed: 104, boulders: true,
    mix: [['run', 5], ['gap', 2], ['stairs', 1], ['narrow', 1]],
    enemies: ['crab'],
  },
  {
    name: 'Upstream', island: 1, theme: 'river', length: 155, seed: 105,
    mix: [['run', 2], ['gap', 2], ['moving', 3], ['islands', 2], ['bridge', 1]],
    enemies: ['crab', 'lizard'],
  },
  {
    name: 'Rolling Stones', island: 1, theme: 'ruins', length: 160, seed: 106, boulders: true,
    mix: [['run', 2], ['stairs', 2], ['gap', 1], ['islands', 2], ['sidepath', 1]],
    enemies: ['lizard', 'snake'],
  },
  {
    name: 'Hog Wild', island: 1, theme: 'jungle', length: 162, seed: 107,
    mix: [['run', 5], ['narrow', 1], ['gap', 1], ['sidepath', 2]],
    enemies: ['hog', 'crab'],
  },
  {
    name: 'The Native Fortress', island: 1, theme: 'ruins', length: 178, seed: 108, crateChance: 0.9,
    mix: [['run', 2], ['stairs', 2], ['tunnel', 1], ['gap', 1], ['islands', 1], ['sidepath', 1]],
    enemies: ['lizard', 'snake', 'hog'],
  },
  {
    name: 'Papu Papu', island: 1, theme: 'boss_jungle', length: 20, seed: 109, boss: 'papu',
    mix: [['run', 1]], enemies: [],
  },

  // ───────────── ISLAND 2 · WUMPA ISLAND ─────────────
  {
    name: 'The Lost City', island: 2, theme: 'ruins', length: 152, seed: 201,
    mix: [['run', 2], ['stairs', 2], ['tunnel', 2], ['gap', 1], ['islands', 1], ['sidepath', 1]],
    enemies: ['lizard', 'snake'],
  },
  {
    name: 'Temple Ruins', island: 2, theme: 'ruins', length: 162, seed: 202, crateChance: 0.9,
    mix: [['run', 2], ['tunnel', 3], ['stairs', 1], ['gap', 2], ['moving', 1]],
    enemies: ['lizard', 'snake', 'plant'],
  },
  {
    name: 'Road to Nowhere', island: 2, theme: 'bridge', length: 166, seed: 203,
    mix: [['bridge', 5], ['moving', 3], ['gap', 1], ['islands', 1]],
    enemies: ['lizard'],
  },
  {
    name: 'Boulder Dash', island: 2, theme: 'canyon', length: 172, seed: 204, boulders: true,
    mix: [['run', 4], ['gap', 2], ['stairs', 1], ['narrow', 1], ['islands', 1]],
    enemies: ['lizard', 'hog'],
  },
  {
    name: 'Sunset Vista', island: 2, theme: 'sunset', length: 178, seed: 205,
    mix: [['run', 2], ['stairs', 2], ['narrow', 1], ['islands', 2], ['tunnel', 1], ['moving', 1]],
    enemies: ['lizard', 'snake', 'crab'],
  },
  {
    name: 'Koala Kong', island: 2, theme: 'boss_ruins', length: 20, seed: 206, boss: 'kong',
    mix: [['run', 1]], enemies: [],
  },
  {
    name: 'Heavy Machinery', island: 2, theme: 'factory', length: 168, seed: 207, crateChance: 0.9,
    mix: [['run', 2], ['stairs', 2], ['tunnel', 1], ['gap', 2], ['moving', 2], ['sidepath', 1]],
    enemies: ['drone', 'crab'],
  },
  {
    name: 'Cortex Power', island: 2, theme: 'factory', length: 176, seed: 208, boulders: true,
    mix: [['run', 3], ['gap', 2], ['tunnel', 1], ['narrow', 1], ['islands', 1], ['moving', 1]],
    enemies: ['drone', 'lizard'],
  },
  {
    name: 'Generator Room', island: 2, theme: 'factory', length: 180, seed: 209, crateChance: 0.95,
    mix: [['run', 2], ['tunnel', 2], ['stairs', 2], ['gap', 1], ['moving', 2], ['sidepath', 1]],
    enemies: ['drone', 'crab', 'plant'],
  },
  {
    name: 'Toxic Waste', island: 2, theme: 'toxic', length: 184, seed: 210,
    mix: [['run', 2], ['islands', 2], ['gap', 2], ['bridge', 2], ['stairs', 1], ['sidepath', 1]],
    enemies: ['drone', 'lizard', 'plant'],
  },

  // ───────────── ISLAND 3 · CORTEX ISLAND ─────────────
  {
    name: 'The High Road', island: 3, theme: 'bridge', length: 174, seed: 301,
    mix: [['bridge', 5], ['narrow', 2], ['moving', 2], ['islands', 2], ['gap', 1]],
    enemies: ['lizard'],
  },
  {
    name: 'Slippery Climb', island: 3, theme: 'storm', length: 182, seed: 302, slippery: true, rain: true,
    mix: [['stairs', 3], ['run', 2], ['islands', 2], ['narrow', 2], ['moving', 2]],
    enemies: ['snake', 'lizard', 'plant'],
  },
  {
    name: 'Lights Out', island: 3, theme: 'dark', length: 174, seed: 303, dark: true,
    mix: [['run', 2], ['tunnel', 2], ['islands', 2], ['gap', 1], ['sidepath', 2], ['stairs', 1]],
    enemies: ['snake', 'plant', 'drone'],
  },
  {
    name: 'Jaws of Darkness', island: 3, theme: 'dark', length: 184, seed: 304, dark: true, crateChance: 0.9,
    mix: [['run', 2], ['bridge', 2], ['islands', 2], ['moving', 2], ['stairs', 1], ['tunnel', 1]],
    enemies: ['lizard', 'snake', 'hog'],
  },
  {
    name: 'Castle Machinery', island: 3, theme: 'castle', length: 188, seed: 305, crateChance: 0.95,
    mix: [['run', 2], ['stairs', 2], ['tunnel', 2], ['moving', 2], ['gap', 2], ['sidepath', 1]],
    enemies: ['drone', 'hog', 'plant'],
  },
  {
    name: 'Dr. Nitrus Brio', island: 3, theme: 'boss_lab', length: 20, seed: 306, boss: 'brio',
    mix: [['run', 1]], enemies: [],
  },
  {
    name: 'The Lab', island: 3, theme: 'lab', length: 188, seed: 307, crateChance: 0.95,
    mix: [['run', 2], ['tunnel', 2], ['moving', 2], ['stairs', 1], ['gap', 2], ['islands', 2]],
    enemies: ['drone', 'crab', 'plant'],
  },
  {
    name: 'The Great Hall', island: 3, theme: 'castle', length: 194, seed: 308, crateChance: 0.95,
    mix: [['run', 2], ['stairs', 2], ['tunnel', 2], ['islands', 2], ['moving', 1], ['sidepath', 2]],
    enemies: ['hog', 'snake', 'drone'],
  },
  {
    name: 'Dr. Neo Cortex', island: 3, theme: 'boss_cortex', length: 20, seed: 309, boss: 'cortex',
    mix: [['run', 1]], enemies: [],
  },
];

export const ISLANDS = [
  { id: 1, name: 'N. Sanity Island', subtitle: 'Where it all began', color: '#ffb347', accent: '#ff7a1a' },
  { id: 2, name: 'Wumpa Island', subtitle: 'Ruins, relics & machinery', color: '#7de3a4', accent: '#2c9c68' },
  { id: 3, name: 'Cortex Island', subtitle: 'The castle and the lab', color: '#d6a7ff', accent: '#8b4bda' },
];

export const BOSSES = {
  papu: { name: 'Papu Papu', title: 'Tribal Chief', type: 'slam', hp: 3, color: '#e08a3c' },
  kong: { name: 'Koala Kong', title: 'Mutant Muscle', type: 'boulder', hp: 3, color: '#a8846a' },
  brio: { name: 'Dr. Nitrus Brio', title: 'Beaker Boss', type: 'beaker', hp: 3, color: '#6fdd6a' },
  cortex: { name: 'Dr. Neo Cortex', title: 'The Big Head', type: 'blaster', hp: 4, color: '#f2d43c' },
};

export const LEVELS = raw.map((l, i) => ({
  ...defaults,
  ...l,
  id: i + 1,
  index: i,
  isBoss: Boolean(l.boss),
  bossData: l.boss ? BOSSES[l.boss] : null,
}));

export function getLevel(id) {
  return LEVELS.find((l) => l.id === id) || null;
}

export function levelsOfIsland(island) {
  return LEVELS.filter((l) => l.island === island);
}

export const GEM_SCORE_REQUIREMENT = 1.0;
