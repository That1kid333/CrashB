// Fast bot playthrough of all 28 stages. Uses a fixed 50ms fast-forward loop with
// rendering disabled, so the whole campaign finishes in seconds. Run: npm run playtest
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PLAYTEST_PORT || 4178;
const URL = `http://127.0.0.1:${PORT}/`;
const CHROME = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe','/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
if (!CHROME) { console.error('Chromium not found. Set CHROME_PATH.'); process.exit(1); }

const server = spawn(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
let ok = false;
try {
  for (let i = 0; i < 80; i++) { try { if ((await fetch(URL)).ok) break; } catch (e) {} await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__bolt && window.__bolt.game.state === 'title');

  await page.evaluate(() => {
    const g = window.__bolt.game;
    g.setQuality('low');
    let t = performance.now() + 500;
    window.requestAnimationFrame = (cb) => setTimeout(() => { t += 50; cb(t); }, 0);
    const surfAt = (d, x, z, maxTop) => {
      let best = null;
      for (const s of d.surfaces) {
        if (s.decorIsland) continue;
        if (x < s.minX - 0.18 || x > s.maxX + 0.18 || z < s.minZ - 0.05 || z > s.maxZ + 0.05) continue;
        if (maxTop !== undefined && s.top > maxTop) continue;
        if (!best || s.top > best.top) best = s;
      }
      return best;
    };
    window.__botInfo = {};
    window.__bot = (g) => {
      const p = g.player, d = g.d, info = window.__botInfo;
      if (!d || g.state !== 'playing') return;
      const inc = (k) => { info[k] = (info[k] || 0) + 1; };
      if (p.dead) { g.setStick(0, 0); return; }
      info.maxZ = Math.max(info.maxZ || 0, p.z);

      if (d.boss) {
        const b = d.boss;
        const stunned = b.state === 'stunned';
        let tx = stunned ? b.x : 0;
        if (stunned && b.def.type === 'boulder') tx = b.x + Math.sin(g.time * 5) * 2.6;
        const dz = p.z - (b.z - 1.8);
        const sz = stunned ? (dz < -0.3 ? 1 : dz > 0.3 ? -1 : 0) : (p.z < 2.9 ? 1 : p.z > 3.6 ? -1 : 0);
        g.setStick(-Math.max(-1, Math.min(1, (tx - p.x) * 3)), sz);
        if (p.grounded) {
          for (const h of g.hazards) {
            if (h.delay > 0 && h.timer > 0) continue;
            let jump = false;
            if (h.type === 'shock') {
              const dist = Math.hypot(p.x - h.x, p.z - h.z);
              if (Math.abs(dist - h.radius) < 2.0) jump = true;
            } else if (Math.hypot(p.x - h.x, p.z - h.z) < 3.4) jump = true;
            if (jump) { g.pressJump(); inc('jumps'); break; }
          }
        }
        if (stunned && Math.hypot(p.x - b.x, p.z - b.z) < 2.7 && p.spinCooldown <= 0) { g.pressSpin(); inc('spins'); }
        return;
      }

      g.pressFire();
      const pzAhead = p.z + 0.9;
      let cur = surfAt(d, p.x, pzAhead, p.y + 1.2);
      if (!cur) {
        let best = null;
        for (const s of d.surfaces) {
          if (s.decorIsland) continue;
          if (s.zEnd < p.z - 0.15 || s.zStart > p.z + 4.9) continue;
          if (s.top > p.y + 2.1) continue;
          if (Math.abs(s.cx) > 3) continue;
          if (!best || s.zStart < best.zStart) best = s;
        }
        cur = best;
      }
      let targetX = cur ? cur.cx : 0;
      if (Math.abs(targetX) > 3) targetX = 0;

      // Side-step rolling boulders when the floor is wide enough, otherwise jump them.
      const under = p.grounded ? surfAt(d, p.x, p.z + 0.1, p.y + 0.45) : null;
      let strafing = false;
      let needRockJump = false;
      if (p.grounded) {
        for (const r of g.hazards) {
          if (r.type !== 'rock') continue;
          if (r.z > p.z && r.z - p.z < 5.4 && Math.abs(r.x - p.x) < 1.75) {
            if (under && under.width >= 3.0) {
              targetX = r.x >= p.x ? under.minX + 0.4 : under.maxX - 0.4;
              strafing = true;
            } else if (r.z - p.z < 4.2) {
              needRockJump = true;
            }
          }
        }
      }
      g.setStick(-Math.max(-1, Math.min(1, (targetX - p.x) * 3)), 1);
      if (p.spinCooldown <= 0) { g.pressSpin(); inc('spins'); }

      if (p.grounded) {
        const aheadFloor = surfAt(d, p.x, p.z + 0.82, p.y + 0.5);
        let needJump = !aheadFloor || needRockJump;
        if (!strafing) {
          for (const e of d.enemies) {
            if (!e.alive) continue;
            if (e.type === 'hog' && Math.abs(e.z - p.z) < 3.6 && Math.abs(e.x - p.x) < 1.6) needJump = true;
          }
        }
        if (needJump) { g.pressJump(); inc('jumps'); }
      }
    };
    g.renderer.render = () => { window.__bot(g); };
  });

  let failed = 0;
  for (let id = 1; id <= 28; id++) {
    await page.evaluate((id) => {
      const g = window.__bolt.game;
      g.clearInput();
      window.__botInfo = {};
      g.loadLevel(id, { lives: 60 });
      window.__botInfo.lastZ = g.player.z;
    }, id);
    let done = false;
    try {
      await page.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: 30000, polling: 100 });
      done = true;
    } catch (e) {}
    const r = await page.evaluate(() => {
      const g = window.__bolt.game;
      return { state: g.state, name: g.d.def.name, deaths: g.player.deaths, lives: g.player.lives, z: +g.player.z.toFixed(1), goal: g.d.goal ? +g.d.goal.z.toFixed(1) : 'boss', bossHp: g.d.boss ? g.d.boss.hp : undefined, info: window.__botInfo };
    });
    if (!done) failed++;
    console.log(`${done ? 'OK  ' : 'FAIL'} #${String(id).padStart(2)} ${r.name.padEnd(20)} deaths=${r.deaths} lives=${r.lives} z=${r.z}/${r.goal}${r.bossHp !== undefined ? ' bossHp=' + r.bossHp : ''} jumps=${r.info.jumps || 0} spins=${r.info.spins || 0}`);
  }
  const pageErrors = errs.length;
  console.log(`\n${28 - failed}/28 stages completed by bot, page errors: ${pageErrors}`);
  ok = failed === 0 && pageErrors === 0;
  await browser.close();
} catch (e) {
  console.error(e);
} finally {
  try { server.kill('SIGTERM'); } catch (e) {}
}
process.exit(ok ? 0 : 1);
