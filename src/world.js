// Deterministic level construction for all 28 stages.
// Every course is authored in levels.js as a list of sections; this file turns
// those sections into platforms, hazards, cargo, enemies, secrets and a par time.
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
    tokens: [],
    vents: [],
    crushers: [],
    chaseZones: [],
    activeCheckpoint: null,
    goal: null,
    goalZ: def.length || 0,
    spawn: { x: 0, y: 0.02, z: 3 },
    length: 0,
    parTime: 30,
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
      kind: kind || T.ground, mesh, solid: true,
    };
    d.surfaces.push(s);
    return s;
  };

  const addMover = (cx, top, width, depth, zStart, kind, opts = {}) => {
    const s = addFloor(cx, top, width, depth, zStart, kind, opts);
    const axis = opts.axis || 'x';
    const m = {
      ...s, baseX: cx, baseY: top, baseZ: zStart + depth / 2,
      phase: opts.phase || 0, blinkPhase: opts.blinkPhase || 0,
      speed: opts.speed ?? 0.6, amp: opts.amp ?? 1.5,
      prevX: cx, prevY: top, axis,
      blink: axis === 'blink', solid: true, ghost: null,
    };
    d.surfaces[d.surfaces.length - 1] = m;
    d.movers.push(m);
    if (axis === 'blink') {
      // Always-visible landing pad marker so the route stays readable when the platform blinks off.
      const ghost = art.box(width - 0.3, 0.05, depth - 0.3, art.glowMat(0x5fe8ff, 0.22), cx, top + 0.04, zStart + depth / 2);
      d.group.add(ghost);
      m.ghost = ghost;
    }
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
        const baseKind = T.ground === 'metal' || T.ground === 'plate' || T.ground === 'lab' ? 'metal' : (rng() < 0.5 ? 'rock' : T.trim);
        const base = art.makePlatform(x, topY, 2.0, 2.2, z, baseKind, { trim: false, thick: 1.4 });
        d.group.add(base);
        d.surfaces.push({
          minX: x - 1.0, maxX: x + 1.0, minZ: z - 1.1, maxZ: z + 1.1,
          top: topY, width: 2.0, depth: 2.2, zStart: z - 1.1, zEnd: z + 1.1, cx: x,
          kind: baseKind, mesh: base, decorIsland: true, solid: true,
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
    if (s.zEnd < d.nextCheckpoint || s.width < 2.4 || s.depth < 4.2) return;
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
    const spacing = 46 + (def.route?.length || 8) * 4.5;
    d.nextCheckpoint = s.zEnd + spacing;
  };
  d.nextCheckpoint = 30;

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

  const maybeToken = (x, y, z) => {
    if (d.tokens.length >= 3) return false;
    if (d.tokens.some((t) => Math.hypot(t.x - x, t.z - z) < 4)) return false;
    const geo = new THREE.OctahedronGeometry(0.32, 0);
    art.geos.push(geo);
    const mesh = new THREE.Mesh(geo, art.glowMat(0x66f6ff));
    mesh.position.set(x, y, z);
    d.group.add(mesh);
    d.tokens.push({ x, y, z, mesh, taken: false, index: d.tokens.length, bob: rng() * 6.28 });
    return true;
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
    if (s.width < 2.85 || s.depth < 3.2) return;
    if (rng() > 0.82 * chanceMult) return;
    const mid = s.zStart + s.depth * (0.4 + rng() * 0.15);
    const w = s.width;
    const side = rng() < 0.5 ? -1 : 1;
    const patterns = [];
    if (w >= 5.2) patterns.push(['line3', 20], ['stack', 20], ['tntRow', 12], ['machine', 9], ['wall', 10]);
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
    } else if (pat === 'wall') {
      // Four-wide crate wall: chain cannon or TNT clears it, otherwise you go around.
      const n = Math.min(4, Math.floor((w - 0.6) / 0.92));
      for (let i = 0; i < n; i++) placeCrate(randomType(['checkpoint']), s.cx + (i - (n - 1) / 2) * 0.92, s.top, mid);
      placeCrate('fruit', s.cx, s.top, mid, 1);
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
      speed: type === 'crab' ? 1.9 : type === 'lizard' ? 2.2 : type === 'hog' ? 4.9 : type === 'drone' ? 2.6 : 0,
      activated: false, radius: type === 'hog' ? 0.62 : 0.54,
      fireTimer: 0.9 + rng() * 1.2,
      bounds: {
        cx: s.cx, halfW: Math.max(0.2, s.width / 2 - 0.75),
        zMin: s.zStart + 0.8, zMax: s.zEnd - 0.8,
      },
      baseY: y,
    };
    d.enemies.push(e);
    return e;
  };

  const addEnemy = (s, frac = 0.55, force = false) => {
    if (!def.enemies || !def.enemies.length) return;
    if (!force && rng() < 0.12) return;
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
    if (rng() < 0.22 && s.width > 5 && s.depth > 8) {
      const type2 = pick(rng, def.enemies);
      const x2 = s.cx + (rng() * 2 - 1) * Math.max(0, s.width / 2 - 1.15);
      addEnemyAt(type2, x2, type2 === 'drone' ? s.top + 1.65 : s.top, s.zStart + s.depth * Math.min(0.82, frac + 0.22), s);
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

  // ── Timed hazards & secret pickups ──
  const addVent = (x, y, z, period = 2.4, phase = rng()) => {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.9, 0.12, 12), art.mat(0x1b2b4a));
    ring.position.set(x, y + 0.06, z);
    d.group.add(ring);
    const geo = new THREE.CylinderGeometry(0.42, 0.62, 2.6, 9);
    art.geos.push(geo);
    const jet = new THREE.Mesh(geo, art.glowMat(0x7dff8a, 0.82));
    jet.position.set(x, y + 0.16, z);
    jet.visible = false;
    d.group.add(jet);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 12), art.glowMat(0xffc857, 0.75));
    cap.position.set(x, y + 0.13, z);
    d.group.add(cap);
    d.vents.push({ x, y, z, period, phase, radius: 0.86, jet, cap, active: false, warn: false });
  };

  const addCrusher = (x, y, z, period = 2.0, phase = rng()) => {
    const mat = art.mat(T.ground === 'metal' || T.ground === 'lab' || T.ground === 'plate' ? 0x546a8f : 0x6a5a48);
    const col = art.box(0.55, 3.4, 0.55, mat, x, y + 4.9, z);
    d.group.add(col);
    const headMat = art.mat(0x2b3a5d);
    const head = art.box(1.9, 0.55, 1.9, headMat);
    const trim = art.box(2.02, 0.12, 2.02, art.glowMat(0xffb03a, 0.9), 0, -0.24, 0);
    head.add(trim);
    head.position.set(x, y + 3.0, z);
    d.group.add(head);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.06, 14), art.glowMat(0xff5a3c, 0.55));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(x, y + 0.045, z);
    d.group.add(mark);
    d.crushers.push({ x, y, z, half: 0.92, head, mark, period, phase, topY: y + 3.0, down: false, warn: false });
  };

  const addPosts = (s) => {
    const postMat = art.groundMat('wood', 1, 1);
    const w = s.width;
    for (let pz = s.zStart + 0.8; pz < s.zEnd - 0.2; pz += 2.4) {
      for (const side of [-1, 1]) {
        d.group.add(art.box(0.16, 0.8, 0.16, postMat, s.cx + side * (w / 2 - 0.12), s.top + 0.4, pz));
        d.group.add(art.box(0.12, 0.12, 2.2, postMat, s.cx + side * (w / 2 - 0.12), s.top + 0.78, pz + 0.1));
      }
    }
  };

  // ── Build the stage ──
  if (def.boss) {
    buildBossArena();
  } else {
    buildStage();
  }

  function buildStage() {
    const start = addFloor(0, 0, 8.4, 16, -4, T.ground);
    decorateSides(start, 2);
    addFruitLine(start, 0, 0.56, 4);
    let z = 12;
    let y = 0;
    // The opening volley teaches chaining: three crates right in front of the spawn.
    for (const x of [-1, 0, 1]) placeCrate(x ? 'basic' : 'aku', x, 0, 10);
    if (def.id === 2) placeCrate('tnt', 2.45, 0, 8);

    const metalT = T.ground === 'metal' || T.ground === 'plate' || T.ground === 'lab';
    const floorKind = T.ground;

    for (const sec of def.route) {
      const t = sec.t;
      const P = sec.p || [];

      if (t === 'run') {
        const dep = P[0] || 11;
        const w = range(rng, 6.6, 7.6);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 2);
        addCratePattern(s, 1);
        addFruitLine(s, (rng() < 0.5 ? -1 : 1) * Math.max(0, w / 2 - 1.5), 0.6, 4);
        addEnemy(s, 0.62);
        if (dep >= 11 && rng() < 0.55) addEnemy(s, 0.3);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'plaza') {
        const enemies = P[0] || 2;
        const w = range(rng, 12, 14.5);
        const dep = range(rng, 15, 18);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 2);
        // Raised centre stage with a bounce crate to reach it.
        const ped = addFloor(0, y + 1.2, 4.0, 4.0, z + dep * 0.5, floorKind);
        placeCrate('mystery', 0, ped.top, z + dep * 0.5 + 2.0);
        addFruitLine(ped, 0, 0.15, 3);
        maybeToken(0, ped.top + 2.8, z + dep * 0.5 + 2.0);
        placeCrate('bounce', 0, y, z + dep * 0.5 - 3.2);
        // side cargo stacks
        for (const side of [-1, 1]) {
          const sx = side * (w / 2 - 2.4);
          placeCrate('basic', sx, y, z + dep * 0.28);
          placeCrate(pick(rng, ['fruit', 'basic', 'mystery']), sx, y, z + dep * 0.28, 1);
          placeCrate(side < 0 ? 'fruit' : 'basic', sx, y, z + dep * 0.72);
        }
        addFruitLine(s, -w / 4, 0.1, 4);
        addFruitLine(s, w / 4, 0.75, 4);
        addEnemy(s, 0.3); addEnemy(s, 0.72);
        if (enemies >= 3) addEnemy(s, 0.52);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'gap') {
        const gap = P[0] || 3.2;
        addFruitArc(0, y + 1.05, Math.max(y, y) + 2.05, z, z + gap, 4);
        const zLand = z + gap;
        let ny = y;
        const r = rng();
        if (r < 0.3 && y < 5.5) ny = y + 0.45;
        else if (r < 0.55 && y > -1.2) ny = y - 0.45;
        const w = range(rng, 5.9, 6.9);
        const dep = range(rng, 9, 11.5);
        const s = addFloor(0, ny, w, dep, zLand, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addFruitLine(s, 0, 0.62, 3);
        addEnemy(s, 0.58);
        z = zLand + dep; y = ny; maybeCheckpoint(s);

      } else if (t === 'islands') {
        const count = P[0] || 3;
        const gapBase = P[1] || 2.8;
        for (let i = 0; i < count; i++) {
          const gap = gapBase + (i > 0 ? (rng() - 0.5) * 0.3 : 0);
          const cx = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.min(1.7, 0.6 + i * 0.2);
          let ny = y;
          const r = rng();
          if (r < 0.33 && y < 5.5) ny = y + 0.5;
          else if (r < 0.62 && y > -1.2) ny = y - 0.5;
          addFruitArc(cx, y + 1.0, Math.max(y, ny) + 2.05, z, z + gap, 3);
          z += gap;
          const w = range(rng, 2.9, 3.4);
          const dep = range(rng, 2.9, 3.4);
          const s = addFloor(cx, ny, w, dep, z, floorKind);
          if (rng() < 0.32) addCratePattern(s, 0.55);
          if (rng() < 0.3 && count >= 4) addEnemy(s, 0.5);
          addFruit(cx, ny + 1.65, z + dep / 2);
          z += dep; y = ny;
        }
        const gap = gapBase;
        addFruitArc(0, y + 1.0, y + 2.0, z, z + gap, 3);
        z += gap;
        const dep = range(rng, 8.5, 10);
        const s = addFloor(0, y, range(rng, 6.2, 6.9), dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'zigzag') {
        const count = P[0] || 4;
        let side = rng() < 0.5 ? 1 : -1;
        for (let i = 0; i < count; i++) {
          side = -side;
          z += range(rng, 2.5, Math.min(3.25, 2.5 + i * 0.16));
          const cx = side * range(rng, 2.25, 2.65);
          const ny = y + (i % 2 ? 0.3 : -0.3);
          const s = addFloor(cx, ny, 3.6, 4.2, z, floorKind);
          addFruit(cx, ny + 1.6, z + 2.1);
          if (i === count - 1) {
            placeCrate(pick(rng, ['basic', 'fruit']), cx, ny, z + 3.0);
            maybeToken(cx, ny + 2.6, z + 2.1);
          }
          z += 4.2; y = ny;
        }
        z += range(rng, 2.4, 3.0);
        const dep = range(rng, 8.5, 10.5);
        const s = addFloor(0, y, range(rng, 6.4, 7.2), dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'climb') {
        const steps = P[0] || 4;
        let side = rng() < 0.5 ? 1 : -1;
        for (let i = 0; i < steps; i++) {
          y += range(rng, 1.0, 1.25);
          side = -side;
          const cx = side * range(rng, 1.15, 1.5);
          z += range(rng, 1.3, 1.7);
          const s = addFloor(cx, y, 3.5, 3.4, z, floorKind);
          if (i === steps - 1) {
            placeCrate(pick(rng, ['mystery', 'fruit', 'aku']), cx, y, z + 1.7);
            addFruitLine(s, cx, 0.2, 3);
            maybeToken(cx, y + 1.55, z + 1.7);
          } else {
            addFruit(cx, y + 1.5, z + 1.7);
          }
          z += 3.4;
        }
        z += range(rng, 1.2, 1.6);
        addFloor(0, y, 4.4, 4.2, z, floorKind);
        z += 4.2;

      } else if (t === 'drop') {
        const steps = P[0] || 2;
        for (let i = 0; i < steps; i++) {
          z += range(rng, 2.0, 2.6);
          const ny = Math.max(y - range(rng, 1.1, 1.4), -1.3);
          y = ny;
          const cx = i % 2 ? 0 : (rng() < 0.5 ? 1 : -1) * range(rng, 1.0, 1.6);
          addFloor(cx, y, range(rng, 3.6, 4.4), range(rng, 3.4, 4.0), z, floorKind);
          addFruit(cx, y + 1.5, z + 1.8);
          z += 3.8;
        }
        z += range(rng, 1.8, 2.4);
        const dep = range(rng, 8.5, 10.5);
        const s = addFloor(0, y, range(rng, 6.4, 7.2), dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'narrow') {
        const dep = P[0] || 11;
        const w = range(rng, 2.05, 2.45);
        const s = addFloor(0, y, w, dep, z, floorKind);
        addPosts(s);
        addFruitLine(s, 0, 0.3, 5);
        if (rng() < 0.8) placeCrate(pick(rng, ['basic', 'fruit']), (rng() < 0.5 ? -1 : 1) * Math.max(0, w / 2 - 0.62), y, z + dep * 0.5);
        if (rng() < 0.75) addEnemy(s, 0.64);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'bridge') {
        const holes = P[0] || 2;
        let first = true;
        for (let i = 0; i < holes; i++) {
          const dep1 = range(rng, 2.9, 3.5);
          const s = addFloor(0, y, 3.0, dep1, z, 'wood');
          addPosts(s);
          if (first) { addFruitLine(s, 0, 0.25, 3); first = false; }
          z += dep1;
          const gap = range(rng, 2.6, 3.1);
          addFruitArc(0, y + 1.0, y + 1.95, z, z + gap, 3);
          z += gap;
        }
        const lastDep = range(rng, 3.8, 4.4);
        const s = addFloor(0, y, 3.2, lastDep, z, 'wood');
        addPosts(s);
        addCratePattern(s, 1.2);
        addEnemy(s, 0.55);
        z += lastDep; maybeCheckpoint(s);

      } else if (t === 'moving') {
        const count = P[0] || 2;
        for (let i = 0; i < count; i++) {
          z += range(rng, 1.9, 2.3);
          const kind = metalT ? 'metal' : 'wood';
          if (i % 2 === 1) {
            const m = addMover(0, y, 3.2, 3.2, z, kind, {
              axis: 'y', amp: range(rng, 0.65, 0.85), speed: range(rng, 0.5, 0.68), phase: rng() * 6.28,
            });
            m.baseY = y;
            addFruit(0, y + 1.9, z + 1.6);
          } else {
            addMover(0, y, 3.2, 3.2, z, kind, {
              axis: 'x', amp: range(rng, 1.6, 2.3), speed: range(rng, 0.55, 0.78), phase: rng() * 6.28,
            });
            addFruit(0, y + 1.7, z + 1.6);
          }
          z += 3.2;
        }
        z += range(rng, 1.9, 2.2);
        const dep = range(rng, 8.5, 10.5);
        const s = addFloor(0, y, range(rng, 6.2, 7.0), dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'blink') {
        const count = P[0] || 3;
        for (let i = 0; i < count; i++) {
          z += range(rng, 2.0, 2.4);
          addMover(0, y, 3.2, 3.2, z, floorKind, {
            axis: 'blink', speed: range(rng, 0.55, 0.68), blinkPhase: -i * 1.6 + rng() * 0.2,
          });
          z += 3.2;
        }
        z += range(rng, 2.0, 2.3);
        const dep = range(rng, 8.5, 10.5);
        const s = addFloor(0, y, range(rng, 6.2, 7.0), dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.55);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'launch') {
        const chains = P[0] || 1;
        for (let c = 0; c < chains; c++) {
          const last = c === chains - 1;
          const runwayDep = c === 0 ? 8 : 4.2;
          const runway = addFloor(0, y, 5.2, runwayDep, z, floorKind);
          decorateSides(runway, 1);
          const padZ = c === 0 ? z + 6 : z + runwayDep - 2.1;
          const pad = art.makeBooster();
          pad.position.set(0, y + 0.025, padZ);
          d.group.add(pad);
          d.pads.push({ z: padZ, y, mesh: pad });
          addFruitArc(0, y + 1, y + 4.3, padZ, padZ + 8, 7);
          const ring = art.makeHoop();
          ring.position.set(0, y + 4.4, padZ + 4.4);
          d.group.add(ring);
          if (!last) maybeToken(0, y + 4.2, padZ + 5.0);
          const landZ = padZ + 7;
          const landDep = last ? range(rng, 9, 10.5) : 6.4;
          const s = addFloor(0, y, last ? range(rng, 5.6, 6.4) : 4.8, landDep, landZ, floorKind);
          decorateSides(s, last ? 1 : 0);
          if (last) {
            addFruitLine(s, 0, 0.4, 4);
            addCratePattern(s, 1);
            addEnemy(s, 0.55);
            z = landZ + landDep;
            maybeCheckpoint(s);
          } else {
            z = landZ;
          }
        }

      } else if (t === 'cargo') {
        const dep = P[0] || 15;
        const s = addFloor(0, y, 7.2, dep, z, floorKind);
        decorateSides(s, 1);
        // Crate wall with a TNT core: shoot it, spin it, or blast it.
        const rx = [-1.84, -0.92, 0, 0.92, 1.84];
        rx.forEach((cx, i) => placeCrate(i === 2 ? 'tnt' : 'basic', cx, y, z + 4.6));
        placeCrate('fruit', -0.92, y, z + 4.6, 1);
        placeCrate('mystery', 0.92, y, z + 4.6, 1);
        // Second cluster further in
        for (let i = -1; i <= 1; i++) {
          placeCrate(i === 0 ? 'fruit' : randomType(['bounce', 'aku']), i * 1.25, y, z + 9.6);
        }
        placeCrate('bounce', 2.35, y, z + 11.4);
        placeCrate('basic', 2.35, y, z + 11.4, 1);
        addEnemyAt(pick(rng, def.enemies), 0, y, z + 13, s);
        addFruitLine(s, -2.6, 0.12, 4);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'fork') {
        const dep = 13.5;
        const w = 7.6;
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        addEnemy(s, 0.35); addEnemy(s, 0.78);
        addCratePattern(s, 0.85);
        // High route: two narrow ledges above the right lane (fall = safe low lane).
        const hx = 2.35;
        const ledgeY = y + 1.55;
        for (let i = 0; i < 2; i++) {
          const lz = z + 1.0 + i * 6.3;
          const ledge = addFloor(hx, ledgeY, 3.0, 4.0, lz, floorKind);
          addFruitLine(ledge, hx, 0.3, 3);
          placeCrate(i === 0 ? 'mystery' : 'fruit', hx, ledgeY, lz + 2.7);
          if (i === 0) maybeToken(hx, ledgeY + 2.85, lz + 2.0);
        }
        z += dep; maybeCheckpoint(s);

      } else if (t === 'vent') {
        const n = P[0] || 3;
        const dep = range(rng, 12, 15);
        const w = range(rng, 6.4, 7.3);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        for (let i = 0; i < n; i++) {
          const row = Math.floor(i / 2);
          const col = i % 2;
          const lanes = Math.min(n, 2);
          let vx = lanes === 1 ? 0 : (col ? 1 : -1) * (w * 0.24);
          if (n > 2 && row > 0) vx = -vx;
          const vz = z + 3.2 + (dep - 6.2) * (i / Math.max(1, n - 1));
          addVent(clamp(vx, -w / 2 + 1, w / 2 - 1), y, vz, 2.2 + (i % 2) * 0.5, rng());
        }
        if (n <= 2) addCratePattern(s, 0.85);
        addEnemy(s, 0.42);
        addFruitLine(s, 0, 0.7, 3);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'crusher') {
        const n = P[0] || 2;
        const dep = range(rng, 12, 15);
        const w = range(rng, 6.8, 7.6);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        for (let i = 0; i < n; i++) {
          const cx = n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(2.0, (w - 2.4) / n);
          const cz = z + 3.4 + i * ((dep - 6.6) / Math.max(1, n - 1));
          addCrusher(cx, y, cz, 1.85 + (i % 2) * 0.4, rng());
        }
        if (rng() < 0.8) addCratePattern(s, 0.8);
        addEnemy(s, 0.3);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'turret') {
        const n = P[0] || 1;
        const dep = range(rng, 12, 15);
        const w = range(rng, 7.0, 8.0);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        for (let i = 0; i < n; i++) {
          const side = i % 2 ? -1 : 1;
          addEnemyAt('turret', side * (w / 2 - 1.2), y, z + 4.2 + i * 4.4, s);
        }
        addCratePattern(s, 1);
        addFruitLine(s, 0, 0.45, 4);
        if (n === 1) addEnemy(s, 0.7);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'chase') {
        const dep = P[0] || 16;
        const w = range(rng, 7.0, 8.0);
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        addEnemy(s, 0.58);
        if (rng() < 0.6) addCratePattern(s, 0.65);
        d.chaseZones.push({ z0: z + 1, z1: z + dep - 1 });
        z += dep; maybeCheckpoint(s);

      } else if (t === 'bounce') {
        const dep = range(rng, 12, 14);
        const w = 7.0;
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 1);
        addFruitLine(s, 0, 0.25, 4);
        placeCrate('bounce', 0, y, z + 4.0);
        const high = addFloor(0, y + 3.1, 4.2, 4.2, z + 4.4, floorKind);
        placeCrate('mystery', -0.9, high.top, z + 6.6);
        placeCrate('fruit', 0.9, high.top, z + 6.6);
        addFruitLine(high, 0, 0.2, 4);
        maybeToken(0, high.top + 2.85, z + 6.6);
        addEnemy(s, 0.66);
        addCratePattern(s, 0.7);
        z += dep; maybeCheckpoint(s);

      } else if (t === 'finale') {
        const dep = 14;
        const w = 7.3;
        const s = addFloor(0, y, w, dep, z, floorKind);
        decorateSides(s, 2);
        addVent(-1.9, y, z + 4.4, 2.3, rng());
        addCrusher(1.7, y, z + 7.6, 1.95, rng());
        placeCrate('basic', -1.0, y, z + 10.6);
        placeCrate('fruit', 0, y, z + 10.6);
        placeCrate('basic', 1.0, y, z + 10.6);
        addEnemy(s, 0.55);
        addFruitLine(s, 2.5, 0.2, 3);
        z += dep; maybeCheckpoint(s);

      } else {
        // Unknown token: safe runway fallback.
        const s = addFloor(0, y, 6.4, 10, z, floorKind);
        decorateSides(s, 1);
        addCratePattern(s, 1);
        z += 10; maybeCheckpoint(s);
      }
    }

    // Guarantee three hidden courier tokens per course, reachable with the jet jump.
    if (d.tokens.length < 3) {
      const spots = d.surfaces
        .filter((s) => !s.decorIsland && s.zStart > 14 && s.width >= 4.4 && s.depth >= 6 && s.solid !== false)
        .sort((a, b) => a.zStart - b.zStart);
      for (let i = 0; i < spots.length && d.tokens.length < 3; i++) {
        const s = spots[Math.floor((i * (spots.length - 1)) / Math.max(1, Math.min(spots.length, 3) - 1 || 1))];
        if (!s) break;
        maybeToken(s.cx, s.top + 3.0, s.zStart + s.depth * 0.5);
      }
    }

    // Finish pad + portal
    const endDep = 14;
    const end = addFloor(0, y, 8.2, endDep, z, floorKind);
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
    // Par time: generous for collected play, tight enough that replays matter.
    d.parTime = Math.round(8 + d.length / 6.4 + def.route.length * 0.35);
  }

  function buildBossArena() {
    const arena = addFloor(0, 0, 19, 25, -4, T.ground);
    arena.zStart = -4; arena.zEnd = 21; arena.minZ = -4; arena.maxZ = 21;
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
    // Raised side stages: cover and a vantage point to dodge boss patterns.
    for (const side of [-1, 1]) {
      addFloor(side * 6.4, 1.05, 3.2, 4.4, 1.5, T.ground);
      addFloor(side * 6.4, 1.05, 3.2, 4.4, 12.5, T.ground);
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
    if (m.axis === 'blink') {
      const cycle = (((m.phase + m.blinkPhase) / (Math.PI * 2)) % 1 + 1) % 1;
      const on = cycle < 0.74;
      if (on !== m.solid) {
        m.solid = on;
        m.mesh.visible = on;
      }
      if (m.ghost) m.ghost.material.opacity = on ? 0.34 : 0.16 + Math.abs(Math.sin(m.phase * 4)) * 0.14;
      continue;
    }
    if (m.axis === 'y') {
      const ny = m.baseY + Math.sin(m.phase) * m.amp;
      const dy = ny - m.top;
      m.top = ny;
      m.mesh.position.y += dy;
      if (player && player.ground === m) player.y += dy;
      continue;
    }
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
    if (s.solid === false) continue;
    if (x + margin < s.minX || x - margin > s.maxX || z + margin < s.minZ || z - margin > s.maxZ) continue;
    if (s.top <= feetY + 0.48 && (!best || s.top > best.top)) best = s;
  }
  return best;
}

export function findGroundAt(d, x, z, prevY, newY) {
  // Find a surface crossed while falling from prevY to newY.
  let best = null;
  for (const s of d.surfaces) {
    if (s.solid === false) continue;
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
        const gap = c.half + r + .001;
        const faces = [[c.x - gap, player.z], [c.x + gap, player.z], [player.x, c.z - gap], [player.x, c.z + gap]];
        const distance = ([x, z]) => Math.hypot(x - player.x, z - player.z);
        const free = faces.sort((a, b) => distance(a) - distance(b)).find(([x, z]) =>
          !d.crates.some(other => other.alive && player.y < other.top - .12 && player.y + 1.45 >= other.bottom &&
            Math.abs(other.x - x) < other.half + r && Math.abs(other.z - z) < other.half + r));
        [player.x, player.z] = free || faces[0];
      }
    }
  }
}
