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

// Each letter is one encounter. The seed controls dressing and enemy placement.
const segments = {
  R: 'run', G: 'gap', S: 'stairs', N: 'narrow', B: 'bridge', I: 'islands',
  F: 'sidepath', M: 'moving', T: 'tunnel', L: 'launch', Y: 'fork', C: 'cargo',
};
const routes = [
  ['Cloudskip Pier', 'CGLRYSLC'],
  ['Fuse Garden', 'RCFGBTCGL'],
  ['Sunbeam Express', 'LBSYGLBL'],
  ['Freight Fright', 'RCNGRTCG', 'rocks'],
  ['Tidal Switch', 'YSMFMBLC'],
  ['High Dive', 'SILFCIGL'],
  ['Palm Slalom', 'TLNYSLNTC'],
  ['Jetstream Junction', 'YBIMCGYSL'],
  ['ram'],

  ['Saffron Station', 'TLFYCGNGCL'],
  ['Sunset Switchbacks', 'YSYINCYBLS'],
  ['Foundry Run', 'BCTRGCSNGR', 'rocks'],
  ['Cactus Canyon', 'IYNCMLFIC'],
  ['Redline Relay', 'LLBGLSTLLG'],
  ['Copper Viaduct', 'BMBIYCMBL'],
  ['Mirage Mile', 'FCNGLYNGMC', 'slick'],
  ['Depot Demolition', 'CTCYCSCLTC', 'rocks'],
  ['Last Train Out', 'TMLIYSLBCY'],
  ['mill'],

  ['Orbital Outpost', 'LGFIMYCTSL'],
  ['Photon Ferry', 'MYMLBIYMC'],
  ['Zero Grip', 'SBNYCLINLG', 'slick'],
  ['Meteor Shower', 'TNGLCRYTBGC', 'rocks'],
  ['Gravity Well', 'IYMSILCYMI'],
  ['tank'],
  ['Ion Overdrive', 'LCYLBMGLSILT'],
  ['Event Horizon', 'TCINMLYSBCIM', 'slick'],
  ['star'],
];

export const LEVELS = routes.map(([name, sequence, hazard], index) => {
  const island = index < 9 ? 1 : index < 19 ? 2 : 3;
  const bossData = BOSSES[name];
  const route = Array.from(sequence || '', key => segments[key]);
  return {
    id: index + 1, index, island, theme: ['beach', 'sunset', 'lab'][island - 1],
    name: bossData?.name || name, seed: 827 + index * 31,
    route, length: bossData ? 20 : 26 + route.length * 14,
    boss: bossData ? name : null, bossData, isBoss: !!bossData,
    enemies: [['crab', 'lizard'], ['hog', 'snake', 'drone'], ['drone', 'plant', 'hog']][island - 1],
    crateChance: 0.8, boulders: hazard === 'rocks', slippery: hazard === 'slick',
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
