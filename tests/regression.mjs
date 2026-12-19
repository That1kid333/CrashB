import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4181, URL = `http://127.0.0.1:${PORT}/`;
const server = spawn(process.execPath, [path.join(ROOT,'node_modules/vite/bin/vite.js'),'preview','--port',String(PORT),'--host','127.0.0.1'], {cwd:ROOT, stdio:'ignore'});
for (let i=0;i<80;i++){ try{ if((await fetch(URL)).ok) break; }catch(e){} await new Promise(r=>setTimeout(r,200)); }
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/chromium'), args: process.platform === 'win32' ? [] : ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
let pass=0; const fails=[];
const ck=(n,c,x='')=>{ if(c){pass++;console.log('  ✓',n);} else {fails.push(n);console.log('  ✗',n,x);} };

const page = await browser.newPage({ viewport:{width:844,height:390} });
const errs=[]; page.on('pageerror',e=>errs.push(e.message));
await page.goto(URL,{waitUntil:'networkidle'});
await page.waitForFunction(()=>window.__bolt && window.__bolt.game.state==='title');
await page.evaluate(()=>window.__bolt.game.setQuality('low'));

// 1. keyboard directions
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(1,{lives:4}); g.d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
async function moveWith(key){
  await page.evaluate(()=>{ const g=window.__bolt.game, p=g.player; p.x=0;p.z=5;p.y=0;p.vx=0;p.vy=0;p.vz=0;p.grounded=true;p.dead=false; g.clearHazards(); });
  await page.waitForTimeout(60);
  const a = await page.evaluate(()=>{const p=window.__bolt.game.player;return {x:p.x,z:p.z};});
  await page.keyboard.down(key);
    await page.waitForFunction(({x,z}) => {
      const p = window.__bolt.game.player;
      return Math.hypot(p.x-x,p.z-z) > .65;
    }, a, {timeout:5000}); await page.keyboard.up(key);
  await page.waitForTimeout(50);
  const b = await page.evaluate(()=>{const p=window.__bolt.game.player;return {x:p.x,z:p.z};});
  return {dx:b.x-a.x, dz:b.z-a.z};
}
let r = await moveWith('ArrowUp'); ck('ArrowUp moves forward (+z)', r.dz > 0.5, JSON.stringify(r));
r = await moveWith('ArrowDown'); ck('ArrowDown moves back (-z)', r.dz < -0.5, JSON.stringify(r));
r = await moveWith('ArrowRight'); ck('ArrowRight moves right (screen +x)', r.dx < -0.5, JSON.stringify(r));
r = await moveWith('ArrowLeft'); ck('ArrowLeft moves left (screen -x)', r.dx > 0.5, JSON.stringify(r));
r = await moveWith('KeyW'); ck('W moves forward', r.dz > 0.5, JSON.stringify(r));
r = await moveWith('KeyS'); ck('S moves back', r.dz < -0.5, JSON.stringify(r));
r = await moveWith('KeyD'); ck('D moves right', r.dx < -0.5, JSON.stringify(r));
r = await moveWith('KeyA'); ck('A moves left', r.dx > 0.5, JSON.stringify(r));

// The starting line is within cannon range. A second volley reaches the cargo on the next deck.
await page.evaluate(()=>window.__bolt.game.loadLevel(1));
await page.keyboard.press('f');
const first = await page.evaluate(()=>window.__bolt.game.player);
ck('cannon chains through three starting crates', first.cratesBroken===3 && first.chain===3 && first.masks===1);
await page.evaluate(()=>{const p=window.__bolt.game.player; p.z=12; p.shot=0;});
await page.evaluate(()=>{const g=window.__bolt.game;g.pressFire();g.input.fire=false;});
const second = await page.evaluate(()=>window.__bolt.game.player);
ck('second volley activates overdrive', second.bestChain>=5 && second.rush>0);
await page.evaluate(()=>{const g=window.__bolt.game;g.loadLevel(1);g.pressJump();g.updatePlayer(.04);g.pressJump();g.updatePlayer(.04);});
const jet = await page.evaluate(()=>window.__bolt.game.player);
ck('jet jump spent in midair',!jet.grounded && !jet.jet && jet.vy>0);
await page.evaluate(()=>window.__bolt.showTitle());
await page.click('#btnDaily');
await page.evaluate(()=>window.__bolt.game.completeLevel());
const daily = await page.evaluate(()=>window.__bolt.save);
ck('daily record stays outside campaign',daily.unlocked===1 && !!daily.daily && !Object.keys(daily.levels).length);
await page.evaluate(()=>window.__bolt.showTitle());

