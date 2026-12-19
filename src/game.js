import * as THREE from 'three';
import { Art, THEMES } from './art.js';
import { getLevel, LEVELS } from './levels.js';
import {
  buildLevel, updateMovers, findSupport, findGroundAt, findCrateLanding, resolveCrateBlocking,
} from './world.js';

const GRAVITY = 26;
const MOVE_SPEED = 6.25;
const JUMP_SPEED = 9.55;
const BOUNCE_SPEED = 12.8;
const SPIN_TIME = 0.42;
const SPIN_COOLDOWN = 0.44;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function expLerp(a, b, rate, dt) { return a + (b - a) * (1 - Math.exp(-rate * dt)); }

function groundHeightAt(d, x, z, refY) {
  let best = null;
  for (const s of d.surfaces) {
    if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
    if (s.top <= refY + 1.0 && (!best || s.top > best)) best = s.top;
  }
  return best;
}

export class Game {
  constructor(canvas, audio, callbacks = {}) {
    this.canvas = canvas;
    this.audio = audio;
    this.cb = callbacks;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x5ec8ff, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 190);
    this.camPos = new THREE.Vector3(0, 5, -8);
    this.camLook = new THREE.Vector3(0, 1.2, 4);
    this.worldRoot = new THREE.Group();
    this.scene.add(this.worldRoot);

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x555555, 1.2);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.position.set(10, 22, 8);
    this.playerLight = new THREE.PointLight(0xffdf9e, 0, 14, 1.8);
    this.scene.add(this.hemi, this.sun, this.playerLight);

    // permanent character art & model
    this.charArt = new Art('jungle');
    this.playerModel = this.charArt.makeCrash();
    this.playerModel.visible = false;
    this.scene.add(this.playerModel);
    this.playerShadow = this.charArt.makeShadow(0.55);
    this.playerShadow.visible = false;
    this.scene.add(this.playerShadow);
    this.akuModel = this.makeAkuAku();
    this.akuModel.visible = false;
    this.scene.add(this.akuModel);
    this.spinRing = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 1.42, 20),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.spinRing.rotation.x = -Math.PI / 2;
    this.spinRing.visible = false;
    this.spinRing.renderOrder = 3;
    this.scene.add(this.spinRing);

    // particles
    this.particles = [];
    this.particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.particleMats = new Map();
    this.particleRoot = new THREE.Group();
    this.scene.add(this.particleRoot);

    this.state = 'boot';
    this.input = {
      touchX: 0, touchZ: 0, keysX: 0, keysZ: 0,
      jumpBuf: 0, spinBuf: 0, jumpHeld: false, spinHeld: false,
      keys: new Set(),
    };
    this.player = this.makePlayerState();
    this.elapsed = 0;
    this.time = 0;
    this.hazards = [];
    this.flames = [];
    this.rockTimer = 2.2;
    this.finishTimer = 0;
    this.finishPending = false;
    this.shake = 0;
    this.quality = 'auto';
    this.rng = Math.random;
    this.lastFrame = performance.now();
    this.levelId = 1;
    this.attrSpinPhase = 0;
    this.coop = null;
    this.remoteModel = null;
    this.remoteShadow = null;
    this.remoteState = null;
    this.remotePlayer = null;
    this.netSendAccum = 0;
    this.netBossAccum = 0;
    this.applyingRemote = false;
    this._bindKeys();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.loop = this.loop.bind(this);
  }

  makePlayerState() {
    return {
      x: 0, y: 0.02, z: 3, vx: 0, vy: 0, vz: 0,
      grounded: true, ground: null, yaw: 0, targetYaw: 0,
      spinActive: false, spinTime: 0, spinCooldown: 0, spinId: 0,
      invuln: 0, coyote: 0, anim: 0, dead: false, deadTimer: 0,
      masks: 0, lives: 4, fruit: 0, nextLifeAt: 100, cratesBroken: 0, deaths: 0,
      respawn: { x: 0, y: 0.02, z: 3 },
      jumpHeldPrev: false, airborne: false,
    };
  }

  makeAkuAku() {
    const g = new THREE.Group();
    const wood = this.charArt.mat(0xc98a3c);
    const darkWood = this.charArt.mat(0x6b3a16);
    const green = this.charArt.mat(0x4fae4a);
    const red = this.charArt.mat(0xd84a32);
    const yellow = this.charArt.mat(0xffe37a);
    const black = this.charArt.mat(0x1c120c);
    const white = this.charArt.mat(0xfff4d6);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), wood);
    face.scale.set(0.9, 1.15, 0.4);
    face.position.z = 0.05;
    g.add(face);
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.54, 10, 8), darkWood);
    rim.scale.set(0.94, 1.19, 0.3);
    rim.position.z = -0.06;
    g.add(rim);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.22, 0.16), green);
    brow.position.set(0, 0.34, 0.28);
    g.add(brow);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), yellow);
      eye.position.set(sx * 0.23, 0.12, 0.3);
      g.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), black);
      pupil.position.set(sx * 0.23, 0.1, 0.42);
      g.add(pupil);
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.62, 5), sx < 0 ? green : red);
      feather.position.set(sx * 0.34, 0.72, -0.05);
      feather.rotation.z = -sx * 0.55;
      g.add(feather);
    }
    const featherMid = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 5), yellow);
    featherMid.position.set(0, 0.8, -0.1);
    g.add(featherMid);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), darkWood);
    nose.position.set(0, -0.04, 0.36);
    g.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.17, 0.12), black);
    mouth.position.set(0, -0.38, 0.28);
    g.add(mouth);
    for (let i = 0; i < 4; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.08), white);
      tooth.position.set(-0.17 + i * 0.113, -0.36, 0.35);
      g.add(tooth);
    }
    g.scale.setScalar(0.72);
    return g;
  }

  // ── Input ──
  _bindKeys() {
    const movement = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyE', 'KeyK', 'ShiftLeft', 'ShiftRight']);
    window.addEventListener('keydown', (e) => {
      if (!movement.has(e.code)) return;
      if (this.state === 'playing') e.preventDefault();
      if (e.repeat) return;
      this.input.keys.add(e.code);
      if (e.code === 'Space') { this.pressJump(); }
      if (e.code === 'KeyE' || e.code === 'KeyK' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') { this.pressSpin(); }
      this.updateKeyboardAxes();
    });
    window.addEventListener('keyup', (e) => {
      if (!movement.has(e.code)) return;
      this.input.keys.delete(e.code);
      if (e.code === 'Space') this.input.jumpHeld = false;
      this.updateKeyboardAxes();
    });
    window.addEventListener('blur', () => {
      this.input.keys.clear();
      this.input.touchX = this.input.touchZ = 0;
      this.input.keysX = this.input.keysZ = 0;
      this.input.jumpHeld = false;
      this.input.spinHeld = false;
    });
  }
  updateKeyboardAxes() {
    const k = this.input.keys;
    const right = k.has('ArrowRight') || k.has('KeyD') ? 1 : 0;
    const left = k.has('ArrowLeft') || k.has('KeyA') ? 1 : 0;
    const up = k.has('ArrowUp') || k.has('KeyW') ? 1 : 0;
    const down = k.has('ArrowDown') || k.has('KeyS') ? 1 : 0;
    this.input.keysX = right - left;
    this.input.keysZ = up - down;
  }
  setStick(x, z) {
    this.input.touchX = x;
    this.input.touchZ = z;
  }
  pressJump() {
    if (this.state !== 'playing') return;
    this.input.jumpBuf = 0.14;
    this.input.jumpHeld = true;
  }
  releaseJump() { this.input.jumpHeld = false; }
  pressSpin() {
    if (this.state !== 'playing') return;
    this.input.spinBuf = 0.14;
    this.input.spinHeld = true;
  }
  releaseSpin() { this.input.spinHeld = false; }

  clearInput() {
    this.input.touchX = this.input.touchZ = 0;
    this.input.keysX = this.input.keysZ = 0;
    this.input.keys.clear();
    this.input.jumpBuf = this.input.spinBuf = 0;
    this.input.jumpHeld = this.input.spinHeld = false;
  }

  // ── Quality / size ──
  setQuality(q) {
    this.quality = q;
    this.resize();
  }
  resize() {
    const parent = this.canvas.parentElement || document.body;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    const dpr = window.devicePixelRatio || 1;
    let ratio = 1;
    if (this.quality === 'low') ratio = 0.62;
    else if (this.quality === 'high') ratio = Math.min(dpr, 2);
    else if (this.quality === 'medium') ratio = Math.min(dpr, 1.25);
    else ratio = Math.min(dpr, 1.5);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.9 ? 74 : w / h < 1.25 ? 68 : 62;
    this.camera.updateProjectionMatrix();
  }

  // ── Cleanup ──
  cleanupLevel() {
    this.clearHazards();
    this.worldRoot.clear();
    if (this.remoteModel) {
      this.scene.remove(this.remoteModel);
      if (this.remoteModel.userData.label) {
        this.remoteModel.userData.label.material?.map?.dispose?.();
        this.remoteModel.userData.label.material?.dispose?.();
      }
      this.remoteModel = null;
    }
    if (this.remoteShadow) { this.scene.remove(this.remoteShadow); this.remoteShadow = null; }
    this.remoteState = null;
    this.remotePlayer = null;
    if (this.levelArt) { this.levelArt.dispose(); this.levelArt = null; }
    if (this.d && this.d.waterTex) this.d.waterTex.dispose?.();
    this.d = null;
    this.levelArt = null;
    this.hazards = [];
    this.flames = [];
    this.particles.forEach((p) => { p.active = false; p.mesh.visible = false; });
    this.d?.fruitMeshes; // noop
    this.fruitBodyMesh = null;
    this.fruitLeafMesh = null;
    this.playerModel.visible = false;
    this.playerShadow.visible = false;
    if (this.akuModel) this.akuModel.visible = false;
    if (this.spinRing) this.spinRing.visible = false;
    this.playerLight.intensity = 0;
  }

  // ── Attract / title diorama ──
  showAttract() {
    this.coop = null;
    this.cleanupLevel();
    this.state = 'title';
    this.clearInput();
    const art = new Art('beach');
    this.levelArt = art;
    const g = new THREE.Group();
    this.worldRoot.add(g);
    const T = art.theme;
    this.scene.background = new THREE.Color(T.sky);
    this.scene.fog = new THREE.Fog(T.fog, 14, 46);
    this.hemi.color.set(0xd8f6ff); this.hemi.groundColor.set(0xb09060); this.hemi.intensity = 1.35;
    this.sun.color.set(0xfff2d0); this.sun.intensity = 2.5; this.sun.position.set(8, 16, 12);
    this.playerLight.intensity = 0;

    const water = art.makeWaterPlane(26, 80);
    water.mesh.position.z = 4;
    g.add(water.mesh);
    this.attrWaterTex = water.texture;

    // main island platform
    const ground = art.makePlatform(0, 0, 9.2, 10.5, 5.2, 'sand');
    g.add(ground);
    const grassTop = art.makePlatform(0.8, 0.02, 4.2, 3.2, 6.4, 'grass', { trim: false, thick: 0.5 });
    g.add(grassTop);
    // crates
    const c1 = art.makeCrate('basic'); c1.position.set(1.9, 0.45, 7.2); c1.rotation.y = -0.25; g.add(c1);
    const c2 = art.makeCrate('fruit'); c2.position.set(1.9, 1.33, 7.2); c2.rotation.y = 0.15; g.add(c2);
    const c3 = art.makeCrate('aku'); c3.position.set(2.9, 0.45, 7.8); c3.rotation.y = -0.35; g.add(c3);
    const c4 = art.makeCrate('tnt'); c4.position.set(1.0, 0.45, 8.0); c4.rotation.y = 0.2; g.add(c4);
    // palm + tiki
    const palm = art.makeDecor('palm');
    palm.position.set(-3.5, 0, 6.2); palm.rotation.y = 0.8; palm.scale.setScalar(1.15); g.add(palm);
    const palm2 = art.makeDecor('palm');
    palm2.position.set(-4.6, 0, 2.0); palm2.rotation.y = 2.1; palm2.scale.setScalar(0.9); g.add(palm2);
    const tiki = art.makeDecor('tiki');
    tiki.position.set(3.75, 0, 3.4); tiki.rotation.y = -0.5; tiki.scale.setScalar(1.1); g.add(tiki);
    const bush = art.makeDecor('bush'); bush.position.set(-2.2, 0, 8.6); g.add(bush);
    const rock = art.makeDecor('rock'); rock.position.set(-4.0, 0, 8.2); rock.scale.setScalar(0.8); g.add(rock);

    // Crash (attract copy)
    const crash = art.makeCrash();
    crash.position.set(-1.55, 0.02, 5.5);
    crash.rotation.y = 0.38;
    g.add(crash);
    this.attractCrash = crash;
    // floating wumpa fruits
    this.attractFruits = [];
    const { body } = art.makeFruitGeometries();
    const fruitMat = new THREE.MeshLambertMaterial({ color: 0xff9a2e, emissive: 0x4a2200 });
    art.mats.push(fruitMat);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.Mesh(body, fruitMat);
      f.position.set(-3.3 + i * 0.5, 1.9 + Math.sin(i * 0.9) * 0.35, 4.2 + i * 0.2);
      f.scale.setScalar(0.95);
      g.add(f);
      this.attractFruits.push(f);
    }
    // clouds
    this.attractClouds = [];
    for (let i = 0; i < 5; i++) {
      const c = art.makeCloud();
      c.position.set(-22 + i * 11, 10 + (i % 3) * 3.5, -28 + i * 4);
      c.scale.setScalar(1.4 + (i % 2) * 0.7);
      g.add(c);
      this.attractClouds.push({ mesh: c, x: c.position.x, speed: 0.25 + i * 0.07 });
    }
    // small side islands
    for (const [x, z, kind, sc] of [[-7.5, 8, 'rock', 1.4], [7.8, 9, 'palm', 0.9], [6.8, 4, 'tiki', 0.8], [-8.5, 1.5, 'pillar', 1.1]]) {
      const base = art.makePlatform(x, -0.25, 2.4, 2.6, z, 'rock', { trim: false });
      g.add(base);
      const dec = art.makeDecor(kind); dec.position.set(x, -0.25, z); dec.scale.setScalar(sc); g.add(dec);
    }
    this.camera.fov = 46;
    this.camera.updateProjectionMatrix();
    this.camPos.set(3.0, 2.6, 12.8);
    this.camLook.set(-0.4, 1.35, 4.8);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.audio.setTheme('beach');
  }

  // ── Level loading ──
  loadLevel(levelId, opts = {}) {
    this.cleanupLevel();
    const def = getLevel(levelId);
    if (!def) return;
    this.levelId = def.id;
    this.def = def;
    this.coop = opts.coop || null;
    this.applyingRemote = false;
    const art = new Art(def.theme);
    this.levelArt = art;
    const d = buildLevel(def, art);
    this.d = d;
    this.worldRoot.add(d.group);
    const T = art.theme;
    this.scene.background = new THREE.Color(T.sky);
    this.scene.fog = new THREE.Fog(T.fog, T.fogNear, T.fogFar);
    this.hemi.color.set(T.hemiSky); this.hemi.groundColor.set(T.hemiGround); this.hemi.intensity = T.hemiInt;
    this.sun.color.set(T.sunColor); this.sun.intensity = T.sun;
    this.sun.position.set(10, 22, 8);
    this.playerLight.color.set(0xffe0a8);
    this.playerLight.intensity = d.dark ? 26 : 0;
    this.playerLight.distance = 15;

    // fruit instancing
    const count = d.fruits.length;
    const geos = art.makeFruitGeometries();
    const fruitMat = new THREE.MeshLambertMaterial({ color: 0xff9a2e, emissive: 0x552600 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x3fbf4a, emissive: 0x0d3810 });
    art.mats.push(fruitMat, leafMat);
    this.fruitBodyMesh = new THREE.InstancedMesh(geos.body, fruitMat, Math.max(1, count));
    this.fruitLeafMesh = new THREE.InstancedMesh(geos.leaf, leafMat, Math.max(1, count));
    this.fruitBodyMesh.frustumCulled = false;
    this.fruitLeafMesh.frustumCulled = false;
    d.group.add(this.fruitBodyMesh, this.fruitLeafMesh);
    this.fruitDummy = new THREE.Object3D();
    if (count === 0) {
      this.fruitBodyMesh.count = 0; this.fruitLeafMesh.count = 0;
    }

    // flames
    d.group.traverse((o) => {
      if (o.name === 'flame' || o.name === 'flameCore') {
        this.flames.push({ mesh: o, baseScale: o.scale.clone(), phase: Math.random() * 6.28 });
      }
    });

    // player
    const p = this.makePlayerState();
    p.lives = opts.lives ?? 4;
    p.masks = opts.masks ?? 0;
    p.fruit = opts.fruit ?? 0;
    p.nextLifeAt = Math.floor(p.fruit / 100 + 1) * 100;
    let spawnX = d.spawn.x;
    if (this.coop) spawnX += this.coop.role === 'host' ? -0.8 : 0.8;
    p.x = spawnX; p.y = d.spawn.y; p.z = d.spawn.z;
    p.respawn = { x: spawnX, y: d.spawn.y, z: d.spawn.z };
    this.player = p;
    this.playerModel.visible = true;
    this.playerModel.position.set(p.x, p.y, p.z);
    this.playerModel.rotation.set(0, 0, 0);
    this.playerModel.scale.setScalar(1);
    this.playerShadow.visible = true;
    this.elapsed = 0;
    this.finishPending = false;
    this.finishTimer = 0;
    this.finishBaseY = 0;
    this.shake = 0;
    this.clearHazards();
    this.rockTimer = 1.8 + Math.random();
    this.spawnAccum = 0;
    this.state = 'playing';
    this.clearInput();
    this.input.jumpHeld = false;
    this.netSendAccum = 0;
    this.netBossAccum = 0;
    if (this.coop) this.setupRemoteAvatar();

    // camera snap
    const boss = d.boss;
    this.camPos.set(p.x * 0.5, 5.2 + p.y * 0.5, p.z - 8.8);
    this.camLook.set(p.x * 0.35, p.y + 1.25, p.z + 3.6);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.fov = this.camera.aspect < 0.9 ? 74 : this.camera.aspect < 1.25 ? 68 : 62;
    this.camera.updateProjectionMatrix();

    this.audio.setTheme(def.theme);
    this.cb.onLevelStart?.(def, d);
    this.cb.onBoss?.(boss ? { name: boss.def.name, title: boss.def.title, hp: boss.hp, maxHp: boss.maxHp } : null);
    this.cb.onHud?.(this.hudState());
  }

  hudState() {
    const p = this.player;
    const d = this.d;
    if (!p || !d) return null;
    return {
      fruit: p.fruit, lives: p.lives, masks: p.masks,
      crates: p.cratesBroken, totalCrates: d.totalCrates,
      time: this.elapsed, progress: clamp(p.z / d.length, 0, 1),
    };
  }

  // ── Co-op / networking ──
  sendNet(msg) {
    if (this.coop && this.coop.net && this.coop.net.isConnected) return this.coop.net.send(msg);
    return false;
  }

  setupRemoteAvatar() {
    const model = this.charArt.makeCrash();
    model.visible = false;
    // floating P1 / P2 tag
    const tagCanvas = document.createElement('canvas');
    tagCanvas.width = 128; tagCanvas.height = 56;
    const ctx = tagCanvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 56);
    ctx.fillStyle = 'rgba(10,14,24,0.72)';
    ctx.beginPath();
    ctx.roundRect(24, 10, 80, 36, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd24a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.coop.role === 'host' ? 'P2' : 'P1', 64, 30);
    const tagTex = new THREE.CanvasTexture(tagCanvas);
    tagTex.colorSpace = THREE.SRGBColorSpace;
    const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false, depthWrite: false });
    const label = new THREE.Sprite(tagMat);
    label.scale.set(1.15, 0.5, 1);
    label.position.set(0, 2.1, 0);
    label.renderOrder = 5;
    model.add(label);
    model.userData.label = label;
    this.remoteModel = model;
    this.scene.add(model);
    const shadow = this.charArt.makeShadow(0.55);
    shadow.visible = false;
    this.remoteShadow = shadow;
    this.scene.add(shadow);
    this.remoteState = {
      x: 0, y: 0, z: 0, yaw: 0, spin: 0, dead: 0,
      target: { x: 0, y: 0, z: 0, yaw: 0, spin: 0, dead: 0 },
      has: false, anim: 0, speed: 0, spinAmt: 0,
    };
  }

  updateRemote(dt) {
    const r = this.remoteState;
    const model = this.remoteModel;
    if (!r || !model) return;
    const t = r.target;
    if (!r.has) {
      if (t.ready) {
        r.has = true;
        r.x = t.x; r.y = t.y; r.z = t.z; r.yaw = t.yaw;
        r.spin = t.spin; r.dead = t.dead;
        model.visible = true;
        this.remoteShadow.visible = true;
      } else {
        model.visible = false;
        this.remoteShadow.visible = false;
        return;
      }
    }
    const ox = r.x, oz = r.z;
    r.x = expLerp(r.x, t.x, 14, dt);
    r.y = expLerp(r.y, t.y, 14, dt);
    r.z = expLerp(r.z, t.z, 14, dt);
    let dYaw = t.yaw - r.yaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    r.yaw += dYaw * Math.min(1, 14 * dt);
    r.spin = t.spin; r.dead = t.dead;
    const moved = Math.hypot(r.x - ox, r.z - oz) / Math.max(dt, 0.001);
    r.speed = expLerp(r.speed, moved, 10, dt);
    r.anim += dt * (r.dead ? 3 : 0.7 + Math.min(1.7, r.speed * 0.17));
    r.spinAmt = expLerp(r.spinAmt, t.spin ? 1 : 0, 20, dt);

    const parts = model.userData.parts;
    model.visible = true;
    model.position.set(r.x, r.y, r.z);
    model.rotation.x = 0;
    model.rotation.z = 0;
    const airborne = Math.abs(t.y - r.y) > 0.18 && !t.dead;
    const running = !t.dead && !airborne && r.speed > 0.9;
    if (t.dead) {
      model.rotation.y = r.yaw;
      model.rotation.x = Math.PI * 0.35;
      parts.armL.rotation.z = -1.8; parts.armR.rotation.z = 1.8;
      parts.legL.rotation.x = 0.3; parts.legR.rotation.x = -0.3;
      parts.body.position.y = 0;
    } else if (r.spinAmt > 0.15) {
      model.rotation.y = r.yaw + r.anim * 28;
      parts.armL.rotation.z = -1.25; parts.armR.rotation.z = 1.25;
      parts.armL.rotation.x = 0.2; parts.armR.rotation.x = 0.2;
      parts.legL.rotation.x = 0; parts.legR.rotation.x = 0;
      parts.body.position.y = 0;
    } else if (airborne) {
      model.rotation.y = r.yaw;
      parts.armL.rotation.z = -0.5; parts.armR.rotation.z = 0.5;
      parts.armL.rotation.x = -1.2; parts.armR.rotation.x = -1.2;
      parts.legL.rotation.x = -0.7; parts.legR.rotation.x = 0.45;
      parts.body.position.y = 0;
    } else if (running) {
      model.rotation.y = r.yaw;
      const sn = Math.sin(r.anim * 9), cs = Math.cos(r.anim * 9);
      parts.legL.rotation.x = sn * 0.95; parts.legR.rotation.x = -sn * 0.95;
      parts.armL.rotation.x = -sn * 0.85; parts.armR.rotation.x = sn * 0.85;
      parts.armL.rotation.z = -0.25; parts.armR.rotation.z = 0.25;
      parts.body.position.y = Math.abs(cs) * 0.07;
    } else {
      model.rotation.y = r.yaw;
      const b = Math.sin(r.anim * 2);
      parts.legL.rotation.x = 0; parts.legR.rotation.x = 0;
      parts.armL.rotation.x = b * 0.08; parts.armR.rotation.x = -b * 0.08;
      parts.armL.rotation.z = -0.22; parts.armR.rotation.z = 0.22;
      parts.body.position.y = b * 0.025;
    }
    // shadow
    if (this.d) {
      const support = findSupport(this.d, r.x, r.z, r.y + 0.15, 0.1);
      if (support && !t.dead) {
        this.remoteShadow.visible = true;
        this.remoteShadow.position.set(r.x, support.top + 0.035, r.z);
        const h = Math.max(0, r.y - support.top);
        this.remoteShadow.scale.setScalar(clamp(1 - h * 0.12, 0.35, 1));
        this.remoteShadow.material.opacity = clamp(0.3 - h * 0.025, 0.08, 0.3);
      } else {
        this.remoteShadow.visible = false;
      }
    }
  }

  handleDisconnect() {
    if (!this.coop) return;
    const role = this.coop.role;
    this.coop = null;
    if (this.remoteModel) this.remoteModel.visible = false;
    if (this.remoteShadow) this.remoteShadow.visible = false;
    this.toast('FRIEND DISCONNECTED');
    // If the host vanishes during a boss fight, let the guest finish the fight locally.
    if (role === 'guest' && this.d && this.d.boss && this.d.boss.alive && !this.finishPending) {
      const b = this.d.boss;
      b.alive = false;
      b.state = 'dead';
      b.deadTimer = 1.35;
      b.hp = 0;
      this.cb.onBoss?.(null);
      this.clearHazards();
      this.finishPending = true;
      this.finishTimer = 1.2;
    }
  }

  handleNetMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    const d = this.d;
    if (!d) return;
    switch (msg.t) {
      case 'p': {
        if (!this.remoteState) break;
        const t = this.remoteState.target;
        t.x = +msg.x || 0; t.y = +msg.y || 0; t.z = +msg.z || 0;
        t.yaw = +msg.yaw || 0; t.spin = msg.spin ? 1 : 0; t.dead = msg.dead ? 1 : 0;
        t.ready = true;
        if (this.coop && this.coop.role === 'host') this.remotePlayer = msg;
        break;
      }
      case 'crate': {
        const c = d.crates[msg.id];
        if (c && c.alive && c.type !== 'tnt') {
          this.applyingRemote = true;
          this.breakCrate(c, 'remote');
          this.applyingRemote = false;
        }
        break;
      }
      case 'tnt': {
        const c = d.crates[msg.id];
        if (c && c.alive && c.type === 'tnt') {
          this.applyingRemote = true;
          this.triggerTnt(c);
          this.applyingRemote = false;
        }
        break;
      }
      case 'tntboom': {
        const c = d.crates[msg.id];
        if (c && c.alive && c.type === 'tnt') {
          this.applyingRemote = true;
          c.alive = false;
          c.mesh.visible = false;
          const p = this.player;
          p.cratesBroken++;
          this.sfx('tnt');
          this.shake = Math.max(this.shake, 0.45);
          this.spawnParticles(c.x, c.y, c.z, 0xffb13b, 16, 8, 1.4, 10);
          this.spawnParticles(c.x, c.y, c.z, 0x333333, 8, 6, 1.1, 8);
          this.spawnParticles(c.x, c.y, c.z, 0xfff2a8, 8, 9, 1.0, 6);
          if (!p.dead && Math.hypot(p.x - c.x, p.z - c.z) < 3.2 && Math.abs(p.y - c.bottom) < 2.5) {
            p.vy = Math.max(p.vy, 7.4);
            p.grounded = false;
          }
          this.applyingRemote = false;
          this.cb.onHud?.(this.hudState());
        }
        break;
      }
      case 'enemy': {
        const e = d.enemies[msg.id];
        if (e && e.alive) {
          const colors = { crab: 0xe0452a, lizard: 0x4abf46, plant: 0xe0422a, snake: 0x7ac943, hog: 0x9c5b33, drone: 0x8a97a8 };
          e.alive = false;
          e.mesh.visible = false;
          this.spawnParticles(e.x, e.y + 0.5, e.z, colors[e.type] || 0xffffff, 9, 5, 0.95, 14);
          this.sfx('stomp');
          this.addFruit(1);
          this.cb.onHud?.(this.hudState());
        }
        break;
      }
      case 'fruit': {
        const f = d.fruits[msg.id];
        if (f && !f.taken) {
          f.taken = true;
          this.addFruit(1);
          this.spawnParticles(f.x, f.y, f.z, 0xff9a2e, 5, 2.5, 0.7, 8);
          this.sfx('fruit');
          this.cb.onHud?.(this.hudState());
        }
        break;
      }
      case 'finish': {
        if (!this.finishPending) {
          this.finishLevel(true);
          if (this.def && this.def.isBoss && this.d.boss) {
            this.finishTimer = msg.boss ? 1.55 : this.finishTimer;
          }
        }
        break;
      }
      case 'bossState': {
        const b = d.boss;
        if (!b) break;
        const prevHp = b.hp;
        const wasAlive = b.alive;
        b.hp = msg.hp;
        b.state = msg.state;
        b.x = msg.x;
        b.alive = msg.alive;
        if (typeof msg.timer === 'number') b.timer = msg.timer;
        if (b.hp < prevHp) {
          b.hitFlash = 0.35;
          this.sfx('bossHit');
          this.shake = Math.max(this.shake, 0.35);
          this.spawnParticles(b.x, b.y + 1.8, b.z, 0xffd24a, 12, 6, 1.1, 10);
        }
        if (wasAlive && !b.alive) {
          b.deadTimer = 0;
          this.sfx('bossDown');
          this.toast(`${b.def.name.toUpperCase()} DEFEATED!`);
        }
        this.cb.onBoss?.({ name: b.def.name, title: b.def.title, hp: Math.max(0, b.hp), maxHp: b.maxHp });
        break;
      }
      case 'bossAttack': {
        if (Array.isArray(msg.spawns)) this.executeSpawns(msg.spawns);
        break;
      }
      case 'bossSpin': {
        const b = d.boss;
        const rp = this.remotePlayer;
        if (!b || !b.alive || !rp || b.state !== 'stunned') break;
        const dist = Math.hypot(rp.x - b.x, rp.z - b.z);
        if (dist < 3.15 && !rp.dead && this.time - (b.lastGuestHit || 0) > 0.55) {
          b.lastGuestHit = this.time;
          this.bossHit(b, true);
        }
        break;
      }
    }
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.clearInput();
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastFrame = performance.now();
  }
  restart() {
    if (!this.def) return;
    this.loadLevel(this.levelId);
  }

  // ── Particles ──
  spawnParticles(x, y, z, color, count = 8, speed = 4, size = 1, gravity = 14) {
    for (let i = 0; i < count; i++) {
      let p = this.particles.find((q) => !q.active);
      if (!p) {
        if (this.particles.length >= 90) return;
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.particleMats.set(color, mat);
        const mesh = new THREE.Mesh(this.particleGeo, mat);
        this.particleRoot.add(mesh);
        p = { mesh, active: false, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, grav: gravity, spin: 0, baseScale: 1 };
        this.particles.push(p);
      }
      if (!this.particleMats.has(color)) {
        const mat = new THREE.MeshBasicMaterial({ color });
        this.particleMats.set(color, mat);
      }
      p.mesh.material = this.particleMats.get(color);
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y + (Math.random() - 0.5) * 0.4, z + (Math.random() - 0.5) * 0.4);
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * sp;
      p.vz = Math.sin(a) * sp;
      p.vy = 1.5 + Math.random() * speed * 0.9;
      p.life = 0.45 + Math.random() * 0.35;
      p.maxLife = p.life;
      p.grav = gravity;
      p.spin = (Math.random() - 0.5) * 12;
      p.baseScale = size * (0.6 + Math.random() * 0.8);
      p.mesh.scale.setScalar(p.baseScale);
      p.active = true;
    }
  }
  updateParticles(dt) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.mesh.visible = false; continue; }
      p.vy -= p.grav * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      const s = p.baseScale * Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }

  // ── Audio shortcuts ──
  sfx(name) { this.audio.sfx(name); }
  toast(text) { this.cb.onToast?.(text); }

  // ── Player actions ──
  addFruit(n) {
    const p = this.player;
    p.fruit += n;
    if (p.fruit >= p.nextLifeAt) {
      p.nextLifeAt += 100;
      p.lives++;
      this.sfx('life');
      this.toast('EXTRA LIFE!');
    }
  }

  giveMask() {
    const p = this.player;
    if (p.masks < 3) p.masks++;
    this.sfx('mask');
  }

  damagePlayer(srcX, srcZ) {
    const p = this.player;
    if (p.dead || p.invuln > 0 || this.state !== 'playing' || this.finishPending) return;
    if (p.masks > 0) {
      p.masks--;
      p.invuln = 1.8;
      this.sfx('hit');
      this.shake = Math.max(this.shake, 0.25);
      this.spawnParticles(p.x, p.y + 1.0, p.z, 0x7bd14a, 10, 4);
      const dx = p.x - srcX, dz = p.z - srcZ;
      const len = Math.hypot(dx, dz) || 1;
      p.vx = (dx / len) * 5.5;
      p.vz = (dz / len) * 5.5 + 1.5;
      p.vy = 4.5;
      p.grounded = false;
      this.cb.onHud?.(this.hudState());
    } else {
      this.sfx('hurt');
      this.loseLife();
    }
  }

  loseLife() {
    const p = this.player;
    if (p.dead) return;
    p.lives = Math.max(0, p.lives - 1);
    p.deaths++;
    p.masks = 0;
    p.dead = true;
    p.deadTimer = 0;
    p.spinActive = false;
    p.vx = 0; p.vy = 7.2; p.vz = -2.0;
    p.grounded = false;
    this.sfx('death');
    this.cb.onHud?.(this.hudState());
  }

  respawn() {
    const p = this.player;
    const r = p.respawn;
    p.dead = false; p.deadTimer = 0;
    p.x = r.x; p.y = r.y + 0.05; p.z = r.z;
    p.vx = p.vy = p.vz = 0;
    p.grounded = true; p.ground = null;
    p.invuln = 1.8; p.spinActive = false; p.spinCooldown = 0; p.coyote = 0;
    p.anim = 0; p.airborne = false;
    this.input.jumpBuf = 0;
    this.input.spinBuf = 0;
    this.clearHazards();
    if (this.d && this.d.boss && this.d.boss.alive) {
      const b = this.d.boss;
      b.state = 'idle'; b.timer = 1.5; b.lastHitSpinId = p.spinId;
    }
    this.camPos.set(p.x * 0.5, 5.2 + p.y * 0.5, p.z - 8.8);
    this.camLook.set(p.x * 0.35, p.y + 1.25, p.z + 3.6);
    this.playerModel.rotation.set(0, 0, 0);
    this.cb.onBoss?.(this.d && this.d.boss && this.d.boss.alive ? { name: this.d.boss.def.name, title: this.d.boss.def.title, hp: this.d.boss.hp, maxHp: this.d.boss.maxHp } : null);
    this.cb.onHud?.(this.hudState());
  }

  // ── Crates ──
  breakCrate(c, cause = 'spin') {
    if (!c.alive || c.type === 'tnt') return;
    const p = this.player;
    const idx = this.d.crates.indexOf(c);
    c.alive = false;
    c.mesh.visible = false;
    p.cratesBroken++;
    if (this.coop && !this.applyingRemote) this.sendNet({ t: 'crate', id: idx });
    this.sfx('crate');
    this.spawnParticles(c.x, c.y, c.z, 0xc98a4a, 8, 4.5, 1.0, 16);
    this.spawnParticles(c.x, c.y, c.z, 0x7a4a22, 4, 3.5, 0.8, 16);
    if (c.type === 'fruit') {
      this.addFruit(3); this.sfx('fruit');
      this.spawnParticles(c.x, c.y + 0.4, c.z, 0xff9a2e, 5, 3, 0.7, 8);
    } else if (c.type === 'basic') {
      this.addFruit(1); this.sfx('fruit');
    } else if (c.type === 'mystery') {
      // deterministic per crate so both co-op phones get the same prize
      const idx = this.d.crates.indexOf(c);
      const r = (((idx + 1) * 2654435761 + (this.def ? this.def.seed : 1) * 40503) >>> 0) / 4294967296;
      if (r < 0.45) { this.addFruit(4); this.sfx('fruit'); }
      else if (r < 0.7) { this.giveMask(); this.toast('AKU AKU!'); }
      else if (r < 0.92) { this.addFruit(8); this.sfx('fruit'); this.toast('WUMPA JACKPOT!'); }
      else { p.lives++; this.sfx('life'); this.toast('EXTRA LIFE!'); }
    } else if (c.type === 'aku') {
      this.giveMask(); this.toast('AKU AKU!');
      this.spawnParticles(c.x, c.y, c.z, 0x7bd14a, 10, 4);
    } else if (c.type === 'checkpoint') {
      p.respawn = { x: c.x, y: c.bottom, z: c.z };
      this.sfx('checkpoint'); this.toast('CHECKPOINT!');
    } else if (c.type === 'bounce') {
      this.sfx('bounce');
    }
    this.cb.onHud?.(this.hudState());
  }

  triggerTnt(c) {
    if (!c.alive || c.triggered) return;
    c.triggered = true;
    c.timer = 3.0;
    this.sfx('crate');
    if (this.coop && !this.applyingRemote) this.sendNet({ t: 'tnt', id: this.d.crates.indexOf(c) });
  }

  explodeTnt(c) {
    if (!c.alive) return;
    const idx = this.d.crates.indexOf(c);
    c.alive = false;
    c.mesh.visible = false;
    const p = this.player;
    p.cratesBroken++;
    if (this.coop && !this.applyingRemote) this.sendNet({ t: 'tntboom', id: idx });
    this.sfx('tnt');
    this.shake = Math.max(this.shake, 0.55);
    this.spawnParticles(c.x, c.y, c.z, 0xffb13b, 18, 8, 1.5, 10);
    this.spawnParticles(c.x, c.y, c.z, 0x333333, 10, 6, 1.2, 8);
    this.spawnParticles(c.x, c.y, c.z, 0xfff2a8, 10, 9, 1.0, 6);
    // chain reaction
    for (const o of this.d.crates) {
      if (!o.alive || o === c) continue;
      const dist = Math.hypot(o.x - c.x, o.z - c.z);
      if (dist < 3.1) {
        if (o.type === 'tnt') this.triggerTnt(o);
        else this.breakCrate(o, 'tnt');
      }
    }
    for (const e of this.d.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - c.x, e.z - c.z) < 3.3) this.killEnemy(e, 'tnt');
    }
    // launch player upward if close, harmless otherwise
    if (!p.dead && Math.hypot(p.x - c.x, p.z - c.z) < 3.2 && Math.abs(p.y - c.bottom) < 2.5) {
      p.vy = Math.max(p.vy, 7.4);
      p.grounded = false;
      p.y = Math.max(p.y, c.bottom + 0.2);
    }
    this.cb.onHud?.(this.hudState());
  }

  handleCrateLanding(c) {
    const p = this.player;
    if (c.type === 'tnt') {
      this.triggerTnt(c);
      p.vy = 4.9;
      this.sfx('stomp');
      return;
    }
    if (c.type === 'bounce') {
      p.vy = BOUNCE_SPEED;
      this.sfx('bounce');
      this.spawnParticles(c.x, c.top, c.z, 0xffe37a, 5, 3, 0.8, 10);
      this.shake = Math.max(this.shake, 0.12);
      return;
    }
    this.breakCrate(c, 'stomp');
    p.vy = 4.8;
  }

  // ── Enemies ──
  killEnemy(e, cause = 'spin') {
    if (!e.alive) return;
    const eIdx = this.d.enemies.indexOf(e);
    e.alive = false;
    e.mesh.visible = false;
    if (this.coop && !this.applyingRemote) this.sendNet({ t: 'enemy', id: eIdx });
    const p = this.player;
    const colors = { crab: 0xe0452a, lizard: 0x4abf46, plant: 0xe0422a, snake: 0x7ac943, hog: 0x9c5b33, drone: 0x8a97a8 };
    this.spawnParticles(e.x, e.y + 0.5, e.z, colors[e.type] || 0xffffff, 10, 5, 1.0, 14);
    this.sfx(cause === 'stomp' ? 'stomp' : 'hit');
    this.addFruit(1);
    this.sfx('fruit');
    this.cb.onHud?.(this.hudState());
  }

  updateEnemies(dt) {
    const p = this.player;
    const d = this.d;
    if (p.dead) {
      // still animate lightly
    }
    for (const e of d.enemies) {
      if (!e.alive) continue;
      e.phase += dt * (e.type === 'crab' ? 1.7 : e.type === 'lizard' ? 1.5 : e.type === 'drone' ? 2.3 : 1.2);
      if (e.type === 'crab') {
        const amp = Math.min(1.4, e.bounds.halfW * 0.7);
        e.x = e.homeX + Math.sin(e.phase) * amp;
        e.mesh.position.set(e.x, e.floorY + Math.abs(Math.sin(e.phase * 2)) * 0.04, e.z);
        e.mesh.rotation.y = Math.cos(e.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      } else if (e.type === 'lizard') {
        const amp = Math.min(2.0, Math.max(0.3, (e.bounds.zMax - e.bounds.zMin) / 3));
        e.z = e.homeZ + Math.sin(e.phase) * amp;
        e.mesh.position.set(e.x, e.floorY, e.z);
        e.mesh.rotation.y = Math.cos(e.phase) >= 0 ? 0 : Math.PI;
        if (e.mesh.userData.head) e.mesh.userData.head.rotation.x = Math.sin(e.phase * 2) * 0.08;
      } else if (e.type === 'plant') {
        e.mesh.position.set(e.x, e.floorY, e.z);
        if (e.mesh.userData.body) e.mesh.userData.body.rotation.z = Math.sin(e.phase * 1.6) * 0.16;
        if (e.mesh.userData.body) e.mesh.userData.body.rotation.y = Math.sin(e.phase * 0.7) * 0.5;
      } else if (e.type === 'snake') {
        e.mesh.position.set(e.x, e.floorY, e.z);
        if (e.mesh.userData.body) {
          e.mesh.userData.body.rotation.z = Math.sin(e.phase * 2.2) * 0.14;
          e.mesh.userData.body.rotation.y = Math.sin(e.phase * 0.9) * 0.55;
        }
      } else if (e.type === 'hog') {
        if (!e.activated) {
          if (p.z > e.z - 0.6 && p.z < e.z + 16 && !p.dead) { e.activated = true; }
          e.mesh.position.set(e.x, e.floorY, e.z);
          e.mesh.rotation.y = 0;
        } else {
          e.z -= e.speed * dt;
          e.x = clamp(expLerp(e.x, p.x, 1.4, dt), e.bounds.cx - e.bounds.halfW, e.bounds.cx + e.bounds.halfW);
          e.mesh.position.set(e.x, e.floorY + Math.abs(Math.sin(e.phase * 5)) * 0.06, e.z);
          e.mesh.rotation.y = Math.PI;
          if (e.z < p.z - 9 || e.z < e.bounds.zMin) { e.alive = false; e.mesh.visible = false; continue; }
        }
      } else if (e.type === 'drone') {
        const amp = Math.min(2.2, e.bounds.halfW * 0.9);
        e.x = e.homeX + Math.sin(e.phase) * amp;
        e.y = e.baseY + Math.sin(e.phase * 2) * 0.16;
        e.mesh.position.set(e.x, e.y, e.z);
        e.mesh.rotation.y = Math.cos(e.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
        if (e.mesh.userData.body) e.mesh.userData.body.rotation.y += dt * 5;
      }

      if (p.dead || this.finishPending) continue;
      const dx = p.x - e.x, dz = p.z - e.z;
      const dist = Math.hypot(dx, dz);

      // spin attack
      if (p.spinActive && dist < 1.4 + e.radius && Math.abs((p.y + 0.9) - (e.y + 0.55)) < 1.9) {
        this.killEnemy(e, 'spin');
        continue;
      }
      // contact / stomp
      const enemyHeight = e.type === 'drone' ? 1.1 : 1.25;
      const vertOverlap = e.type === 'drone'
        ? Math.abs((p.y + 0.9) - (e.y + 0.4)) < 1.05
        : p.y < e.floorY + enemyHeight && p.y + 1.4 > e.floorY;
      if (dist < 0.58 + e.radius && vertOverlap) {
        if (e.type !== 'drone' && p.vy < -1.0 && p.y > e.floorY + 0.55) {
          this.killEnemy(e, 'stomp');
          p.vy = 7.8;
          p.grounded = false;
          p.y = Math.max(p.y, e.floorY + 0.3);
        } else if (e.type === 'drone' && p.vy < -1.0 && p.y > e.baseY - 0.2) {
          this.killEnemy(e, 'stomp');
          p.vy = 7.0;
          p.grounded = false;
        } else {
          this.damagePlayer(e.x, e.z);
        }
      }
    }
  }

  // ── Hazards (rolling boulders + boss attacks) ──
  clearHazards() {
    for (const h of this.hazards || []) {
      h.mesh?.parent?.remove(h.mesh);
      if (h.mark) h.mark.parent?.remove(h.mark);
      h.geo?.dispose?.();
      h.markGeo?.dispose?.();
    }
    this.hazards = [];
  }

  spawnRock(x, z, opts = {}) {
    const art = this.levelArt;
    const mesh = art.makeEnemy('boulder');
    mesh.scale.setScalar(0.82);
    const refY = this.player.y;
    const gy = groundHeightAt(this.d, x, z, refY + 2.5);
    const y = opts.y ?? (gy !== null ? gy : refY);
    mesh.position.set(x, y + 0.85, z);
    this.d.group.add(mesh);
    const h = {
      type: 'rock', mesh, x, y, z,
      vx: opts.vx ?? 0, vy: 0, vz: opts.vz ?? -(opts.speed ?? 8.2),
      radius: 0.75, life: opts.life ?? 8, spin: Math.random() * 6,
      damage: 1, fromBoss: Boolean(opts.fromBoss), timer: opts.delay ?? 0, delay: opts.delay ?? 0,
      active: (opts.delay ?? 0) <= 0,
    };
    this.hazards.push(h);
    return h;
  }

  spawnShock(x, z, opts = {}) {
    const art = this.levelArt;
    const geo = new THREE.TorusGeometry(1, 0.1, 6, 24);
    const mesh = new THREE.Mesh(geo, art.glowMat(opts.color ?? 0xffd24a));
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, 0.18, z);
    mesh.scale.setScalar(opts.startRadius ?? 0.8);
    mesh.visible = (opts.delay ?? 0) <= 0;
    this.d.group.add(mesh);
    this.hazards.push({
      type: 'shock', mesh, x, y: 0, z, radius: opts.startRadius ?? 0.8,
      speed: opts.speed ?? 7.2, maxRadius: opts.maxRadius ?? 13, timer: opts.delay ?? 0, delay: opts.delay ?? 0,
      hit: false, geo,
    });
  }

  spawnOrb(x, y, z, vx, vz, opts = {}) {
    const art = this.levelArt;
    const geo = new THREE.SphereGeometry(opts.radius ?? 0.3, 8, 6);
    const mesh = new THREE.Mesh(geo, art.glowMat(opts.color ?? 0xff5a4a));
    mesh.position.set(x, y, z);
    this.d.group.add(mesh);
    this.hazards.push({
      type: 'orb', mesh, x, y, z, vx, vz, radius: opts.radius ?? 0.3, life: opts.life ?? 4, geo,
      timer: opts.delay ?? 0, delay: opts.delay ?? 0, active: (opts.delay ?? 0) <= 0,
    });
  }

  spawnBeaker(x, z, targetX, targetZ, flight = 0.95) {
    const art = this.levelArt;
    // ground warning marker
    const markGeo = new THREE.RingGeometry(0.75, 1.25, 16);
    const mark = new THREE.Mesh(markGeo, art.glowMat(0x7dff5a, 0.7));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(targetX, 0.06, targetZ);
    this.d.group.add(mark);
    const geo = new THREE.SphereGeometry(0.32, 8, 6);
    const mesh = new THREE.Mesh(geo, art.glowMat(0x7dff5a));
    mesh.position.set(x, 2.8, z);
    this.d.group.add(mesh);
    this.hazards.push({
      type: 'beaker', mesh, mark, x, y: 2.8, z, startX: x, startZ: z,
      targetX, targetZ, flight, t: 0, geo, markGeo, radius: 1.5,
    });
  }

  updateHazards(dt) {
    const p = this.player;
    const d = this.d;
    const alive = [];

    // natural rolling boulders
    if (!d.boss && this.def.boulders && !p.dead && !this.finishPending) {
      this.rockTimer -= dt;
      if (this.rockTimer <= 0 && p.z < d.goalZ - 8) {
        this.rockTimer = 2.15 + Math.random() * 1.05;
        const spawnZ = p.z + 18 + Math.random() * 4;
        // find the path surface under the spawn point so boulders stay on the track
        let path = null;
        for (const s of d.surfaces) {
          if (s.decorIsland || Math.abs(s.cx) > 2.2) continue;
          if (spawnZ >= s.minZ - 2.5 && spawnZ <= s.maxZ + 2.5 && (!path || s.top > path.top)) path = s;
        }
        const half = path ? Math.max(0.25, path.width / 2 - 0.85) : 1.1;
        const lane = [-1.3, 0, 1.3][Math.floor(Math.random() * 3)] * (half < 1.3 ? half / 1.3 : 1);
        const x = clamp(lerp(p.x, lane, 0.6), -half, half);
        this.spawnRock(x, spawnZ, { speed: 7.2 + Math.min(1.6, this.def.id * 0.03), y: path ? path.top : undefined });
      }
    }

    for (const h of this.hazards) {
      if (h.timer > 0) {
        h.timer -= dt;
        if (h.timer <= 0) { h.active = true; if (h.mesh) h.mesh.visible = true; }
        alive.push(h);
        continue;
      }
      if (h.type === 'rock') {
        h.life -= dt;
        h.x += h.vx * dt;
        h.z += h.vz * dt;
        h.spin += dt * 5;
        const gy = groundHeightAt(d, h.x, h.z, h.y + 3.0);
        if (gy !== null) { h.y = gy; h.vy = 0; }
        else {
          h.vy = (h.vy || 0) - 22 * dt;
          h.y += h.vy * dt;
        }
        h.mesh.position.set(h.x, h.y + 0.85, h.z);
        h.mesh.rotation.x -= dt * 5;
        h.mesh.rotation.z += h.vx * dt * 0.8;
        if (!p.dead && !this.finishPending) {
          const dist = Math.hypot(p.x - h.x, p.z - h.z);
          if (dist < 0.78 + 0.28 && p.y < h.y + 1.08 && p.y + 1.3 > h.y) {
            this.damagePlayer(h.x, h.z);
          }
        }
        // remove when well behind the player / off the level / fallen into a pit
        if (h.life <= 0 || h.z < p.z - 14 || h.x < -9 || h.x > 9 || h.y < (this.levelArt?.theme.waterY ?? -2) - 2.2) {
          h.mesh.parent?.remove(h.mesh);
        } else alive.push(h);
      } else if (h.type === 'shock') {
        h.radius += h.speed * dt;
        const sc = h.radius;
        h.mesh.scale.set(sc, sc, sc);
        h.mesh.position.set(h.x, 0.18, h.z);
        h.mesh.rotation.z += dt * 1.5;
        if (!p.dead && !this.finishPending && !h.hit) {
          const dist = Math.hypot(p.x - h.x, p.z - h.z);
          if (Math.abs(dist - h.radius) < 0.6 && p.y < 0.62) {
            h.hit = true;
            this.damagePlayer(h.x, h.z);
          }
        }
        if (h.radius < h.maxRadius) alive.push(h);
        else { h.mesh.parent?.remove(h.mesh); h.geo?.dispose?.(); }
      } else if (h.type === 'orb') {
        h.life -= dt;
        h.x += h.vx * dt;
        h.z += h.vz * dt;
        h.mesh.position.set(h.x, h.y, h.z);
        h.mesh.scale.setScalar(0.85 + Math.sin(this.time * 22 + h.x) * 0.15);
        if (!p.dead && !this.finishPending) {
          const dist = Math.hypot(p.x - h.x, p.z - h.z);
          if (dist < h.radius + 0.34 && p.y < h.y - 0.08 && p.y + 1.3 > h.y - 0.35) {
            this.spawnParticles(h.x, h.y, h.z, 0xff5a4a, 6, 3, 0.8);
            h.mesh.parent?.remove(h.mesh); h.geo?.dispose?.();
            this.damagePlayer(h.x, h.z);
            h.life = 0;
          }
        }
        if (h.life > 0 && Math.abs(h.x) < 12 && h.z > -5 && h.z < 23) alive.push(h);
        else { h.mesh.parent?.remove(h.mesh); h.geo?.dispose?.(); }
      } else if (h.type === 'beaker') {
        h.t += dt / h.flight;
        const t = Math.min(1, h.t);
        h.x = lerp(h.startX, h.targetX, t);
        h.z = lerp(h.startZ, h.targetZ, t);
        h.y = lerp(2.8, 0.55, t) + Math.sin(Math.PI * t) * 3.2;
        h.mesh.position.set(h.x, h.y, h.z);
        h.mesh.rotation.x += dt * 4;
        if (h.mark) h.mark.scale.setScalar(1 + Math.sin(this.time * 14) * 0.12);
        if (t >= 1) {
          this.spawnParticles(h.targetX, 0.6, h.targetZ, 0x7dff5a, 16, 6, 1.2, 12);
          this.sfx('boom');
          if (!p.dead && !this.finishPending) {
            const dist = Math.hypot(p.x - h.targetX, p.z - h.targetZ);
            if (dist < h.radius && p.y < 1.15) this.damagePlayer(h.targetX, h.targetZ);
          }
          h.mesh.parent?.remove(h.mesh); h.geo?.dispose?.();
          if (h.mark) { h.mark.parent?.remove(h.mark); h.markGeo?.dispose?.(); }
        } else {
          alive.push(h);
        }
      } else {
        alive.push(h);
      }
    }
    this.hazards = alive;
  }

  // ── Boss logic ──
  bossHit(b, fromGuest = false) {
    const p = this.player;
    if (!b.alive) return;
    if (!fromGuest && b.lastHitSpinId === p.spinId) return;
    if (!fromGuest) b.lastHitSpinId = p.spinId;
    b.hp--;
    b.hitFlash = 0.35;
    this.sfx('bossHit');
    this.shake = Math.max(this.shake, 0.4);
    this.spawnParticles(b.x, b.y + 1.8, b.z, 0xffd24a, 14, 6, 1.2, 10);
    this.cb.onBoss?.({ name: b.def.name, title: b.def.title, hp: Math.max(0, b.hp), maxHp: b.maxHp });
    if (b.hp <= 0) {
      b.alive = false;
      b.state = 'dead';
      b.deadTimer = 0;
      p.invuln = 3;
      this.sfx('bossDown');
      this.clearHazards();
      this.finishPending = true;
      this.finishTimer = 2.0;
      this.toast(`${b.def.name.toUpperCase()} DEFEATED!`);
      if (this.coop && this.coop.role === 'host') {
        this.sendNet({ t: 'bossState', state: 'dead', hp: 0, x: b.x, alive: false, timer: 0 });
        this.sendNet({ t: 'finish', boss: true });
      }
    } else {
      b.state = 'hurt';
      b.timer = 0.85;
      if (this.coop && this.coop.role === 'host') {
        this.sendNet({ t: 'bossState', state: b.state, hp: b.hp, x: b.x, alive: true, timer: b.timer });
      }
    }
  }

  bossAttack(b) {
    const p = this.player;
    const type = b.def.type;
    const phase = b.maxHp - b.hp;
    const spawns = [];
    // In co-op, alternate attacks between the host and the guest so both players get action.
    b.attackIndex = (b.attackIndex || 0) + 1;
    const guest = (this.coop && this.coop.role === 'host' && this.remotePlayer && !this.remotePlayer.dead && this.coop.net?.isConnected)
      ? this.remotePlayer : null;
    const target = guest && b.attackIndex % 2 === 1 ? guest : p;
    if (type === 'slam') {
      this.sfx('hit');
      this.shake = Math.max(this.shake, 0.35);
      spawns.push({ fn: 'shock', args: { x: 0, z: 9.5, opts: { speed: 7.0 + phase * 0.7, maxRadius: 14, startRadius: 1.2 } } });
      if (phase >= 1) {
        spawns.push({ fn: 'shock', args: { x: 0, z: 9.5, opts: { speed: 7.0 + phase * 0.7, maxRadius: 14, startRadius: 1.2, delay: 0.38, color: 0xff9a3c } } });
      }
      this.spawnParticles(0, 0.5, 9.5, 0xd9a26b, 12, 5, 1.4, 14);
    } else if (type === 'boulder') {
      const n = 2 + (phase >= 2 ? 1 : 0);
      const dx = target.x - b.x, dz = target.z - b.z;
      const base = Math.atan2(dx, dz);
      for (let i = 0; i < n; i++) {
        const ang = base + (i - (n - 1) / 2) * 0.26;
        const speed = 6.6 + phase * 0.45;
        spawns.push({
          fn: 'rock',
          args: {
            x: b.x, z: b.z - 0.8,
            opts: { vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed, y: 0, life: 5.2, fromBoss: true, delay: i * 0.24 },
          },
        });
      }
      this.sfx('spin');
    } else if (type === 'beaker') {
      const n = 3;
      const used = [];
      for (let i = 0; i < n; i++) {
        let tx = target.x, tz = target.z;
        if (i > 0) {
          for (let tries = 0; tries < 8; tries++) {
            const ox = (Math.random() * 2 - 1) * 3.2;
            const oz = (Math.random() * 2 - 1) * 2.6;
            tx = clamp(target.x + ox, -7.5, 7.5); tz = clamp(target.z + oz, 1.5, 19);
            if (used.every(([ux, uz]) => Math.hypot(ux - tx, uz - tz) > 1.7)) break;
          }
        }
        used.push([tx, tz]);
        spawns.push({ fn: 'beaker', args: { x: b.x, z: b.z - 1, tx, tz, flight: 0.95 + i * 0.08 } });
      }
      this.sfx('spin');
    } else {
      const n = 3 + (phase >= 2 ? 1 : 0) + (phase >= 3 ? 1 : 0);
      const dx = target.x - b.x, dz = target.z - b.z;
      const base = Math.atan2(dx, dz);
      for (let i = 0; i < n; i++) {
        const ang = base + (i - (n - 1) / 2) * (0.2 + phase * 0.02);
        const speed = 6.1 + phase * 0.4;
        spawns.push({
          fn: 'orb',
          args: {
            x: b.x + Math.sin(ang) * 1.2, y: 1.25, z: b.z + Math.cos(ang) * 1.2 - 0.6,
            vx: Math.sin(ang) * speed, vz: Math.cos(ang) * speed,
            opts: { color: 0xff4a5a, radius: 0.3, delay: i * 0.09 },
          },
        });
      }
      this.sfx('spin');
    }
    this.executeSpawns(spawns);
    if (this.coop && this.coop.role === 'host' && !this.applyingRemote) this.sendNet({ t: 'bossAttack', spawns });
  }

  executeSpawns(spawns) {
    for (const sp of spawns) {
      if (!sp || !sp.fn) continue;
      const a = sp.args || {};
      if (sp.fn === 'shock') this.spawnShock(a.x, a.z, a.opts || {});
      else if (sp.fn === 'rock') this.spawnRock(a.x, a.z, a.opts || {});
      else if (sp.fn === 'beaker') this.spawnBeaker(a.x, a.z, a.tx, a.tz, a.flight || 0.95);
      else if (sp.fn === 'orb') this.spawnOrb(a.x, a.y, a.z, a.vx, a.vz, a.opts || {});
    }
  }

  updateBoss(dt) {
    const d = this.d;
    if (!d || !d.boss) return;
    const b = d.boss;
    const p = this.player;
    const mesh = b.mesh;
    const parts = mesh.userData.parts || {};
    b.phase += dt;
    b.hitFlash = Math.max(0, b.hitFlash - dt);
    const isGuestCoop = Boolean(this.coop && this.coop.role === 'guest' && this.coop.net && this.coop.net.isConnected);
    const isHostCoop = Boolean(this.coop && this.coop.role === 'host' && this.coop.net && this.coop.net.isConnected);

    if (!b.alive) {
      b.deadTimer += dt;
      mesh.rotation.y += dt * 22;
      mesh.position.y = Math.max(-0.8, -b.deadTimer * 0.35);
      mesh.position.x = b.x + Math.sin(b.deadTimer * 20) * 0.08;
      const s = Math.max(0.35, 1 - b.deadTimer * 0.25);
      mesh.scale.setScalar(s);
      return;
    }

    const hpFrac = b.hp / b.maxHp;
    const idleBase = b.def.type === 'slam' ? 1.35 : b.def.type === 'boulder' ? 1.25 : b.def.type === 'beaker' ? 1.15 : 0.95;
    let stateChanged = false;
    if (isGuestCoop) {
      // Guest only animates the host-driven boss; it never runs the state machine.
      const bobG = Math.sin(b.phase * 2.2) * 0.05;
      mesh.position.set(b.x, b.y + bobG, b.z);
      mesh.rotation.y = Math.atan2(p.x - b.x, p.z - b.z) * 0.35;
      if (b.state === 'telegraph') {
        const pulse = 1 + Math.sin(b.phase * 28) * 0.045;
        mesh.scale.set(pulse, 1 + Math.sin(b.phase * 28) * 0.06, pulse);
        if (parts.armL) parts.armL.rotation.x = -0.8;
        if (parts.armR) parts.armR.rotation.x = -0.8;
      } else if (b.state === 'stunned') {
        mesh.scale.setScalar(1 - 0.04 * Math.sin(b.phase * 3));
        mesh.rotation.z = Math.sin(b.phase * 11) * 0.11;
        if (parts.head) parts.head.rotation.z = Math.sin(b.phase * 9) * 0.18;
        if (parts.armL) parts.armL.rotation.x = 0;
        if (parts.armR) parts.armR.rotation.x = 0;
      } else if (b.state === 'hurt') {
        mesh.position.x = b.x + Math.sin(b.phase * 55) * 0.12;
        mesh.scale.setScalar(0.94 + Math.sin(b.phase * 30) * 0.04);
        mesh.rotation.z = 0;
      } else {
        mesh.scale.setScalar(1);
        mesh.rotation.z = 0;
        if (parts.armL) parts.armL.rotation.x = 0;
        if (parts.armR) parts.armR.rotation.x = 0;
        if (parts.body) parts.body.rotation.z = 0;
      }
      if (b.hitFlash > 0) mesh.position.x += (Math.random() - 0.5) * 0.25;
      if (p.dead || this.finishPending || this.state !== 'playing') return;
      const gDist = Math.hypot(p.x - b.x, p.z - b.z);
      if ((b.state === 'idle' || b.state === 'telegraph') && gDist < 1.75 && p.y < 2.4) {
        this.damagePlayer(b.x, b.z);
      }
      if (b.state === 'stunned' && p.spinActive && gDist < 3.05 && Math.abs(p.y - b.y) < 2.2) {
        if (!b.guestSpinReq || this.time - b.guestSpinReq > 0.28) {
          b.guestSpinReq = this.time;
          this.sendNet({ t: 'bossSpin' });
        }
      }
      return;
    }

    if (b.state === 'intro') {
      b.timer -= dt;
      if (b.timer <= 0) { b.state = 'idle'; b.timer = 1.4; stateChanged = true; }
    } else if (b.state === 'idle') {
      b.timer -= dt;
      if (b.def.type === 'blaster') b.x = Math.sin(b.phase * 0.85) * 3.2;
      if (b.timer <= 0) {
        b.state = 'telegraph';
        b.timer = b.def.type === 'blaster' ? 0.55 : 0.72;
        this.sfx('select');
        stateChanged = true;
      }
    } else if (b.state === 'telegraph') {
      b.timer -= dt;
      if (b.timer <= 0) {
        this.bossAttack(b);
        b.state = 'stunned';
        b.timer = Math.max(1.9, 2.75 - (1 - hpFrac) * 0.5);
        stateChanged = true;
      }
    } else if (b.state === 'stunned') {
      b.timer -= dt;
      if (b.timer <= 0) {
        b.state = 'idle';
        b.timer = Math.max(0.65, idleBase - (1 - hpFrac) * 0.3);
        stateChanged = true;
      }
    } else if (b.state === 'hurt') {
      b.timer -= dt;
      if (b.timer <= 0) {
        b.state = 'idle';
        b.timer = Math.max(0.6, idleBase - (1 - hpFrac) * 0.3);
        stateChanged = true;
      }
    }

    // pose
    const bob = Math.sin(b.phase * 2.2) * 0.05;
    let x = b.x;
    mesh.position.set(x, b.y + bob, b.z);
    mesh.rotation.y = Math.atan2(p.x - b.x, p.z - b.z) * 0.35;

    if (b.state === 'telegraph') {
      const pulse = 1 + Math.sin(b.phase * 28) * 0.045;
      mesh.scale.set(pulse, 1 + Math.sin(b.phase * 28) * 0.06, pulse);
      if (parts.armL) parts.armL.rotation.x = -0.8;
      if (parts.armR) parts.armR.rotation.x = -0.8;
      if (parts.body) parts.body.rotation.z = Math.sin(b.phase * 30) * 0.03;
    } else if (b.state === 'stunned') {
      mesh.scale.setScalar(1 - 0.04 * Math.sin(b.phase * 3));
      mesh.rotation.z = Math.sin(b.phase * 11) * 0.11;
      if (parts.head) parts.head.rotation.z = Math.sin(b.phase * 9) * 0.18;
      if (parts.armL) parts.armL.rotation.x = 0;
      if (parts.armR) parts.armR.rotation.x = 0;
      if (parts.body) parts.body.rotation.z = Math.sin(b.phase * 7) * 0.05;
    } else if (b.state === 'hurt') {
      mesh.position.x = x + Math.sin(b.phase * 55) * 0.12;
      mesh.scale.setScalar(0.94 + Math.sin(b.phase * 30) * 0.04);
      mesh.rotation.z = 0;
    } else if (b.state === 'dead') {
      mesh.rotation.z += dt * 5;
    } else {
      mesh.scale.setScalar(1);
      mesh.rotation.z = 0;
      if (parts.head) parts.head.rotation.z = Math.sin(b.phase * 1.3) * 0.05;
      if (parts.armL) parts.armL.rotation.x = Math.sin(b.phase * 1.6) * 0.1;
      if (parts.armR) parts.armR.rotation.x = Math.sin(b.phase * 1.6 + 1) * 0.1;
      if (parts.body) parts.body.rotation.z = 0;
      if (parts.hover) parts.hover.position.y = 0.25 + Math.sin(b.phase * 3) * 0.06;
    }
    if (b.hitFlash > 0) mesh.position.x += (Math.random() - 0.5) * 0.25;

    if (p.dead || this.finishPending || this.state !== 'playing') return;
    const dist = Math.hypot(p.x - b.x, p.z - b.z);

    // contact damage (not while stunned or hurt)
    if ((b.state === 'idle' || b.state === 'telegraph') && dist < 1.75 && p.y < 2.4) {
      this.damagePlayer(b.x, b.z);
    }

    // spinning into a stunned boss lands the hit
    if (b.state === 'stunned' && p.spinActive && p.spinId !== b.lastHitSpinId && dist < 3.05 && Math.abs(p.y - b.y) < 2.2) {
      this.bossHit(b);
    }
    if (isHostCoop && stateChanged) {
      this.sendNet({ t: 'bossState', state: b.state, hp: b.hp, x: b.x, alive: b.alive, timer: Math.min(1.5, Math.max(0, b.timer)) });
    }
  }

  // ── Level finish ──
  finishLevel(fromRemote = false) {
    if (this.finishPending) return;
    this.finishPending = true;
    this.finishTimer = 1.25;
    const fp = this.player;
    const sup = this.d ? findSupport(this.d, fp.x, fp.z, fp.y + 0.3) : null;
    this.finishBaseY = sup ? sup.top : fp.y;
    if (this.coop && !fromRemote && !this.applyingRemote) this.sendNet({ t: 'finish' });
    this.sfx('complete');
    const p = this.player;
    p.spinActive = false;
    this.cb.onToast?.(this.def.isBoss ? 'VICTORY!' : 'LEVEL CLEAR!');
    // celebrate particles
    this.spawnParticles(p.x, p.y + 1.2, p.z, 0xffd24a, 16, 6, 1.2, 8);
    this.spawnParticles(p.x, p.y + 1.2, p.z, 0xff9a2e, 12, 5, 1.0, 8);
  }

  completeLevel() {
    const p = this.player;
    const d = this.d;
    const isBoss = Boolean(this.def.isBoss);
    const allCrates = !isBoss && d.totalCrates > 0 && p.cratesBroken >= d.totalCrates;
    const results = {
      levelId: this.def.id,
      def: this.def,
      isBoss,
      time: this.elapsed,
      fruit: p.fruit,
      crates: p.cratesBroken,
      totalCrates: d.totalCrates,
      deaths: p.deaths,
      strikes: 0,
      gem: isBoss ? false : allCrates,
      hasGem: isBoss ? false : allCrates,
      lives: p.lives,
      masks: p.masks,
    };
    this.state = 'complete';
    this.clearInput();
    this.cb.onComplete?.(results);
  }

  // ── Main player update ──
  updatePlayer(dt) {
    const p = this.player;
    const d = this.d;
    const input = this.input;

    p.invuln = Math.max(0, p.invuln - dt);
    if (p.spinCooldown > 0) p.spinCooldown -= dt;

    if (p.dead) {
      p.deadTimer += dt;
      p.vy -= GRAVITY * 0.55 * dt;
      p.y = Math.max(-5, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.x += p.vx * dt;
      this.playerModel.position.set(p.x, p.y, p.z);
      this.playerModel.rotation.x += dt * 9;
      if (p.deadTimer > 0.95) {
        if (p.lives <= 0) {
          if (this.coop) {
            p.lives = 4;
            this.respawn();
            this.toast('BACK IN!');
          } else {
            this.state = 'gameover';
            this.clearInput();
            this.cb.onGameOver?.({ levelId: this.def.id, def: this.def });
          }
        } else {
          this.respawn();
        }
      }
      return;
    }

    if (this.finishPending) {
      // little victory hop on whatever floor the player finished on
      const baseY = Number.isFinite(this.finishBaseY) ? this.finishBaseY : 0;
      p.vx = expLerp(p.vx, 0, 8, dt);
      p.vz = expLerp(p.vz, 0, 8, dt);
      if (p.grounded) { p.vy = 5.5; p.grounded = false; }
      p.vy -= GRAVITY * dt;
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
      if (p.y <= baseY) { p.y = baseY; p.grounded = true; p.vy = 5.2; p.grounded = false; }
      p.anim += dt * 10;
      this.animatePlayer(dt);
      return;
    }

    // input axes
    let ix = input.touchX + input.keysX;
    let iz = input.touchZ + input.keysZ;
    const mag = Math.hypot(ix, iz);
    if (mag > 1) { ix /= mag; iz /= mag; }

    // start spin
    if (input.spinBuf > 0) {
      input.spinBuf -= dt;
      if (p.spinCooldown <= 0 && !p.spinActive) {
        p.spinActive = true;
        p.spinTime = SPIN_TIME;
        p.spinCooldown = SPIN_COOLDOWN;
        p.spinId++;
        this.sfx('spin');
        // destroy/trigger crates in range immediately
        for (const c of d.crates) {
          if (!c.alive) continue;
          const dist = Math.hypot(c.x - p.x, c.z - p.z);
          if (dist < 1.45 + 0.43 && Math.abs(c.y - (p.y + 0.9)) < 1.55) {
            if (c.type === 'tnt') this.triggerTnt(c);
            else this.breakCrate(c, 'spin');
          }
        }
      }
    }
    if (p.spinActive) {
      p.spinTime -= dt;
      if (p.spinTime <= 0) p.spinActive = false;
    }

    // horizontal movement
    const targetVx = ix * MOVE_SPEED * (p.spinActive ? 0.94 : 1);
    const targetVz = iz * MOVE_SPEED * (p.spinActive ? 0.94 : 1);
    let accel;
    if (p.grounded) accel = d.slippery ? 8.5 : 48;
    else accel = 21;
    const k = 1 - Math.exp(-accel * dt);
    p.vx += (targetVx - p.vx) * k;
    p.vz += (targetVz - p.vz) * k;

    // jump buffering / coyote
    if (input.jumpBuf > 0) input.jumpBuf -= dt;
    if (p.grounded) p.coyote = 0.12; else p.coyote = Math.max(0, p.coyote - dt);
    if (input.jumpBuf > 0 && (p.grounded || p.coyote > 0)) {
      p.vy = JUMP_SPEED;
      p.grounded = false;
      p.ground = null;
      p.coyote = 0;
      input.jumpBuf = 0;
      p.airborne = true;
      this.sfx('jump');
      this.spawnParticles(p.x, p.y + 0.1, p.z, 0xf4e2b0, 5, 2.2, 0.7, 8);
    }

    // integrate horizontal
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    resolveCrateBlocking(d, p);

    // integrate vertical
    const prevY = p.y;
    if (!p.grounded) {
      p.vy -= GRAVITY * dt;
      p.vy = Math.max(p.vy, -26);
      const newY = p.y + p.vy * dt;
      if (p.vy <= 0) {
        const crate = findCrateLanding(d, p.x, p.z, prevY, newY);
        if (crate) {
          p.y = crate.top;
          this.handleCrateLanding(crate);
        } else {
          const surf = findGroundAt(d, p.x, p.z, prevY, newY);
          if (surf) {
            p.y = surf.top;
            p.vy = 0;
            p.grounded = true;
            p.ground = surf;
            p.airborne = false;
            if (p.y < surf.top - 0.2) p.y = surf.top;
          } else {
            p.y = newY;
          }
        }
      } else {
        p.y = newY;
      }
    } else {
      // stay glued to support, including stairs and moving platforms
      const support = findSupport(d, p.x, p.z, p.y + 0.02);
      if (support && support.top <= p.y + 0.5) {
        p.y = support.top;
        p.vy = 0;
        p.ground = support;
      } else {
        p.grounded = false;
        p.ground = null;
        p.coyote = 0.12;
        p.vy = 0;
      }
    }

    // pit / water death
    if (p.y < (d.waterMesh ? this.levelArt.theme.waterY - 0.75 : -3)) {
      this.sfx('death');
      this.loseLife();
      return;
    }

    // checkpoints
    for (const cp of d.checkpoints) {
      if (cp.activated) continue;
      if (p.z >= cp.trigger.z && p.x >= cp.trigger.minX - 0.6 && p.x <= cp.trigger.maxX + 0.6) {
        cp.activated = true;
        p.respawn = { x: cp.respawn.x, y: cp.respawn.y, z: cp.respawn.z };
        if (cp.mesh.userData.orb) cp.mesh.userData.orb.material = this.levelArt.glowMat(0x45e07a);
        this.sfx('checkpoint');
        this.toast('CHECKPOINT!');
        this.spawnParticles(cp.x, cp.y + 2.3, cp.z, 0x45e07a, 10, 4, 0.9, 8);
      }
    }

    // fruit
    if (d.fruits.length) {
      for (const f of d.fruits) {
        if (f.taken) continue;
        const dx = p.x - f.x, dz = p.z - f.z;
        if (dx * dx + dz * dz < 0.78 * 0.78 && Math.abs((p.y + 0.95) - f.y) < 1.1) {
          f.taken = true;
          if (this.coop && !this.applyingRemote) this.sendNet({ t: 'fruit', id: f.index });
          this.addFruit(1);
          this.sfx('fruit');
          this.spawnParticles(f.x, f.y, f.z, 0xff9a2e, 5, 2.5, 0.7, 8);
          this.cb.onHud?.(this.hudState());
        }
      }
    }

    // level goal
    if (d.goal && !this.finishPending) {
      const dist = Math.hypot(p.x - d.goal.x, p.z - d.goal.z);
      if (p.z >= d.goal.z - 1.1 && Math.abs(p.x - d.goal.x) < 1.6 && Math.abs(p.y - d.goal.y) < 1.3) {
        this.finishLevel();
      }
    }

    // yaw
    const hs = Math.hypot(p.vx, p.vz);
    if (hs > 0.6) {
      p.targetYaw = Math.atan2(p.vx, p.vz);
      let diff = p.targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, 15 * dt);
    }
    p.anim += dt * (p.grounded ? Math.min(1.7, 0.7 + hs * 0.17) : 0.5);

    this.animatePlayer(dt);
  }

  animatePlayer(dt) {
    const p = this.player;
    const model = this.playerModel;
    const parts = model.userData.parts;
    model.position.set(p.x, p.y, p.z);

    // Blink briefly after taking damage / respawning (never while winning).
    if (p.invuln > 0 && p.invuln < 3.2 && Math.floor(this.time * 20) % 2 === 0 && !p.dead && !this.finishPending) {
      model.visible = false;
    } else {
      model.visible = true;
    }

    const grounded = p.grounded && !p.dead;
    const running = grounded && Math.hypot(p.vx, p.vz) > 0.8;

    if (p.spinActive) {
      model.rotation.y = p.yaw + p.spinTime * 28;
      parts.body.rotation.y = 0;
      parts.armL.rotation.x = 0.2;
      parts.armR.rotation.x = 0.2;
      parts.armL.rotation.z = -1.25;
      parts.armR.rotation.z = 1.25;
      parts.legL.rotation.x = 0;
      parts.legR.rotation.x = 0;
      parts.body.position.y = Math.sin(p.anim * 2) * 0.04;
      parts.head.rotation.x = 0;
    } else if (p.dead) {
      model.rotation.y = p.yaw;
      parts.armL.rotation.z = -1.8;
      parts.armR.rotation.z = 1.8;
      parts.armL.rotation.x = 0; parts.armR.rotation.x = 0;
    } else if (!grounded) {
      model.rotation.y = p.yaw;
      const rising = p.vy > 1;
      parts.legL.rotation.x = rising ? -0.75 : 0.3;
      parts.legR.rotation.x = rising ? 0.55 : -0.2;
      parts.armL.rotation.x = rising ? -1.4 : -0.6;
      parts.armR.rotation.x = rising ? -1.2 : -0.8;
      parts.armL.rotation.z = -0.5;
      parts.armR.rotation.z = 0.5;
      parts.body.position.y = 0;
      parts.head.rotation.x = rising ? -0.12 : 0.1;
    } else if (running) {
      model.rotation.y = p.yaw;
      const s = Math.sin(p.anim * 9);
      const c = Math.cos(p.anim * 9);
      parts.legL.rotation.x = s * 0.95;
      parts.legR.rotation.x = -s * 0.95;
      parts.armL.rotation.x = -s * 0.85;
      parts.armR.rotation.x = s * 0.85;
      parts.armL.rotation.z = -0.25;
      parts.armR.rotation.z = 0.25;
      parts.body.position.y = Math.abs(c) * 0.07;
      parts.body.rotation.z = s * 0.035;
      parts.head.rotation.x = Math.abs(c) * 0.05;
    } else {
      model.rotation.y = p.yaw;
      const b = Math.sin(p.anim * 2);
      parts.legL.rotation.x = 0; parts.legR.rotation.x = 0;
      parts.armL.rotation.x = b * 0.08; parts.armR.rotation.x = -b * 0.08;
      parts.armL.rotation.z = -0.22 - b * 0.04;
      parts.armR.rotation.z = 0.22 + b * 0.04;
      parts.body.position.y = b * 0.025;
      parts.body.rotation.z = 0;
      parts.head.rotation.x = 0.03 * b;
      parts.head.rotation.z = Math.sin(p.anim * 1.1) * 0.06;
    }

    // shadow on support below
    const support = findSupport(this.d, p.x, p.z, p.y + 0.1, 0.1);
    if (support && !p.dead && p.y < support.top + 8) {
      const sy = support.top + 0.03;
      this.playerShadow.visible = true;
      this.playerShadow.position.set(p.x, sy, p.z);
      const h = Math.max(0, p.y - support.top);
      const sc = clamp(1 - h * 0.12, 0.35, 1);
      this.playerShadow.scale.setScalar(sc);
      this.playerShadow.material.opacity = clamp(0.34 - h * 0.025, 0.08, 0.34);
    } else {
      this.playerShadow.visible = false;
    }

    // Aku Aku mask orbits Crash while a mask shield is active
    if (this.akuModel) {
      const showAku = p.masks > 0 && !p.dead && !this.finishPending && this.state === 'playing';
      this.akuModel.visible = showAku;
      if (showAku) {
        const a = this.time * 2.6;
        this.akuModel.position.set(
          p.x + Math.sin(a) * 0.95,
          p.y + 1.85 + Math.sin(this.time * 3.4) * 0.12,
          p.z + Math.cos(a) * 0.5 - 0.15,
        );
        this.akuModel.rotation.y = Math.PI + Math.sin(a) * 0.5;
        this.akuModel.rotation.z = Math.sin(this.time * 2.2) * 0.08;
      }
    }
    // spin blur ring
    if (this.spinRing) {
      const showSpin = p.spinActive && !p.dead && !this.finishPending && this.state === 'playing';
      this.spinRing.visible = showSpin;
      if (showSpin) {
        this.spinRing.position.set(p.x, p.y + 0.86, p.z);
        this.spinRing.rotation.z = p.spinTime * 34;
        this.spinRing.scale.setScalar(0.82 + (1 - p.spinTime / SPIN_TIME) * 0.22);
        this.spinRing.material.opacity = 0.2 + Math.min(1, p.spinTime / SPIN_TIME) * 0.25;
      }
    }
  }

  updateFruitMeshes(dt) {
    const d = this.d;
    if (!d || !this.fruitBodyMesh || !d.fruits.length) return;
    const dummy = this.fruitDummy;
    for (const f of d.fruits) {
      if (f.taken) {
        dummy.position.set(f.x, -50, f.z);
        dummy.scale.setScalar(0.0001);
      } else {
        const bob = Math.sin(this.time * 3 + f.bob) * 0.1;
        dummy.position.set(f.x, f.y + bob, f.z);
        dummy.rotation.set(0, this.time * 2.2 + f.bob, 0);
        dummy.scale.setScalar(1);
      }
      dummy.updateMatrix();
      this.fruitBodyMesh.setMatrixAt(f.index, dummy.matrix);
      this.fruitLeafMesh.setMatrixAt(f.index, dummy.matrix);
    }
    this.fruitBodyMesh.instanceMatrix.needsUpdate = true;
    this.fruitLeafMesh.instanceMatrix.needsUpdate = true;
  }

  updateCrates(dt) {
    const d = this.d;
    for (const c of d.crates) {
      if (!c.alive) continue;
      if (c.pop < 1) {
        c.pop = Math.min(1, c.pop + dt * 7);
        const t = c.pop;
        const s = 0.25 + 0.75 * (1 - Math.pow(1 - t, 3)) + Math.sin(t * Math.PI) * 0.12;
        c.mesh.scale.setScalar(s);
      } else {
        c.mesh.scale.setScalar(1);
      }
      if (c.type === 'tnt' && c.triggered) {
        c.timer -= dt;
        const f = Math.abs(c.timer) % 0.5 < 0.25 ? 1.08 : 1.0;
        c.mesh.scale.setScalar(f);
        c.mesh.position.x = c.x + (Math.random() - 0.5) * 0.04;
        c.mesh.position.z = c.z + (Math.random() - 0.5) * 0.04;
        if (c.timer <= 0) this.explodeTnt(c);
      } else {
        c.mesh.rotation.y = Math.sin(this.time * 1.3 + c.spin) * 0.03;
      }
    }
  }

  updateFlames() {
    for (const f of this.flames) {
      const s = 1 + Math.sin(this.time * 14 + f.phase) * 0.16 + Math.sin(this.time * 23 + f.phase) * 0.08;
      f.mesh.scale.set(f.baseScale.x * s, f.baseScale.y * (0.9 + Math.abs(Math.sin(this.time * 11 + f.phase)) * 0.35), f.baseScale.z * s);
    }
    if (this.d && this.d.portal) {
      const portal = this.d.portal;
      portal.rotation.y = Math.sin(this.time * 1.2) * 0.25;
      if (portal.userData.ring) {
        portal.userData.ring.rotation.z = this.time * 1.4;
        portal.userData.ring.scale.setScalar(1 + Math.sin(this.time * 4) * 0.05);
      }
      if (portal.userData.inner) portal.userData.inner.scale.setScalar(1 + Math.sin(this.time * 5) * 0.08);
    }
  }

  updateCamera(dt) {
    const p = this.player;
    const d = this.d;
    let tx = p.x * 0.55;
    let ty = 5.15 + p.y * 0.55;
    let tz = p.z - 8.8;
    let lx = p.x * 0.35;
    let ly = p.y + 1.25;
    let lz = p.z + 3.8;
    if (d && d.boss) {
      tx = p.x * 0.42;
      ty = 5.6 + Math.max(0, p.y * 0.35);
      tz = Math.min(p.z - 8.8, 0.5);
      if (p.z < 4) tz = p.z - 8.8;
      lx = p.x * 0.4;
      ly = 1.5;
      lz = 10.5;
    }
    this.camPos.x = expLerp(this.camPos.x, tx, 4.5, dt);
    this.camPos.y = expLerp(this.camPos.y, ty, 4.0, dt);
    this.camPos.z = expLerp(this.camPos.z, tz, 5.5, dt);
    this.camLook.x = expLerp(this.camLook.x, lx, 6, dt);
    this.camLook.y = expLerp(this.camLook.y, ly, 6, dt);
    this.camLook.z = expLerp(this.camLook.z, lz, 6, dt);

    this.shake = Math.max(0, this.shake - dt * 1.8);
    const sh = this.shake * 0.55;
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * sh,
      this.camPos.y + (Math.random() - 0.5) * sh,
      this.camPos.z,
    );
    this.camera.lookAt(this.camLook);
    // subtle FOV kick while spinning / boss
    const targetFov = (this.camera.aspect < 0.9 ? 74 : this.camera.aspect < 1.25 ? 68 : 62) + (p.spinActive ? 2.5 : 0);
    this.camera.fov = expLerp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    if (this.d?.dark || (this.def && this.def.dark)) {
      this.playerLight.position.set(p.x, p.y + 2.4, p.z + 1.0);
    }
  }

  // ── Attract animation ──
  updateAttract(dt) {
    const t = this.time;
    if (this.attrWaterTex) {
      this.attrWaterTex.offset.x = (t * 0.025) % 1;
      this.attrWaterTex.offset.y = (t * 0.014) % 1;
    }
    this.camera.position.set(3.0 + Math.sin(t * 0.22) * 0.9, 2.65 + Math.sin(t * 0.31) * 0.18, 12.6 + Math.sin(t * 0.17) * 0.4);
    this.camera.lookAt(-0.4, 1.35, 4.8);
    if (this.attractCrash) {
      const c = this.attractCrash;
      const parts = c.userData.parts;
      const b = Math.sin(t * 2.2);
      c.position.y = 0.02 + Math.abs(Math.sin(t * 2.2)) * 0.03;
      parts.body.position.y = b * 0.02;
      parts.armL.rotation.x = b * 0.05;
      parts.armR.rotation.x = -b * 0.05;
      parts.head.rotation.z = Math.sin(t * 1.1) * 0.07;
      parts.head.rotation.y = Math.sin(t * 0.7) * 0.12;
      parts.tail.rotation.z = Math.sin(t * 3.2) * 0.18;
      // occasional spin
      const cycle = t % 7;
      if (cycle > 5.7 && cycle < 6.25) {
        c.rotation.y = 0.32 + (cycle - 5.7) * 22;
        parts.armL.rotation.z = -1.25; parts.armR.rotation.z = 1.25;
      } else {
        c.rotation.y = 0.32;
        parts.armL.rotation.z = -0.22; parts.armR.rotation.z = 0.22;
      }
    }
    if (this.attractFruits) {
      this.attractFruits.forEach((f, i) => {
        f.position.y = 1.9 + Math.sin(t * 2.6 + i * 0.9) * 0.18;
        f.rotation.y = t * 1.8 + i;
      });
    }
    if (this.attractClouds) {
      for (const c of this.attractClouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 30) c.mesh.position.x = -30;
      }
    }
  }

  // ── Frame loop ──
  loop(now) {
    requestAnimationFrame(this.loop);
    const dtRaw = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const dt = clamp(dtRaw || 0.016, 0.001, 0.05);
    this.time += dt;
    const p = this.player;

    if (this.state === 'title') {
      this.updateAttract(dt);
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'playing' || this.state === 'paused' || this.state === 'gameover' || this.state === 'complete') {
      if (this.state === 'playing') {
        if (!this.finishPending) this.elapsed += dt;
        if (this.d) {
          updateMovers(this.d, dt, this.player);
          this.updatePlayer(dt);
          this.updateCrates(dt);
          this.updateEnemies(dt);
          this.updateBoss(dt);
          this.updateHazards(dt);
          this.updateFruitMeshes(dt);
          this.updateFlames();

          // water scroll
          if (this.d.waterTex) {
            this.d.waterTex.offset.x = (this.time * 0.028) % 1;
            this.d.waterTex.offset.y = (this.time * 0.016) % 1;
          }

          this.updateRemote(dt);
          if (this.coop && this.coop.net && this.coop.net.isConnected) {
            this.netSendAccum += dt;
            if (this.netSendAccum >= 0.05) {
              this.netSendAccum = 0;
              this.sendNet({
                t: 'p', x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3),
                yaw: +p.yaw.toFixed(2), spin: p.spinActive ? 1 : 0, dead: p.dead ? 1 : 0,
              });
            }
            if (this.coop.role === 'host' && this.d.boss) {
              this.netBossAccum += dt;
              if (this.netBossAccum >= 0.22) {
                this.netBossAccum = 0;
                const b = this.d.boss;
                this.sendNet({ t: 'bossState', state: b.state, hp: b.hp, x: b.x, alive: b.alive, timer: Math.min(1.5, Math.max(0, b.timer)) });
              }
            }
          }

          if (this.finishPending) {
            this.finishTimer -= dt;
            if (this.finishTimer <= 0) {
              this.finishPending = false;
              this.completeLevel();
            }
          }
        }
        this.updateCamera(dt);
        this.cb.onHud?.(this.hudState());
      } else if (this.state === 'complete') {
        // keep the world alive behind the results card
        this.updateRemote(dt);
        this.updateEnemies(dt);
        this.updateCrates(dt);
        this.updateHazards(dt);
        this.updateFruitMeshes(dt);
        this.updateFlames();
        this.updateCamera(dt);
        this.updatePlayer(dt);
      } else if (this.state === 'gameover') {
        this.updateRemote(dt);
        this.updateCrates(dt);
        this.updateEnemies(dt);
        this.updateHazards(dt);
        this.updateFruitMeshes(dt);
        this.updateFlames();
        this.updateCamera(dt);
        if (this.player.dead) {
          this.player.deadTimer += dt;
          this.player.vy -= GRAVITY * 0.55 * dt;
          this.player.y = Math.max(-5, this.player.y + this.player.vy * dt);
          this.playerModel.position.set(this.player.x, this.player.y, this.player.z);
          this.playerModel.rotation.x += dt * 9;
        }
      }
      this.updateParticles(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.renderer.render(this.scene, this.camera);
  }

  start() {
    this.lastFrame = performance.now();
    requestAnimationFrame(this.loop);
  }
}

// re-export for menus
export { LEVELS };
