// 生成投篮声音：打铁、篮板、落地、刷网。用法：npm run sounds（需要 ffmpeg）。
// 全部用物理建模算出来，没有用任何录音素材。
// 打击声 = 一组固有频率各自衰减（金属、玻璃、木地板、球腔），撞得越重接触时间越短、高频越多；
// 刷网 = 带通噪声 + 网绳一下下弹开的颗粒。球馆的回声也提前算进去，网页只管播放。
// 音频文件按“永久缓存”发布：改了音色要把 VERSION 和 court-audio.js 里的文件名一起加一。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RATE = 44100;
const TAU = Math.PI * 2;

function randomizer(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0;
    const t = Math.imul(s ^ (s >>> 13), 3266489917);
    return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
  };
}

// 接触时间 tc 的半正弦冲击，在频率 f 上还剩多少能量
function pulse(f, tc) {
  const u = 2 * f * tc;
  if (Math.abs(u - 1) < 1e-3) return Math.PI / 4;
  return Math.abs(Math.cos((Math.PI * u) / 2) / (1 - u * u));
}

// 一次撞击：modes = [频率, 音量, 衰减到千分之一的秒数]
function strike(out, at, modes, tc, gain, rnd, glide = 0) {
  const from = Math.round(at * RATE);
  for (const [f0, amp, t60] of modes) {
    const f = f0 * (1 + (rnd() - 0.5) * 0.012);
    const a = amp * gain * (0.15 + 0.85 * pulse(f, tc));
    const n = Math.min(out.length - from, Math.ceil(t60 * 1.15 * RATE));
    const decay = Math.exp(-6.91 / (t60 * RATE));
    let level = a;
    let phase = 0;
    for (let i = 0; i < n; i += 1) {
      const rise = i < 40 ? i / 40 : 1;
      out[from + i] += Math.sin(phase) * level * rise;
      phase += (TAU * f * (1 + glide * Math.exp(-i / (0.02 * RATE)))) / RATE;
      level *= decay;
    }
  }
}

// 噪声：先高通再低通（各两阶），env(秒) 给音量
function hiss(out, at, dur, low, high, gain, rnd, env) {
  const from = Math.round(at * RATE);
  const n = Math.min(out.length - from, Math.round(dur * RATE));
  const kl = 1 - Math.exp((-TAU * low) / RATE);
  const kh = 1 - Math.exp((-TAU * high) / RATE);
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  for (let i = 0; i < n; i += 1) {
    const w = rnd() * 2 - 1;
    a += (w - a) * kl;
    const h1 = w - a;
    b += (h1 - b) * kl;
    const h2 = h1 - b;
    c += (h2 - c) * kh;
    d += (c - d) * kh;
    out[from + i] += d * gain * env(i / RATE);
  }
}

const tap = (len) => (t) => Math.exp(-t / len) * Math.min(1, t / 0.0006);

// ---------- 各种声音（干声） ----------
// hard：0 轻 ~ 1 重

function rim(out, hard, rnd) {
  const tc = 0.0034 - 0.0022 * hard;
  // 球皮砸在钢圈上的闷响
  strike(out, 0, [[168, 0.55, 0.13], [305, 0.6, 0.1]], tc, 1, rnd, 0.15);
  // 钢圈自己的音：不成整数倍，所以听着是“铛”而不是音符
  strike(out, 0, [
    [418, 0.5, 0.26], [623, 0.6, 0.32], [917, 0.62, 0.3], [1286, 0.6, 0.25],
    [1773, 0.46 + 0.3 * hard, 0.2], [2431, 0.3 + 0.36 * hard, 0.15], [3240, 0.14 + 0.3 * hard, 0.1],
  ], tc * 0.22, 1, rnd);
  // 可折篮筐的弹簧和螺丝跟着抖几下
  let t = 0.008;
  for (let i = 0; i < 2 + Math.round(hard * 2); i += 1) {
    const g = (0.1 + 0.2 * hard) * 0.62 ** i;
    strike(out, t, [[1490, 0.7, 0.06], [2120, 0.8, 0.05], [3380, 0.6, 0.035], [4720, 0.4, 0.025]], 0.0002, g, rnd);
    t += 0.012 + rnd() * 0.014;
  }
  hiss(out, 0, 0.03, 900, 5200, 0.5 + 0.7 * hard, rnd, tap(0.004));
}

