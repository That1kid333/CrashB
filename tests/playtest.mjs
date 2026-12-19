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
    const solidSurfAt = (d, x, z, maxTop, minTop = -99) => {
      let best = null;
      for (const s of d.surfaces) {
        if (s.decorIsland || s.solid === false) continue;
        if (x < s.minX - 0.18 || x > s.maxX + 0.18 || z < s.minZ - 0.05 || z > s.maxZ + 0.05) continue;
        if (maxTop !== undefined && s.top > maxTop) continue;
        if (s.top < minTop) continue;
        if (!best || s.top > best.top) best = s;
      }
      return best;
    };
    window.__botInfo = {};
    window.__bot = (g) => {
      const p = g.player, d = g.d, info = window.__botInfo;
      if (!d || g.state !== 'playing') return;
      const inc = (k) => { info[k] = (info[k] || 0) + 1; };
      if (p.dead) {
        if (!info._wasDead) {
          info._wasDead = true;
          info.deathsLog = info.deathsLog || [];
          if (info.deathsLog.length < 6) info.deathsLog.push([+p.z.toFixed(1), +p.y.toFixed(1), +p.x.toFixed(1), +(info.lastZ||0).toFixed(1)]);
          if (!info.traceAtDeath && info.trace) info.traceAtDeath = info.trace.slice(-130);
        }
        g.setStick(0, 0); return;
      }
      info._wasDead = false;
      info.maxZ = Math.max(info.maxZ || 0, p.z);
      info.trace = info.trace || [];
      info.trace.push([+p.z.toFixed(1), +p.x.toFixed(1), +p.y.toFixed(1), +p.vy.toFixed(1), p.grounded ? 1 : 0, +(info.jumpGap || 0).toFixed(1), +(info.jumpRise || 0).toFixed(1), p.jet ? 1 : 0, +(p.vz).toFixed(1)]);
      if (info.trace.length > 140) info.trace.shift();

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
        if (stunned && p.grounded && Math.hypot(p.x - b.x, p.z - b.z) < 2.7 && p.spinCooldown <= 0) { g.pressSpin(); inc('spins'); }
        return;
      }

      g.pressFire();

      const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
      const inSpan = (s) => p.x > s.minX + 0.5 && p.x < s.maxX - 0.5;
      const under = p.grounded ? solidSurfAt(d, p.x, p.z + 0.05, p.y + 0.5) : null;
      const aheadFloor = p.grounded ? solidSurfAt(d, p.x, p.z + 0.35, p.y + 0.55) : null;

      // Pick the next platform ahead of us. Keep the same landing target while airborne.
      let target = !p.grounded && info.lockTarget && info.lockTarget.zEnd > p.z - 0.6 ? info.lockTarget : null;
      if (!target) {
        for (const s of d.surfaces) {
          if (s.decorIsland) continue;
          if (s === under) continue;
          if (s.zStart < p.z - 0.15) continue;
          if (s.zStart > p.z + 8.5) continue;
          if (s.top > p.y + 1.95) continue;
          if (s.top < p.y - 8) continue;
          if (!target || s.zStart < target.zStart - 0.05 || (Math.abs(s.zStart - target.zStart) <= 0.05 && s.top > target.top)) target = s;
        }
      }
      if (p.grounded) { info.lockTarget = null; info.jetWanted = info.jetWanted || false; }

      let targetX = aheadFloor
        ? clampN(p.x, aheadFloor.minX + 0.4, aheadFloor.maxX - 0.4)
        : target ? clampN(p.x, target.minX + 0.55, target.maxX - 0.55) : 0;
      let needJump = false;
      let wait = false;

      if (p.grounded) {
        if (!aheadFloor) {
          if (target) {
            targetX = clampN(p.x, target.minX + 0.55, target.maxX - 0.55);
            if (under) targetX = clampN(targetX, under.minX + 0.35, under.maxX - 0.35);
            if (target.axis === 'blink') {
              const cyc = (((target.phase + target.blinkPhase) / (Math.PI * 2)) % 1 + 1) % 1;
              if (!target.solid) wait = true;
              else if (!(under && under.axis === 'blink') && cyc > 0.34) wait = true;
            } else if (target.axis === 'x') {
              if (!inSpan(target)) wait = true;
            } else if (target.axis === 'y') {
              if (Math.abs(target.top - p.y) > 0.5) wait = true;
            } else if (target.solid === false) {
              wait = true;
            }
            // Ride sliding platforms back toward the lane before leaping off.
            if (!wait && under && under.axis === 'x' && !inSpan(target)) wait = true;
            // Step off a blink platform before it vanishes.
            if (wait && under && under.axis === 'blink' && target.solid !== false) {
              const uc = (((under.phase + under.blinkPhase) / (Math.PI * 2)) % 1 + 1) % 1;
              if (uc > 0.58) wait = false;
            }
            needJump = !wait;
          } else {
            needJump = true;
          }
        }
      }

      // Side-step rolling boulders when the floor is wide enough, otherwise jump them.
      const underWide = p.grounded ? solidSurfAt(d, p.x, p.z + 0.1, p.y + 0.45) : null;
      let strafing = false;
      let needRockJump = false;
      let forceJet = false;
      if (p.grounded) {
        for (const r of g.hazards) {
          if (r.type !== 'rock') continue;
          const dzR = r.z - p.z;
          if (Math.abs(r.x - p.x) < 1.75 && r.z > p.z - 1.2 && dzR < 5.5) {
            if (dzR < 3.2) {
              needRockJump = true;
            } else if (underWide && underWide.width >= 3.0) {
              targetX = r.x >= p.x ? underWide.minX + 0.4 : underWide.maxX - 0.4;
              strafing = true;
            }
          }
        }
      }

      if (p.grounded && !strafing) {
        for (const e of d.enemies) {
          if (!e.alive) continue;
          if (e.type === 'hog' && Math.abs(e.z - p.z) < 3.8 && Math.abs(e.x - p.x) < 1.7) needJump = true;
        }
      }
      if (p.grounded) {
        // Wide crusher gauntlets: hug the lane farthest from every crusher ahead.
        let safeCrusherLane = false;
        if (under && under.width >= 5.0) {
          const near = d.crushers.filter((c) => c.z > p.z - 0.5 && c.z - p.z < 12 && Math.abs(c.y - p.y) < 1.2);
          if (near.length) {
            let bestX = p.x, bestD = -1;
            for (let k = 0; k <= 14; k++) {
              const x = under.minX + 0.32 + ((under.maxX - under.minX - 0.64) * k) / 14;
              let md = 99;
              for (const c of near) md = Math.min(md, Math.abs(x - c.x));
              md -= Math.abs(x - p.x) * 0.004;
              if (md > bestD) { bestD = md; bestX = x; }
            }
            targetX = bestX;
            if (bestD >= 1.34) safeCrusherLane = true;
          }
        }
        // Wait out steam vents, then walk through when they drop.
        for (const v of d.vents) {
          const dz = v.z - p.z;
          if (dz > 0.1 && dz < 2.0 && Math.abs(v.x - p.x) < 1.5 && (v.active || v.warn)) { wait = true; needJump = false; }
        }
        // If no clear lane exists, time the piston and jet over the crushing head.
        if (!safeCrusherLane) {
          for (const c of d.crushers) {
            const dz = c.z - p.z;
            const laneX = dz > 2.2 ? targetX : p.x;
            if (dz > -0.3 && dz < 4.0 && Math.abs(c.x - laneX) < 1.28) {
              if (c.down || c.warn) { if (dz > 1.5) { wait = true; needJump = false; } }
              else if (dz < 2.6) { needJump = true; forceJet = true; }
            }
          }
        }
      }

      if (wait && under) targetX = clampN(targetX, under.minX + 0.45, under.maxX - 0.45);
      const dxT = targetX - p.x;
      let sx = clampN(dxT * 1.8, -0.8, 0.8);
      let stickZ = wait ? (p.grounded && p.vz > 0.3 ? -1 : 0) : 1;
      if (wait && p.grounded && p.vz > 0.3) sx = 0;
      if (!p.grounded && target) {
        // Aim straight at the nearest safe landing point on the target platform.
        const airX = clampN(p.x, target.minX + 0.6, target.maxX - 0.6);
        const airZ = target.zStart + Math.min(1.4, target.depth * 0.45);
        const ddx = airX - p.x, ddz = Math.max(0.5, airZ - p.z);
        sx = clampN(ddx / ddz, -1, 1);
        if (p.z > target.zEnd - 0.5) stickZ = -0.7;
        else if (p.z > target.zEnd - 0.95 && p.vz > 1) stickZ = 0;
      }
      g.setStick(-sx, stickZ);
      if (p.grounded && p.spinCooldown <= 0 && !p.dive) { g.pressSpin(); inc('spins'); }

      if (p.grounded && !wait) {
        if (needJump || needRockJump) {
          const lat = target ? Math.max(0, p.x < target.minX + 0.55 ? target.minX + 0.55 - p.x : p.x > target.maxX - 0.55 ? p.x - (target.maxX - 0.55) : 0) : 0;
          info.jumpGap = target ? Math.hypot(lat, Math.max(0, target.zStart - (under ? under.zEnd : p.z))) : 9;
          info.jumpRise = target ? target.top - p.y : 0;
          info.jetWanted = needJump && (info.jumpGap + Math.max(0, info.jumpRise) * 1.1 > 4.0);
          info.forceJet = forceJet;
          info.lockTarget = target || null;
          g.pressJump(); inc('jumps');
        }
      } else if (!p.grounded && p.jet && p.vy < 2.5) {
        if (info.jetWanted || info.forceJet || !target) {
          g.pressJump(); inc('jets');
          info.jetWanted = false; info.forceJet = false;
        }
      }
    };
    g.renderer.render = () => { window.__bot(g); };
  });

  let failed = 0;
  const only = Number(process.env.LEVEL) || null;
  const cap = Number(process.env.MAXWAIT) || 30000;
  const ids = only ? [only] : Array.from({length:28},(_,i)=>i+1);
  for (const id of ids) {
    await page.evaluate((id) => {
      const g = window.__bolt.game;
      g.clearInput();
      window.__botInfo = {};
      g.loadLevel(id, { lives: 60 });
      window.__botInfo.lastZ = g.player.z;
    }, id);
    let done = false;
    try {
      await page.waitForFunction(() => window.__bolt.game.state === 'complete', null, { timeout: cap, polling: 100 });
      done = true;
    } catch (e) {}
    const r = await page.evaluate(() => {
      const g = window.__bolt.game;
      return { state: g.state, name: g.d.def.name, deaths: g.player.deaths, lives: g.player.lives, z: +g.player.z.toFixed(1), goal: g.d.goal ? +g.d.goal.z.toFixed(1) : 'boss', bossHp: g.d.boss ? g.d.boss.hp : undefined, info: window.__botInfo, time: +g.elapsed.toFixed(1), par: g.d.parTime };
    });
    if (!done) failed++;
    if (only && !done) {
      const tr = await page.evaluate(() => window.__botInfo.traceAtDeath || window.__botInfo.trace);
      console.log('TRACE [z,x,y,vy,gr,jumpGap,jumpRise,jet,vz]');
      for (const row of tr) console.log(row.join(' '));
    }
    console.log(`${done ? 'OK  ' : 'FAIL'} #${String(id).padStart(2)} ${r.name.padEnd(20)} deaths=${r.deaths} lives=${r.lives} z=${r.z}/${r.goal}${r.bossHp !== undefined ? ' bossHp=' + r.bossHp : ''} jumps=${r.info.jumps || 0} jets=${r.info.jets || 0} time=${r.time}s par=${r.par}s`, r.info.deathsLog ? 'deaths:' + JSON.stringify(r.info.deathsLog) : '');
  }
  const pageErrors = errs.length;
  console.log(`\n${28 - failed}/28 stages completed by bot, page errors: ${pageErrors}`);
  if (pageErrors) console.log(errs.slice(0, 5).join('\n'));
  ok = failed === 0 && pageErrors === 0;
  await browser.close();
} catch (e) {
  console.error(e);
} finally {
  try { server.kill('SIGTERM'); } catch (e) {}
}
process.exit(ok ? 0 : 1);
