export const ISLANDS = [
  { id: 1, name: 'Cirrus Keys', subtitle: 'Palm tops and sky ports', color: '#55faff', accent: '#007fe8' },
  { id: 2, name: 'Ember Mesa', subtitle: 'Freight lines at sundown', color: '#ffca67', accent: '#e64c22' },
  { id: 3, name: 'Nova Drift', subtitle: 'The last relay beyond orbit', color: '#efafff', accent: '#7647ff' },
];

export const BOSSES = {
  ram: { name: 'Boom Beacon', title: 'Jump the pulse', type: 'slam', hp: 3 },
  mill: { name: 'Scrap Mill', title: 'Dodge the scrap', type: 'boulder', hp: 3 },
  tank: { name: 'Sludge Tank', title: 'Evade the splash', type: 'beaker', hp: 3 },
  star: { name: 'Star Eater', title: 'Weave through the orbs', type: 'blaster', hp: 4 },
};

// Courses are authored as a list of sections. Each token is `name` or `name:p1:p2`.
// Every course starts on the shared launch pad. Section meanings are documented in world.js.
//   run        flat runway with cargo + enemies
//   plaza      wide open arena with raised rewards and an enemy pack
//   gap        single pit of the given width
//   islands    N stepping islands with the given gap
//   zigzag     staggered alternating ledges (an S-curve, not a maze)
//   climb      N rising ledges (vertical tower, jet-jump required)
//   drop       N descending tiers
//   narrow     precision beam of the given depth
//   bridge     wooden bridge with N missing-plank holes
//   moving     N moving platforms (some slide sideways, some lift vertically)
//   blink      N timed platforms that switch on and off
//   launch     1 = booster jump, 2 = chained double launch
//   cargo      crate yard with stacked walls and a TNT chain
//   fork       two visibly separate routes (risky high route vs safe low route)
//   vent       N timed steam vents
//   crusher    N timed piston crushers
//   turret     N sentry turrets
//   chase      long runway with a rolling-boulder chase
//   bounce     bounce crates up to a high bonus deck
//   finale     final mixed gauntlet before the gate
const COURSES = [
  // ── World 1 · Cirrus Keys ─────────────────────────────────────────────
  ['Cloudskip Pier',        'cargo gap:3.2 islands:3:2.8 run:11 climb:3 drop:2 bounce launch', null],
  ['Fuse Garden',           'run:12 vent:3 cargo gap:3.2 fork:1 plaza:2 islands:3:3.0 bounce', null],
  ['Sunbeam Express',       'launch narrow:11 moving:2 gap:3.4 cargo:12 islands:3:3.2 climb:3 drop:2', null],
  ['Freight Fright',        'chase:18 cargo gap:3.4 islands:3:3.4 crusher:2 run:12 chase:14', 'rocks'],
  ['Tidal Switch',          'gap:3.4 zigzag:4 cargo vent:2 islands:4:3.2 launch plaza:2', null],
  ['High Dive',             'climb:4 drop:3 islands:4:3.6 gap:4.2 launch narrow:10 bounce', null],
  ['Palm Slalom',           'zigzag:5 moving:2 vent:3 islands:4:3.4 run:12 bridge:2 crusher:2 fork:2', null],
  ['Jetstream Junction',    'launch moving:2 islands:4:3.6 cargo climb:4 drop:2 gap:4.2 turret:1 climb:3', null],
  ['ram'],

  // ── World 2 · Ember Mesa ──────────────────────────────────────────────
  ['Saffron Station',       'plaza:2 crusher:3 cargo gap:3.6 moving:2 islands:4:3.4 turret:1 drop:2 launch', null],
  ['Sunset Switchbacks',    'zigzag:5 vent:4 islands:5:3.5 climb:4 drop:3 gap:4.4 fork:2 bounce', null],
  ['Foundry Run',           'chase:20 crusher:3 gap:3.6 cargo turret:2 islands:4:3.8 chase:16 bounce', 'rocks'],
  ['Cactus Canyon',         'vent:4 islands:5:3.7 zigzag:4 climb:4 drop:3 launch narrow:12 crusher:2 cargo', null],
  ['Redline Relay',         'launch:2 moving:3 blink:3 islands:5:3.8 cargo chase:18 turret:2 drop:2', null],
  ['Copper Viaduct',        'bridge:3 moving:2 crusher:3 narrow:13 turret:2 islands:5:3.9 fork:2 gap:4.4', null],
  ['Mirage Mile',           'plaza:3 zigzag:5 blink:3 vent:4 islands:5:3.9 launch moving:2 climb:4 drop:3', 'slick'],
  ['Depot Demolition',      'cargo crusher:4 chase:20 gap:3.8 turret:2 islands:5:3.9 chase:16 bounce launch', 'rocks'],
  ['Last Train Out',        'launch:2 blink:4 moving:3 narrow:14 vent:4 crusher:4 islands:5:4.0 turret:2 gap:4.6 fork:2 drop:2', null],
  ['mill'],

  // ── World 3 · Nova Drift ──────────────────────────────────────────────
  ['Orbital Outpost',       'launch:2 blink:4 moving:3 islands:6:4.0 turret:2 crusher:4 gap:4.6 zigzag:5 vent:4 bounce', null],
  ['Photon Ferry',          'moving:3 blink:4 narrow:14 launch:2 islands:6:4.2 crusher:4 turret:3 gap:4.8 fork:2 drop:3 chase:18', null],
  ['Zero Grip',             'plaza:3 zigzag:6 blink:4 islands:6:4.2 vent:5 turret:2 launch moving:3 crusher:4 drop:3 bounce', 'slick'],
  ['Meteor Shower',         'chase:24 crusher:4 islands:6:4.2 gap:4.8 turret:3 launch:2 bounce blink:4 moving:3 fork:2', 'rocks'],
  ['Gravity Well',          'climb:5 drop:4 islands:6:4.2 launch:2 moving:3 blink:4 vent:5 crusher:4 turret:3 narrow:14 bounce gap:4.8', null],
  ['tank'],
  ['Ion Overdrive',         'launch:2 moving:3 blink:5 islands:6:4.4 crusher:5 turret:3 vent:5 zigzag:6 narrow:15 fork:3 gap:5.0 chase:20 bounce', null],
  ['Event Horizon',         'plaza:3 zigzag:6 blink:5 vent:5 islands:6:4.4 moving:3 launch:2 crusher:5 turret:3 gap:5.0 drop:4 chase:22 bounce', 'slick'],
  ['star'],
];

function parseCourse(spec) {
  return spec.trim().split(/\s+/).map((tok) => {
    const [t, ...rest] = tok.split(':');
    return rest.length ? { t, p: rest.map(Number) } : { t };
  });
}

export const LEVELS = COURSES.map(([name, spec, hazard], index) => {
  const island = index < 9 ? 1 : index < 19 ? 2 : 3;
  const bossData = BOSSES[name];
  return {
    id: index + 1, index, island, theme: ['beach', 'sunset', 'lab'][island - 1],
    name: bossData?.name || name, seed: 827 + index * 31,
    route: bossData ? [] : parseCourse(spec),
    boss: bossData ? name : null, bossData, isBoss: !!bossData,
    enemies: [['crab', 'lizard', 'plant'], ['hog', 'snake', 'drone', 'lizard'], ['drone', 'plant', 'hog']][island - 1],
    boulders: hazard === 'rocks', slippery: hazard === 'slick',
  };
});

export function dailyStage(day) {
  const courses = LEVELS.filter(l => !l.isBoss);
  return courses[day % courses.length];
}

export function getLevel(id) {
  return LEVELS.find(l => l.id === id) || null;
}

export function levelsOfIsland(island) {
  return LEVELS.filter(l => l.island === island);
}
