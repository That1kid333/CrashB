import './style.css';
import { Game } from './game.js';
import { AudioEngine } from './audio.js';
import { LEVELS, ISLANDS, dailyStage, getLevel, levelsOfIsland } from './levels.js';
import { Net, makeRoomCode, normalizeCode } from './net.js';

const SAVE_KEY = 'boltbound_save_v1';
let dailyDay = null;
const defaultSave = () => ({
  unlocked: 1,
  levels: {},
  settings: { music: true, sfx: true, quality: 'auto', touch: 'auto' },
});
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const d = JSON.parse(raw);
    const base = defaultSave();
    return {
      ...base, ...d,
      levels: d.levels && typeof d.levels === 'object' ? d.levels : {},
      settings: { ...base.settings, ...(d.settings || {}) },
    };
  } catch (e) { return defaultSave(); }
}
let save = loadSave();
function persist() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
}

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const audio = new AudioEngine();
audio.setMusic(save.settings.music);
audio.setSfx(save.settings.sfx);

const net = new Net();
let coopSession = null; // { role, code, levelId }
let lastResults = null;
let currentIsland = 1;
let coopTab = 'host';
let bannerTimer = null;
let toastTimer = null;
let hudCache = {};
let loadingTimer = null;

// ── Game + callbacks ──
const game = new Game(canvas, audio, {
  onLevelStart(def, d) {
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    hideScreens();
    hideOverlays();
    $('loadingVeil').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('pauseTitle').textContent = def.name;
    hudCache = {};
    const coop = game.coop;
    $('coopBadge').classList.toggle('hidden', !coop);
    if (coop) $('coopBadgeText').textContent = `CO-OP · ${coop.role === 'host' ? 'HOST' : 'GUEST'}`;
    showBanner(def);
    lastResults = null;
  },
  onHud(st) { updateHud(st); },
  onBoss(info) { updateBossHud(info); },
  onComplete(results) { handleComplete(results); },
  onGameOver(info) { handleGameOver(info); },
  onToast(text) { showToast(text); },
});

function hideScreens() {
  for (const id of ['titleScreen', 'mapScreen', 'coopScreen']) $(id).classList.add('hidden');
}
function hideOverlays() {
  for (const id of ['pauseScreen', 'completeScreen', 'gameoverScreen', 'howModal', 'settingsModal']) $(id).classList.add('hidden');
}
function isCoopActive() {
  return Boolean(game.coop && game.coop.net && game.coop.net.isConnected);
}

function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '0:00';
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function showBanner(def) {
  const kicker = dailyDay !== null ? 'DAILY RUN' : def.isBoss ? `BOSS · WORLD ${def.island}` : `WORLD ${def.island} · STAGE ${def.id} OF ${LEVELS.length}`;
  $('bannerKicker').textContent = kicker;
  $('bannerTitle').textContent = def.name;
  const el = $('levelBanner');
  el.classList.add('show');
  if (bannerTimer) clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 2300);
}

function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}

// ── HUD ──
function updateHud(st) {
  if (!st) return;
  const combo = st.rush > 0 ? 'OVERDRIVE  ' + Math.ceil(st.rush) + 's' : st.chain > 1 ? st.chain + '× CHAIN' : '';
  if (combo !== hudCache.combo) {
    $('combo').textContent = combo;
    hudCache.combo = combo;
  }
  if (hudCache.fruit !== st.fruit) { hudCache.fruit = st.fruit; $('hud-fruit').textContent = st.fruit; }
  if (hudCache.lives !== st.lives) { hudCache.lives = st.lives; $('hud-lives').textContent = st.lives; }
  if (hudCache.masks !== st.masks) {
    hudCache.masks = st.masks;
    let html = '';
    for (let i = 0; i < 3; i++) html += `<svg class="icon mask${i < st.masks ? ' on' : ''}"><use href="#i-mask"/></svg>`;
    $('hud-masks').innerHTML = html;
  }
  if (hudCache.crates !== st.crates || hudCache.totalCrates !== st.totalCrates) {
    hudCache.crates = st.crates; hudCache.totalCrates = st.totalCrates;
    $('hud-crates').textContent = `${st.crates}/${st.totalCrates}`;
  }
  const t = fmtTime(st.time);
  if (hudCache.time !== t) { hudCache.time = t; $('hud-time').textContent = t; }
  const pct = Math.round(Math.max(0, Math.min(1, st.progress)) * 200);
  if (hudCache.pct !== pct) { hudCache.pct = pct; $('hud-progress-fill').style.width = `${pct / 2}%`; }
}