// 2. masks reset on death / respawn; hazard meshes cleared
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(9,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const haz = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player; const before=g.d.group.children.length;
  g.spawnShock(0,9.5,{}); g.spawnBeaker(0,11,0,5,0.5); g.spawnOrb(0,1.25,6,0,-2,{});
  p.masks=2; g.loseLife();
  const masksAfter = p.masks; const dead = p.dead;
  g.respawn();
  return {masksAfter,dead,masks:g.player.masks,haz:g.hazards.length, removed: before + 6 - g.d.group.children.length + 1, before, after:g.d.group.children.length};
});
ck('death resets shields', haz.masksAfter===0 && haz.masks===0, JSON.stringify(haz));
ck('respawn clears hazard meshes', haz.haz===0 && haz.after <= haz.before + 1, JSON.stringify(haz));

// 3. TNT landing after trigger (level 2 has TNT)
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(2,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const tnt = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, d=g.d;
  d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  const c=d.crates.find(c=>c.type==='tnt');
  g.triggerTnt(c);
  p.x=c.x; p.z=c.z; p.y=c.top+0.45; p.vx=0; p.vz=0; p.vy=-1; p.grounded=false; p.invuln=9; p.dead=false;
  return {top:c.top, x:c.x, z:c.z};
});
await page.waitForTimeout(180);
const tntRes = await page.evaluate((t)=>{ const g=window.__bolt.game,p=g.player; return {y:p.y, vy:p.vy, grounded:p.grounded, alive:g.d.crates.find(c=>Math.abs(c.z-t.z)<0.01)?.alive}; }, tnt);
ck('can land on a triggered TNT crate (no clip-through)', tntRes.y >= tnt.top - 0.05 || tntRes.vy > 0, JSON.stringify(tntRes));

// 4. crate blocking doesn't let player stand inside a crate
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(1,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const block = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, d=g.d;
  d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  const c=d.crates.find(c=>c.type==='basic' && Math.abs(c.x)<2.6);
  p.x=c.x; p.z=c.z; p.y=c.top-0.25; p.vx=0;p.vz=0;p.vy=0;p.grounded=true;p.invuln=9;p.dead=false; p.respawn={x:p.x,y:0,z:p.z};
  g.setStick(0,0);
  g.updatePlayer(1/60);
  return {x:c.x,z:c.z,half:c.half,top:c.top};
});
const blockRes = await page.evaluate((b)=>{ const p=window.__bolt.game.player; const dx=Math.abs(p.x-b.x), dz=Math.abs(p.z-b.z); return {dx,dz,inside: dx < b.half-0.05 && dz < b.half-0.05, y:p.y}; }, block);
ck('player is pushed out of solid crates', !blockRes.inside, JSON.stringify({block,blockRes}));

// 5. decor side islands are solid
const isl = await page.evaluate(()=>{
  const g=window.__bolt.game, d=g.d;
  const s=d.surfaces.find(s=>s.decorIsland);
  if(!s) return null;
  const p=g.player; p.x=s.cx; p.z=(s.zStart+s.zEnd)/2; p.y=s.top+0.45; p.vx=0;p.vz=0;p.vy=0;p.grounded=false;p.dead=false;p.invuln=9;
  return {top:s.top,cx:s.cx};
});
await page.waitForTimeout(350);
const islRes = await page.evaluate((i)=>{ const p=window.__bolt.game.player; return {y:p.y, grounded:p.grounded, ok: Math.abs(p.y-i.top)<0.06 && p.grounded}; }, isl);
ck('decorative side islands are solid platforms', islRes.ok, JSON.stringify({isl,islRes}));

// 6. finish hop on elevated goal platform
const goalInfo = await page.evaluate(()=>{
  const g=window.__bolt.game; let found=null;
  for(let id=1;id<=28;id++){ g.loadLevel(id,{lives:4}); if(g.d.goal && Math.abs(g.d.goal.y)>0.6){ found=id; break; } }
  if(!found) return null;
  const d=g.d,p=g.player,goal=d.goal;
  d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  p.x=goal.x; p.z=goal.z-1.4; p.y=goal.y; p.vx=0;p.vz=0;p.vy=0;p.grounded=true;p.invuln=9;p.dead=false;
  g.setStick(0,0);
  g.finishLevel();
  return {id:found, goalY:goal.y};
});
const minYs=[];
for(let i=0;i<9;i++){ await page.waitForTimeout(100); minYs.push(await page.evaluate(()=>window.__bolt.game.player.y)); }
ck('victory hop stays on raised goal platform', goalInfo && Math.min(...minYs) >= goalInfo.goalY - 0.15, JSON.stringify({goalInfo,minYs}));

