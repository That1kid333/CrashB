// Original, code-generated PS1-flavoured low-poly art. No external assets.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

// ───────────────────────── Theme definitions ─────────────────────────
export const THEMES = {
  beach: {
    sky: 0x5ec8ff, fog: 0x9be2ff, fogNear: 30, fogFar: 95, water: 0x1fa2e0,
    ground: 'sand', accent: 'grass', trim: 'stone', wood: true,
    hemiSky: 0xcff3ff, hemiGround: 0xa18754, hemiInt: 1.25, sun: 2.4, sunColor: 0xfff4d6,
    decor: ['palm', 'palm', 'rock', 'tiki', 'bush'], waterY: -1.5,
  },
  jungle: {
    sky: 0x4fc2f2, fog: 0x9ee0d2, fogNear: 28, fogFar: 90, water: 0x1c8ea8,
    ground: 'grass', accent: 'stone', trim: 'wood', wood: true,
    hemiSky: 0xd8fff0, hemiGround: 0x486b32, hemiInt: 1.2, sun: 2.3, sunColor: 0xfff2cc,
    decor: ['palm', 'palm', 'bush', 'tiki', 'rock', 'torch'], waterY: -1.5,
  },
  canyon: {
    sky: 0xffb35c, fog: 0xffd39a, fogNear: 28, fogFar: 92, water: 0x3c6f8f,
    ground: 'rock', accent: 'sand', trim: 'wood', wood: true,
    hemiSky: 0xffe6c2, hemiGround: 0x8a5a3a, hemiInt: 1.15, sun: 2.6, sunColor: 0xffe0a8,
    decor: ['rock', 'rock', 'tiki', 'pillar', 'bush'], waterY: -1.6,
  },
  river: {
    sky: 0x67cdf6, fog: 0xb8f0ff, fogNear: 28, fogFar: 90, water: 0x2fb9e2,
    ground: 'grass', accent: 'sand', trim: 'wood', wood: true,
    hemiSky: 0xe2fbff, hemiGround: 0x4d7a4a, hemiInt: 1.2, sun: 2.3, sunColor: 0xfff4d8,
    decor: ['palm', 'bush', 'rock', 'torch', 'pillar'], waterY: -1.45,
  },
  ruins: {
    sky: 0x6cc7d9, fog: 0xb0ddd8, fogNear: 26, fogFar: 86, water: 0x1e7682,
    ground: 'stone', accent: 'moss', trim: 'stone', wood: false,
    hemiSky: 0xd8f2e6, hemiGround: 0x5d6650, hemiInt: 1.15, sun: 2.2, sunColor: 0xffedc4,
    decor: ['pillar', 'pillar', 'tiki', 'torch', 'bush', 'rock'], waterY: -1.6,
  },
  sunset: {
    sky: 0xff8f62, fog: 0xffb28a, fogNear: 24, fogFar: 88, water: 0x6b3a7c,
    ground: 'stone', accent: 'sand', trim: 'stone', wood: false,
    hemiSky: 0xffd0a8, hemiGround: 0x6e4658, hemiInt: 1.1, sun: 2.4, sunColor: 0xffc48a,
    decor: ['pillar', 'pillar', 'tiki', 'torch', 'crystal'], waterY: -1.6,
  },
  bridge: {
    sky: 0x8bd4f5, fog: 0xd0ecfa, fogNear: 28, fogFar: 90, water: 0x2277b8,
    ground: 'wood', accent: 'stone', trim: 'wood', wood: true,
    hemiSky: 0xe8f8ff, hemiGround: 0x5b6d7c, hemiInt: 1.2, sun: 2.3, sunColor: 0xfff2d0,
    decor: ['pillar', 'rock', 'palm', 'torch'], waterY: -1.6,
  },
  factory: {
    sky: 0x43558f, fog: 0x6f7fb4, fogNear: 26, fogFar: 84, water: 0x24406e,
    ground: 'metal', accent: 'plate', trim: 'metal', wood: false,
    hemiSky: 0xc4d0ff, hemiGround: 0x46506c, hemiInt: 1.2, sun: 2.1, sunColor: 0xe8eeff,
    decor: ['pipe', 'gear', 'pipe', 'crateDecor', 'lamp'], waterY: -1.7,
  },
  toxic: {
    sky: 0x3d4a2a, fog: 0x63743a, fogNear: 22, fogFar: 78, water: 0x8fe61c,
    ground: 'metal', accent: 'plate', trim: 'metal', wood: false,
    hemiSky: 0xd6ffb0, hemiGround: 0x3c4422, hemiInt: 0.95, sun: 1.8, sunColor: 0xe8ffb8,
    decor: ['pipe', 'gear', 'pipe', 'lamp', 'crateDecor'], waterY: -1.55,
  },
  castle: {
    sky: 0x1e2b58, fog: 0x33436f, fogNear: 24, fogFar: 84, water: 0x111d3c,
    ground: 'castle', accent: 'stone', trim: 'stone', wood: false,
    hemiSky: 0xa4b2ff, hemiGround: 0x343a50, hemiInt: 1.05, sun: 2.0, sunColor: 0xd0dcff,
    decor: ['pillar', 'torch', 'flag', 'pillar', 'bush'], waterY: -1.6,
  },
  storm: {
    sky: 0x38445e, fog: 0x58657c, fogNear: 20, fogFar: 72, water: 0x1e2d44,
    ground: 'castle', accent: 'stone', trim: 'wood', wood: true,
    hemiSky: 0xaab8d8, hemiGround: 0x333a48, hemiInt: 0.85, sun: 1.5, sunColor: 0xc8d8ff,
    decor: ['pillar', 'flag', 'torch', 'rock'], waterY: -1.6, rain: true,
  },
  dark: {
    sky: 0x040714, fog: 0x060b1e, fogNear: 14, fogFar: 52, water: 0x040817,
    ground: 'castle', accent: 'moss', trim: 'stone', wood: false,
    hemiSky: 0x3c4a8a, hemiGround: 0x111420, hemiInt: 0.55, sun: 0.75, sunColor: 0x8fa4ff,
    decor: ['torch', 'pillar', 'torch', 'tiki', 'crystal'], waterY: -1.6, dark: true,
  },
  lab: {
    sky: 0x101f3a, fog: 0x1a3156, fogNear: 24, fogFar: 80, water: 0x35d6ff,
    ground: 'lab', accent: 'plate', trim: 'metal', wood: false,
    hemiSky: 0xa8f0ff, hemiGround: 0x1a2a44, hemiInt: 1.0, sun: 1.8, sunColor: 0xd8f8ff,
    decor: ['lamp', 'pipe', 'gear', 'pipe', 'lamp'], waterY: -1.65,
  },
  boss_jungle: {
    sky: 0xff9a4d, fog: 0xffc078, fogNear: 26, fogFar: 78, water: 0x28708c,
    ground: 'sand', accent: 'grass', trim: 'stone', wood: true,
    hemiSky: 0xffe2b8, hemiGround: 0x7a5a3b, hemiInt: 1.15, sun: 2.3, sunColor: 0xffd49a,
    decor: ['tiki', 'torch', 'palm', 'tiki', 'rock'], waterY: -1.8,
  },
  boss_ruins: {
    sky: 0x6fd0e0, fog: 0xb8e2dc, fogNear: 26, fogFar: 78, water: 0x1e7682,
    ground: 'stone', accent: 'moss', trim: 'stone', wood: false,
    hemiSky: 0xd8f2e6, hemiGround: 0x5d6650, hemiInt: 1.15, sun: 2.2, sunColor: 0xffedc4,
    decor: ['pillar', 'torch', 'tiki', 'pillar', 'statue'], waterY: -1.8,
  },
  boss_lab: {
    sky: 0x12213c, fog: 0x1c3558, fogNear: 24, fogFar: 76, water: 0x6bff5a,
    ground: 'lab', accent: 'plate', trim: 'metal', wood: false,
    hemiSky: 0xc0ffe8, hemiGround: 0x1a2a44, hemiInt: 0.95, sun: 1.8, sunColor: 0xd8ffe8,
    decor: ['lamp', 'pipe', 'gear', 'lamp', 'pipe'], waterY: -1.8,
  },
  boss_cortex: {
    sky: 0x0c0a22, fog: 0x1a143c, fogNear: 24, fogFar: 78, water: 0x1a0f3a,
    ground: 'castle', accent: 'plate', trim: 'metal', wood: false,
    hemiSky: 0xb0a0ff, hemiGround: 0x1a162c, hemiInt: 0.9, sun: 1.6, sunColor: 0xd8c8ff,
    decor: ['torch', 'pillar', 'lamp', 'flag', 'crystal'], waterY: -1.8,
  },
};