function updateBossHud(info) {
  const bar = $('bossBar');
  if (!info) { bar.classList.add('hidden'); return; }
  bar.classList.remove('hidden');
  $('bossName').textContent = info.name;
  $('bossTitle').textContent = info.title || '';
  const pct = Math.max(0, Math.min(1, info.hp / info.maxHp)) * 100;
  $('bossFill').style.width = `${pct}%`;
}

// ── Title ──
function showTitle() {
  dailyDay = null;
  closeNet();
  coopSession = null;
  hideOverlays();
  hideScreens();
  $('hud').classList.add('hidden');
  $('loadingVeil').classList.add('hidden');
  $('titleScreen').classList.remove('hidden');
  $('playText').textContent = save.unlocked > 1 ? 'CONTINUE' : 'PLAY';
  const gems = Object.values(save.levels).filter((r) => r && r.gem).length;
  $('titleProgress').textContent = save.unlocked > 1
    ? `Stage ${Math.min(save.unlocked, LEVELS.length)} / ${LEVELS.length} · ${gems} gem${gems === 1 ? '' : 's'} collected`
    : `28 stages  ·  3 worlds  ·  4 bosses`;
  game.showAttract();
  audio.setTheme('beach');
  audio.sfx('back');
}

// ── Stage map ──
function islandOfUnlocked() {
  const lvl = getLevel(Math.min(save.unlocked, LEVELS.length));
  return lvl ? lvl.island : 1;
}
function showMap(island) {
  dailyDay = null;
  if (game.state !== 'title') game.showAttract();
  hideScreens();
  hideOverlays();
  $('hud').classList.add('hidden');
  $('mapScreen').classList.remove('hidden');
  currentIsland = island || islandOfUnlocked();
  audio.sfx('select');
  renderMap();
}
function renderMap() {
  const tabsEl = $('islandTabs');
  tabsEl.innerHTML = '';
  for (const isl of ISLANDS) {
    const levels = levelsOfIsland(isl.id);
    const first = levels[0];
    const locked = save.unlocked < first.id;
    const tab = document.createElement('button');
    tab.className = `island-tab${isl.id === currentIsland ? ' active' : ''}${locked ? ' locked' : ''}`;
    tab.innerHTML = `<span class="num">${isl.id}</span><span>${isl.name}</span>`;
    tab.addEventListener('click', () => { currentIsland = isl.id; audio.sfx('select'); renderMap(); });
    tabsEl.appendChild(tab);
  }
  const isl = ISLANDS.find((i) => i.id === currentIsland) || ISLANDS[0];
  const levels = levelsOfIsland(isl.id);
  const unlockedCount = levels.filter((l) => l.id <= save.unlocked).length;
  const gems = levels.filter((l) => save.levels[l.id]?.gem).length;
  const banner = $('islandBanner');
  $('mapScreen').style.setProperty('--sky', 'url(/sky' + isl.id + '.webp)');
  banner.style.borderColor = isl.accent + '88';
  banner.innerHTML = `<div><div class="ib-name" style="color:${isl.color}">${isl.name}</div><div class="ib-sub">${isl.subtitle}</div></div><div class="ib-count">${unlockedCount}/${levels.length} open · ${gems}/${levels.filter(l => !l.isBoss).length} gems</div>`;
  $('mapProgressLabel').textContent = `Stage ${Math.min(save.unlocked, LEVELS.length)} of ${LEVELS.length} unlocked`;

  const grid = $('levelGrid');
  grid.innerHTML = '';
  for (const def of levels) {
    const locked = def.id > save.unlocked;
    const rec = save.levels[def.id];
    const card = document.createElement('button');
    card.className = `level-card${locked ? ' locked' : ''}${def.isBoss ? ' boss' : ''}`;
    card.style.setProperty('--card-accent', def.isBoss ? '#ff6a3c' : isl.accent);
    card.setAttribute('aria-label', `Stage ${def.id}: ${def.name}${locked ? ' (locked)' : ''}`);
    let meta = '';
    if (rec && rec.best != null) meta += `<span class="lc-time">BEST ${fmtTime(rec.best)}</span>`;
    if (rec && rec.gem) meta += `<span class="gem-dot"><svg class="icon"><use href="#i-gem"/></svg>GEM</span>`;
    if (rec && rec.relic) meta += `<span class="relic-dot ${rec.relic}">${rec.relic[0].toUpperCase()} RELIC</span>`;
    if (rec && rec.tokens) meta += `<span class="tok-dot">◆ ${rec.tokens}/3</span>`;
    if (locked) meta = '<span>LOCKED</span>';
    if (!locked && !rec) meta = '<span>PLAY →</span>';
    card.innerHTML = `
      <div class="lc-top"><span class="lc-num">${def.id}</span>${def.isBoss ? '<span class="lc-tag">BOSS</span>' : ''}</div>
      <span class="lc-name">${def.name}</span>
      <div class="lc-meta">${meta}</div>
      ${locked ? '<svg class="lc-lock"><use href="#i-lock"/></svg>' : ''}
    `;
    if (!locked) {
      card.addEventListener('click', () => {
        audio.sfx('select');
        startSingle(def.id);
      });
    }
    grid.appendChild(card);
  }
}