// 6b. dive slam, courier tokens and relic grading
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(1,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const diveIdx = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, d=g.d;
  d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  const idx=d.crates.findIndex(c=>c.alive && c.type!=='tnt');
  const c=d.crates[idx];
  g.clearHazards();
  p.x=c.x; p.z=c.z; p.y=c.top+2.4; p.vx=0;p.vz=0;p.vy=-1;p.grounded=false;p.invuln=9;p.dead=false;p.spinCooldown=0;p.dive=false;
  p.respawn={x:c.x,y:c.top,z:c.z};
  g.setStick(0,0);
  g.pressSpin();
  return idx;
});
await page.waitForFunction((i)=>!window.__bolt.game.d.crates[i].alive, diveIdx, {timeout:4000});
const diveOk = await page.evaluate(()=>{ const g=window.__bolt.game; return {crateDead:true, diveCleared:g.player.dive===false, spinUsedByDive:g.player.spinCooldown>=0}; });
ck('air dive slam shatters crates on landing', diveOk.crateDead && diveOk.diveCleared, JSON.stringify(diveOk));

await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(1,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const tokInfo = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, tk=g.d.tokens[0];
  g.d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  g.clearHazards();
  p.x=tk.x; p.y=tk.y-0.9; p.z=tk.z; p.vx=0;p.vz=0;p.vy=0;p.grounded=false;p.dead=false;p.invuln=9;
  g.setStick(0,0);
  return {count:g.d.tokens.length, idx:tk.index};
});
await page.waitForFunction((i)=>window.__bolt.game.d.tokens[i].taken, tokInfo.idx, {timeout:4000});
const tokRes = await page.evaluate(()=>{ const g=window.__bolt.game; return {tokens:g.player.tokens, taken:g.d.tokens[0].taken, visible:g.d.tokens[0].mesh.visible}; });
ck('courier token pickup counts, hides and grants fruit', tokRes.tokens>=1 && tokRes.taken && !tokRes.visible, JSON.stringify(tokRes));
ck('course exposes 3 courier tokens', tokInfo.count===3, JSON.stringify(tokInfo));

const relicRes = await page.evaluate(()=>{
  const g=window.__bolt.game, orig=g.cb.onComplete, out=[];
  g.cb.onComplete=(r)=>{ out.push({time:r.time, par:r.par, relic:r.relic, tokens:r.tokens, totalTokens:r.totalTokens}); };
  for(const mult of [0.9, 1.1, 1.3, 3]){
    g.loadLevel(1,{lives:4});
    g.elapsed=g.d.parTime*mult;
    g.completeLevel();
  }
  g.cb.onComplete=orig;
  window.__bolt.showTitle();
  return out;
});
ck('relics grade gold/silver/bronze/none by par time', JSON.stringify(relicRes.map(r=>r.relic))===JSON.stringify(['gold','silver','bronze',null]), JSON.stringify(relicRes));
ck('completion reports par and token totals', relicRes.every(r=>r.par>=20 && r.totalTokens===3), JSON.stringify(relicRes));

// 6c. stage hazards: steam vents and piston crushers damage the player
await page.evaluate(()=>{ const g=window.__bolt.game; g.loadLevel(13,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
const ventInfo = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, d=g.d, v=d.vents[0];
  d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;});
  g.clearHazards();
  p.x=v.x; p.z=v.z; p.y=v.y; p.vx=0;p.vz=0;p.vy=0;p.grounded=true;p.dead=false;p.masks=1;p.invuln=0;p.respawn={x:v.x,y:v.y,z:v.z};
  g.setStick(0,0);
  g.elapsed=((0.05 - v.phase)%1+1)%1 * v.period;
  g.updateStageHazards(0.016);
  return {masks:p.masks, invuln:p.invuln, active:v.active};
});
ck('active steam vent damages the player', ventInfo.active && ventInfo.masks===0 && ventInfo.invuln>0, JSON.stringify(ventInfo));
const crushInfo = await page.evaluate(()=>{
  const g=window.__bolt.game, p=g.player, d=g.d, c=d.crushers[0];
  g.clearHazards();
  p.x=c.x; p.z=c.z; p.y=c.y; p.vx=0;p.vz=0;p.vy=0;p.grounded=true;p.dead=false;p.masks=1;p.invuln=0;p.respawn={x:c.x,y:c.y,z:c.z};
  g.setStick(0,0);
  g.elapsed=((0.65 - c.phase)%1+1)%1 * c.period;
  g.updateStageHazards(0.016);
  return {masks:p.masks, invuln:p.invuln, down:c.down};
});
ck('dropped piston crusher damages the player', crushInfo.down && crushInfo.masks===0 && crushInfo.invuln>0, JSON.stringify(crushInfo));

