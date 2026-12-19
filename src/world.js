// Procedural-but-deterministic level construction for all 28 stages.
import * as THREE from 'three';
import { mulberry32, pick, range, weightedPick } from './rng.js';

const CRATE_TYPES = [
  ['basic', 34], ['fruit', 20], ['tnt', 11], ['bounce', 10],
  ['aku', 9], ['mystery', 8], ['checkpoint', 8],
];

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function buildLevel(def, art) {
  const rng = mulberry32(def.seed * 7 + 11);
  const T = art.theme;
  const d = {
    def, art, rng,
    group: new THREE.Group(),
    surfaces: [], pads: [],
    crates: [],
    enemies: [],
    fruits: [],
    movers: [],
    checkpoints: [],
    activeCheckpoint: null,
    goal: null,
    goalZ: def.length,
    spawn: { x: 0, y: 0.02, z: 3 },
    length: def.length,
    time: 0,
    dark: Boolean(def.dark || T.dark),
    slippery: Boolean(def.slippery),
    rain: Boolean(def.rain || T.rain),
    boss: null,
    totalCrates: 0,
  };

  // ── helpers ──
  const addFloor = (cx, top, width, depth, zStart, kind, opts = {}) => {
    const zc = zStart + depth / 2;
    const mesh = art.makePlatform(cx, top, width, depth, zc, kind || T.ground, opts);
    d.group.add(mesh);
    const s = {
      minX: cx - width / 2, maxX: cx + width / 2,
      minZ: zStart, maxZ: zStart + depth,
      top, width, depth, zStart, zEnd: zStart + depth, cx,
      kind: kind || T.ground, mesh,
    };
    d.surfaces.push(s);
    return s;
  };

  const addMover = (cx, top, width, depth, zStart, kind, opts) => {
    const s = addFloor(cx, top, width, depth, zStart, kind, opts);
    const m = { ...s, baseX: cx, baseZ: zStart + depth / 2, phase: opts.phase || 0, speed: opts.speed || 0.6, amp: opts.amp || 1.5, prevX: cx };
    // replace surface entry with the mover itself so player.ground references it
    d.surfaces[d.surfaces.length - 1] = m;
    d.movers.push(m);
    return m;
  };

  const decorateSides = (s, countPerSide = 1, opts = {}) => {
    if (opts.skip) return;
    const kinds = T.decor;
    for (const side of [-1, 1]) {
      const n = opts.sides === 1 && side !== opts.keepSide ? 0 : countPerSide;
      for (let i = 0; i < n; i++) {
        if (rng() < 0.15) continue;
        const kind = pick(rng, kinds);
        const depth = s.depth;
        if (depth < 2.6) continue;
        const z = s.zStart + 1.0 + rng() * Math.max(0.1, depth - 2.0);
        const w = s.width;
        const x = s.cx + side * (w / 2 + 1.4 + rng() * 2.1);
        const topY = Math.max(T.waterY + 0.75, s.top - 1.0);
        // chunky little island base
        const baseKind = T.ground === 'metal' || T.ground === 'plate' || T.ground === 'lab' ? 'metal' : (rng() < 0.5 ? 'rock' : T.trim);
        const base = art.makePlatform(x, topY, 2.0, 2.2, z, baseKind, { trim: false, thick: 1.4 });
        d.group.add(base);
        d.surfaces.push({
          minX: x - 1.0, maxX: x + 1.0, minZ: z - 1.1, maxZ: z + 1.1,
          top: topY, width: 2.0, depth: 2.2, zStart: z - 1.1, zEnd: z + 1.1, cx: x,
          kind: baseKind, mesh: base, decorIsland: true,
        });
        const decor = art.makeDecor(kind);
        decor.position.set(x + (rng() - 0.5) * 0.5, topY, z + (rng() - 0.5) * 0.5);
        decor.rotation.y = rng() * Math.PI * 2;
        const sc = 0.85 + rng() * 0.35;
        decor.scale.setScalar(sc);
        d.group.add(decor);
        if (decor.userData.flame || decor.userData.gear) d.movers.push({ decor });
      }
    }
  };

  const maybeCheckpoint = (s) => {
    if (def.boss) return;
    if (s.zEnd < d.nextCheckpoint || s.width < 2.4 || s.depth < 5) return;
    if (d.checkpoints.length >= 4) return;
    const x = s.cx + (s.width / 2 - 0.65);
    const z = s.zStart + Math.min(1.6, s.depth / 2);
    const mesh = art.makeCheckpoint();
    mesh.position.set(x, s.top, z);
    d.group.add(mesh);
    d.checkpoints.push({
      x, y: s.top, z, mesh, activated: false,
      respawn: { x: s.cx, y: s.top, z: z + 1.1 },
      trigger: { minX: s.minX, maxX: s.maxX, z },
      idx: d.checkpoints.length,
    });
    d.nextCheckpoint = s.zEnd + Math.max(36, def.length / 3.4);
  };
  d.nextCheckpoint = Math.max(34, def.length * 0.28);

  const addFruit = (x, y, z) => {
    d.fruits.push({ x, y, z, taken: false, bob: rng() * 6.28, index: d.fruits.length });
  };

  const addFruitLine = (s, x, fracStart = 0.55, count = 4, yOff = 1.15) => {
    const z0 = s.zStart + s.depth * fracStart;
    for (let i = 0; i < count; i++) {
      const z = z0 + i * 1.05;
      if (z > s.zEnd - 0.6) break;
      addFruit(clamp(x, s.minX + 0.6, s.maxX - 0.6), s.top + yOff, z);
    }
  };

  const addFruitArc = (x, yStart, peak, z0, z1, count = 5) => {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      addFruit(x, yStart + (peak - yStart) * Math.sin(Math.PI * t), z0 + (z1 - z0) * t);
    }
  };

  const placeCrate = (type, x, floorY, z, stackLevel = 0) => {
    const size = 0.86;
    const bottom = floorY + stackLevel * size;
    const cy = bottom + size / 2;
    const mesh = art.makeCrate(type);
    mesh.position.set(x, cy, z);
    mesh.scale.setScalar(0.001);
    d.group.add(mesh);
    const c = {
      type, x, y: cy, z, bottom, top: bottom + size, half: size / 2,
      alive: true, mesh, timer: 0, triggered: false, pop: 0, stackLevel, spin: rng() * 6.28,
    };
    d.crates.push(c);
    d.totalCrates++;
    return c;
  };

  const randomType = (exclude = []) => {
    const entries = CRATE_TYPES.filter(([t]) => !exclude.includes(t));
    return weightedPick(rng, entries);
  };

  const addCratePattern = (s, chanceMult = 1) => {
    if (rng() > def.crateChance * chanceMult) return;
    const mid = s.zStart + s.depth * (0.4 + rng() * 0.15);
    const w = s.width;
    const side = rng() < 0.5 ? -1 : 1;
    const patterns = [];
    if (w >= 5.2) patterns.push(['line3', 22], ['stack', 20], ['tntRow', 10], ['machine', 8]);
    patterns.push(['single', 22], ['bounce', 10], ['aku', 8], ['fruitCache', 10], ['zLine', 14], ['mystery', 6]);
    const pat = weightedPick(rng, patterns);
    if (pat === 'line3') {
      const types = [randomType(['bounce', 'aku']), randomType(['tnt', 'bounce', 'aku', 'mystery']), randomType(['bounce', 'aku'])];
      for (let i = 0; i < 3; i++) placeCrate(types[i], s.cx + (i - 1) * 0.92, s.top, mid);
    } else if (pat === 'stack') {
      const x = s.cx + side * Math.min(1.5, w / 2 - 1.0);
      placeCrate(pick(rng, ['basic', 'fruit', 'basic', 'tnt']), x, s.top, mid, 0);
      placeCrate(pick(rng, ['bounce', 'mystery', 'aku', 'fruit', 'tnt']), x, s.top, mid, 1);
    } else if (pat === 'tntRow') {
      placeCrate('basic', s.cx - 0.92, s.top, mid);
      placeCrate('tnt', s.cx, s.top, mid);
      placeCrate('basic', s.cx + 0.92, s.top, mid);
    } else if (pat === 'machine') {
      const x = s.cx + side * 1.1;
      placeCrate('bounce', x, s.top, mid - 1.1);
      placeCrate('tnt', x, s.top, mid + 0.1);
      placeCrate('basic', x, s.top, mid + 1.3);
    } else if (pat === 'single') {
      const x = s.cx + side * (w / 2 - 0.85);
      placeCrate(randomType(['checkpoint']), x, s.top, mid);
    } else if (pat === 'bounce') {
      placeCrate('bounce', s.cx + side * Math.min(1.2, w / 2 - 0.9), s.top, mid);
    } else if (pat === 'aku') {
      placeCrate('aku', s.cx + side * (w / 2 - 0.9), s.top, mid);
    } else if (pat === 'fruitCache') {
      const x = s.cx + side * (w / 2 - 0.9);
      placeCrate('fruit', x, s.top, mid);
      if (rng() < 0.5) placeCrate('fruit', x, s.top, mid + 0.92, 0);
    } else if (pat === 'zLine') {
      const x = s.cx + side * Math.min(1.2, w / 2 - 0.9);
      const n = s.depth > 9 ? 3 : 2;
      for (let i = 0; i < n; i++) placeCrate(randomType(['bounce', 'aku', 'checkpoint']), x, s.top, mid - 0.8 + i * 0.95);
    } else if (pat === 'mystery') {
      placeCrate('mystery', s.cx, s.top, mid);
    }
  };

  const addEnemyAt = (type, x, y, z, s) => {
    const mesh = art.makeEnemy(type);
    mesh.position.set(x, y, z);
    d.group.add(mesh);
    const e = {
      type, x, y, z, homeX: x, homeZ: z, mesh, floorY: y, alive: true,
      phase: rng() * 6.28, dir: rng() < 0.5 ? -1 : 1,
      speed: type === 'crab' ? 1.7 : type === 'lizard' ? 2.0 : type === 'hog' ? 4.6 : type === 'drone' ? 2.4 : 0,
      activated: false, radius: type === 'hog' ? 0.62 : 0.54,
      bounds: {
        cx: s.cx, halfW: Math.max(0.2, s.width / 2 - 0.75),
        zMin: s.zStart + 0.8, zMax: s.zEnd - 0.8,
      },
      baseY: y,
    };
    d.enemies.push(e);
    return e;
  };

  const addEnemy = (s, frac = 0.55) => {
    if (!def.enemies || !def.enemies.length) return;
    if (rng() < 0.2) return;
    const type = pick(rng, def.enemies);
    const x = s.cx + (rng() * 2 - 1) * Math.max(0, s.width / 2 - 1.15);
    let z = s.zStart + s.depth * frac;
    for (let tries = 0; tries < 4; tries++) {
      const hit = d.crates.some((c) => Math.abs(c.z - z) < 1.15 && Math.abs(c.x - x) < 0.95 && Math.abs(c.bottom - s.top) < 0.5);
      if (!hit) break;
      z = clamp(z + (tries % 2 ? -1 : 1) * 1.25, s.zStart + 1.2, s.zEnd - 1.2);
    }
    const y = type === 'drone' ? s.top + 1.65 : s.top;
    addEnemyAt(type, x, y, z, s);
    if (rng() < 0.18 && s.width > 5) {
      const type2 = pick(rng, def.enemies);
      const x2 = s.cx + (rng() * 2 - 1) * Math.max(0, s.width / 2 - 1.15);
      addEnemyAt(type2, x2, type2 === 'drone' ? s.top + 1.65 : s.top, s.zStart + s.depth * Math.min(0.8, frac + 0.2), s);
    }
  };

  const addArch = (s, z, style) => {
    const x = s.width / 2 + 0.35;
    const h = 6.8;
    const mat = art.groundMat(style === 'metal' ? 'metal' : (T.accent === 'moss' ? 'moss' : 'stone'), 1, 1);
    for (const side of [-1, 1]) {
      const pil = art.box(0.62, h, 0.62, mat, s.cx + side * x, s.top + h / 2, z);
      d.group.add(pil);
    }
    const beam = art.box(x * 2 + 0.7, 0.5, 0.75, mat, s.cx, s.top + h + 0.1, z);
    d.group.add(beam);
    if (T.dark || T.water === 0x35d6ff || style === 'metal') {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), art.glowMat(style === 'metal' ? 0x59e0ff : 0xffc04a));
      art.geos.push(lamp.geometry);
      lamp.position.set(s.cx, s.top + h - 0.25, z);
      d.group.add(lamp);
    }
  };

  // ── Build the stage ──
  if (def.boss) {
    buildBossArena();
  } else {
    buildStage();
  }

  function buildStage() {
    // start pad (extends behind the spawn so stepping back doesn't drop you in the water)
    const start = addFloor(0, 0, 7.4, 16, -4, T.ground);
    decorateSides(start, 2);
    addFruitLine(start, 0, 0.56, 4);
    let z = 12;
    let y = 0;

    // The first volley teaches chaining before the first pit.
    for (const x of [-1, 0, 1]) placeCrate(x ? 'basic' : 'aku', x, 0, 10);
    if (def.id === 2) placeCrate('tnt', 2.45, 0, 8);
    for (const type of def.route) {
      if (type === 'launch') {
        const runway = addFloor(0, y, 5, 8, z);
        const pad = art.makeBooster();
        pad.position.set(0, y + 0.025, z + 6);
        d.group.add(pad);
        d.pads.push({ z: z + 6, y, mesh: pad });
        decorateSides(runway, 1);
        addFruitArc(0, y + 1, y + 4.6, z + 6, z + 15, 9);
        const ring = art.makeHoop();
        ring.position.set(0, y + 4.4, z + 10.5);
        d.group.add(ring);
        const landing = addFloor(0, y, 7, 9, z + 13);
        addFruitLine(landing, 0, 0.45);
        maybeCheckpoint(landing);
        z += 22;
      } else if (type === 'fork') {
        const sign = rng() < 0.5 ? 1 : -1;
        for (const side of [-1, 1]) {
          const high = side === sign;
          const x = side * 2.65;
          const fork = addFloor(x, y + (high ? 0.85 : 0), high ? 2.6 : 3.6, 10, z + 1.5);
          addFruitLine(fork, x, 0.12, 7);
          if (high) placeCrate('mystery', x, fork.top, z + 9);
          else addEnemy(fork);
        }
        const join = addFloor(0, y, 8, 8, z + 13);
        decorateSides(join, 1);
        maybeCheckpoint(join);
        z += 21;
      } else if (type === 'cargo') {
        const deck = addFloor(0, y, 7, 14, z);
        for (let i = 0; i < 3; i++) {
          const x = (i - 1) * 1.65;
          placeCrate(i === 1 ? 'fruit' : 'basic', x, y, z + 5 + i * 1.4);
          placeCrate(i === 1 ? 'mystery' : 'basic', x + 0.92, y, z + 5 + i * 1.4);
        }
        addEnemyAt('crab', 0, y, z + 11, deck);
        decorateSides(deck, 1);
        maybeCheckpoint(deck);
        z += 14;
      } else if (type === 'run') {
        const w = range(rng, 6.0, 7.3);
        const dep = range(rng, 8.5, 12);
        const s = addFloor(0, y, w, dep, z, T.ground);
        decorateSides(s, 2);
        addCratePattern(s, 1);
        addFruitLine(s, (rng() < 0.5 ? -1 : 1) * Math.max(0, w / 2 - 1.5), 0.6, 4);
        addEnemy(s, 0.62);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'gap') {
        const gap = range(rng, 2.0, 3.0);
        let ny = y;
        const r = rng();
        if (r < 0.3 && y < 2.2) ny = y + 0.45;
        else if (r < 0.55 && y > -0.4) ny = y - 0.45;
        addFruitArc(0, y + 1.05, Math.max(y, ny) + 1.95, z, z + gap, 4);
        z += gap;
        const w = range(rng, 5.6, 6.8);
        const dep = range(rng, 8.5, 11);
        const s = addFloor(0, ny, w, dep, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addFruitLine(s, 0, 0.62, 3);
        addEnemy(s, 0.58);
        z += dep;
        y = ny;
        maybeCheckpoint(s);
      } else if (type === 'stairs') {
        let dir = rng() < 0.5 ? 1 : -1;
        if (y > 1.8) dir = -1;
        if (y < 0.0) dir = 1;
        const w = range(rng, 5.0, 6.2);
        const stepDepth = 2.25;
        for (let i = 0; i < 4; i++) {
          const topY = y + dir * 0.45 * (i + 1);
          addFloor(0, topY, w, stepDepth, z, T.ground, { trim: false });
          if (i === 1) addFruit(0, topY + 1.15, z + stepDepth / 2);
          z += stepDepth;
        }
        y = y + dir * 0.45 * 4;
        const dep = range(rng, 8.5, 10.5);
        const s = addFloor(0, y, range(rng, 6.0, 7.0), dep, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'narrow') {
        const w = range(rng, 2.5, 3.1);
        const dep = range(rng, 10, 13.5);
        const s = addFloor(0, y, w, dep, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 0.8);
        addFruitLine(s, 0, 0.55, 5);
        if (rng() < 0.8) addEnemy(s, 0.6);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'bridge') {
        const w = 3.0;
        const dep = range(rng, 12, 15.5);
        const s = addFloor(0, y, w, dep, z, 'wood');
        // posts and side rails
        const postMat = art.groundMat('wood', 1, 1);
        for (let pz = z + 1.5; pz < z + dep; pz += 2.6) {
          for (const side of [-1, 1]) {
            d.group.add(art.box(0.18, 0.95, 0.18, postMat, side * (w / 2 - 0.12), y + 0.47, pz));
            d.group.add(art.box(0.14, 0.14, 2.6, postMat, side * (w / 2 - 0.12), y + 0.92, pz + 0.15));
          }
        }
        decorateSides(s, 1);
        addFruitLine(s, 0, 0.4, 6);
        if (rng() < 0.6) addCratePattern(s, 0.55);
        if (rng() < 0.7) addEnemy(s, 0.62);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'islands') {
        const count = 3 + (rng() < 0.45 ? 1 : 0);
        for (let i = 0; i < count; i++) {
          const gap = i === 0 ? 1.9 : range(rng, 1.8, 2.15);
          let ny = y;
          const r = rng();
          if (r < 0.35 && y < 2.2) ny = y + 0.45;
          else if (r < 0.65 && y > -0.4) ny = y - 0.45;
          addFruitArc(0, y + 1.0, Math.max(y, ny) + 1.9, z, z + gap, 3);
          z += gap;
          const w = range(rng, 2.85, 3.35);
          const dep = range(rng, 2.85, 3.3);
          const s = addFloor(0, ny, w, dep, z, T.ground);
          if (rng() < 0.3) addCratePattern(s, 0.5);
          addFruit(0, ny + 1.65, z + dep / 2);
          z += dep;
          y = ny;
        }
        const gap = 1.9;
        addFruitArc(0, y + 1.0, y + 1.9, z, z + gap, 3);
        z += gap;
        const dep = range(rng, 8.2, 10);
        const s = addFloor(0, y, range(rng, 6.0, 6.8), dep, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'sidepath') {
        const w = range(rng, 5.8, 6.6);
        const dep = range(rng, 10, 12.5);
        const side = rng() < 0.5 ? -1 : 1;
        const main = addFloor(0, y, w, dep, z, T.ground);
        const sideW = 3.4;
        const sideDep = Math.min(7.2, dep - 3);
        const sideZ = z + 1.8;
        const sideCx = side * (w / 2 + 1.15 + sideW / 2);
        const sideFloor = addFloor(sideCx, y, sideW, sideDep, sideZ, T.accent === 'stone' ? 'stone' : T.ground);
        // sidepath reward
        addCratePattern(sideFloor, 1.6);
        addFruitLine(sideFloor, sideCx, 0.45, 4);
        decorateSides(main, 2, { sides: 1, keepSide: -side });
        addFruitLine(main, -side * Math.max(0, w / 2 - 1.4), 0.55, 3);
        if (rng() < 0.6) addCratePattern(main, 0.6);
        addEnemy(main, 0.62);
        z += dep;
        maybeCheckpoint(main);
      } else if (type === 'moving') {
        const gap1 = 2.0;
        z += gap1;
        const mw = 3.1, md = 3.0;
        const kind = (T.ground === 'metal' || T.ground === 'lab' || T.ground === 'plate') ? 'metal' : 'wood';
        const m1 = addMover(0, y, mw, md, z, kind, { amp: 1.5, speed: 0.55, phase: rng() * 6.28 });
        decorateSides(m1, 0);
        z += md;
        const gap2 = 1.7;
        z += gap2;
        const m2 = addMover(0, y, mw, md, z, kind, { amp: 1.5, speed: 0.65, phase: rng() * 6.28 + Math.PI });
        z += md;
        const gap3 = 2.0;
        addFruitArc(0, y + 1.0, y + 1.9, z, z + gap3, 3);
        z += gap3;
        const dep = range(rng, 8.2, 10);
        const s = addFloor(0, y, range(rng, 6.0, 6.8), dep, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.58);
        z += dep;
        maybeCheckpoint(s);
      } else if (type === 'tunnel') {
        const w = range(rng, 5.2, 5.8);
        const dep = range(rng, 11, 13.5);
        const s = addFloor(0, y, w, dep, z, T.accent === 'stone' && T.ground !== 'metal' ? 'stone' : T.ground);
        const archStyle = (T.ground === 'metal' || T.ground === 'plate' || T.ground === 'lab') ? 'metal' : 'stone';
        for (let az = z + 2.4; az < z + dep - 1; az += 3.6) addArch(s, az, archStyle);
        decorateSides(s, 1);
        addCratePattern(s, 1.1);
        addFruitLine(s, 0, 0.68, 3);
        addEnemy(s, 0.58);
        z += dep;
        maybeCheckpoint(s);
      } else {
        // fallback run
        const s = addFloor(0, y, 6.4, 10, z, T.ground);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        z += 10;
        maybeCheckpoint(s);
      }
    }

    // finish pad + portal
    const endDep = 14;
    const end = addFloor(0, y, 8.0, endDep, z, T.ground);
    decorateSides(end, 2);
    addFruitLine(end, 0, 0.35, 4);
    const portal = art.makePortal();
    const goalZ = z + endDep - 3.4;
    portal.position.set(0, y, goalZ);
    d.group.add(portal);
    d.portal = portal;
    d.goal = { x: 0, y, z: goalZ };
    d.goalZ = goalZ;
    d.length = goalZ;
    d.endSurface = end;

  }

  function buildBossArena() {
    const arena = addFloor(0, 0, 19, 25, -4, T.ground);
    arena.zStart = -4; arena.zEnd = 21; arena.minZ = -4; arena.maxZ = 21;
    // decorative edge ring
    decorateSides(arena, 2);
    const decorKinds = T.decor;
    for (let zz = 1; zz < 21; zz += 4.5) {
      for (const side of [-1, 1]) {
        const kind = pick(rng, decorKinds);
        const dec = art.makeDecor(kind);
        dec.position.set(side * 8.6, 0, zz);
        dec.scale.setScalar(0.95);
        d.group.add(dec);
        const base = art.makePlatform(side * 8.6, 0.02, 1.6, 1.6, zz, T.trim === 'wood' ? 'wood' : 'stone', { trim: false, thick: 0.8 });
        d.group.add(base);
      }
    }
    d.spawn = { x: 0, y: 0.02, z: 3.2 };
    d.length = 19;
    d.goalZ = 19;
    d.goal = null;

    const bdef = def.bossData;
    const mesh = art.makeBoss(def.boss);
    mesh.position.set(0, 0, 11.0);
    d.group.add(mesh);
    d.boss = {
      key: def.boss,
      def: bdef,
      mesh,
      x: 0, y: 0, z: 11.0,
      hp: bdef.hp,
      maxHp: bdef.hp,
      state: 'intro',
      timer: 1.6,
      radius: 1.15,
      phase: 0,
      hitFlash: 0,
      alive: true,
      attackIndex: 0,
      deadTimer: 0,
    };
  }

  return d;
}

// ───────────────────────── Runtime updates ─────────────────────────
export function updateMovers(d, dt, player) {
  for (const m of d.movers) {
    if (m.decor) {
      if (m.decor.userData.gear) m.decor.userData.gear.rotation.z += dt * 0.8;
      continue;
    }
    m.phase += dt * m.speed * Math.PI;
    const nx = m.baseX + Math.sin(m.phase) * m.amp;
    const dx = nx - m.prevX;
    m.prevX = nx;
    m.cx = nx;
    m.minX = nx - m.width / 2;
    m.maxX = nx + m.width / 2;
    m.mesh.position.x += dx;
    if (player && player.ground === m) player.x += dx;
  }
}

export function findSupport(d, x, z, feetY, margin = 0.28) {
  // Returns the highest surface that is at or below feetY + step height.
  let best = null;
  for (const s of d.surfaces) {
    if (x + margin < s.minX || x - margin > s.maxX || z + margin < s.minZ || z - margin > s.maxZ) continue;
    if (s.top <= feetY + 0.48 && (!best || s.top > best.top)) best = s;
  }
  return best;
}

export function findGroundAt(d, x, z, prevY, newY) {
  // Find a surface crossed while falling from prevY to newY.
  let best = null;
  for (const s of d.surfaces) {
    if (x + 0.26 < s.minX || x - 0.26 > s.maxX || z + 0.26 < s.minZ || z - 0.26 > s.maxZ) continue;
    if (prevY >= s.top - 0.08 && newY <= s.top + 0.02 && (!best || s.top > best.top)) best = s;
  }
  return best;
}

export function findCrateLanding(d, x, z, prevY, newY) {
  let best = null;
  for (const c of d.crates) {
    if (!c.alive) continue;
    if (x + 0.24 < c.x - c.half || x - 0.24 > c.x + c.half || z + 0.24 < c.z - c.half || z - 0.24 > c.z + c.half) continue;
    if (prevY >= c.top - 0.08 && newY <= c.top + 0.02 && (!best || c.top > best.top)) best = c;
  }
  return best;
}

export function resolveCrateBlocking(d, player) {
  // Push the player out of intact crates they are walking into (not standing on top).
  const r = 0.34;
  for (const c of d.crates) {
    if (!c.alive) continue;
    if (player.y > c.top - 0.12) continue; // they are on/above it (landing handled elsewhere)
    if (player.y + 1.45 < c.bottom) continue;
    const minX = c.x - c.half, maxX = c.x + c.half, minZ = c.z - c.half, maxZ = c.z + c.half;
    const nx = Math.max(minX, Math.min(player.x, maxX));
    const nz = Math.max(minZ, Math.min(player.z, maxZ));
    const dx = player.x - nx, dz = player.z - nz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 0.0001) {
        const dist = Math.sqrt(d2);
        const push = r - dist;
        player.x += (dx / dist) * push;
        player.z += (dz / dist) * push;
      } else {
        // Resolve a deep overlap toward the nearest free face of the row.
        // Pushing sideways into a neighboring crate would otherwise trap the pilot.
        const gap = c.half + r + .001;
        const faces = [[c.x-gap,player.z],[c.x+gap,player.z],[player.x,c.z-gap],[player.x,c.z+gap]];
        const distance = ([x,z]) => Math.hypot(x-player.x,z-player.z);
        const free = faces.sort((a,b) => distance(a)-distance(b)).find(([x,z]) =>
          !d.crates.some(other => other.alive && player.y < other.top-.12 && player.y+1.45 >= other.bottom &&
            Math.abs(other.x-x) < other.half+r && Math.abs(other.z-z) < other.half+r));
        [player.x,player.z] = free || faces[0];
      }
    }
  }
}