function board(out, hard, rnd) {
  const tc = 0.0042 - 0.0018 * hard;
  // 钢化玻璃整块震：低而短
  strike(out, 0, [
    [92, 0.6, 0.18], [151, 0.75, 0.17], [236, 0.85, 0.15], [372, 0.95, 0.13],
    [548, 0.9, 0.11], [811, 0.7, 0.085], [1240, 0.4 + 0.2 * hard, 0.06], [1890, 0.2 + 0.15 * hard, 0.04],
  ], tc * 0.18, 1, rnd, 0.06);
  // 篮架接缝轻轻一响
  strike(out, 0.011 + rnd() * 0.004, [[690, 0.5, 0.08], [1610, 0.4, 0.05], [2650, 0.25, 0.035]], 0.0004, 0.1 + 0.16 * hard, rnd);
  hiss(out, 0, 0.025, 500, 3800, 0.7 + 0.5 * hard, rnd, tap(0.0035));
}

function bounce(out, hard, rnd) {
  const tc = 0.0048 - 0.002 * hard;
  // 木地板
  strike(out, 0, [[88, 0.9, 0.16], [142, 0.8, 0.13], [226, 0.6, 0.1], [347, 0.6, 0.085], [560, 0.5, 0.06], [840, 0.3, 0.045]], tc * 0.22, 1, rnd, 0.35);
  // 球腔里的空气“嘭”一声，篮球落地最好认的就是它
  strike(out, 0, [[962, 0.3 + 0.1 * hard, 0.12], [1608, 0.12 + 0.07 * hard, 0.075]], 0.0005, 1, rnd);
  hiss(out, 0, 0.02, 350, 3000, 0.6 + 0.4 * hard, rnd, tap(0.003));
}

// clean：1 空心，0 碰过筐再进（球慢，网声轻而散）
function swish(out, clean, rnd) {
  const body = 0.062 + 0.02 * (1 - clean);
  // 球撑开网：先一口气，再被网绳收住
  hiss(out, 0, 0.36, 1100, 4300 + 500 * clean, 3.6, rnd, (t) => (
    Math.min(1, t / 0.014) * (Math.exp(-t / body) + 0.38 * Math.exp(-(((t - 0.125) / 0.034) ** 2)))));
  hiss(out, 0, 0.22, 260, 900, 1.3, rnd, (t) => Math.min(1, t / 0.02) * Math.exp(-t / 0.05));
  // 网绳一根根弹开的颗粒，前密后疏；最后网底“啪”地翻一下
  let t = 0.006;
  while (t < 0.2) {
    hiss(out, t, 0.012, 1900, 6500, (1.5 + rnd() * 1.6) * Math.exp(-t / 0.11), rnd, tap(0.0022));
    t += 0.004 + rnd() * 0.011 + t * 0.05;
  }
  hiss(out, 0.128, 0.05, 1100, 5000, 2.8 * (0.45 + 0.55 * clean), rnd, tap(0.009));
}

// 手机小喇叭放不出低音：把中高频提一点，再轻微过载，让低频长出听得见的泛音
function forSpeakers(dry, lift, drive) {
  const k = 1 - Math.exp((-TAU * 520) / RATE);
  let low = 0;
  let max = 0;
  for (let i = 0; i < dry.length; i += 1) {
    low += (dry[i] - low) * k;
    dry[i] += (dry[i] - low) * lift;
    max = Math.max(max, Math.abs(dry[i]));
  }
  for (let i = 0; i < dry.length; i += 1) dry[i] = Math.tanh((dry[i] / max) * drive) / Math.tanh(drive);
}

