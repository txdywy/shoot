import { createMediaAudio, prefersMediaAudio } from './media-audio.js';

// Temporary game-wide mute. Keep the music engine and effect assets independent.
const GAME_EFFECTS_ENABLED = false;

// 全部用 WebAudio 现场合成，不需要音频文件，也没有用任何版权音乐。
// 三条总线：音效、观众、音乐；音效和观众再送一点到混响（大场馆的回声）。
// 背景音乐是一段原创的 92 BPM 嘻哈律动（鼓、贝斯、电钢琴和弦），菜单里大声一点，比赛时压低。
let ctx = null;
let master = null;
let sfxBus = null;
let crowdBus = null;
let musicBus = null;
let verbSend = null;
let enabled = true;
let musicOn = true;
let mode = 'menu';
let noiseBuf = null;
let pinkBuf = null;
let primed = null;
let resumeAttempt = null;
let engine = prefersMediaAudio() || !(window.AudioContext || window.webkitAudioContext) ? 'media' : 'webaudio';
let media = null;

function nativeAudio() {
  if (!media) {
    media = createMediaAudio({ effectsEnabled: GAME_EFFECTS_ENABLED });
    media.setSound(enabled);
    media.setMusic(musicOn);
    media.setMode(mode);
  }
  return media;
}

function switchToMedia() {
  engine = 'media';
  stopMusic();
  const old = ctx;
  ctx = null;
  master = null;
  if (old) {
    try { Promise.resolve(old.close()).catch(() => {}); } catch { /* already closed */ }
  }
  return nativeAudio();
}

const LEVEL = { menu: { music: 0.55, crowd: 0.35 }, play: { music: 0.2, crowd: 1 } };

export function setSound(on) {
  enabled = on;
  if (engine === 'media') { nativeAudio().setSound(on); return; }
  if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
  syncMusic();
}

export function setMusic(on) {
  musicOn = on;
  if (engine === 'media') { nativeAudio().setMusic(on); return; }
  syncMusic();
}

// 'menu'：菜单页，音乐大一点、观众小一点；'play'：比赛中，音乐压低让位给球声和观众
export function setMusicMode(m) {
  if (m === mode) return;
  mode = m;
  if (engine === 'media') { nativeAudio().setMode(m); return; }
  if (!ctx) return;
  const lv = LEVEL[mode] || LEVEL.menu;
  musicBus.gain.setTargetAtTime(enabled && musicOn ? lv.music : 0, ctx.currentTime, 0.6);
  crowdBus.gain.setTargetAtTime(lv.crowd, ctx.currentTime, 0.8);
}

function makeImpulse(seconds, decay) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i += 1) {
      // 前 30 毫秒稀疏的早期反射，之后是指数衰减的尾巴
      const t = i / len;
      const early = i < ctx.sampleRate * 0.03 ? (Math.random() < 0.02 ? 1 : 0) : 1;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * early;
    }
  }
  return buf;
}

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.9 : 0;
  // 轻微压缩，欢呼和鼓声叠起来也不会爆
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  master.connect(comp).connect(ctx.destination);

  sfxBus = ctx.createGain();
  crowdBus = ctx.createGain();
  musicBus = ctx.createGain();
  const lv = LEVEL[mode] || LEVEL.menu;
  sfxBus.gain.value = 1;
  crowdBus.gain.value = lv.crowd;
  musicBus.gain.value = musicOn ? lv.music : 0;
  [sfxBus, crowdBus, musicBus].forEach((b) => b.connect(master));

  // 混响是增强效果，不应让不支持它的浏览器完全静音。
  try {
    const verb = ctx.createConvolver();
    verb.buffer = makeImpulse(2.4, 3);
    verbSend = ctx.createGain();
    verbSend.gain.value = 0.5;
    verbSend.connect(verb).connect(master);
  } catch {
    verbSend = null;
  }

  // 白噪声和粉红噪声（观众声更自然）
  const n = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
  pinkBuf = ctx.createBuffer(1, n * 2, ctx.sampleRate);
  const w = noiseBuf.getChannelData(0);
  for (let i = 0; i < n; i += 1) w[i] = Math.random() * 2 - 1;
  const p = pinkBuf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < p.length; i += 1) {
    const x = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + x * 0.099046;
    b1 = 0.963 * b1 + x * 0.2965164;
    b2 = 0.57 * b2 + x * 1.0526913;
    p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.2;
  }
  try {
    startAmbience();
  } catch {
    // 场馆底噪出错也不影响球声和音乐。
    crowdLevel = null;
  }
  const audio = ctx;
  audio.addEventListener('statechange', () => {
    if (ctx === audio) syncMusic();
  });
  return true;
}