function startSingle(levelId, lives = 4, day = null) {
  dailyDay = day;
  closeNet();
  coopSession = null;
  hideOverlays();
  audio.sfx('select');
  game.loadLevel(levelId, { lives: lives ?? 4 });
}

// ── Level complete / game over / pause ──
function handleComplete(results) {
  lastResults = results;
  const def = results.def;
  const daily = dailyDay !== null;
  const prev = (daily ? save.daily?.day === dailyDay && save.daily : save.levels[def.id]) || {};
  const relicRank = { bronze: 1, silver: 2, gold: 3 };
  const bestRelic = (relicRank[results.relic] || 0) > (relicRank[prev.relic] || 0) ? results.relic : (prev.relic || null);
  const record = {
    gem: Boolean(prev.gem || results.gem),
    best: prev.best != null ? Math.min(prev.best, results.time) : results.time,
    fruit: Math.max(prev.fruit || 0, results.fruit),
    crates: Math.max(prev.crates || 0, results.crates),
    relic: bestRelic,
    tokens: Math.max(prev.tokens || 0, results.tokens || 0),
  };
  if (daily) save.daily = {day:dailyDay,...record};
  else save.levels[def.id] = record;
  const prevUnlocked = save.unlocked;
  if (!daily && def.id + 1 > save.unlocked && def.id + 1 <= LEVELS.length) save.unlocked = def.id + 1;
  persist();

  $('btnShare').textContent = 'SHARE RUN';
  $('chainResult').textContent = 'BEST CHAIN ' + results.bestChain + '× · ' + results.deaths + ' FALLS · TOKENS ' + (results.tokens || 0) + '/' + (results.totalTokens || 0);
  $('completeKicker').textContent = daily ? 'DAILY RUN  ·  BEST ' + record.best.toFixed(2) + 's' : results.isBoss ? 'BOSS DEFEATED' : 'STAGE CLEAR';
  $('completeTitle').textContent = def.name;
  $('statTime').textContent = results.time.toFixed(2) + 's';
  $('statFruit').textContent = results.fruit;
  $('statCrates').textContent = results.isBoss ? '—' : `${results.crates}/${results.totalCrates}`;
  $('statLives').textContent = results.lives;

  const gemWrap = $('gemWrap');
  if (results.isBoss) {
    gemWrap.classList.add('hidden');
  } else {
    gemWrap.classList.remove('hidden');
    gemWrap.classList.toggle('none', !results.gem);
    $('gemLabel').textContent = results.gem
      ? 'GEM EARNED'
      : `BREAK ALL ${results.totalCrates} CRATES FOR THE GEM`;
  }
  const relicWrap = $('relicWrap');
  if (relicWrap) {
    relicWrap.className = 'gem-wrap relic-wrap' + (results.relic ? ' ' + results.relic : ' none');
    $('relicLabel').textContent = results.relic
      ? `${results.relic.toUpperCase()} RELIC · PAR ${fmtTime(results.par)}`
      : `BEAT ${fmtTime(Math.ceil((results.par || 60) * 1.42))} FOR A BRONZE RELIC`;
  }
  const unlock = $('completeUnlock');
  if (save.unlocked > prevUnlocked && def.id < LEVELS.length) {
    const nextDef = getLevel(save.unlocked);
    unlock.textContent = `STAGE ${nextDef.id} UNLOCKED — ${nextDef.name.toUpperCase()}`;
    unlock.classList.remove('hidden');
  } else if (def.id === LEVELS.length) {
    unlock.textContent = 'YOU BEAT EVERY STAGE!';
    unlock.classList.remove('hidden');
  } else {
    unlock.classList.add('hidden');
  }
  configureCompleteButtons(results);
  $('completeScreen').classList.remove('hidden');
  $('hud').classList.add('hidden');
}