// ---------- 球馆回声 ----------
// 几面看台的早期反射 + 一条越来越暗的尾巴，左右声道错开一点
const COMBS = [[1557, 1617, 1491, 1422], [1580, 1640, 1514, 1445]];
const EARLY = [[0.019, 0.5], [0.031, 0.36], [0.047, 0.28], [0.068, 0.18]];
function hall(dry, wet, length) {
  return COMBS.map((delays, side) => {
    const out = new Float32Array(length);
    out.set(dry.subarray(0, Math.min(dry.length, length)));
    for (const [at, g] of EARLY) {
      const d = Math.round((at + side * 0.0027) * RATE);
      for (let i = d; i < length && i - d < dry.length; i += 1) out[i] += dry[i - d] * g * wet;
    }
    const pre = Math.round(0.024 * RATE);
    const tail = new Float32Array(length);
    for (const delay of delays) {
      const line = new Float32Array(delay);
      let p = 0;
      let dull = 0;
      for (let i = pre; i < length; i += 1) {
        const y = line[p];
        dull += (y - dull) * 0.42;
        line[p] = (i - pre < dry.length ? dry[i - pre] : 0) + dull * 0.8;
        p = p + 1 === delay ? 0 : p + 1;
        tail[i] += y;
      }
    }
    // 两级全通把梳状的颗粒打散
    for (const [delay, k] of [[225 + side * 23, 0.5], [556 + side * 23, 0.5]]) {
      const line = new Float32Array(delay);
      let p = 0;
      for (let i = 0; i < length; i += 1) {
        const y = line[p] - k * tail[i];
        line[p] = tail[i] + k * y;
        p = p + 1 === delay ? 0 : p + 1;
        tail[i] = y;
      }
    }
    for (let i = 0; i < length; i += 1) out[i] += tail[i] * wet * 0.22;
    return out;
  });
}

// [文件名, 做法, 力度, 干声秒数, 总秒数, 回声, 峰值, 中高频, 过载]
// iPhone 不让网页调音量，所以轻重各做一份，轻的那份本身就小声。
const VERSION = 2;
const RECIPES = [
  ['court-rim', rim, 0.85, 0.42, 0.95, 0.36, 0.9, 1.5, 1.2],
  ['court-rim-soft', rim, 0.15, 0.36, 0.8, 0.36, 0.42, 1, 1.1],
  ['court-board', board, 0.7, 0.3, 0.8, 0.36, 0.9, 2.4, 1.7],
  ['court-floor', bounce, 0.8, 0.24, 0.75, 0.4, 0.8, 2.6, 1.7],
  ['court-floor-soft', bounce, 0.2, 0.22, 0.65, 0.4, 0.36, 2.2, 1.5],
  ['court-net', swish, 1, 0.4, 0.75, 0.24, 0.72, 0, 1],
];
// 开头留 120 毫秒安静：iPhone 第一次点屏幕时要偷偷播一下来解锁，不能让人听见
const LEAD = 0.12;

function renderSound([name, make, hard, drySec, sec, wet, peak, lift, drive]) {
  const dry = new Float32Array(Math.round(drySec * RATE));
  make(dry, hard, randomizer(name.length * 7919 + name.charCodeAt(6) * 131));
  forSpeakers(dry, lift, drive);
  const channels = hall(dry, wet, Math.round(sec * RATE));
  let max = 0;
  for (const c of channels) for (let i = 0; i < c.length; i += 1) max = Math.max(max, Math.abs(c[i]));
  const fade = Math.round(0.15 * RATE);
  for (const c of channels) {
    for (let i = 0; i < c.length; i += 1) c[i] *= (peak / max) * Math.min(1, (c.length - 1 - i) / fade);
  }
  return channels;
}

function wav([left, right]) {
  const lead = Math.round(LEAD * RATE);
  const bytes = (left.length + lead) * 4;
  const b = Buffer.alloc(44 + bytes);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + bytes, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(bytes, 40);
  for (let i = 0; i < left.length; i += 1) {
    b.writeInt16LE(Math.round(left[i] * 32767), 44 + (lead + i) * 4);
    b.writeInt16LE(Math.round(right[i] * 32767), 46 + (lead + i) * 4);
  }
  return b;
}

const outDir = process.argv[2] || fileURLToPath(new URL('../public/audio/', import.meta.url));
const tmp = mkdtempSync(path.join(tmpdir(), 'shoot-sounds-'));
try {
  for (const recipe of RECIPES) {
    const file = path.join(outDir, `${recipe[0]}-v${VERSION}.mp3`);
    const source = path.join(tmp, recipe[0] + '.wav');
    writeFileSync(source, wav(renderSound(recipe)));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', source, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '96k', file]);
    console.log(path.basename(file), statSync(file).size + ' 字节');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
