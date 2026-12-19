import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './rng.js';

const THEMES = {
  beach: { islandColor:0x60cb39, deck: '#90c9dc', edge: 0xff7421, stripe: 0x57ffff, fog: 0x9be6ff, decor: ['palm','palm','bush','crystal'] },
  sunset: { islandColor:0xdf6041, deck: '#e2a783', edge: 0x952342, stripe: 0xffea73, fog: 0xffb494, decor: ['pillar','rock','gear','pipe'] },
  lab: { islandColor:0x9052c9, deck: '#6756ac', edge: 0x2a2285, stripe: 0xfa69ff, fog: 0x9162ec, decor: ['crystal','lamp','gear','crystal'] },
};

function texture(draw, size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  draw(c);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function panel(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x,y,w,h,r);
  c.fill();
}

function cargo(type) {
  const [color, icon] = {
    basic:['#ff8620','✕'], fruit:['#ffc727','⬢'], mystery:['#9635e5','?'],
    tnt:['#fb1836','TNT'], bounce:['#1de086','↑'], aku:['#06cef1','+'], checkpoint:['#53ce68','⚑'],
  }[type];
  return texture(c => {
    panel(c,0,0,256,256,0,'#132244');
    panel(c,7,7,242,242,30,color);
    panel(c,27,27,202,202,24,'#071732');
    panel(c,33,35,190,188,20,type === 'tnt' ? '#ac092e' : '#263258');
    c.fillStyle = type === 'basic' ? color : '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '1000 '+(type === 'tnt' ? 78 : 166)+'px Arial Black, sans-serif';
    c.fillText(icon,128,138,186);
    for (const x of [19,237]) for (const y of [19,237]) panel(c,x-6,y-6,12,12,5,'#fffbdb');
    panel(c,48,8,160,6,3,'#ffffffaa');
  });
}