function configureCompleteButtons(results) {
  const coopOn = isCoopActive();
  const def = results?.def;
  const next = def && dailyDay === null ? getLevel(def.id + 1) : null;
  $('coopWait').classList.add('hidden');
  $('completeButtons').classList.remove('hidden');
  $('btnToMap').textContent = coopOn ? 'LEAVE ROOM' : 'STAGE MAP';
  if (coopOn && game.coop.role === 'guest') {
    $('btnNextLevel').classList.add('hidden');
    $('btnReplay').classList.add('hidden');
    $('coopWait').classList.remove('hidden');
  } else {
    $('btnNextLevel').classList.toggle('hidden', !next);
    $('btnNextLevel').disabled = !next;
    $('btnNextLevel').textContent = 'NEXT STAGE';
    $('btnReplay').classList.remove('hidden');
    $('btnReplay').textContent = 'REPLAY';
  }
}

function handleGameOver(info) {
  hideOverlays();
  $('gameoverScreen').classList.remove('hidden');
}

function pauseGame() {
  if (game.state !== 'playing') return;
  $('btnRestart').classList.toggle('hidden', game.coop?.role === 'guest');
  game.pause();
  audio.sfx('select');
  $('pauseScreen').classList.remove('hidden');
  $('pauseTitle').textContent = getLevel(game.levelId)?.name || '';
}
function resumeGame() {
  if (game.state !== 'paused') return;
  audio.sfx('back');
  $('pauseScreen').classList.add('hidden');
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
  game.resume();
}
function restartLevel() {
  $('pauseScreen').classList.add('hidden');
  if (isCoopActive() && game.coop.role === 'host') {
    net.send({ t: 'start', levelId: game.levelId, lives: 4 });
    startCoopLevel(game.levelId, { lives: 4 }, 'host');
  } else if (isCoopActive()) {
    showToast('WAITING FOR HOST…');
  } else {
    audio.sfx('select');
    game.restart();
  }
}
function quitToMap() {
  if (game.coop || coopSession) {
    if (net.isConnected) net.send({ t: 'leave' });
    net.close();
    coopSession = null;
    game.coop = null;
  }
  $('pauseScreen').classList.add('hidden');
  $('completeScreen').classList.add('hidden');
  $('hud').classList.add('hidden');
  game.showAttract();
  showMap();
}

// ── Co-op lobby ──
function setHostStatus(text, cls = '') {
  const el = $('hostStatus');
  el.textContent = text;
  el.className = `room-status${cls ? ' ' + cls : ''}`;
}
function setJoinStatus(text, cls = '') {
  const el = $('joinStatus');
  el.textContent = text;
  el.className = `room-status${cls ? ' ' + cls : ''}`;
}
function openCoop() {
  dailyDay = null;
  closeNet();
  coopSession = null;
  hideScreens();
  hideOverlays();
  $('hud').classList.add('hidden');
  if (game.state !== 'title') game.showAttract();
  $('coopScreen').classList.remove('hidden');
  populateCoopLevels();
  resetCoopUI();
  setCoopTab('host');
  audio.sfx('select');
}
function populateCoopLevels() {
  const sel = $('coopLevelSelect');
  sel.innerHTML = '';
  for (const def of LEVELS) {
    if (def.id > save.unlocked) continue;
    const opt = document.createElement('option');
    opt.value = def.id;
    opt.textContent = `Stage ${def.id} · ${def.name}${def.isBoss ? ' (BOSS)' : ''}`;
    sel.appendChild(opt);
  }
  sel.value = String(Math.min(save.unlocked, LEVELS.length));
}
function resetCoopUI() {
  $('hostRoom').classList.add('hidden');
  $('roomCode').textContent = '-----';
  setHostStatus('Waiting for your friend…');
  $('btnCreateRoom').disabled = false;
  $('btnStartCoop').disabled = true;
  $('coopLevelSelect').disabled = false;
  $('btnJoinRoom').disabled = false;
  $('coopCodeInput').disabled = false;
  $('coopCodeInput').value = '';
  setJoinStatus('Ask your friend for their 5-character code.');
}
function setCoopTab(tab) {
  coopTab = tab;
  $('tabHost').classList.toggle('active', tab === 'host');
  $('tabJoin').classList.toggle('active', tab === 'join');
  $('coopHostPanel').classList.toggle('hidden', tab !== 'host');
  $('coopJoinPanel').classList.toggle('hidden', tab !== 'join');
}