// ───────────────────────── Pixel textures ─────────────────────────
function canvasTexture(draw, size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function scatter(ctx, size, rng, colors, count, minSize = 1, maxSize = 2) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = minSize + Math.floor(rng() * (maxSize - minSize + 1));
    ctx.fillRect(Math.floor(rng() * size), Math.floor(rng() * size), s, s);
  }
}

function makeGroundTexture(kind) {
  return canvasTexture((ctx, s) => {
    const rng = mulberry32(kind.length * 131 + 7);
    const palettes = {
      sand: ['#e9cd8f', '#dcb973', '#f4e2b0', '#d2ad68'],
      grass: ['#4fb33b', '#3d9630', '#6fcb4d', '#368a2a'],
      stone: ['#9a9784', '#7e7b6b', '#b2af9a', '#716e60'],
      rock: ['#c58a56', '#a86f43', '#dba26b', '#8f5c36'],
      wood: ['#a8733f', '#8d5c30', '#c48a52', '#754a25'],
      metal: ['#6b7686', '#586273', '#8290a2', '#4a5463'],
      plate: ['#7a8697', '#657181', '#93a1b3', '#515c6c'],
      castle: ['#565b78', '#454a66', '#6c7392', '#383c55'],
      lab: ['#c9dce6', '#afc7d4', '#e4f1f7', '#95b0bf'],
      moss: ['#6f8a4a', '#5b743c', '#89a45e', '#4c6334'],
    };
    const pal = palettes[kind] || palettes.stone;
    ctx.fillStyle = pal[0];
    ctx.fillRect(0, 0, s, s);
    scatter(ctx, s, rng, pal.slice(1), 46, 1, 3);
    if (kind === 'grass' || kind === 'moss') {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = pal[2];
        const x = Math.floor(rng() * s), y = Math.floor(rng() * s);
        ctx.fillRect(x, y, 1, 3);
        ctx.fillRect(x + 2, y + 1, 1, 2);
      }
    }
    if (kind === 'stone' || kind === 'castle') {
      ctx.fillStyle = 'rgba(20,20,30,0.28)';
      for (let y = 0; y < s; y += 16) ctx.fillRect(0, y, s, 1);
      for (let y = 0; y < s; y += 16) {
        const off = (y / 16) % 2 ? 8 : 0;
        for (let x = off; x < s; x += 16) ctx.fillRect(x, y, 1, 16);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      for (let y = 1; y < s; y += 16) ctx.fillRect(0, y, s, 1);
    }
    if (kind === 'wood') {
      ctx.fillStyle = 'rgba(50,25,10,0.35)';
      for (let y = 0; y < s; y += 8) ctx.fillRect(0, y, s, 1);
      for (let i = 0; i < 6; i++) ctx.fillRect(Math.floor(rng() * s), Math.floor(rng() * 8) * 4 + 1, 5, 1);
    }
    if (kind === 'metal' || kind === 'plate' || kind === 'lab') {
      ctx.fillStyle = 'rgba(20,25,40,0.35)';
      ctx.fillRect(0, 0, s, 1); ctx.fillRect(0, 0, 1, s);
      ctx.fillRect(0, s / 2, s, 1); ctx.fillRect(s / 2, 0, 1, s);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (const [x, y] of [[3, 3], [s - 4, 3], [3, s - 4], [s - 4, s - 4]]) ctx.fillRect(x, y, 2, 2);
    }
  }, 32);
}