function resumeAudio(audio, fromGesture) {
  if (audio.state === 'running' || audio.state === 'closed') return;
  if (!fromGesture && resumeAttempt?.audio === audio) return;
  // 在受信任的事件回调内直接调用，不能放在 Promise 或定时器后面。
  // iOS 从后台/音频中断回来时，state 也可能是 interrupted。
  try {
    const attempt = { audio };
    const pending = audio.resume();
    resumeAttempt = attempt;
    return Promise.resolve(pending).catch(() => {
      // 策略暂时禁止时，下一次手势可以重试。
    }).finally(() => {
      if (resumeAttempt === attempt) resumeAttempt = null;
      if (ctx === audio) syncMusic();
    });
  } catch {
    // 某些实现可能同步抛出；保留上下文等下一次手势。
  }
}

export function unlockAudio() {
  if (document.hidden || !enabled) return;
  if (engine === 'media') return nativeAudio().unlock();
  if (ctx?.state === 'closed') ctx = null;
  if (!ctx) {
    try {
      if (!build()) return switchToMedia().unlock();
    } catch {
      return switchToMedia().unlock();
    }
  }
  const audio = ctx;
  const recovery = resumeAudio(audio, true);
  if (primed !== audio || audio.state !== 'running') {
    try {
      // 仍处于用户手势栈，兼容需要实际播放一次的 iOS 版本。
      const o = audio.createOscillator();
      const g = audio.createGain();
      g.gain.value = 0;
      o.connect(g).connect(master);
      o.start();
      o.stop(audio.currentTime + 0.01);
      primed = audio;
    } catch {
      // 预热只是兼容回退，不能丢弃已经可用的图。
    }
  }
  syncMusic();
  return recovery;
}

// 切到后台停止音乐时钟；回到前台尝试恢复，失败时等待下一次手势。
document.addEventListener('visibilitychange', () => {
  if (engine === 'media') { media?.visibilityChanged(); return; }
  const audio = ctx;
  if (!audio || audio.state === 'closed') return;
  if (document.hidden) {
    stopMusic();
    try {
      Promise.resolve(audio.suspend()).catch(() => {});
    } catch {
      // 切后台时上下文可能已经由系统挂起。
    }
  } else if (enabled) {
    resumeAudio(audio, false);
    syncMusic();
  }
});

export function getAudioStatus() {
  if (engine === 'media') return nativeAudio().status();
  const base = !enabled ? 'disabled' : ready() ? 'ready' : ctx ? 'paused' : 'idle';
  const fx = GAME_EFFECTS_ENABLED ? base : 'disabled';
  const music = !enabled || !musicOn ? 'disabled' : schedTimer !== null ? 'playing' : base;
  return { engine, state: music === 'playing' ? music : fx, music, effects: fx };
}

export function testSound({ forceMedia = false } = {}) {
  if (!GAME_EFFECTS_ENABLED || !enabled || document.hidden) return Promise.resolve(false);
  if (forceMedia && engine !== 'media') switchToMedia();
  if (engine === 'media') return nativeAudio().unlock(true);
  const recovery = unlockAudio();
  if (engine === 'media') return nativeAudio().unlock(true);
  return Promise.resolve(recovery).then(() => {
    if (!ready()) return false;
    tone(ctx.currentTime, 660, 0.13, { type: 'triangle', peak: 0.3 });
    tone(ctx.currentTime + 0.14, 880, 0.24, { type: 'triangle', peak: 0.3 });
    return true;
  }).catch(() => false);
}

function ready() {
  return ctx && enabled && !document.hidden && ctx.state === 'running';
}

function env(g, t0, attack, peak, decay) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function out(node, bus, verb) {
  node.connect(bus);
  if (verb && verbSend) {
    const s = ctx.createGain();
    s.gain.value = verb;
    node.connect(s).connect(verbSend);
  }
}

function noise(t0, dur, { type = 'bandpass', freq = 1000, q = 1, peak = 0.3, attack = 0.005, bus = sfxBus, verb = 0, buf = noiseBuf } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  src.connect(f).connect(g);
  out(g, bus, verb);
  src.start(t0, Math.random() * (buf.duration - attack - dur - 0.1 > 0 ? buf.duration - attack - dur - 0.1 : 0));
  src.stop(t0 + attack + dur + 0.05);
  return { src, f, g };
}

