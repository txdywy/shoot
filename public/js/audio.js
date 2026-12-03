// 全部用 WebAudio 现场合成，不需要音频文件
let ctx = null;
let master = null;
let enabled = true;
let noiseBuf = null;

export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.9 : 0;
}

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.9 : 0;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    // iOS 需要在手势里播放一次声音才会解锁
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    o.connect(g).connect(master);
    o.start();
    o.stop(ctx.currentTime + 0.01);
  } catch (e) {
    ctx = null;
  }
}

function ready() {
  return ctx && enabled && ctx.state === 'running';
}

function env(g, t0, attack, peak, decay) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
}

function noise(t0, dur, { type = 'bandpass', freq = 1000, q = 1, peak = 0.3, attack = 0.005 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0, Math.random());
  src.stop(t0 + attack + dur + 0.05);
  return { src, f, g };
}

function tone(t0, freq, dur, { type = 'sine', peak = 0.2, attack = 0.004, slide = 0 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t0 + dur);
  const g = ctx.createGain();
  env(g, t0, attack, peak, dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + attack + dur + 0.05);
}

export const sfx = {
  // 蓄力时轻微的鞋底和呼吸感
  gather() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.08, { freq: 2500, q: 2, peak: 0.05 });
  },
  release(perfect) {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.12, { freq: 600, q: 0.8, peak: 0.12, attack: 0.01 });
    if (perfect) tone(t, 880, 0.18, { type: 'triangle', peak: 0.12, slide: 1.5 });
  },
  swish() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = noise(t, 0.38, { type: 'highpass', freq: 3000, q: 0.5, peak: 0.35, attack: 0.02 });
    n.f.frequency.exponentialRampToValueAtTime(6000, t + 0.3);
  },
  rim(speed = 2) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.35, 0.08 + speed * 0.05);
    tone(t, 520 + Math.random() * 60, 0.35, { type: 'square', peak: p * 0.25 });
    tone(t, 1270 + Math.random() * 80, 0.25, { type: 'sine', peak: p * 0.5 });
    noise(t, 0.05, { freq: 3000, q: 3, peak: p * 0.6 });
  },
  board(speed = 3) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.4, 0.1 + speed * 0.04);
    tone(t, 140, 0.12, { type: 'sine', peak: p });
    noise(t, 0.09, { type: 'lowpass', freq: 1400, q: 0.7, peak: p * 0.8 });
  },
  bounce(speed = 3) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const p = Math.min(0.45, 0.05 + speed * 0.06);
    tone(t, 95, 0.16, { type: 'sine', peak: p, slide: 0.6 });
    noise(t, 0.05, { type: 'lowpass', freq: 900, q: 1, peak: p * 0.5 });
  },
  cheer(big = false) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = noise(t, big ? 1.8 : 1.0, { type: 'bandpass', freq: 1100, q: 0.4, peak: big ? 0.22 : 0.12, attack: 0.25 });
    n.f.frequency.linearRampToValueAtTime(1500, t + 0.8);
  },
  groan() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.7, { type: 'lowpass', freq: 500, q: 0.6, peak: 0.08, attack: 0.15 });
  },
  money() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [988, 1319, 1760].forEach((f, i) => tone(t + i * 0.06, f, 0.22, { type: 'triangle', peak: 0.1 }));
  },
  tick() {
    if (!ready()) return;
    tone(ctx.currentTime, 1600, 0.04, { type: 'square', peak: 0.04 });
  },
  buzzer() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone(t, 220, 1.1, { type: 'sawtooth', peak: 0.16, attack: 0.01 });
    tone(t, 223, 1.1, { type: 'square', peak: 0.08, attack: 0.01 });
  },
  click() {
    if (!ready()) return;
    tone(ctx.currentTime, 700, 0.05, { type: 'triangle', peak: 0.08 });
  },
};

export function vibrate(ms) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (e) {
    /* 不支持就算了 */
  }
}