export class Art {
  constructor(themeName = 'beach') {
    this.theme = { ground: 'metal', trim: 'metal', waterY: -3, ...THEMES[themeName] };
    this.rng = mulberry32(themeName.length * 997 + 3);
    this.groundMats = new Map();
    this.crateMats = {};
    this.basicMats = new Map();
    this.geos = [];
    this.mats = [];
    this.deck = texture(c => {
      panel(c,0,0,256,256,0,'#34476c');
      panel(c,2,2,252,252,16,'#e5f5ff');
      panel(c,2,5,252,249,16,this.theme.deck);
      const g = c.createLinearGradient(0,0,100,256);
      g.addColorStop(0,'#fff3'); g.addColorStop(1,'#00133318');
      panel(c,3,5,250,248,15,g);
      for (const x of [16,240]) for (const y of [16,240]) panel(c,x-3,y-3,6,6,3,'#29385988');
      for (let i=0;i<5;i++) panel(c,103+11*i,235,6,12,2,'#29385969');
    });
    this.textures = [this.deck];
    for (const type of ['basic','fruit','bounce','tnt','aku','checkpoint','mystery']) {
      const map = cargo(type);
      this.textures.push(map);
      this.crateMats[type] = new THREE.MeshLambertMaterial({ map });
      this.mats.push(this.crateMats[type]);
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
    const t = this.deck.clone();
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
  // Bake static scenery into short sections. Gameplay and moving platforms
  // keep their own transforms, collision surfaces and animation state.
  batchScenery(d) {
    const dynamic = new Set([d.portal, d.boss?.mesh,
      ...[...d.crates,...d.enemies,...d.checkpoints,...d.movers].map(o => o.mesh || o.decor),
      ...(d.vents || []).flatMap(v => [v.jet, v.cap]),
      ...(d.crushers || []).flatMap(c => [c.head, c.mark]),
      ...(d.tokens || []).map(t => t.mesh)]);
    const groups = new Map();
    const paint = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    this.mats.push(paint);
    d.group.updateMatrixWorld(true);
    for (const root of [...d.group.children]) {
      if (dynamic.has(root)) continue;
      root.traverse(obj => {
        if (!obj.isMesh) return;
        const mat = obj.material;
        const geometry = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        geometry.applyMatrix4(obj.matrixWorld);
        const material = mat.map || !mat.isMeshLambertMaterial ? mat : paint;
        if (material === paint) {
          const colors = new Float32Array(geometry.attributes.position.count * 3);
          for (let i=0; i<colors.length; i+=3) mat.color.toArray(colors,i);
          geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
        }
        const z = Math.floor(obj.matrixWorld.elements[14]/24)*24 + 12;
        const key = z + ':' + material.id;
        if (!groups.has(key)) groups.set(key,{material,z,chunks:[]});
        groups.get(key).chunks.push(geometry);
      });
      root.removeFromParent();
    }
    for (const {material,z,chunks} of groups.values()) {
      const geo = mergeGeometries(chunks);
      this.geos.push(geo);
      const mesh = new THREE.Mesh(geo,material);
      mesh.userData.range = z;
      mesh.receiveShadow = true;
      if (!material.map) mesh.castShadow = true;
      d.group.add(mesh);
    }
  }

  makePlatform(cx, y, w, d, z, kind, opts = {}) {
    const g = new THREE.Group();
    g.position.set(cx,y,z);
    const trim = this.mat(this.theme.edge);
    const hull = this.mat(0x253255);
    if (opts.thick) {
      const rock = new THREE.Mesh(this.geoCyl(w*.71,w*.21,3.8,7),this.mat(0x545384,{flatShading:true}));
      rock.position.y = -2;
      g.add(rock);
      const top = new THREE.Mesh(this.geoCyl(w*.68,w*.71,.4,7),this.mat(
        this.theme.islandColor));
      top.position.y = -.2;
      g.add(top);
      for (let i=0;i<6;i++) {
        const angle = i * 2.4;
        const moss = this.oval(g,this.theme.islandColor,Math.sin(angle)*.95,0,Math.cos(angle)*.95,.48,.27,.45);
        moss.rotation.x = angle;
      }
      return g;
    }
    g.add(this.box(w,.25,d,this.groundMat(kind,w,d),0,-.125),
      this.box(w+.08,.3,d,trim,0,-.38),
      this.box(w-.25,.55,d-.15,hull,0,-.78),
      this.box(w-.5,.07,d-.05,this.mat(this.theme.stripe),0,-.68));
    for (const s of [-1,1]) {
      g.add(this.box(.32,.15,d,trim,s*(w/2-.16),-.06),
        this.box(.12,.02,d-.08,this.mat(0xffffff),s*(w/2-.49),.005),
        this.box(.085,.02,d-.1,this.mat(this.theme.stripe,{emissive:0x184369}),s*(w/2-.18),.018));
    }
    return g;
  }

  makeBooster() {
    const g = new THREE.Group();
    g.add(this.box(4.95,.05,2.6,this.mat(0x12335a)));
    for (const z of [-.85,0,.85]) for (const s of [-1,1]) {
      const bar = this.box(2.2,.04,.28,this.glowMat(0x36ffb8),s*1,.04,z);
      bar.rotation.y = s*.28;
      g.add(bar);
    }
    return g;
  }

  makeHoop() {
    const g = new THREE.Group();
    for (const [r, color] of [[1.8,0xff7921],[1.57,0x45fff3]]) {
      const geo = new THREE.TorusGeometry(r,.105,8,40);
      this.geos.push(geo);
      g.add(new THREE.Mesh(geo,this.mat(color,{emissive:0x254454})));
    }
    return g;
  }

  makeCrate(type) {
    const g = new THREE.Group();
    g.add(this.box(.86,.86,.86,this.crateMats[type]));
    const shadow = this.makeShadow(.58);
    shadow.position.y = -.41;
    g.add(shadow);
    return g;
  }

  makeFruitGeometries() {
    const body = new THREE.TorusGeometry(.205,.079,6,6);
    const leaf = new THREE.TorusGeometry(.207,.038,6,6);
    leaf.translate(0,0,.063);
    this.geos.push(body,leaf);
    return {body,leaf};
  }

  joint(parent,x=0,y=0,z=0) {
    const g = new THREE.Group();
    g.position.set(x,y,z);
    parent.add(g);
    return g;
  }

  oval(parent,color,x,y,z,w,h,d) {
    const mesh = new THREE.Mesh(this.geoSphere(1,16,12), typeof color === 'number' ? this.mat(color) : color);
    mesh.scale.set(w,h,d);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }

  makePilot(guest=false) {
    const root = new THREE.Group();
    const body = this.joint(root);
    const head = this.joint(body,0,1.26,0);
    const suit = guest ? 0xcc36eb : 0xff6b05;
    const navy = 0x152345, scarf = guest ? 0xffc326 : 0x00dccc;
    const white = 0xfffaff;
    const parts = {body,head,ears:[]};
    root.userData.parts = parts;
    this.oval(body,suit,0,.74,0,.32,.405,.255);
    this.oval(body,navy,0,.56,0,.33,.115,.27);
    this.oval(body,white,0,.58,-.27,.15,.15,.14);
    this.oval(body,scarf,0,.975,0,.42,.145,.385);
    this.oval(body,scarf,.17,.89,-.45,.135,.055,.37).rotation.y = -.52;
    this.oval(head,white,0,.075,0,.48,.446,.431);
    this.oval(head,navy,0,.28,0,.49,.103,.403);
    this.oval(head,0xeb5971,0,-.02,.491,.057,.04,.039);
    for (const s of [-1,1]) {
      const ear = this.joint(head,s*.19,.37,-.04);
      parts.ears.push(ear);
      ear.rotation.z = -s*.32;
      ear.rotation.x = -.38;
      this.oval(ear,white,0,.355,0,.128,.47,.084);
      this.oval(ear,0xff779c,0,.36,.038,.089,.41,.063);
      this.oval(head,white,s*.13,-.067,.36,.158,.106,.123);
      this.oval(head,navy,s*.185,.094,.389,.082,.115,.047);
      this.oval(head,0x10d6f1,s*.185,.06,.424,.055,.051,.021);
      this.oval(head,white,s*.16,.13,.425,.027,.03,.015);
      this.oval(head,navy,s*.186,.32,.29,.211,.166,.109);
      this.oval(head,0xffb111,s*.186,.32,.326,.175,.136,.102);
      this.oval(head,0xfff4ac,s*.16,.37,.413,.075,.023,.013);
      const arm = this.joint(body,s*.33,.88,0);
      const leg = this.joint(body,s*.165,.51,0);
      parts[s<0?'armL':'armR'] = arm;
      parts[s<0?'legL':'legR'] = leg;
      this.oval(arm,suit,0,-.146,0,.115,.225,.12);
      this.oval(arm,navy,0,-.36,.055,.15,.16,.155);
      this.oval(leg,navy,0,-.16,0,.116,.207,.123);
      this.oval(leg,suit,0,-.324,.05,.159,.166,.238);
      this.oval(leg,navy,0,-.43,.05,.174,.071,.244);
      this.oval(leg,this.glowMat(0x67ffff),0,-.315,-.17,.081,.038,.022);
      if (s<0) {
        for (const [z,r,col] of [[.12,.19,navy],[.25,.215,suit],[.4,.19,navy],[.51,.14,scarf]]) {
          this.oval(arm,col,0,-.32,z,r,r,.115);
        }
      }
    }
    root.traverse(o=>{if (o.isMesh) o.castShadow = true;});
    return root;
  }

  makeBot() {
    const g = new THREE.Group();
    this.oval(g,0x07cfdb,0,0,0,.285,.26,.25);
    this.oval(g,0x08102b,0,.015,.083,.269,.204,.24);
    for (const s of [-1,1]) {
      this.oval(g,this.glowMat(0x59ffff),s*.1,.025,.304,.036,.068,.02);
      this.oval(g,0xffae31,s*.275,0,0,.066,.12,.11);
      this.oval(g,0xfcffff,s*.372,.08,0,.154,.065,.082).rotation.z = s*.42;
    }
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
    } else if (type === 'turret') {
      const base = this.mat(0x445066);
      const dark = this.mat(0x1e2636);
      const glow = this.mat(0x67f7ff, { emissive: 0x1a8c99 });
      const bodyG = new THREE.Group();
      bodyG.add(this.box(0.95, 0.5, 0.95, base, 0, 0.25, 0));
      const dome = new THREE.Mesh(this.geoSphere(0.4, 8, 6), dark);
      dome.position.y = 0.68;
      dome.scale.set(1, 0.75, 1);
      bodyG.add(dome);
      const head = new THREE.Group();
      head.position.set(0, 0.95, 0);
      head.add(this.box(0.54, 0.38, 0.6, base, 0, 0, 0));
      for (const s of [-1, 1]) head.add(this.box(0.2, 0.2, 0.86, dark, s * 0.15, 0.02, 0.5));
      const eye = new THREE.Mesh(this.geoSphere(0.12, 7, 5), glow);
      eye.position.set(0, 0.08, 0.33);
      head.add(eye);
      bodyG.add(head);
      g.add(bodyG);
      g.userData.body = head;
      g.userData.head = head;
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
      const h = 3.1 + rng()*1.9;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0,0,0), new THREE.Vector3(.04,h*.55,0), new THREE.Vector3(.86,h,0));
      const trunk = new THREE.TubeGeometry(curve,8,.145,8,false);
      this.geos.push(trunk);
      g.add(new THREE.Mesh(trunk,this.mat(0x97502c)));
      const crown = this.joint(g,.86,h,0);
      for (let i=0;i<10;i++) {
        const angle = i*2.4;
        const geo = new THREE.PlaneGeometry(1,1,2,8);
        this.geos.push(geo);
        const pos = geo.attributes.position;
        for (let v=0;v<pos.count;v++) {
          const t = Math.floor(v/3)/8;
          const mid = v%3 === 1;
          pos.setXYZ(v, (v%3-1)*Math.sin(Math.PI*t)*.44,
            Math.sin(t*2.95)*.58 + (mid ? .11 : 0) - t*(i%2 ? .72 : -.33), t*(i%2 ? 2.3 : 1.72));
        }
        geo.computeVertexNormals();
        const leaf = new THREE.Mesh(geo,this.mat([0x37cb63,0x099352,0x90e635][i%3],{side:THREE.DoubleSide,flatShading:true}));
        leaf.rotation.y = angle;
        crown.add(leaf);
      }
      for (let j=0;j<3;j++) this.oval(crown,0xf89a0a,.21*Math.sin(j*2.1),-.15,.21*Math.cos(j*2.1),.18,.21,.18);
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
    const armor = { ram:0xff5225, mill:0xffb609, tank:0x62e138, star:0xa142ff }[key];
    const head = this.joint(g,0,2.15,0);
    const navy = 0x162047;
    const parts = {head};
    g.userData.parts = parts;
    this.oval(g,navy,0,1.5,0,1.12,1.18,1);
    this.oval(g,0xffbc23,0,1.12,-.92,.34,.34,.15);
    this.oval(g,this.glowMat(0x42fffd),0,1.12,-1,.23,.23,.16);
    this.oval(head,armor,0,.22,0,1.3,1.01,1);
    this.oval(head,navy,0,.18,-.45,1.21,.72,.76);
    for (const s of [-1,1]) {
      const arm = this.joint(g,s*1.38,1.9,0);
      parts[s<0?'armL':'armR'] = arm;
      this.oval(head,this.glowMat(0xff3351),s*.41,.15,-1.15,.285,.105,.085).rotation.z = s*.34;
      this.oval(g,armor,s*.58,.41,0,.59,.41,.8);
      for (const y of [.16,.42]) head.add(this.box(.26,.12,.26,this.mat(0xf6cc43),s*1.16,y,-.44));
      arm.add(this.box(.75,.25,.4,this.mat(0xffecab),0,-.8,-.85));
      this.oval(arm,armor,0,0,0,.65,.72,.64);
      this.oval(arm,navy,0,-.69,-.25,.64,.61,.68);
      if (key === 'ram') arm.add(this.box(1.55,.98,1.55,this.mat(armor),0,-.92,-.38));
      if (key === 'mill') for (let i=0;i<8;i++) {
        const blade = this.box(.36,.54,.21,this.mat(0xb1d4ff),.79*Math.sin(i*.785),-.7+.79*Math.cos(i*.785),-.62);
        blade.rotation.z = -i*.785;
        arm.add(blade);
      }
      if (key === 'tank') this.oval(head,this.glowMat(0x80ff39),s*.78,1,0,.35,.84,.35);
      if (key === 'star') this.oval(g,armor,s*1.45,2.9,.56,.48,1.82,.44).rotation.z = -s*.62;
    }
    return g;
  }

  geoDodeca(r) {
    const g = new THREE.DodecahedronGeometry(r, 0);
    this.geos.push(g);
    return g;
  }

  makePortal() {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.18, 8, 18), this.glowMat(0xffc93c));
    this.geos.push(ring.geometry);
    ring.position.y = 1.6;
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(1.0, 18), this.mat(0x33ffff, {transparent:true,opacity:.55,side:THREE.DoubleSide}));
    this.geos.push(inner.geometry);
    inner.position.y = 1.6;
    g.add(inner);
    for (const s of [-1, 1]) {
      g.add(this.box(0.26, 2.6, 0.5, this.mat(0x314088), s * 1.35, 1.3, 0));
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
