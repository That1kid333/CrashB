// Everything you hear is synthesized live with WebAudio — no audio files needed.
import { mulberry32 } from './rng.js';

const THEME_MUSIC = {
  beach:      { bpm: 132, root: 48, scale: [0, 2, 4, 7, 9],  lead: 'triangle', bassWave: 'triangle', perc: 'tribal' },
  jungle:     { bpm: 126, root: 45, scale: [0, 2, 3, 7, 9],  lead: 'square',   bassWave: 'sawtooth', perc: 'tribal' },
  canyon:     { bpm: 138, root: 43, scale: [0, 2, 4, 7, 10], lead: 'sawtooth', bassWave: 'square',   perc: 'rock' },
  river:      { bpm: 120, root: 50, scale: [0, 2, 4, 7, 9],  lead: 'sine',     bassWave: 'triangle', perc: 'tribal' },
  ruins:      { bpm: 118, root: 46, scale: [0, 1, 4, 7, 8],  lead: 'triangle', bassWave: 'triangle', perc: 'tribal' },
  sunset:     { bpm: 112, root: 44, scale: [0, 2, 4, 7, 9],  lead: 'sine',     bassWave: 'triangle', perc: 'tribal' },
  bridge:     { bpm: 140, root: 47, scale: [0, 2, 4, 7, 9],  lead: 'square',   bassWave: 'square',   perc: 'rock' },
  factory:    { bpm: 144, root: 42, scale: [0, 2, 3, 7, 10], lead: 'sawtooth', bassWave: 'sawtooth', perc: 'metal' },
  toxic:      { bpm: 136, root: 41, scale: [0, 3, 5, 7, 10], lead: 'square',   bassWave: 'sawtooth', perc: 'metal' },
  castle:     { bpm: 124, root: 43, scale: [0, 2, 3, 7, 8],  lead: 'triangle', bassWave: 'square',   perc: 'rock' },
  storm:      { bpm: 130, root: 44, scale: [0, 2, 3, 6, 7],  lead: 'sawtooth', bassWave: 'sawtooth', perc: 'metal' },
  dark:       { bpm: 108, root: 39, scale: [0, 1, 3, 6, 8],  lead: 'sine',     bassWave: 'triangle', perc: 'none' },
  lab:        { bpm: 146, root: 43, scale: [0, 2, 3, 7, 10], lead: 'square',   bassWave: 'sawtooth', perc: 'metal' },
  boss_ram:{ bpm: 148, root: 44, scale: [0, 2, 3, 7, 8],  lead: 'sawtooth', bassWave: 'square',   perc: 'tribal' },
  boss_mill: { bpm: 148, root: 42, scale: [0, 1, 4, 7, 8],  lead: 'sawtooth', bassWave: 'square',   perc: 'rock' },
  boss_tank:   { bpm: 152, root: 41, scale: [0, 2, 3, 7, 10], lead: 'square',   bassWave: 'sawtooth', perc: 'metal' },
  boss_star:{ bpm: 156, root: 40, scale: [0, 1, 3, 6, 9],  lead: 'sawtooth', bassWave: 'sawtooth', perc: 'metal' },
};

