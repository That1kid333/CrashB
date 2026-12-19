// End-to-end smoke test. Run with `npm test` (builds first via pretest).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.SMOKE_PORT || 4175;
const URL = `http://127.0.0.1:${PORT}/`;

function findChromium() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('Chromium not found. Set CHROME_PATH to a Chromium/Chrome executable.');
}

let passed = 0;
const failures = [];
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failures.push(name + (extra ? ` — ${extra}` : '')); console.error(`  ✗ ${name}${extra ? ' — ' + extra : ''}`); }
}

async function waitHttp(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

const server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1'], {
  cwd: ROOT, stdio: 'ignore',
});
let browser;
try {
  if (!(await waitHttp(URL))) throw new Error('Preview server did not start');
  browser = await chromium.launch({
    executablePath: findChromium(),
    args: process.platform === 'win32' ? [] : ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
  });

  // ───────────── 1. Mobile single-player UI + touch ─────────────
  console.log('\nSingle-player & touch (mobile landscape)');
  const mobileCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const page = await mobileCtx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__bolt && window.__bolt.game.state === 'title');
  check('title screen loads', await page.isVisible('#titleScreen'));
  check('Play button is present', await page.isVisible('#btnPlay'));

  // structural validation of every stage
  const structural = await page.evaluate(() => {
    const g = window.__bolt.game;
    const out = [];
    for (let id = 1; id <= 28; id++) {
      let row;
      try {
        g.loadLevel(id, { lives: 4 });
        const d = g.d;
        row = {
          id, name: d.def.name, boss: !!d.boss, goal: !!d.goal,
          surfaces: d.surfaces.length, crates: d.totalCrates, fruits: d.fruits.length,
          checkpoints: d.checkpoints.length,
          tokens: d.tokens.length, par: d.parTime,
          vents: d.vents.length, crushers: d.crushers.length, chaseZones: d.chaseZones.length,
          sections: d.def.route ? d.def.route.length : 0,
          ok: d.boss
            ? (d.boss.hp > 0 && d.boss.mesh)
            : (!!d.goal && d.surfaces.length >= 10 && d.totalCrates > 0 && d.fruits.length > 0
              && d.tokens.length === 3 && d.parTime >= 20 && d.parTime <= 90 && d.checkpoints.length >= 2 && d.def.route.length >= 6),
        };
      } catch (e) { row = { id, ok: false, error: e.message }; }
      out.push(row);
    }
    window.__bolt.showTitle();
    return out;
  });
  check('all 28 stages build', structural.every((r) => r.ok), JSON.stringify(structural.filter((r) => !r.ok)));
  check('4 boss stages', structural.filter((r) => r.boss).length === 4);
  check('24 platforming stages', structural.filter((r) => !r.boss).length === 24);
  check('stage names unique', new Set(structural.map((r) => r.name)).size === 28);
  check('every course has 3 courier tokens and every stage a par time',
    structural.filter((r) => !r.boss).every((r) => r.tokens === 3 && r.par >= 20 && r.par <= 90) && structural.every((r) => r.par >= 20 && r.par <= 90),
    JSON.stringify(structural.filter((r) => (!r.boss && r.tokens !== 3) || r.par < 20 || r.par > 90)));
  check('stage hazards are spread across the campaign',
    structural.filter((r) => r.vents > 0).length >= 6 &&
    structural.filter((r) => r.crushers > 0).length >= 6 &&
    structural.filter((r) => r.chaseZones > 0).length >= 6,
    JSON.stringify(structural.map((r) => [r.id, r.vents, r.crushers, r.chaseZones])));

  // modals
  await page.click('#btnHow'); await page.waitForTimeout(120);
  check('how-to modal opens', await page.isVisible('#howModal'));
  await page.click('#btnHowClose');
  await page.click('#btnSettings'); await page.waitForTimeout(120);
  check('settings modal opens', await page.isVisible('#settingsModal'));
  await page.click('#btnSettingsClose');

  // map
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  check('stage map opens', await page.isVisible('#mapScreen'));
  check('island 1 lists 9 stages', (await page.locator('.level-card').count()) === 9);
  const tabs = page.locator('.island-tab');
  await tabs.nth(1).click(); await page.waitForTimeout(100);
  check('island 2 lists 10 stages', (await page.locator('.level-card').count()) === 10);
  await tabs.nth(2).click(); await page.waitForTimeout(100);
  check('island 3 lists 9 stages', (await page.locator('.level-card').count()) === 9);
  await tabs.nth(0).click(); await page.waitForTimeout(100);
  check('stage 2 starts locked', await page.locator('.level-card').nth(1).evaluate((el) => el.classList.contains('locked')));

  // start stage 1
  await page.locator('.level-card').first().click();
  await page.waitForFunction(() => window.__bolt.game.state === 'playing');
  check('stage 1 starts', await page.evaluate(() => window.__bolt.game.levelId === 1));
  check('touch controls visible', await page.isVisible('#touchControls'));
  check('HUD visible', await page.isVisible('#hud'));

  // keyboard directions (all four must not be inverted)
  async function keyMove(key) {
    await page.evaluate(() => {
      const g = window.__bolt.game, p = g.player;
      p.x = 0; p.z = 5; p.y = 0; p.vx = 0; p.vy = 0; p.vz = 0; p.grounded = true; p.dead = false;
    });
    await page.waitForTimeout(50);
    const a = await page.evaluate(() => ({ x: window.__bolt.game.player.x, z: window.__bolt.game.player.z }));
    await page.keyboard.down(key);
    await page.waitForFunction(({x,z}) => {
      const p = window.__bolt.game.player;
      return Math.hypot(p.x-x,p.z-z) > .65;
    }, a, {timeout:5000}); await page.keyboard.up(key);
    await page.waitForTimeout(40);
    const b = await page.evaluate(() => ({ x: window.__bolt.game.player.x, z: window.__bolt.game.player.z }));
    return { dx: b.x - a.x, dz: b.z - a.z };
  }
  let km = await keyMove('ArrowUp');    check('ArrowUp/W moves forward', km.dz > 0.4, JSON.stringify(km));
  km = await keyMove('ArrowDown');      check('ArrowDown/S moves back', km.dz < -0.4, JSON.stringify(km));
  km = await keyMove('ArrowRight');     check('ArrowRight/D moves right', km.dx < -0.4, JSON.stringify(km));
  km = await keyMove('ArrowLeft');      check('ArrowLeft/A moves left', km.dx > 0.4, JSON.stringify(km));
  await page.evaluate(() => {
    const g = window.__bolt.game, p = g.player;
    p.x = 0; p.z = 3; p.y = 0.02; p.vx = 0; p.vy = 0; p.vz = 0; p.grounded = true;
  });

  // joystick
  const joyBox = await page.locator('#joystick').boundingBox();
  const jx = joyBox.x + joyBox.width / 2, jy = joyBox.y + joyBox.height / 2;
  await page.mouse.move(jx, jy); await page.mouse.down();
  await page.mouse.move(jx, jy - joyBox.height * 0.35, { steps: 4 });
  await page.waitForTimeout(350);
  const moved = await page.evaluate(() => ({ z: window.__bolt.game.player.z, stick: window.__bolt.game.input.touchZ }));
  check('joystick moves pilot forward', moved.stick > 0.5 && moved.z > 3.3, JSON.stringify(moved));
  await page.mouse.up();
  await page.waitForTimeout(120);
  check('joystick releases', await page.evaluate(() => window.__bolt.game.input.touchZ === 0));

  // jump button tap
  const jb = await page.locator('#btnJump').boundingBox();
  await page.touchscreen.tap(jb.x + jb.width / 2, jb.y + jb.height / 2);
  await page.waitForTimeout(180);
  check('JUMP button jumps', await page.evaluate(() => window.__bolt.game.player.y > 0.2 || !window.__bolt.game.player.grounded));
  await page.waitForTimeout(800);

  // pause / resume
  await page.click('#btn-pause'); await page.waitForTimeout(120);
  check('pause works', await page.evaluate(() => window.__bolt.game.state === 'paused') && await page.isVisible('#pauseScreen'));
  await page.click('#btnResume'); await page.waitForTimeout(120);
  check('resume works', await page.evaluate(() => window.__bolt.game.state === 'playing'));

  // finish stage 1 via portal
  await page.evaluate(() => {
    const g = window.__bolt.game, p = g.player, goal = g.d.goal;
    p.x = goal.x; p.y = goal.y + 0.05; p.z = goal.z - 1.3; p.vx = 0; p.vy = 0; p.vz = 0; p.dead = false;
  });
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: 8000 });
  await page.keyboard.up('ArrowUp');
  check('stage completion overlay', await page.isVisible('#completeScreen'));
  check('save unlocks stage 2', await page.evaluate(() => window.__bolt.save.unlocked >= 2));
  await page.click('#btnNextLevel');
  await page.waitForFunction(() => window.__bolt.game.state === 'playing' && window.__bolt.game.levelId === 2);
  check('Next Stage loads stage 2', true);

  // boss stage (Boom Beacon)
  await page.evaluate(() => window.__bolt.game.loadLevel(9, { lives: 4 }));
  await page.waitForTimeout(250);
  const hazardCheck = await page.evaluate(() => {
    const g = window.__bolt.game, p = g.player;
    const before = g.d.group.children.length;
    g.spawnShock(0, 9.5, {}); g.spawnBeaker(0, 11, 0, 5, 0.5); g.spawnOrb(0, 1.25, 6, 0, -2, {});
    p.masks = 2;
    g.loseLife();
    const masksOnDeath = p.masks;
    g.respawn();
    return { masksOnDeath, masks: p.masks, hazards: g.hazards.length, before, after: g.d.group.children.length };
  });
  check('death resets shields', hazardCheck.masksOnDeath === 0 && hazardCheck.masks === 0, JSON.stringify(hazardCheck));
  check('respawn removes old hazard meshes', hazardCheck.hazards === 0 && hazardCheck.after <= hazardCheck.before + 1, JSON.stringify(hazardCheck));
  const bossHp = [];
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const g = window.__bolt.game, b = g.d.boss, p = g.player;
      b.state = 'stunned'; b.timer = 5; g.hazards = [];
      p.x = b.x; p.y = 0.05; p.z = b.z - 2.2; p.vx = 0; p.vz = 0; p.vy = 0; p.grounded = true; p.invuln = 0; p.dead = false;
    });
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(350);
    bossHp.push(await page.evaluate(() => window.__bolt.game.d.boss.hp));
    await page.waitForTimeout(850);
  }
  check('boss takes 3 spin hits', JSON.stringify(bossHp) === '[2,1,0]', JSON.stringify(bossHp));
  await page.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: 7000 });
  check('boss stage completes', (await page.textContent('#completeTitle')) === 'Boom Beacon');
  check('no page errors (single-player)', errs.length === 0, errs.slice(0, 3).join(' | '));
  await mobileCtx.close();

  // ───────────── 2. Two-phone co-op ─────────────
  console.log('\nCo-op (two pages, real WebRTC)');
  const coopCtx = await browser.newContext({ viewport: { width: 720, height: 360 }, deviceScaleFactor: 1 });
  const host = await coopCtx.newPage();
  const guest = await coopCtx.newPage();
  const coopErrs = [];
  for (const [name, pg] of [['host', host], ['guest', guest]]) {
    pg.on('pageerror', (e) => coopErrs.push(`${name}: ${e.message}`));
    pg.on('console', (m) => { if (m.type() === 'error') coopErrs.push(`${name}: ${m.text()}`); });
    await pg.goto(URL, { waitUntil: 'networkidle' });
    await pg.waitForFunction(() => window.__bolt && window.__bolt.game.state === 'title');
    await pg.evaluate(() => window.__bolt.game.setQuality('low'));
  }
  await host.click('#btnCoop');
  await host.click('#btnCreateRoom');
  await host.waitForFunction(() => document.getElementById('roomCode').textContent.length === 5, null, { timeout: 20000 });
  const code = await host.textContent('#roomCode');
  check('host creates 5-letter room code', /^[A-Z0-9]{5}$/.test(code), code);
  await host.waitForFunction(() => document.getElementById('hostStatus').textContent.includes('Room ready'), null, { timeout: 15000 });
  check('lobby reports room ready before friend joins', (await host.textContent('#hostStatus')).includes('Room ready'));
  await guest.goto(URL + '?room=' + code, {waitUntil:'networkidle'});
  check('invite opens Join with the right code', await guest.isVisible('#btnJoinRoom') && await guest.inputValue('#coopCodeInput') === code);
  await guest.evaluate(() => window.__bolt.game.setQuality('low'));
  await guest.click('#btnJoinRoom');
  await host.waitForFunction(() => !document.getElementById('btnStartCoop').disabled, null, { timeout: 25000 });
  check('guest joins room', (await guest.textContent('#joinStatus')).includes('Connected'));
  await host.click('#btnStartCoop');
  await host.waitForFunction(() => window.__bolt.game.state === 'playing', null, { timeout: 8000 });
  await guest.waitForFunction(() => window.__bolt.game.state === 'playing', null, { timeout: 8000 });
  check('both phones load stage 1', (await host.evaluate(() => window.__bolt.game.levelId)) === 1 && (await guest.evaluate(() => window.__bolt.game.levelId)) === 1);
  check('coop badge shown', await host.isVisible('#coopBadge'));

  // guest moves; host sees remote
  await guest.keyboard.down('ArrowUp');
  await host.waitForFunction(() => window.__bolt.game.remoteState && window.__bolt.game.remoteState.has, null, { timeout: 8000 });
  await guest.keyboard.up('ArrowUp');
  await host.waitForTimeout(250);
  const remote = await host.evaluate(() => ({
    target: window.__bolt.game.remoteState.target,
    ghost: window.__bolt.game.remotePlayer,
  }));
  const guestPos = await guest.evaluate(() => ({ x: window.__bolt.game.player.x, z: window.__bolt.game.player.z }));
  check('host sees guest position', remote.ghost && Math.abs(remote.ghost.z - guestPos.z) < 3.0 && remote.target.ready, JSON.stringify({ remote: remote.ghost, guestPos }));

  // crate sync: guest breaks the first crate, both see it gone and get the reward
  await guest.evaluate(() => { window.__bolt.game.d.enemies.forEach((e) => { e.alive = false; e.mesh.visible = false; }); });
  await host.evaluate(() => { window.__bolt.game.d.enemies.forEach((e) => { e.alive = false; e.mesh.visible = false; }); });
  const crateIdx = await guest.evaluate(() => {
    const g = window.__bolt.game;
    const idx = g.d.crates.findIndex((c) => c.alive && c.type !== 'tnt');
    const c = g.d.crates[idx], p = g.player;
    g.clearHazards();
    p.x = c.x; p.y = c.bottom; p.z = c.z - 0.5; p.vx = 0; p.vz = 0; p.vy = 0; p.grounded = true; p.invuln = 5; p.dead = false; p.masks = 0; p.fruit = 0;
    g.setStick(0, 0);
    return { idx, type: c.type };
  });
  await host.evaluate(() => { const p = window.__bolt.game.player; p.fruit = 0; p.masks = 0; p.invuln = 5; });
  await guest.waitForTimeout(200);
  await guest.keyboard.press('KeyE');
  await host.waitForFunction((i) => !window.__bolt.game.d.crates[i].alive, crateIdx.idx, { timeout: 6000 });
  await guest.waitForTimeout(150);
  const crateState = await Promise.all([host, guest].map((pg) => pg.evaluate((i) => ({ alive: window.__bolt.game.d.crates[i].alive, broken: window.__bolt.game.player.cratesBroken, fruit: window.__bolt.game.player.fruit }), crateIdx.idx)));
  const wantFruit = crateIdx.type === 'fruit' ? 3 : crateIdx.type === 'basic' ? 1 : 0;
  check('crate break syncs to both phones', crateState.every((s) => !s.alive && s.broken >= 1), JSON.stringify(crateState));
  check('crate reward syncs to both phones', crateState.every((s) => s.fruit >= wantFruit), JSON.stringify({ type: crateIdx.type, crateState }));

  // fruit pickup sync
  const fruitIdx = await host.evaluate(() => {
    const g = window.__bolt.game, f = g.d.fruits.find((q) => !q.taken), p = g.player;
    p.x = f.x; p.y = f.y - 0.95; p.z = f.z; p.vx = 0; p.vz = 0; p.vy = 0; p.grounded = false; p.invuln = 8; p.dead = false;
    g.setStick(0, 0);
    return f.index;
  });
  await guest.waitForFunction((i) => window.__bolt.game.d.fruits[i].taken, fruitIdx, { timeout: 5000 });
  await guest.waitForTimeout(120);
  const coopFruit = await Promise.all([host, guest].map((pg) => pg.evaluate(() => window.__bolt.game.player.fruit)));
  check('fruit pickup syncs to both phones', coopFruit[0] > crateState[0].fruit && coopFruit[1] > crateState[1].fruit, JSON.stringify({ crateState, coopFruit }));

  // courier token pickup sync
  const coopTokIdx = await host.evaluate(() => {
    const g = window.__bolt.game, tk = g.d.tokens.find((t) => !t.taken), p = g.player;
    g.hazards = [];
    p.x = tk.x; p.y = tk.y - 0.9; p.z = tk.z; p.vx = 0; p.vz = 0; p.vy = 0; p.grounded = false; p.invuln = 8; p.dead = false;
    g.setStick(0, 0);
    return tk.index;
  });
  await guest.waitForFunction((i) => window.__bolt.game.d.tokens[i].taken, coopTokIdx, { timeout: 5000 });
  await host.waitForTimeout(120);
  const coopTok = await Promise.all([host, guest].map((pg) => pg.evaluate(() => window.__bolt.game.player.tokens)));
  check('courier token pickup syncs to both phones', coopTok[0] >= 1 && coopTok[1] >= 1, JSON.stringify({ coopTok }));

  // host reaches portal; both complete
  await host.evaluate(() => {
    const g = window.__bolt.game, p = g.player, goal = g.d.goal;
    g.hazards = [];
    p.x = goal.x; p.y = goal.y + 0.05; p.z = goal.z - 1.3; p.vx = 0; p.vy = 0; p.vz = 0; p.grounded = true; p.dead = false;
  });
  await host.keyboard.down('ArrowUp');
  await host.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: 9000 });
  await host.keyboard.up('ArrowUp');
  await guest.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: 9000 });
  check('level clear syncs to guest', await guest.isVisible('#completeScreen'));
  check('guest waits for host', await guest.isVisible('#coopWait'));

  // host starts next stage; guest follows
  await host.click('#btnNextLevel');
  await host.waitForFunction(() => window.__bolt.game.state === 'playing' && window.__bolt.game.levelId === 2, null, { timeout: 8000 });
  await guest.waitForFunction(() => window.__bolt.game.state === 'playing' && window.__bolt.game.levelId === 2, null, { timeout: 8000 });
  check('next stage syncs to guest', true);

  // boss co-op smoke: host attack replicates, guest spin damages boss
  await host.evaluate(() => { const g = window.__bolt.game; g.loadLevel(9, { lives: 4, coop: { role: 'host', net: window.__bolt.net } }); });
  await host.evaluate(() => window.__bolt.net.send({ t: 'start', levelId: 9, lives: 4 }));
  await guest.waitForFunction(() => window.__bolt.game.state === 'playing' && window.__bolt.game.levelId === 9, null, { timeout: 8000 });
  await host.waitForFunction(() => window.__bolt.game.d.boss, null, { timeout: 5000 });
  await guest.waitForFunction(() => window.__bolt.game.d.boss, null, { timeout: 5000 });
  await host.evaluate(() => { const b = window.__bolt.game.d.boss; b.state = 'telegraph'; b.timer = 0; window.__bolt.game.bossAttack(b); b.state = 'stunned'; b.timer = 8; });
  await guest.waitForFunction(() => window.__bolt.game.hazards.length > 0, null, { timeout: 5000 });
  check('boss attacks replicate to guest', true);
  await guest.evaluate(() => {
    const g = window.__bolt.game, p = g.player, b = g.d.boss;
    g.hazards = [];
    p.x = 0; p.y = 0.05; p.z = b.z - 2.2; p.vx = 0; p.vz = 0; p.vy = 0; p.grounded = true; p.invuln = 5; p.dead = false;
  });
  await host.evaluate(() => { const g = window.__bolt.game; g.hazards = []; g.d.boss.state = 'stunned'; g.d.boss.timer = 8; });
  await guest.waitForFunction(() => window.__bolt.game.d.boss.state === 'stunned', null, { timeout: 5000 });
  await guest.waitForTimeout(300);
  const hp0 = await host.evaluate(() => window.__bolt.game.d.boss.hp);
  await guest.keyboard.press('KeyE');
  await host.waitForFunction((hp) => window.__bolt.game.d.boss.hp < hp, hp0, { timeout: 5000 });
  await guest.waitForFunction((hp) => window.__bolt.game.d.boss.hp < hp, hp0, { timeout: 5000 });
  check('guest spin damages co-op boss for both', true);
  check('no page errors (co-op)', coopErrs.length === 0, coopErrs.slice(0, 3).join(' | '));
  await coopCtx.close();
} catch (e) {
  failures.push('FATAL: ' + (e.stack || e.message));
  console.error('\nFATAL:', e);
} finally {
  try { await browser?.close(); } catch (e) {}
  try { server.kill('SIGTERM'); } catch (e) {}
}

console.log(`\n${passed} checks passed, ${failures.length} failed`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