function wireNetHandlers() {
  net.onMessage = onNetMessage;
  net.onPeerOpen = () => {
    if (!coopSession) return;
    if (net.role === 'host') {
      setHostStatus('Room ready — share the code with your friend.');
    }
  };
  net.onOpen = () => {
    audio.unlock();
    if (!coopSession) return;
    if (net.role === 'host') {
      setHostStatus('Friend joined! Ready when you are.', 'ok');
      $('btnStartCoop').disabled = false;
      audio.sfx('unlock');
    } else {
      setJoinStatus('Connected! Waiting for host to start…', 'ok');
      audio.sfx('unlock');
    }
  };
  net.onClose = () => {
    if (coopSession && coopTab === 'host' && $('coopScreen').classList.contains('hidden') === false) {
      setHostStatus('Friend disconnected — waiting…');
      $('btnStartCoop').disabled = true;
      return;
    }
    if (!coopSession) return;
    if (!$('coopScreen').classList.contains('hidden')) {
      if (net.role === 'guest') {
        setJoinStatus('Disconnected from host.', 'err');
        $('btnJoinRoom').disabled = false;
        $('coopCodeInput').disabled = false;
      }
      return;
    }
    handleRemoteDisconnect();
  };
  net.onError = (err) => {
    const type = err?.type || 'error';
    if (!$('coopScreen').classList.contains('hidden')) {
      if (net.role === 'host') {
        const msg = type === 'unavailable-id'
          ? 'That code is busy — tap Create Room again.'
          : type === 'network' || type === 'server-error' || type === 'timeout'
            ? 'Matchmaking service unavailable. Check your internet and try again.'
            : 'Connection error. Try again.';
        setHostStatus(msg, 'err');
        $('btnCreateRoom').disabled = false;
      } else {
        let msg = "Couldn't connect. Try again.";
        if (type === 'peer-unavailable') msg = 'No room found with that code.';
        else if (type === 'timeout') msg = "Couldn't reach your friend. Check the code and try again.";
        else if (type === 'network' || type === 'server-error') msg = 'Matchmaking service unavailable. Check your internet.';
        setJoinStatus(msg, 'err');
        $('btnJoinRoom').disabled = false;
        $('coopCodeInput').disabled = false;
      }
    }
  };
}

function createRoom() {
  if (!net || $('btnCreateRoom').disabled) return;
  const levelId = Number($('coopLevelSelect').value);
  const code = makeRoomCode();
  coopSession = { role: 'host', code, levelId };
  $('coopLevelSelect').disabled = true;
  $('btnCreateRoom').disabled = true;
  $('btnStartCoop').disabled = true;
  $('roomCode').textContent = code;
  $('btnInvite').textContent = 'SHARE INVITE';
  $('hostRoom').classList.remove('hidden');
  $('hostRoom').scrollIntoView({block:'nearest'});
  setHostStatus('Creating room…');
  wireNetHandlers();
  net.host(code);
}