function tone(t0, freq, dur, { type = 'sine', peak = 0.2, attack = 0.004, slide = 0, bus = sfxBus, verb = 0, detune = 0 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  o.detune.value = detune;
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + attack + dur);
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  o.connect(g);
  out(g, bus, verb);
  o.start(t0);
  o.stop(t0 + attack + dur + 0.05);
  return { o, g };
}

// ---------- 观众 ----------
// 一直开着的场馆底噪：低沉的人声嗡嗡 + 中频的说话声，带慢慢起伏
let crowdLevel = null;
function startAmbience() {
  crowdLevel = ctx.createGain();
  crowdLevel.gain.value = 0.05;
  crowdLevel.connect(crowdBus);
  const layer = (freq, q, gain, lfoRate) => {
    const src = ctx.createBufferSource();
    src.buffer = pinkBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = lfoRate;
    const lg = ctx.createGain();
    lg.gain.value = gain * 0.45;
    lfo.connect(lg).connect(g.gain);
    src.connect(f).connect(g).connect(crowdLevel);
    src.start(0, Math.random() * 3);
    lfo.start();
  };
  layer(260, 0.6, 1.0, 0.13);
  layer(850, 0.9, 0.7, 0.21);
  layer(1900, 1.2, 0.25, 0.37);
}

// 观众情绪 0~1：投进后掌声上来，慢慢回落
function swell(peak, hold) {
  if (!crowdLevel) return;
  const t = ctx.currentTime;
  const gg = crowdLevel.gain;
  gg.cancelScheduledValues(t);
  gg.setValueAtTime(gg.value, t);
  gg.linearRampToValueAtTime(0.05 + peak * 0.12, t + 0.25);
  gg.setTargetAtTime(0.05, t + 0.25 + hold, 0.9);
}

function claps(t0, dur, count, peak) {
  for (let i = 0; i < count; i += 1) {
    const t = t0 + Math.random() * dur;
    // 越往后掌声越稀
    const k = 1 - (t - t0) / dur;
    noise(t, 0.035, { type: 'bandpass', freq: 1400 + Math.random() * 1600, q: 1.4, peak: peak * (0.4 + 0.6 * k) * (0.5 + Math.random() * 0.5), attack: 0.002, bus: crowdBus, verb: 0.6 });
  }
}

function whistle(t0, peak) {
  const f = 2200 + Math.random() * 900;
  const { o } = tone(t0, f, 0.45 + Math.random() * 0.3, { type: 'sine', peak, attack: 0.03, bus: crowdBus, verb: 0.5 });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 18 + Math.random() * 8;
  const lg = ctx.createGain();
  lg.gain.value = f * 0.03;
  lfo.connect(lg).connect(o.frequency);
  lfo.start(t0);
  lfo.stop(t0 + 0.9);
}

// ---------- 背景音乐（原创） ----------
const BPM = 92;
const STEP = 60 / BPM / 4; // 十六分音符
// 四小节和弦：Fm9 → B♭m9 → E♭9 → A♭maj9（频率用 MIDI 算）
const CHORDS = [
  [53, 56, 60, 63, 67],
  [58, 61, 65, 68, 72],
  [51, 55, 58, 61, 65],
  [56, 60, 63, 67, 70],
];
const BASS = [
  [41, null, null, null, null, null, null, 41, null, null, 44, null, null, null, 39, null],
  [46, null, null, null, null, null, null, 46, null, null, 49, null, 48, null, null, null],
  [39, null, null, null, null, null, null, 39, null, null, 43, null, null, null, 46, null],
  [44, null, null, null, null, null, 44, null, null, null, 43, null, 41, null, 39, null],
];
const KICK = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const HAT = [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0.6];
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

let schedTimer = null;
let nextT = 0;
let step = 0;
let bar = 0;