function makeCrateTexture(type) {
  return canvasTexture((ctx, s) => {
    const rng = mulberry32(type.length * 71 + type.charCodeAt(0));
    // planks
    ctx.fillStyle = '#b97b3e';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 10) {
      ctx.fillStyle = y % 20 === 0 ? '#a86a31' : '#c78a4c';
      ctx.fillRect(0, y + 8, s, 2);
    }
    scatter(ctx, s, rng, ['#8f5a28', '#d49a5e', '#7e4e21'], 60, 1, 2);
    // frame
    ctx.fillStyle = '#7a4a22';
    ctx.fillRect(0, 0, s, 5); ctx.fillRect(0, s - 5, s, 5);
    ctx.fillRect(0, 0, 5, s); ctx.fillRect(s - 5, 0, 5, s);
    ctx.fillStyle = '#d9a05e';
    ctx.fillRect(5, 5, s - 10, 2); ctx.fillRect(5, 5, 2, s - 10);
    ctx.fillStyle = '#5c3517';
    ctx.fillRect(s - 7, 5, 2, s - 10); ctx.fillRect(5, s - 7, s - 10, 2);
    // corner nails
    ctx.fillStyle = '#3d2410';
    for (const [x, y] of [[2, 2], [s - 5, 2], [2, s - 5], [s - 5, s - 5]]) ctx.fillRect(x, y, 3, 3);

    const cx = s / 2, cy = s / 2;
    if (type === 'fruit') {
      ctx.fillStyle = '#ff9a2e';
      ctx.beginPath(); ctx.arc(cx, cy + 2, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffc15c';
      ctx.beginPath(); ctx.arc(cx - 4, cy - 2, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3fa83a';
      ctx.fillRect(cx, cy - 16, 8, 5); ctx.fillRect(cx + 5, cy - 19, 5, 5);
    } else if (type === 'bounce') {
      ctx.fillStyle = '#ffe37a';
      for (let i = 0; i < 2; i++) {
        const y = cy + i * 10 - 2;
        ctx.beginPath(); ctx.moveTo(cx, y - 10); ctx.lineTo(cx + 13, y + 2); ctx.lineTo(cx + 5, y + 2);
        ctx.lineTo(cx + 5, y + 10); ctx.lineTo(cx - 5, y + 10); ctx.lineTo(cx - 5, y + 2);
        ctx.lineTo(cx - 13, y + 2); ctx.closePath(); ctx.fill();
      }
    } else if (type === 'tnt') {
      ctx.fillStyle = '#b8321f';
      ctx.fillRect(10, 20, 44, 26);
      ctx.fillStyle = '#ffdd55';
      ctx.font = 'bold 21px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('TNT', cx, cy + 3);
      ctx.strokeStyle = '#2a1608'; ctx.lineWidth = 2; ctx.strokeRect(10, 20, 44, 26);
    } else if (type === 'aku') {
      // tiki mask
      ctx.fillStyle = '#7bd14a';
      ctx.beginPath(); ctx.ellipse(cx, cy, 16, 19, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3d6e25';
      ctx.fillRect(cx - 14, cy - 18, 6, 10); ctx.fillRect(cx + 8, cy - 18, 6, 10);
      ctx.fillStyle = '#ffe37a';
      ctx.beginPath(); ctx.arc(cx - 7, cy - 4, 5, 0, Math.PI * 2); ctx.arc(cx + 7, cy - 4, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#20140a';
      ctx.beginPath(); ctx.arc(cx - 7, cy - 4, 2.3, 0, Math.PI * 2); ctx.arc(cx + 7, cy - 4, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4e9c8';
      ctx.fillRect(cx - 10, cy + 6, 20, 7);
      ctx.fillStyle = '#20140a';
      for (let i = 0; i < 4; i++) ctx.fillRect(cx - 9 + i * 5, cy + 6, 2, 7);
    } else if (type === 'checkpoint') {
      ctx.fillStyle = '#38d17a';
      ctx.fillRect(12, 12, 40, 40);
      ctx.fillStyle = '#0c3a22';
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.4);
      ctx.fillRect(-14, -4, 12, 8); ctx.fillRect(-4, 4, 22, 8);
      ctx.restore();
    } else if (type === 'mystery') {
      ctx.fillStyle = '#ffe37a';
      ctx.font = 'bold 36px monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + 3);
    } else {
      // basic crate: diagonal brace
      ctx.strokeStyle = '#e0ac6a'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(s - 8, s - 8); ctx.moveTo(s - 8, 8); ctx.lineTo(8, s - 8); ctx.stroke();
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(s - 8, s - 8); ctx.moveTo(s - 8, 8); ctx.lineTo(8, s - 8); ctx.stroke();
    }
  }, 64);
}

function makeWaterTexture(color) {
  const base = new THREE.Color(color);
  const light = base.clone().offsetHSL(0.01, 0.05, 0.16);
  const dark = base.clone().offsetHSL(0, 0, -0.08);
  const toHex = (c) => '#' + c.getHexString();
  return canvasTexture((ctx, s) => {
    const rng = mulberry32(color);
    ctx.fillStyle = toHex(base);
    ctx.fillRect(0, 0, s, s);
    for (let row = 0; row < 4; row++) {
      const y = 4 + row * 8;
      ctx.fillStyle = toHex(row % 2 ? light : dark);
      for (let x = 0; x < s; x += 4) {
        if (rng() < 0.55) ctx.fillRect(x, y + Math.floor(rng() * 3) - 1, 3 + Math.floor(rng() * 4), 1);
      }
    }
    scatter(ctx, s, rng, [toHex(light)], 12, 1, 2);
  }, 32);
}

// ───────────────────────── Art builder ─────────────────────────
export class Art {
  constructor(themeName = 'beach') {
    this.themeName = themeName;
    this.theme = THEMES[themeName] || THEMES.beach;
    this.rng = mulberry32(themeName.length * 997 + 3);
    this.groundTextures = {};
    this.groundMats = new Map();
    this.crateMats = {};
    this.basicMats = new Map();
    this.geos = [];
    this.mats = [];
    this.textures = [];
    for (const k of ['sand', 'grass', 'stone', 'rock', 'wood', 'metal', 'plate', 'castle', 'lab', 'moss']) {
      const t = makeGroundTexture(k);
      this.textures.push(t);
      this.groundTextures[k] = t;
    }
    this.waterTex = makeWaterTexture(this.theme.water);
    this.textures.push(this.waterTex);
    for (const t of ['basic', 'fruit', 'bounce', 'tnt', 'aku', 'checkpoint', 'mystery']) {
      const tex = makeCrateTexture(t);
      this.textures.push(tex);
      this.crateMats[t] = new THREE.MeshLambertMaterial({ map: tex });
      this.mats.push(this.crateMats[t]);
    }
  }

  mat(color, opts = {}) {
    const key = color + JSON.stringify(opts);
    if (this.basicMats.has(key)) return this.basicMats.get(key);
    const m = new THREE.MeshLambertMaterial({ color, ...opts });
    this.basicMats.set(key, m);
    this.mats.push(m);
    return m;
  }

  basicMat(color, opts = {}) {
    return this.mat(color, opts);
  }

  glowMat(color, opacity = 1) {
    const key = 'glow' + color + opacity;
    if (this.basicMats.has(key)) return this.basicMats.get(key);
    const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false });
    this.basicMats.set(key, m);
    this.mats.push(m);
    return m;
  }

  groundMat(kind, w = 6, d = 8) {
    const rw = Math.max(1, Math.round(w / 2.5));
    const rd = Math.max(1, Math.round(d / 2.5));
    const key = `${kind}:${rw}:${rd}`;
    if (this.groundMats.has(key)) return this.groundMats.get(key);
    const tex = this.textures.find((t) => t === this.groundTextures[kind]) ? this.groundTextures[kind] : this.groundTextures.stone;
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(rw, rd);
    const m = new THREE.MeshLambertMaterial({ map: t });
    this.groundMats.set(key, m);
    this.mats.push(m);
    return m;
  }

  box(w, h, d, material, x = 0, y = 0, z = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    this.geos.push(g);
    const m = new THREE.Mesh(g, material);
    m.position.set(x, y, z);
    return m;
  }

  // Floor slab: top surface at y, centered at (x,z), depth along z.
  makePlatform(cx, topY, width, depth, zCenter, kind, opts = {}) {
    const thick = opts.thick ?? 1.5;
    const material = this.groundMat(kind || this.theme.ground, width, depth);
    const mesh = this.box(width, thick, depth, material, cx, topY - thick / 2, zCenter);
    mesh.receiveShadow = false;
    const g = new THREE.Group();
    g.add(mesh);
    // Trim piece under the top for a chunky PS1 edge
    const trimKind = this.theme.trim;
    if (trimKind && trimKind !== kind && opts.trim !== false) {
      const trimMat = this.groundMat(trimKind, width, depth);
      const lip = this.box(width + 0.12, 0.25, depth + 0.12, trimMat, cx, topY - 0.3, zCenter);
      // Keep lip slightly below the walkable surface visually
      lip.position.y = topY - 0.14;
      lip.scale.set(1, 0.5, 1);
      // shrink so it doesn't z-fight with top
      lip.scale.set(0.985, 1, 0.985);
      lip.position.y = topY - 0.95;
      g.add(lip);
    }
    return g;
  }

  makeWaterPlane(length, width = 160) {
    const t = this.waterTex.clone();
    t.needsUpdate = true;
    t.repeat.set(width / 8, (length + 60) / 8);
    const m = new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.92 });
    this.mats.push(m);
    const geo = new THREE.PlaneGeometry(width, length + 60);
    this.geos.push(geo);
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, this.theme.waterY, length / 2 - 10);
    mesh.renderOrder = 1;
    return { mesh, texture: t };
  }

  makeCrate(type) {
    const g = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.86, 0.86, 0.86);
    this.geos.push(geo);
    const mat = this.crateMats[type] || this.crateMats.basic;
    const m = new THREE.Mesh(geo, mat);
    g.add(m);
    return g;
  }

  makeFruitGeometries() {
    const body = new THREE.SphereGeometry(0.23, 8, 6);
    this.geos.push(body);
    const leaf = new THREE.ConeGeometry(0.11, 0.24, 4);
    leaf.rotateZ(-0.7);
    leaf.translate(0.05, 0.27, 0);
    this.geos.push(leaf);
    return { body, leaf };
  }

  // ── Crash ──
  makeCrash() {
    const g = new THREE.Group();
    const orange = this.mat(0xff8a24);
    const orangeDark = this.mat(0xd96a12);
    const blue = this.mat(0x2857d8);
    const yellow = this.mat(0xffd23f);
    const cream = this.mat(0xffe2b8);
    const black = this.mat(0x18120e);
    const white = this.mat(0xffffff);
    const green = this.mat(0x35c964);
    const pink = this.mat(0xf08a8a);

    const body = new THREE.Group();
    g.add(body);

    // legs
    const makeLeg = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.18, 0.58, 0);
      const pant = this.box(0.22, 0.28, 0.24, blue, 0, -0.1, 0);
      const shoe = this.box(0.26, 0.15, 0.42, yellow, 0, -0.34, 0.07);
      const toe = this.box(0.27, 0.1, 0.1, white, 0, -0.37, 0.26);
      pivot.add(pant, shoe, toe);
      body.add(pivot);
      return pivot;
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);

    // hips / shorts
    body.add(this.box(0.54, 0.24, 0.38, blue, 0, 0.62, 0));

    // torso
    const torso = new THREE.Group();
    torso.position.y = 0.86;
    torso.add(this.box(0.5, 0.46, 0.34, orange, 0, 0, 0));
    torso.add(this.box(0.34, 0.3, 0.06, cream, 0, -0.02, 0.175));
    body.add(torso);

    // tail
    const tail = new THREE.Group();
    tail.position.set(0, 0.68, -0.18);
    const tailMesh = this.box(0.16, 0.16, 0.5, orangeDark, 0, 0.08, -0.2);
    tailMesh.rotation.x = 0.7;
    tail.add(tailMesh);
    tail.add(this.box(0.14, 0.14, 0.14, orange, 0, 0.3, -0.4));
    body.add(tail);

    // arms
    const makeArm = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.32, 1.04, 0);
      const arm = this.box(0.16, 0.4, 0.16, orange, 0, -0.18, 0);
      const hand = new THREE.Mesh(this.geoSphere(0.115, 8, 6), cream);
      hand.position.set(0, -0.4, 0);
      pivot.add(arm, hand);
      pivot.rotation.z = side * 0.22;
      body.add(pivot);
      return pivot;
    };
    const armL = makeArm(-1);
    const armR = makeArm(1);

    // head
    const head = new THREE.Group();
    head.position.y = 1.14;
    const skull = new THREE.Mesh(this.geoSphere(0.35, 10, 8), orange);
    skull.scale.set(1, 0.94, 1.02);
    skull.position.y = 0.2;
    head.add(skull);
    // muzzle
    const muzzle = this.box(0.3, 0.22, 0.24, cream, 0, 0.11, 0.26);
    head.add(muzzle);
    const nose = new THREE.Mesh(this.geoSphere(0.085, 8, 6), black);
    nose.position.set(0, 0.18, 0.4);
    head.add(nose);
    // mouth
    head.add(this.box(0.2, 0.035, 0.03, black, 0, 0.05, 0.39));
    // eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(this.geoSphere(0.115, 8, 6), white);
      eye.position.set(side * 0.135, 0.31, 0.24);
      eye.scale.set(0.85, 1.1, 0.7);
      head.add(eye);
      const pupil = new THREE.Mesh(this.geoSphere(0.055, 6, 5), green);
      pupil.position.set(side * 0.14, 0.31, 0.34);
      head.add(pupil);
      const brow = this.box(0.17, 0.055, 0.06, orangeDark, side * 0.14, 0.43, 0.25);
      brow.rotation.z = side * -0.22;
      head.add(brow);
      // ear
      const ear = new THREE.Group();
      ear.position.set(side * 0.27, 0.43, -0.02);
      const outer = new THREE.Mesh(this.geoCone(0.14, 0.46, 5), orange);
      outer.rotation.z = side * -0.85;
      outer.rotation.x = -0.2;
      const inner = new THREE.Mesh(this.geoCone(0.075, 0.3, 5), pink);
      inner.rotation.z = side * -0.85;
      inner.rotation.x = -0.2;
      inner.position.set(side * 0.01, 0.02, 0.06);
      ear.add(outer, inner);
      head.add(ear);
    }
    // hair tuft
    const tuft1 = this.box(0.1, 0.16, 0.1, orangeDark, -0.05, 0.56, 0.02);
    tuft1.rotation.z = 0.3;
    const tuft2 = this.box(0.09, 0.14, 0.09, orangeDark, 0.07, 0.54, 0);
    tuft2.rotation.z = -0.4;
    head.add(tuft1, tuft2);
    body.add(head);

    g.userData.parts = { body, torso, head, armL, armR, legL, legR, tail };
    return g;
  }

  geoSphere(r, w = 8, h = 6) {
    const g = new THREE.SphereGeometry(r, w, h);
    this.geos.push(g);
    return g;
  }
  geoCone(r, h, seg = 6) {
    const g = new THREE.ConeGeometry(r, h, seg);
    this.geos.push(g);
    return g;
  }
  geoCyl(rt, rb, h, seg = 7) {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    this.geos.push(g);
    return g;
  }

  makeShadow(radius = 0.55) {
    const g = new THREE.CircleGeometry(radius, 12);
    this.geos.push(g);
    const m = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false });
    this.mats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return mesh;
  }

  // ── Enemies ──
  makeEnemy(type) {
    const g = new THREE.Group();
    if (type === 'crab') {
      const red = this.mat(0xe0452a);
      const redDark = this.mat(0xa82a1a);
      const cream = this.mat(0xffe9c4);
      const body = new THREE.Mesh(this.geoSphere(0.45, 8, 6), red);
      body.scale.set(1.2, 0.65, 0.9);
      body.position.y = 0.42;
      g.add(body);
      for (const s of [-1, 1]) {
        const eye = this.box(0.1, 0.24, 0.1, redDark, s * 0.2, 0.68, 0.18);
        g.add(eye);
        const pupil = this.box(0.11, 0.11, 0.06, cream, s * 0.2, 0.78, 0.24);
        g.add(pupil);
        const claw = this.box(0.34, 0.22, 0.34, red, s * 0.58, 0.48, 0.18);
        claw.rotation.z = s * 0.3;
        g.add(claw);
        const pincer = this.box(0.14, 0.12, 0.26, cream, s * 0.68, 0.55, 0.34);
        g.add(pincer);
        for (let i = -1; i <= 1; i++) {
          g.add(this.box(0.12, 0.08, 0.34, redDark, s * 0.45, 0.14, i * 0.24));
        }
      }
      g.userData.body = body;
    } else if (type === 'lizard') {
      const bodyG = new THREE.Group();
      const green = this.mat(0x4abf46);
      const dark = this.mat(0x2d7f32);
      const belly = this.mat(0xe8e08a);
      const torso = new THREE.Mesh(this.geoSphere(0.36, 8, 6), green);
      torso.scale.set(0.85, 0.7, 1.45);
      torso.position.y = 0.38;
      bodyG.add(torso);
      const bellyM = this.box(0.36, 0.16, 0.8, belly, 0, 0.22, 0.05);
      bodyG.add(bellyM);
      const head = new THREE.Group();
      head.position.set(0, 0.52, 0.55);
      head.add(this.box(0.36, 0.28, 0.42, green, 0, 0, 0));
      head.add(this.box(0.22, 0.14, 0.18, dark, 0, -0.02, 0.27));
      for (const s of [-1, 1]) {
        head.add(this.box(0.08, 0.1, 0.08, 0xffffff === 0 ? 0 : this.mat(0xffe37a), s * 0.16, 0.12, 0.16));
        head.add(this.box(0.05, 0.06, 0.05, this.mat(0x18120e), s * 0.16, 0.12, 0.21));
      }
      bodyG.add(head);
      const tail = this.box(0.26, 0.2, 0.8, green, 0, 0.34, -0.72);
      tail.rotation.x = 0.25;
      bodyG.add(tail);
      for (const s of [-1, 1]) {
        for (const zz of [-0.25, 0.3]) {
          const leg = this.box(0.14, 0.26, 0.16, dark, s * 0.32, 0.16, zz);
          bodyG.add(leg);
        }
      }
      g.add(bodyG);
      g.userData.body = bodyG;
      g.userData.head = head;
    } else if (type === 'plant') {
      const green = this.mat(0x3d9c38);
      const dark = this.mat(0x27692a);
      const red = this.mat(0xe0422a);
      const white = this.mat(0xfff2d0);
      const stem = this.geoCyl(0.1, 0.14, 0.7, 6);
      const stemM = new THREE.Mesh(stem, green);
      stemM.position.y = 0.35;
      g.add(stemM);
      for (const s of [-1, 1]) {
        const leaf = this.box(0.5, 0.08, 0.24, dark, s * 0.28, 0.2, 0);
        leaf.rotation.z = s * 0.45;
        g.add(leaf);
      }
      const headG = new THREE.Group();
      headG.position.y = 0.78;
      const bulb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), red);
      this.geos.push(bulb.geometry);
      headG.add(bulb);
      const mouth = new THREE.Mesh(this.geoSphere(0.18, 7, 5), this.mat(0x2a0d0d));
      mouth.position.set(0, 0, 0.27);
      mouth.scale.set(1.1, 0.7, 0.5);
      headG.add(mouth);
      for (let i = 0; i < 5; i++) {
        const tooth = this.box(0.07, 0.1, 0.06, white, -0.14 + i * 0.07, 0.05, 0.33);
        headG.add(tooth);
      }
      for (const s of [-1, 1]) {
        headG.add(this.box(0.1, 0.1, 0.06, white, s * 0.16, 0.13, 0.29));
      }
      g.add(headG);
      g.userData.body = headG;
    } else if (type === 'snake') {
      const green = this.mat(0x7ac943);
      const dark = this.mat(0x3f7d2a);
      const yellow = this.mat(0xffe37a);
      for (let i = 0; i < 3; i++) {
        const coil = new THREE.Mesh(this.geoSphere(0.3 - i * 0.04, 7, 5), i % 2 ? dark : green);
        coil.scale.set(1, 0.55, 1);
        coil.position.set(Math.sin(i * 1.5) * 0.12, 0.16 + i * 0.2, Math.cos(i * 1.5) * 0.1);
        g.add(coil);
      }
      const headG = new THREE.Group();
      headG.position.y = 0.95;
      const headM = this.box(0.34, 0.24, 0.4, green, 0, 0, 0);
      headG.add(headM);
      headG.add(this.box(0.2, 0.08, 0.2, yellow, 0, -0.07, 0.22));
      for (const s of [-1, 1]) {
        headG.add(this.box(0.08, 0.08, 0.06, this.mat(0xfff2d0), s * 0.11, 0.07, 0.2));
        headG.add(this.box(0.04, 0.05, 0.05, this.mat(0x18120e), s * 0.11, 0.07, 0.24));
      }
      g.add(headG);
      g.userData.body = headG;
    } else if (type === 'hog') {
      const brown = this.mat(0x9c5b33);
      const dark = this.mat(0x6b3a20);
      const pink = this.mat(0xf29b8f);
      const bodyG = new THREE.Group();
      const torso = this.box(0.8, 0.7, 1.1, brown, 0, 0.62, 0);
      bodyG.add(torso);
      const head = new THREE.Group();
      head.position.set(0, 0.82, 0.62);
      head.add(this.box(0.64, 0.56, 0.52, dark, 0, 0, 0));
      head.add(this.box(0.4, 0.26, 0.22, pink, 0, -0.1, 0.32));
      head.add(this.box(0.08, 0.08, 0.06, this.mat(0x20140c), -0.1, -0.08, 0.43));
      head.add(this.box(0.08, 0.08, 0.06, this.mat(0x20140c), 0.1, -0.08, 0.43));
      for (const s of [-1, 1]) {
        const tusk = this.box(0.09, 0.09, 0.3, this.mat(0xfff2d0), s * 0.24, -0.06, 0.36);
        tusk.rotation.y = s * -0.3;
        head.add(tusk);
        const ear = this.box(0.18, 0.2, 0.12, dark, s * 0.3, 0.3, -0.1);
        ear.rotation.z = s * 0.4;
        head.add(ear);
        head.add(this.box(0.09, 0.09, 0.06, this.mat(0x18120e), s * 0.17, 0.08, 0.26));
      }
      bodyG.add(head);
      for (const s of [-1, 1]) {
        for (const z of [-0.35, 0.38]) {
          bodyG.add(this.box(0.22, 0.36, 0.24, dark, s * 0.3, 0.18, z));
        }
      }
      g.add(bodyG);
      g.userData.body = bodyG;
    } else if (type === 'drone') {
      const metal = this.mat(0x8a97a8);
      const dark = this.mat(0x3a4454);
      const red = this.mat(0xff5a3c);
      const bodyG = new THREE.Group();
      const core = new THREE.Mesh(this.geoSphere(0.36, 8, 6), metal);
      core.scale.set(1.2, 0.6, 1.2);
      bodyG.add(core);
      const eye = new THREE.Mesh(this.geoSphere(0.14, 7, 5), red);
      eye.position.set(0, -0.04, 0.33);
      bodyG.add(eye);
      for (const s of [-1, 1]) {
        bodyG.add(this.box(0.12, 0.06, 0.12, dark, s * 0.52, 0.1, 0));
        const rotor = this.box(0.8, 0.035, 0.14, dark, s * 0.52, 0.2, 0);
        bodyG.add(rotor);
      }
      bodyG.position.y = 0.55;
      g.add(bodyG);
      g.userData.body = bodyG;
    } else {
      const rock = this.mat(0x8b8a84);
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), rock);
      this.geos.push(m.geometry);
      m.position.y = 0.88;
      g.add(m);
      g.userData.body = m;
    }
    return g;
  }

  // ── Decor ──
  makeDecor(kind) {
    const rng = this.rng;
    const g = new THREE.Group();
    if (kind === 'palm') {
      const trunkMat = this.groundMat('wood', 1, 1);
      const leafMat = this.mat(0x2f9e3f, { side: THREE.DoubleSide });
      const leafDark = this.mat(0x237d31, { side: THREE.DoubleSide });
      const h = 4.2 + rng() * 2;
      const segs = 5;
      for (let i = 0; i < segs; i++) {
        const t = i / segs;
        const seg = this.box(0.34 - t * 0.11, h / segs + 0.06, 0.34 - t * 0.11, trunkMat, Math.sin(t * 2.2) * 0.4, (i + 0.5) * (h / segs), 0);
        seg.rotation.z = Math.sin(t * 2.2) * 0.12;
        g.add(seg);
      }
      const topX = Math.sin(1.8) * 0.45;
      const crown = new THREE.Group();
      crown.position.set(topX, h + 0.05, 0);
      const leafGeo = new THREE.ConeGeometry(0.55, 2.6, 4);
      this.geos.push(leafGeo);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + rng() * 0.3;
        const leaf = new THREE.Mesh(leafGeo, i % 2 ? leafMat : leafDark);
        leaf.position.set(Math.cos(a) * 0.95, 0.25 + rng() * 0.25, Math.sin(a) * 0.95);
        leaf.rotation.z = Math.cos(a) * 1.25;
        leaf.rotation.x = -Math.sin(a) * 1.25;
        leaf.scale.set(1, 1, 0.32);
        crown.add(leaf);
      }
      for (let i = 0; i < 3; i++) {
        const nut = new THREE.Mesh(this.geoSphere(0.16, 6, 5), this.mat(0x6b4423));
        nut.position.set(Math.cos(i * 2.1) * 0.25, -0.12, Math.sin(i * 2.1) * 0.25);
        crown.add(nut);
      }
      g.add(crown);
    } else if (kind === 'rock') {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7 + rng() * 0.7, 0), this.mat(rng() < 0.5 ? 0x8f8a7e : 0x7a766d));
      this.geos.push(m.geometry);
      m.position.y = 0.4;
      m.scale.set(1.2, 0.8 + rng() * 0.4, 1);
      m.rotation.y = rng() * 6;
      g.add(m);
      if (rng() < 0.5) {
        const m2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), this.mat(0x7a766d));
        this.geos.push(m2.geometry);
        m2.position.set(0.7, 0.2, 0.2);
        g.add(m2);
      }
    } else if (kind === 'bush') {
      const mat = this.mat(rng() < 0.5 ? 0x2f8f3a : 0x3fa54a);
      for (let i = 0; i < 3; i++) {
        const s = new THREE.Mesh(this.geoSphere(0.38 + rng() * 0.2, 6, 5), mat);
        s.position.set((rng() - 0.5) * 0.7, 0.35, (rng() - 0.5) * 0.5);
        s.scale.y = 0.85;
        g.add(s);
      }
    } else if (kind === 'tiki') {
      const wood = this.mat(0xb5763c);
      const dark = this.mat(0x6b4220);
      const gold = this.mat(0xffcf4a);
      const green = this.mat(0x5fc24a);
      const body = this.box(0.9, 2.2, 0.7, wood, 0, 1.1, 0);
      g.add(body);
      g.add(this.box(1.1, 0.2, 0.86, dark, 0, 2.25, 0));
      g.add(this.box(1.15, 0.18, 0.9, dark, 0, 0.1, 0));
      // brows
      for (const s of [-1, 1]) {
        const brow = this.box(0.36, 0.13, 0.1, dark, s * 0.24, 1.72, 0.36);
        brow.rotation.z = s * -0.28;
        g.add(brow);
        g.add(this.box(0.24, 0.2, 0.08, gold, s * 0.24, 1.52, 0.37));
        g.add(this.box(0.11, 0.13, 0.08, dark, s * 0.24, 1.52, 0.41));
      }
      g.add(this.box(0.28, 0.32, 0.12, green, 0, 1.22, 0.38));
      g.add(this.box(0.56, 0.14, 0.1, dark, 0, 0.86, 0.37));
      for (let i = 0; i < 4; i++) g.add(this.box(0.09, 0.12, 0.1, gold, -0.19 + i * 0.125, 0.86, 0.4));
    } else if (kind === 'pillar') {
      const stone = this.groundMat(this.theme.accent === 'moss' ? 'moss' : 'stone', 1, 1);
      const h = 3 + rng() * 2.2;
      const base = this.box(1.1, 0.4, 1.1, stone, 0, 0.2, 0);
      const shaft = this.box(0.8, h, 0.8, stone, 0, 0.4 + h / 2, 0);
      const cap = this.box(1.15, 0.32, 1.15, stone, 0, 0.4 + h + 0.16, 0);
      g.add(base, shaft, cap);
      if (rng() < 0.45) {
        const broken = this.box(0.78, 0.5, 0.78, this.groundMat('stone', 1, 1), 0.25, 0.4 + h + 0.55, 0.1);
        broken.rotation.z = 0.2;
        g.add(broken);
      }
    } else if (kind === 'torch') {
      const wood = this.groundMat('wood', 1, 1);
      const metal = this.mat(0x4b4f58);
      g.add(this.box(0.18, 1.7, 0.18, wood, 0, 0.85, 0));
      const bowl = this.box(0.52, 0.24, 0.52, metal, 0, 1.75, 0);
      g.add(bowl);
      const flame = new THREE.Mesh(this.geoCone(0.26, 0.7, 5), this.glowMat(0xffb13b));
      flame.position.y = 2.15;
      flame.name = 'flame';
      g.add(flame);
      const core = new THREE.Mesh(this.geoCone(0.12, 0.42, 5), this.glowMat(0xfff0a0));
      core.position.y = 2.08;
      core.name = 'flameCore';
      g.add(core);
      g.userData.flame = flame;
      g.userData.flameCore = core;
    } else if (kind === 'pipe') {
      const metal = this.mat(0x6b7a8c);
      const dark = this.mat(0x3c4654);
      const h = 2.4 + rng() * 2.2;
      const p = this.geoCyl(0.42, 0.42, h, 8);
      const pipe = new THREE.Mesh(p, metal);
      pipe.position.y = h / 2;
      g.add(pipe);
      for (let i = 0; i < 3; i++) {
        const rimG = this.geoCyl(0.52, 0.52, 0.18, 8);
        const rim = new THREE.Mesh(rimG, dark);
        rim.position.y = 0.3 + i * (h / 3);
        g.add(rim);
      }
      const elbow = new THREE.Mesh(this.geoCyl(0.36, 0.36, 1.6, 8), metal);
      elbow.rotation.z = Math.PI / 2;
      elbow.position.set(0.7, h - 0.2, 0);
      g.add(elbow);
    } else if (kind === 'gear') {
      const bronze = this.mat(rng() < 0.5 ? 0xc98b3a : 0x8b97a8);
      const dark = this.mat(0x4b4f58);
      const gear = new THREE.Group();
      const disc = new THREE.Mesh(this.geoCyl(1.0, 1.0, 0.25, 10), bronze);
      disc.rotation.x = Math.PI / 2;
      gear.add(disc);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const tooth = this.box(0.28, 0.3, 0.26, bronze, Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0);
        tooth.rotation.z = a;
        gear.add(tooth);
      }
      const hub = new THREE.Mesh(this.geoCyl(0.28, 0.28, 0.34, 8), dark);
      hub.rotation.x = Math.PI / 2;
      gear.add(hub);
      gear.position.y = 2.0 + rng() * 1.5;
      gear.name = 'gear';
      g.add(gear);
      g.userData.gear = gear;
    } else if (kind === 'flag') {
      const pole = this.mat(0x8a97a8);
      const cloth = this.mat(rng() < 0.5 ? 0xd8392e : 0x2f5fc9, { side: THREE.DoubleSide });
      g.add(this.box(0.12, 3.8, 0.12, pole, 0, 1.9, 0));
      const tri = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.5, 3), cloth);
      this.geos.push(tri.geometry);
      tri.rotation.z = Math.PI / 2;
      tri.position.set(0.8, 3.0, 0);
      g.add(tri);
    } else if (kind === 'lamp') {
      const pole = this.mat(0x465264);
      const glow = this.glowMat(rng() < 0.5 ? 0x59e0ff : 0xffd35c);
      g.add(this.box(0.12, 3.0, 0.12, pole, 0, 1.5, 0));
      const lamp = new THREE.Mesh(this.geoSphere(0.32, 7, 5), glow);
      lamp.position.y = 3.05;
      g.add(lamp);
      const cap = this.box(0.7, 0.12, 0.7, pole, 0, 3.32, 0);
      g.add(cap);
    } else if (kind === 'crystal') {
      const mat = this.mat(0x9b7bff, { emissive: 0x3a1f8a });
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(this.geoCone(0.25 + rng() * 0.18, 1.0 + rng() * 1.2, 5), mat);
        c.position.set((rng() - 0.5) * 0.8, 0.6 + rng() * 0.3, (rng() - 0.5) * 0.6);
        c.rotation.z = (rng() - 0.5) * 0.5;
        g.add(c);
      }
    } else if (kind === 'crateDecor') {
      g.add(this.makeCrate('basic'));
      g.userData.decorCrate = true;
    } else if (kind === 'statue') {
      const stone = this.groundMat('stone', 1, 1);
      g.add(this.box(1.4, 0.5, 1.4, stone, 0, 0.25, 0));
      g.add(this.box(1.0, 2.2, 0.9, stone, 0, 1.6, 0));
      const head = new THREE.Mesh(this.geoSphere(0.62, 8, 6), stone);
      head.position.y = 3.1;
      g.add(head);
      const snout = this.box(0.55, 0.45, 0.65, stone, 0, 3.0, 0.5);
      g.add(snout);
      for (const s of [-1, 1]) {
        g.add(this.box(0.2, 0.1, 0.1, this.mat(0x20140a), s * 0.24, 3.26, 0.54));
        const ear = this.box(0.2, 0.5, 0.2, stone, s * 0.58, 3.42, 0);
        ear.rotation.z = s * 0.3;
        g.add(ear);
      }
    }
    return g;
  }

  // ── Bosses ──
  makeBoss(key) {
    const g = new THREE.Group();
    const parts = {};
    if (key === 'papu') {
      const skin = this.mat(0xcf7a3c);
      const belly = this.mat(0xe6a35c);
      const cloth = this.mat(0xf4e4bd);
      const wood = this.mat(0x8a5a2e);
      const feather = this.mat(0xe84a2e);
      const gold = this.mat(0xffd24a);
      const body = new THREE.Group();
      const bellyM = new THREE.Mesh(this.geoSphere(1.0, 10, 8), skin);
      bellyM.scale.set(1.05, 1.1, 0.95);
      bellyM.position.y = 1.25;
      body.add(bellyM);
      const bellyPatch = new THREE.Mesh(this.geoSphere(0.8, 9, 7), belly);
      bellyPatch.scale.set(0.86, 0.9, 0.5);
      bellyPatch.position.set(0, 1.2, 0.68);
      body.add(bellyPatch);
      body.add(this.box(1.5, 0.7, 1.0, cloth, 0, 0.45, 0));
      // arms
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 1.0, 1.75, 0.1);
        const upper = this.box(0.42, 1.1, 0.42, skin, 0, -0.5, 0);
        upper.rotation.z = s * 0.25;
        arm.add(upper);
        const hand = new THREE.Mesh(this.geoSphere(0.3, 7, 5), skin);
        hand.position.set(s * 0.22, -1.05, 0.1);
        arm.add(hand);
        if (s === 1) {
          const staff = this.box(0.14, 3.0, 0.14, wood, 0.32, -0.7, 0.2);
          staff.rotation.z = 0.12;
          arm.add(staff);
          const top = new THREE.Mesh(this.geoDodeca(0.32), gold);
          top.position.set(0.55, 0.85, 0.2);
          arm.add(top);
          parts.staff = top;
        }
        body.add(arm);
      }
      // head
      const head = new THREE.Group();
      head.position.set(0, 2.55, 0.1);
      const skull = new THREE.Mesh(this.geoSphere(0.55, 9, 7), skin);
      skull.scale.set(1, 1, 0.95);
      head.add(skull);
      // big tribal mask
      const mask = this.box(0.8, 1.0, 0.26, this.mat(0xe9d38a), 0, 0.05, 0.42);
      head.add(mask);
      mask.position.set(0, 0.02, 0.4);
      for (const s of [-1, 1]) {
        head.add(this.box(0.22, 0.2, 0.1, this.mat(0x2a1a10), s * 0.22, 0.18, 0.56));
        head.add(this.box(0.16, 0.12, 0.1, gold, s * 0.22, 0.18, 0.6));
        const brow = this.box(0.34, 0.12, 0.12, this.mat(0x7a3e1a), s * 0.22, 0.38, 0.55);
        brow.rotation.z = s * -0.3;
        head.add(brow);
      }
      head.add(this.box(0.34, 0.24, 0.1, this.mat(0x7a3e1a), 0, -0.15, 0.56));
      for (let i = 0; i < 3; i++) {
        const f = this.box(0.18, 0.9, 0.06, feather, (i - 1) * 0.22, 0.72, -0.1);
        f.rotation.z = (i - 1) * 0.3;
        head.add(f);
      }
      body.add(head);
      g.add(body);
      parts.body = body;
      parts.head = head;
    } else if (key === 'kong') {
      const fur = this.mat(0x7e6552);
      const furDark = this.mat(0x5b4738);
      const skin = this.mat(0xd9a77e);
      const body = new THREE.Group();
      const torso = new THREE.Mesh(this.geoSphere(1.0, 10, 8), fur);
      torso.scale.set(1.15, 1.05, 0.85);
      torso.position.y = 1.7;
      body.add(torso);
      const chest = new THREE.Mesh(this.geoSphere(0.68, 8, 6), skin);
      chest.scale.set(0.9, 0.85, 0.45);
      chest.position.set(0, 1.65, 0.72);
      body.add(chest);
      body.add(this.box(1.2, 0.7, 0.7, furDark, 0, 0.72, 0));
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 1.05, 2.2, 0.05);
        arm.add(this.box(0.58, 1.9, 0.62, fur, 0, -0.9, 0));
        const hand = new THREE.Mesh(this.geoSphere(0.42, 8, 6), furDark);
        hand.position.set(0, -1.9, 0.1);
        arm.add(hand);
        arm.rotation.z = s * -0.18;
        body.add(arm);
        parts[s < 0 ? 'armL' : 'armR'] = arm;
        for (const zz of [0.25, -0.25]) {
          body.add(this.box(0.36, 0.5, 0.42, furDark, s * 0.55, 0.25, zz));
        }
      }
      const head = new THREE.Group();
      head.position.set(0, 2.95, 0.15);
      head.add(this.box(0.88, 0.74, 0.78, fur, 0, 0, 0));
      head.add(this.box(0.6, 0.36, 0.3, skin, 0, -0.14, 0.42));
      head.add(this.box(0.38, 0.16, 0.1, furDark, 0, 0.1, 0.56));
      for (const s of [-1, 1]) {
        head.add(this.box(0.16, 0.1, 0.08, this.mat(0x18120e), s * 0.22, 0.2, 0.4));
        const ear = new THREE.Mesh(this.geoSphere(0.18, 6, 5), fur);
        ear.position.set(s * 0.47, 0.08, 0);
        head.add(ear);
      }
      body.add(head);
      g.add(body);
      parts.body = body;
      parts.head = head;
    } else if (key === 'brio') {
      const skin = this.mat(0x7dc95a);
      const coat = this.mat(0xf2f0e4);
      const dark = this.mat(0x242a36);
      const glass = this.mat(0x9be8ff);
      const body = new THREE.Group();
      body.add(this.box(0.9, 1.3, 0.55, coat, 0, 1.7, 0));
      body.add(this.box(0.24, 0.6, 0.06, dark, 0, 1.45, 0.31));
      body.add(this.box(0.24, 0.4, 0.32, dark, 0, 0.85, 0));
      for (const s of [-1, 1]) {
        body.add(this.box(0.28, 1.1, 0.36, dark, s * 0.26, 0.5, 0));
        const arm = new THREE.Group();
        arm.position.set(s * 0.55, 2.1, 0.05);
        arm.add(this.box(0.24, 0.95, 0.26, coat, 0, -0.45, 0));
        const hand = new THREE.Mesh(this.geoSphere(0.2, 6, 5), skin);
        hand.position.set(0, -0.95, 0.05);
        arm.add(hand);
        if (s === 1) {
          const beaker = new THREE.Mesh(this.geoCyl(0.22, 0.16, 0.45, 7), glass);
          beaker.position.set(0, -1.25, 0.15);
          arm.add(beaker);
          parts.beaker = beaker;
        }
        body.add(arm);
      }
      const head = new THREE.Group();
      head.position.set(0, 2.75, 0.05);
      const skull = new THREE.Mesh(this.geoSphere(0.54, 9, 7), skin);
      skull.scale.set(0.95, 1.15, 0.95);
      head.add(skull);
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(this.geoCyl(0.19, 0.19, 0.08, 8), glass);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(s * 0.22, 0.18, 0.42);
        head.add(lens);
        head.add(this.box(0.07, 0.07, 0.06, dark, s * 0.22, 0.18, 0.47));
        // wild hair
        const tuft = this.box(0.26, 0.5, 0.26, dark, s * 0.42, 0.55, -0.1);
        tuft.rotation.z = s * 0.6;
        head.add(tuft);
      }
      head.add(this.box(0.3, 0.08, 0.1, this.mat(0x2d5a1c), 0, -0.1, 0.5));
      body.add(head);
      g.add(body);
      parts.body = body;
      parts.head = head;
    } else {
      // Cortex
      const skin = this.mat(0xf2d43c);
      const suit = this.mat(0x1c1c2a);
      const red = this.mat(0xd83a2e);
      const white = this.mat(0xffffff);
      const body = new THREE.Group();
      const hover = new THREE.Group();
      const disc = new THREE.Mesh(this.geoCyl(0.9, 1.0, 0.22, 10), this.mat(0x5a6274));
      hover.add(disc);
      const glowRing = new THREE.Mesh(this.geoCyl(0.72, 0.72, 0.1, 10), this.glowMat(0x59e0ff));
      glowRing.position.y = -0.16;
      hover.add(glowRing);
      hover.position.y = 0.25;
      body.add(hover);
      parts.hover = hover;
      body.add(this.box(0.62, 0.9, 0.44, suit, 0, 1.35, 0));
      body.add(this.box(0.3, 0.45, 0.3, suit, 0, 0.85, 0));
      for (const s of [-1, 1]) {
        body.add(this.box(0.2, 0.6, 0.28, suit, s * 0.18, 0.55, 0));
        const arm = new THREE.Group();
        arm.position.set(s * 0.4, 1.7, 0);
        arm.add(this.box(0.18, 0.7, 0.2, suit, 0, -0.3, 0));
        const glove = new THREE.Mesh(this.geoSphere(0.17, 7, 5), red);
        glove.position.set(0, -0.7, 0.05);
        arm.add(glove);
        arm.rotation.z = s * 0.25;
        body.add(arm);
        parts[s < 0 ? 'armL' : 'armR'] = arm;
      }
      const head = new THREE.Group();
      head.position.set(0, 2.55, 0.02);
      const skull = new THREE.Mesh(this.geoSphere(0.82, 10, 8), skin);
      skull.scale.set(1.0, 1.08, 0.95);
      head.add(skull);
      // black hair / brow
      head.add(this.box(1.1, 0.22, 0.7, suit, 0, 0.7, -0.08));
      for (const s of [-1, 1]) {
        const brow = this.box(0.4, 0.14, 0.12, suit, s * 0.3, 0.32, 0.72);
        brow.rotation.z = s * -0.35;
        head.add(brow);
        const eye = new THREE.Mesh(this.geoSphere(0.16, 7, 5), white);
        eye.position.set(s * 0.3, 0.14, 0.72);
        eye.scale.set(1, 0.8, 0.5);
        head.add(eye);
        const pupil = new THREE.Mesh(this.geoSphere(0.065, 6, 5), this.mat(0x18120e));
        pupil.position.set(s * 0.3, 0.14, 0.8);
        head.add(pupil);
      }
      // goatee
      const goatee = this.box(0.34, 0.34, 0.2, suit, 0, -0.72, 0.42);
      head.add(goatee);
      // iconic black N on forehead
      const n1 = this.box(0.12, 0.42, 0.08, suit, -0.17, 0.55, 0.74);
      const n2 = this.box(0.12, 0.42, 0.08, suit, 0.17, 0.55, 0.74);
      const n3 = this.box(0.1, 0.46, 0.08, suit, 0, 0.55, 0.76);
      n3.rotation.z = 0.75;
      head.add(n1, n2, n3);
      body.add(head);
      g.add(body);
      parts.body = body;
      parts.head = head;
    }
    g.userData.parts = parts;
    return g;
  }

  geoDodeca(r) {
    const g = new THREE.DodecahedronGeometry(r, 0);
    this.geos.push(g);
    return g;
  }

  makeCloud() {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
    this.mats.push(m);
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(this.geoSphere(1.0 + i * 0.25, 7, 5), m);
      puff.position.set((i - 1.5) * 1.2, Math.sin(i * 2) * 0.3, 0);
      puff.scale.set(1.2, 0.65, 0.8);
      g.add(puff);
    }
    return g;
  }

  makePortal() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.18, 8, 18), this.glowMat(0xffc93c));
    this.geos.push(ring.geometry);
    ring.position.y = 1.6;
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(1.0, 18), this.glowMat(0xfff2a8, 0.55));
    this.geos.push(inner.geometry);
    inner.position.y = 1.6;
    g.add(inner);
    for (const s of [-1, 1]) {
      g.add(this.box(0.26, 2.6, 0.5, this.mat(0x8a5a2e), s * 1.35, 1.3, 0));
      const cap = this.box(0.5, 0.35, 0.65, this.mat(0xffcf4a), s * 1.35, 2.7, 0);
      g.add(cap);
    }
    g.userData.ring = ring;
    g.userData.inner = inner;
    return g;
  }

  makeCheckpoint() {
    const g = new THREE.Group();
    const pole = this.box(0.14, 2.2, 0.14, this.mat(0xcfd6e0), 0, 1.1, 0);
    g.add(pole);
    const orb = new THREE.Mesh(this.geoSphere(0.32, 8, 6), this.glowMat(0xffd84a));
    orb.position.y = 2.35;
    g.add(orb);
    g.userData.orb = orb;
    return g;
  }

  dispose() {
    for (const g of this.geos) g.dispose?.();
    for (const m of this.mats) m.dispose?.();
    for (const t of this.textures) t.dispose?.();
    for (const m of this.groundMats.values()) m.map?.dispose?.();
    this.geos = []; this.mats = []; this.textures = []; this.groundMats.clear();
  }
}