function joinRoom() {
  if ($('btnJoinRoom').disabled) return;
  const code = normalizeCode($('coopCodeInput').value);
  $('coopCodeInput').value = code;
  if (code.length !== 5) {
    setJoinStatus('Enter the 5-character room code.', 'err');
    return;
  }
  coopSession = { role: 'guest', code, levelId: null };
  $('btnJoinRoom').disabled = true;
  $('coopCodeInput').disabled = true;
  setJoinStatus('Connecting to room…');
  wireNetHandlers();
  net.join(code);
}

function leaveCoopLobby() {
  closeNet();
  coopSession = null;
  hideScreens();
  $('titleScreen').classList.remove('hidden');
  if (game.state !== 'title') game.showAttract();
}

function startCoopLevel(levelId, opts, role) {
  hideScreens();
  hideOverlays();
  $('loadingVeil').classList.add('hidden');
  audio.sfx('select');
  game.loadLevel(levelId, { lives: opts?.lives ?? 4, coop: { role, net } });
}

function onNetMessage(msg) {
  if (!msg || typeof msg !== 'object') return;
  if (msg.t === 'start') {
    if (net.role === 'guest' && coopSession) {
      coopSession.levelId = msg.levelId;
      startCoopLevel(msg.levelId, { lives: msg.lives ?? 4 }, 'guest');
    }
    return;
  }
  if (msg.t === 'leave') {
    handleRemoteDisconnect();
    return;
  }
  if (msg.t === 'ping') return;
  game.handleNetMessage(msg);
}

function handleRemoteDisconnect() {
  const wasInLevel = game.state === 'playing' || game.state === 'paused' || game.state === 'complete' || game.state === 'gameover';
  if (wasInLevel) {
    game.handleDisconnect();
    if (game.state === 'complete' && lastResults) configureCompleteButtons(lastResults);
    if (game.state === 'paused') {
      $('btnRestart').classList.remove('hidden');
    }
    net.close();
    coopSession = null;
  } else if (!$('coopScreen').classList.contains('hidden')) {
    if (net.role === 'host') {
      setHostStatus('Friend disconnected — waiting…');
      $('btnStartCoop').disabled = true;
    } else {
      setJoinStatus('Host left the room.', 'err');
      $('btnJoinRoom').disabled = false;
      $('coopCodeInput').disabled = false;
    }
    net.close();
    if (net.role !== 'host' && net.role !== 'guest') coopSession = null;
  }
}

function closeNet() {
  net.onMessage = null;
  net.onOpen = null;
  net.onClose = null;
  net.onError = null;
  net.onPeerOpen = null;
  net.close();
}

// ── Game over buttons ──
$('btnRetry').addEventListener('click', () => {
  audio.sfx('select');
  startSingle(game.levelId, 4, dailyDay);
});
$('btnGameoverMap').addEventListener('click', () => {
  if (isCoopActive()) { quitToMap(); } else { audio.sfx('back'); showMap(); }
});

// ── Pause buttons ──
$('btnResume').addEventListener('click', resumeGame);
$('btnRestart').addEventListener('click', restartLevel);
$('btnQuit').addEventListener('click', quitToMap);
$('btnPauseSettings').addEventListener('click', () => openSettings());

// ── Complete buttons ──
$('btnNextLevel').addEventListener('click', () => {
  const res = lastResults;
  if (!res) return;
  const next = getLevel(res.def.id + 1);
  if (!next) return;
  if (isCoopActive()) {
    if (game.coop.role !== 'host') return;
    net.send({ t: 'start', levelId: next.id, lives: res.lives });
    startCoopLevel(next.id, { lives: res.lives }, 'host');
  } else {
    audio.sfx('select');
    startSingle(next.id, res.lives);
  }
});
$('btnReplay').addEventListener('click', () => {
  const res = lastResults;
  if (!res) return;
  if (isCoopActive()) {
    if (game.coop.role !== 'host') return;
    net.send({ t: 'start', levelId: res.def.id, lives: 4 });
    startCoopLevel(res.def.id, { lives: 4 }, 'host');
  } else {
    audio.sfx('select');
    startSingle(res.def.id, 4, dailyDay);
  }
});
$('btnToMap').addEventListener('click', () => {
  if (isCoopActive() || (coopSession && game.coop)) {
    quitToMap();
  } else {
    audio.sfx('back');
    showMap();
  }
});