function midi(n) {
  return 440 * Math.pow(2, (n - 69) / 12);
}

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.theme = null;
    this.cfg = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.patterns = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicOn ? 0.34 : 0;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxOn ? 0.55 : 0;
      this.sfxGain.connect(this.master);
      if (this.theme) this.startScheduler();
    } catch (e) {
      this.ctx = null;
    }
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(on ? 0.34 : 0, this.ctx.currentTime, 0.05);
  }

  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxGain) this.sfxGain.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.03);
  }

  setTheme(theme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.cfg = THEME_MUSIC[theme] || THEME_MUSIC.beach;
    this.patterns = this.buildPatterns(theme);
    this.step = 0;
    if (this.ctx) {
      this.nextTime = this.ctx.currentTime + 0.08;
      this.startScheduler();
    }
  }

  stopMusic() {
    this.theme = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  startScheduler() {
    if (this.timer) clearInterval(this.timer);
    if (!this.ctx || !this.cfg) return;
    this.nextTime = Math.max(this.nextTime, this.ctx.currentTime + 0.06);
    this.timer = setInterval(() => this.schedule(), 40);
  }

  buildPatterns(theme) {
    const cfg = this.cfg;
    const rng = mulberry32(theme.length * 97 + 13);
    const deg = cfg.scale;
    const bassRoots = [0, 0, 5, 5, 3, 3, 7, 5];
    const bass = [];
    for (let i = 0; i < 32; i++) {
      if (i % 4 === 0 || i % 8 === 7 || rng() < 0.18) bass.push(bassRoots[Math.floor(i / 4) % 8]);
      else bass.push(null);
    }
    const lead = [];
    let cur = 2;
    for (let i = 0; i < 32; i++) {
      const on = i % 2 === 0 || rng() < 0.35;
      if (!on) { lead.push(null); continue; }
      if (rng() < 0.55) cur = Math.floor(rng() * deg.length);
      // every 8 steps, land on the root
      if (i % 8 === 0) cur = 0;
      lead.push(deg[cur] + (rng() < 0.18 ? 12 : 0));
    }
    const kick = [], snare = [], hat = [];
    for (let i = 0; i < 32; i++) {
      const p = cfg.perc;
      kick.push(p === 'none' ? i % 16 === 0 : (i % 8 === 0 || i % 16 === 10 || (p === 'metal' && i % 4 === 2)));
      snare.push(p === 'none' ? false : (i % 16 === 4 || i % 16 === 12));
      hat.push(p === 'none' ? false : (p === 'metal' ? i % 2 === 0 : i % 4 === 2 || (i % 8 === 6)));
    }
    return { bass, lead, kick, snare, hat, root: cfg.root };
  }

  schedule() {
    if (!this.ctx || !this.cfg || !this.patterns) return;
    const stepDur = 60 / this.cfg.bpm / 4;
    while (this.nextTime < this.ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.step = (this.step + 1) % 32;
      this.nextTime += stepDur;
    }
  }

  playStep(step, t, stepDur) {
    const p = this.patterns;
    const cfg = this.cfg;
    // bass
    if (p.bass[step] !== null && this.musicOn) {
      const n = p.root - 12 + p.bass[step];
      this.mTone(midi(n), stepDur * 1.6, cfg.bassWave, 0.24, t, 0.006, 420);
    }
    // lead
    if (p.lead[step] !== null && this.musicOn) {
      const n = p.root + 12 + p.lead[step];
      this.mTone(midi(n), stepDur * 1.35, cfg.lead, 0.11, t, 0.008, 2600);
      if (step % 4 === 0) this.mTone(midi(n + 12), stepDur * 0.9, 'sine', 0.035, t, 0.01, 4000);
    }
    // percussion
    if (this.musicOn) {
      if (p.kick[step]) this.kick(t, 0.5);
      if (p.snare[step]) this.noise(t, 0.09, 0.11, 1600, 'bandpass');
      if (p.hat[step]) this.noise(t, 0.035, 0.045, 7000, 'highpass');
    }
  }

  mTone(freq, dur, wave, vol, t, attack, cutoff) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    const f = c.createBiquadFilter();
    o.type = wave;
    o.frequency.setValueAtTime(freq, t);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  kick(t, vol) {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.2);
  }

  noise(t, dur, vol, freq, type = 'bandpass', dest = null) {
    const c = this.ctx;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest || this.musicGain);
    src.start(t);
  }

  // ── Sound effects ──
  sfx(name) {
    if (!this.ctx || !this.sfxOn) return;
    const c = this.ctx;
    const t = c.currentTime;
    const out = this.sfxGain;
    const tone = (f0, f1, dur, wave, vol, delay = 0) => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = wave;
      o.frequency.setValueAtTime(f0, t + delay);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + delay + dur);
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.linearRampToValueAtTime(vol, t + delay + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      o.connect(g).connect(out);
      o.start(t + delay);
      o.stop(t + delay + dur + 0.03);
    };
    const n = (dur, vol, freq, type, delay = 0) => this.noise(t + delay, dur, vol, freq, type, out);
    switch (name) {
      case 'jump': tone(320, 620, 0.16, 'square', 0.16); break;
      case 'arc': tone(1750, 140, .13, 'sawtooth', .085); tone(850, 2100, .08, 'sine', .1); break;
      case 'spin': n(0.22, 0.22, 900, 'bandpass'); tone(180, 480, 0.2, 'sawtooth', 0.08); break;
      case 'bounce': tone(240, 760, 0.22, 'triangle', 0.22); tone(480, 1200, 0.18, 'sine', 0.1, 0.03); break;
      case 'crate': n(0.12, 0.35, 700, 'lowpass'); tone(160, 70, 0.12, 'square', 0.14); break;
      case 'fruit': tone(880, 880, 0.07, 'triangle', 0.16); tone(1320, 1320, 0.1, 'triangle', 0.13, 0.06); break;
      case 'mask': tone(392, 523, 0.12, 'triangle', 0.18); tone(523, 784, 0.2, 'triangle', 0.16, 0.1); break;
      case 'checkpoint': tone(523, 659, 0.12, 'square', 0.11); tone(659, 784, 0.16, 'square', 0.11, 0.11); tone(784, 1046, 0.25, 'square', 0.1, 0.24); break;
      case 'hit': tone(300, 90, 0.3, 'sawtooth', 0.25); n(0.2, 0.25, 400, 'lowpass'); break;
      case 'death': tone(440, 110, 0.55, 'square', 0.18); tone(330, 80, 0.6, 'triangle', 0.16, 0.08); break;
      case 'life': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.15, i * 0.08)); break;
      case 'tnt': n(0.5, 0.5, 250, 'lowpass'); tone(100, 35, 0.45, 'sine', 0.35); break;
      case 'boom': n(0.7, 0.55, 220, 'lowpass'); tone(120, 30, 0.6, 'sine', 0.4); break;
      case 'bossHit': tone(220, 660, 0.2, 'square', 0.22); tone(660, 220, 0.2, 'square', 0.15, 0.1); break;
      case 'bossDown': [392, 330, 262, 196, 131].forEach((f, i) => tone(f, f, 0.22, 'sawtooth', 0.18, i * 0.12)); break;
      case 'complete': [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.16, i * 0.1)); break;
      case 'select': tone(620, 880, 0.08, 'square', 0.1); break;
      case 'back': tone(440, 330, 0.08, 'square', 0.1); break;
      case 'unlock': tone(523, 523, 0.1, 'triangle', 0.15); tone(784, 1046, 0.22, 'triangle', 0.15, 0.1); break;
      case 'stomp': tone(180, 90, 0.12, 'square', 0.18); n(0.08, 0.2, 500, 'lowpass'); break;
      case 'hurt': tone(220, 120, 0.2, 'square', 0.2); break;
    }
  }
}