function kick(t) {
  tone(t, 130, 0.32, { type: 'sine', peak: 0.75, attack: 0.002, slide: 0.32, bus: musicBus });
  noise(t, 0.015, { type: 'lowpass', freq: 3000, q: 0.7, peak: 0.15, attack: 0.001, bus: musicBus });
}
function snare(t) {
  noise(t, 0.18, { type: 'bandpass', freq: 1900, q: 0.9, peak: 0.42, attack: 0.002, bus: musicBus, verb: 0.35 });
  tone(t, 200, 0.08, { type: 'triangle', peak: 0.25, attack: 0.002, slide: 0.7, bus: musicBus });
}
function hat(t, v) {
  noise(t, 0.035 * v + 0.01, { type: 'highpass', freq: 7500, q: 0.7, peak: 0.12 * v, attack: 0.001, bus: musicBus });
}
function bass(t, m, len) {
  const { o, g } = tone(t, midi(m), len, { type: 'triangle', peak: 0.38, attack: 0.008, bus: musicBus });
  o.detune.value = 0;
  return g;
}
function keys(t, notes, len, vel) {
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(2600, t);
  lp.frequency.exponentialRampToValueAtTime(900, t + len);
  const g = ctx.createGain();
  env(g, t, 0.012, 0.09 * vel, len);
  lp.connect(g);
  out(g, musicBus, 0.25);
  notes.forEach((m) => {
    [-6, 6].forEach((dt) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = midi(m);
      o.detune.value = dt;
      o.connect(lp);
      o.start(t);
      o.stop(t + len + 0.1);
    });
  });
}

function scheduleStep(t) {
  const swing = step % 2 === 1 ? STEP * 0.12 : 0; // 十六分音符的摇摆感
  const tt = t + swing;
  const s = step;
  const b = bar % 4;
  if (KICK[s]) kick(tt);
  if (SNARE[s]) snare(tt);
  if (HAT[s]) hat(tt, HAT[s] * (s % 4 === 0 ? 1 : 0.7));
  const bn = BASS[b][s];
  if (bn) bass(tt, bn, STEP * 2.6);
  if (s === 0) keys(tt, CHORDS[b], STEP * 9, 1);
  if (s === 10) keys(tt, CHORDS[b].slice(1), STEP * 5, 0.6);
  // 每四小节加一个小小的摇摆过门
  if (bar % 4 === 3 && s === 14) snare(tt + STEP * 0.5);
}

function scheduler() {
  if (!ready() || !musicOn) return;
  // 后台节流/设备中断后跳过已错过的节拍，避免一次调度几十个旧音符。
  if (nextT < ctx.currentTime - STEP) nextT = ctx.currentTime + 0.02;
  while (nextT < ctx.currentTime + 0.15) {
    scheduleStep(nextT);
    nextT += STEP;
    step += 1;
    if (step === 16) {
      step = 0;
      bar += 1;
    }
  }
}

function stopMusic() {
  if (schedTimer !== null) clearInterval(schedTimer);
  schedTimer = null;
}

function syncMusic() {
  if (!ctx || ctx.state === 'closed') {
    stopMusic();
    return;
  }
  const want = enabled && musicOn;
  const lv = LEVEL[mode] || LEVEL.menu;
  musicBus.gain.setTargetAtTime(want ? lv.music : 0, ctx.currentTime, 0.3);
  if (!want || !ready()) {
    stopMusic();
    return;
  }
  if (schedTimer === null) {
    nextT = ctx.currentTime + 0.06;
    step = 0;
    scheduler();
    schedTimer = setInterval(scheduler, 30);
  }
}