// ── Title / map / coop buttons ──
$('btnDaily').addEventListener('click', () => {
  const day = Math.floor(Date.now()/86400000);
  startSingle(dailyStage(day).id, 4, day);
});
$('btnShare').addEventListener('click', async () => {
  const r = lastResults;
  if (!r) return;
  const label = dailyDay !== null ? 'Daily ' + new Date(dailyDay*86400000).toISOString().slice(0,10) : 'Stage ' + r.def.id;
  const text = 'Boltbound · ' + label + ' · ' + r.def.name + ' in ' + r.time.toFixed(2) + 's · ' + r.bestChain + '× chain' + (r.relic ? ' · ' + r.relic.toUpperCase() + ' RELIC' : '') + ' · ' + (r.tokens || 0) + '/' + (r.totalTokens || 0) + ' tokens. Can you beat it?';
  const url = location.origin + '/';
  await shareRun('btnShare', text, url);
});

$('btnInvite').addEventListener('click', () => {
  if (!coopSession?.code) return;
  const code = coopSession.code;
  shareRun('btnInvite','Join my Boltbound run! Room ' + code, location.origin + '/?room=' + code);
});

async function shareRun(button, text, url) {
  try {
    if (navigator.share) await navigator.share({title:'Boltbound',text,url});
    else {
      await navigator.clipboard.writeText(text + ' ' + url);
      $(button).textContent = 'COPIED!';
    }
  } catch (err) {
    if (err.name !== 'AbortError') window.prompt('Copy link',text + ' ' + url);
  }
}
$('btnPlay').addEventListener('click', () => { audio.sfx('select'); showMap(); });
$('btnCoop').addEventListener('click', openCoop);
$('btnHow').addEventListener('click', () => { audio.sfx('select'); $('howModal').classList.remove('hidden'); });
$('btnHowClose').addEventListener('click', () => { audio.sfx('back'); $('howModal').classList.add('hidden'); });
$('btnSettings').addEventListener('click', openSettings);
$('btnMapSettings').addEventListener('click', openSettings);
$('btnMapBack').addEventListener('click', showTitle);
$('btnCoopBack').addEventListener('click', leaveCoopLobby);
$('tabHost').addEventListener('click', () => { audio.sfx('select'); setCoopTab('host'); });
$('tabJoin').addEventListener('click', () => { audio.sfx('select'); setCoopTab('join'); });
$('btnCreateRoom').addEventListener('click', createRoom);
$('btnJoinRoom').addEventListener('click', joinRoom);
$('coopCodeInput').addEventListener('input', (e) => {
  e.target.value = normalizeCode(e.target.value);
});
$('coopCodeInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); joinRoom(); }
});
$('btnStartCoop').addEventListener('click', () => {
  if (!coopSession || coopSession.role !== 'host' || !net.isConnected) return;
  const levelId = coopSession.levelId ?? Number($('coopLevelSelect').value);
  audio.sfx('select');
  net.send({ t: 'start', levelId, lives: 4 });
  startCoopLevel(levelId, { lives: 4 }, 'host');
});

// ── Settings ──
function applySettings() {
  const s = save.settings;
  audio.setMusic(s.music);
  audio.setSfx(s.sfx);
  game.setQuality(s.quality);
  document.body.classList.remove('touch-auto', 'touch-on', 'touch-off');
  document.body.classList.add(`touch-${s.touch}`);
  document.body.classList.toggle('quality-low', s.quality === 'low');
  updateSettingsUI();
}
function updateSettingsUI() {
  const s = save.settings;
  const setToggle = (el, on) => {
    el.textContent = on ? 'ON' : 'OFF';
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  };
  setToggle($('setMusic'), s.music);
  setToggle($('setSfx'), s.sfx);
  for (const b of $('setTouch').querySelectorAll('button')) b.classList.toggle('active', b.dataset.v === s.touch);
  for (const b of $('setQuality').querySelectorAll('button')) b.classList.toggle('active', b.dataset.v === s.quality);
}
function openSettings() {
  updateSettingsUI();
  $('settingsModal').classList.remove('hidden');
  audio.sfx('select');
}
function closeSettings() {
  $('settingsModal').classList.add('hidden');
  audio.sfx('back');
  persist();
}
$('btnSettingsClose').addEventListener('click', closeSettings);
$('setMusic').addEventListener('click', () => {
  save.settings.music = !save.settings.music;
  audio.unlock();
  audio.setMusic(save.settings.music);
  updateSettingsUI();
  persist();
});
$('setSfx').addEventListener('click', () => {
  save.settings.sfx = !save.settings.sfx;
  audio.unlock();
  audio.setSfx(save.settings.sfx);
  audio.sfx('select');
  updateSettingsUI();
  persist();
});
$('setTouch').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  save.settings.touch = b.dataset.v;
  applySettings();
  persist();
  audio.sfx('select');
});
$('setQuality').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  save.settings.quality = b.dataset.v;
  applySettings();
  persist();
  audio.sfx('select');
});