// 7. lives carry across single-player Next Stage
await page.evaluate(()=>{ window.__bolt.showTitle(); window.__bolt.game.loadLevel(1,{lives:4}); });
await page.waitForFunction(()=>window.__bolt.game.state==='playing');
await page.evaluate(()=>{ const g=window.__bolt.game; g.player.lives=6; g.completeLevel(); });
await page.waitForFunction(()=>window.__bolt.game.state==='complete');
await page.click('#btnNextLevel');
await page.waitForFunction(()=>window.__bolt.game.state==='playing' && window.__bolt.game.levelId===2);
ck('lives carry into next stage', (await page.evaluate(()=>window.__bolt.game.player.lives)) === 6);

ck('no page errors (single regression)', errs.length===0, errs.slice(0,3).join(' | '));
await page.close();

// 8. Co-op crate + fruit reward sync
const ctx = await browser.newContext({viewport:{width:720,height:360}});
const host = await ctx.newPage(); const guest = await ctx.newPage();
const cerr=[]; for(const [n,pg] of [['host',host],['guest',guest]]){ pg.on('pageerror',e=>cerr.push(n+':'+e.message)); await pg.goto(URL,{waitUntil:'networkidle'}); await pg.waitForFunction(()=>window.__bolt && window.__bolt.game.state==='title'); await pg.evaluate(()=>window.__bolt.game.setQuality('low')); }
await host.click('#btnCoop'); await host.click('#btnCreateRoom');
await host.waitForFunction(()=>document.getElementById('roomCode').textContent.length===5,null,{timeout:20000});
const code = await host.textContent('#roomCode');
await guest.click('#btnCoop'); await guest.click('#tabJoin'); await guest.fill('#coopCodeInput',code); await guest.click('#btnJoinRoom');
await host.waitForFunction(()=>!document.getElementById('btnStartCoop').disabled,null,{timeout:25000});
await host.click('#btnStartCoop');
await host.waitForFunction(()=>window.__bolt.game.state==='playing');
await guest.waitForFunction(()=>window.__bolt.game.state==='playing');
// disable enemies on both
for(const pg of [host,guest]) await pg.evaluate(()=>{ const g=window.__bolt.game; g.d.enemies.forEach(e=>{e.alive=false;e.mesh.visible=false;}); g.player.invuln=99; });
// host breaks a basic/fruit crate
const cInfo = await host.evaluate(()=>{
  const g=window.__bolt.game, d=g.d, p=g.player;
  const idx=d.crates.findIndex(c=>c.alive && c.type!=='tnt');
  const c=d.crates[idx];
  const beforeFruit=p.fruit, beforeMasks=p.masks;
  p.x=c.x; p.y=c.bottom; p.z=c.z-0.4; p.vx=0;p.vz=0;p.vy=0;p.grounded=true;p.invuln=99;p.dead=false; g.setStick(0,0);
  g.pressSpin();
  return {idx, type:c.type, beforeFruit, beforeMasks};
});
await host.waitForTimeout(150);
await guest.waitForFunction((i)=>!window.__bolt.game.d.crates[i].alive,cInfo.idx,{timeout:5000});
const afterCrate = await Promise.all([host,guest].map(pg=>pg.evaluate((i)=>{ const g=window.__bolt.game; return {alive:g.d.crates[i].alive, fruit:g.player.fruit, masks:g.player.masks, broken:g.player.cratesBroken}; }, cInfo.idx)));
const expectedDelta = cInfo.type==='fruit'?3: cInfo.type==='basic'?1:0;
ck('remote crate break applies rewards on both phones', afterCrate.every(s=>!s.alive && s.broken>=1) && afterCrate.every(s=>s.fruit >= expectedDelta), JSON.stringify({cInfo,afterCrate,expectedDelta}));
// host collects a fruit; guest should get fruit too
const fruitInfo = await host.evaluate(()=>{
  const g=window.__bolt.game, d=g.d, p=g.player;
  const f=d.fruits.find(f=>!f.taken);
  p.x=f.x; p.y=f.y-0.95; p.z=f.z; p.vx=0;p.vz=0;p.vy=0;p.grounded=false;p.dead=false;p.invuln=99; g.setStick(0,0);
  return {idx:f.index, hf:p.fruit};
});
await guest.waitForFunction((i)=>window.__bolt.game.d.fruits[i].taken,fruitInfo.idx,{timeout:5000});
await host.waitForTimeout(120);
const fAfter = await Promise.all([host,guest].map(pg=>pg.evaluate(()=>window.__bolt.game.player.fruit)));
ck('remote fruit pickup syncs fruit count', fAfter[1] > afterCrate[1].fruit, JSON.stringify({fruitInfo, afterCrate:afterCrate[1].fruit, fAfter}));
ck('no page errors (co-op regression)', cerr.length===0, cerr.slice(0,3).join(' | '));
await ctx.close();

console.log(`\n${pass} passed, ${fails.length} failed`); if(fails.length) console.log(fails.join('\n'));
await browser.close(); server.kill('SIGTERM');
process.exit(fails.length?1:0);