// ---------- 音效 ----------
const synthSfx = {
  // 蓄力：球鞋在地板上轻轻一蹭
  gather() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.06, { freq: 2500, q: 2, peak: 0.04 });
    if (Math.random() < 0.55) sfx.squeak();
  },
  squeak() {
    if (!ready()) return;
    const t = ctx.currentTime + Math.random() * 0.05;
    const f = 1700 + Math.random() * 700;
    const { o } = tone(t, f, 0.1 + Math.random() * 0.08, { type: 'sine', peak: 0.05, attack: 0.01, slide: 1.25, verb: 0.3 });
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 55;
    const lg = ctx.createGain();
    lg.gain.value = f * 0.04;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + 0.25);
  },
  release(perfect) {
    if (!ready()) return;
    const t = ctx.currentTime;
    // 指尖拨球的"嗖"
    noise(t, 0.1, { type: 'bandpass', freq: 700, q: 0.8, peak: 0.1, attack: 0.008 });
    if (perfect) tone(t, 880, 0.18, { type: 'triangle', peak: 0.1, slide: 1.5 });
  },
  swish() {
    if (!ready()) return;
    const t = ctx.currentTime;
    // 刷网："唰"——高频先亮后暗，网绳抖动带一点粗糙
    const n = noise(t, 0.3, { type: 'bandpass', freq: 5200, q: 0.7, peak: 0.36, attack: 0.012, verb: 0.25 });
    n.f.frequency.exponentialRampToValueAtTime(2200, t + 0.3);
    noise(t + 0.02, 0.18, { type: 'highpass', freq: 7000, q: 0.5, peak: 0.12, attack: 0.01 });
  },
  rim(speed = 2) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.4, 0.08 + speed * 0.05);
    // 铁框：几个不成谐波的金属泛音，各自衰减，再加一下撞击声
    [
      [410, 0.5, 0.22],
      [1120, 0.35, 0.45],
      [2380, 0.22, 0.3],
      [3710, 0.12, 0.18],
    ].forEach(([f, d, a]) => tone(t, f * (0.97 + Math.random() * 0.06), d, { type: 'sine', peak: p * a, attack: 0.001, verb: 0.4 }));
    noise(t, 0.04, { freq: 2800, q: 2.5, peak: p * 0.7, attack: 0.001 });
  },
  board(speed = 3) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.45, 0.1 + speed * 0.045);
    // 篮板：闷闷的"嘭"加一点玻璃板的回响
    tone(t, 150, 0.14, { type: 'sine', peak: p, attack: 0.002, slide: 0.7, verb: 0.3 });
    noise(t, 0.08, { type: 'lowpass', freq: 1300, q: 0.8, peak: p * 0.8, attack: 0.001 });
    tone(t, 1850, 0.12, { type: 'sine', peak: p * 0.08, attack: 0.001 });
  },
  bounce(speed = 3) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.5, 0.05 + speed * 0.065);
    // 球砸木地板："咚"，球里的空气共鸣一下，场馆有回声
    tone(t, 170, 0.18, { type: 'sine', peak: p, attack: 0.001, slide: 0.55, verb: 0.45 });
    tone(t, 420, 0.07, { type: 'triangle', peak: p * 0.25, attack: 0.001, slide: 0.8 });
    noise(t, 0.035, { type: 'lowpass', freq: 1200, q: 1, peak: p * 0.6, attack: 0.001 });
  },
  cheer(big = false) {
    if (!ready()) return;
    const t = ctx.currentTime;
    swell(big ? 1 : 0.6, big ? 1.6 : 0.9);
    const n = noise(t, big ? 2.2 : 1.3, { type: 'bandpass', freq: 900, q: 0.5, peak: big ? 0.22 : 0.13, attack: 0.18, bus: crowdBus, verb: 0.5, buf: pinkBuf });
    n.f.frequency.linearRampToValueAtTime(1400, t + 0.6);
    claps(t + 0.1, big ? 2.2 : 1.4, big ? 70 : 34, big ? 0.22 : 0.15);
    if (big) {
      whistle(t + 0.2 + Math.random() * 0.4, 0.035);
      if (Math.random() < 0.6) whistle(t + 0.6 + Math.random() * 0.6, 0.025);
    }
  },
  groan() {
    if (!ready()) return;
    const t = ctx.currentTime;
    // 观众"哦——"：中低频往下走
    const n = noise(t, 0.9, { type: 'bandpass', freq: 650, q: 1.6, peak: 0.12, attack: 0.12, bus: crowdBus, verb: 0.5, buf: pinkBuf });
    n.f.frequency.exponentialRampToValueAtTime(340, t + 0.9);
  },
  money() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [988, 1319, 1760].forEach((f, i) => tone(t + i * 0.06, f, 0.22, { type: 'triangle', peak: 0.1, verb: 0.3 }));
  },
  tick() {
    if (!ready()) return;
    tone(ctx.currentTime, 1600, 0.04, { type: 'square', peak: 0.04 });
  },
  buzzer() {
    if (!ready()) return;
    const t = ctx.currentTime;
    // 计时器的蜂鸣：粗糙的方波 + 锯齿波，场馆里回荡
    tone(t, 220, 1.1, { type: 'sawtooth', peak: 0.16, attack: 0.01, verb: 0.5 });
    tone(t, 223, 1.1, { type: 'square', peak: 0.08, attack: 0.01 });
    swell(0.8, 1.2);
  },
  click() {
    if (!ready()) return;
    tone(ctx.currentTime, 700, 0.05, { type: 'triangle', peak: 0.08 });
  },
};

export const sfx = Object.fromEntries(Object.entries(synthSfx).map(([key, fn]) => [key, (...args) => (
  GAME_EFFECTS_ENABLED ? (engine === 'media' ? nativeAudio().play(key) : fn(...args)) : undefined
)]));

export function vibrate(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    /* 不支持就算了 */
  }
}