// ── Touch controls ──
const joy = $('joystick');
const knob = $('joystickKnob');
let joyId = null;
let joyCenter = { x: 0, y: 0 };
function joyStart(e) {
  if (joyId !== null) return;
  e.preventDefault();
  joyId = e.pointerId;
  try { joy.setPointerCapture(e.pointerId); } catch (err) {}
  const r = joy.getBoundingClientRect();
  joyCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  joyMove(e);
}
function joyMove(e) {
  if (e.pointerId !== joyId) return;
  const r = joy.getBoundingClientRect();
  const max = r.width * 0.3;
  let dx = e.clientX - joyCenter.x;
  let dy = e.clientY - joyCenter.y;
  const len = Math.hypot(dx, dy);
  if (len > max) { dx *= max / len; dy *= max / len; }
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  let nx = dx / max, nz = -dy / max;
  if (Math.abs(nx) < 0.14) nx = 0;
  if (Math.abs(nz) < 0.14) nz = 0;
  game.setStick(nx, nz);
}
function joyEnd(e) {
  if (e.pointerId !== joyId) return;
  joyId = null;
  knob.style.transform = 'translate(-50%, -50%)';
  game.setStick(0, 0);
}
joy.addEventListener('pointerdown', joyStart);
joy.addEventListener('pointermove', joyMove);
joy.addEventListener('pointerup', joyEnd);
joy.addEventListener('pointercancel', joyEnd);
joy.addEventListener('lostpointercapture', joyEnd);

function bindActionButton(el, down, up) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    el.classList.add('down');
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    down();
  });
  const end = (e) => {
    if (e && e.pointerId != null && el.hasPointerCapture && el.hasPointerCapture(e.pointerId)) {
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    el.classList.remove('down');
    up();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
}
bindActionButton($('btnFire'), () => game.pressFire(), () => { game.input.fire = false; });
bindActionButton($('btnJump'), () => game.pressJump(), () => game.releaseJump());
bindActionButton($('btnSpin'), () => game.pressSpin(), () => game.releaseSpin());
$('btn-pause').addEventListener('click', pauseGame);

// Prevent long-press menu / scroll gestures on the board
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
$('hud').addEventListener('contextmenu', (e) => e.preventDefault());

// ── Keyboard shortcuts (global) ──
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!$('settingsModal').classList.contains('hidden')) { closeSettings(); return; }
    if (!$('howModal').classList.contains('hidden')) { $('howModal').classList.add('hidden'); return; }
    if (game.state === 'playing') { e.preventDefault(); pauseGame(); }
    else if (game.state === 'paused') { e.preventDefault(); resumeGame(); }
  }
});

// Unlock audio on first gesture
const unlockAudio = () => audio.unlock();
window.addEventListener('pointerdown', unlockAudio, { passive: true });
window.addEventListener('keydown', unlockAudio);

// ── Boot ──
applySettings();
showTitle();
const invite = new URLSearchParams(location.search).get('room');
if (/^[A-Z0-9]{5}$/i.test(invite || '')) {
  openCoop();
  setCoopTab('join');
  $('coopCodeInput').value = normalizeCode(invite);
  setJoinStatus('Invite received. Tap Join Room to connect.');
  history.replaceState(null, '', location.pathname);
}
game.start();

// Expose a tiny debugging / e2e hook
window.__bolt = {
  game, audio, net,
  get save() { return save; },
  get coopSession() { return coopSession; },
  showTitle, showMap, startSingle, openCoop, pauseGame, resumeGame,
  startCoopLevel,
  get lastResults() { return lastResults; },
};

// PWA service worker (production only)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
