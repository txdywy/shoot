import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = (await readFile(new URL('../public/js/audio.js', import.meta.url), 'utf8'))
  .replace("'./media-audio.js'", JSON.stringify(new URL('../public/js/media-audio.js', import.meta.url).href));
let loadCount = 0;

async function fixture({ rejectReverb = false } = {}) {
  const saved = { window: globalThis.window, document: globalThis.document, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval };
  const page = new EventTarget();
  page.hidden = false;
  const timers = new Map();
  const instances = [];
  let timerId = 0;
  class Param {
    value = 0;
    setTargetAtTime(value) { this.value = value; }
    setValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime(value) { this.value = value; }
    linearRampToValueAtTime(value) { this.value = value; }
    cancelScheduledValues() {}
  }
  class Node {
    gain = new Param();
    frequency = new Param();
    Q = new Param();
    detune = new Param();
    threshold = new Param();
    ratio = new Param();
    attack = new Param();
    release = new Param();
    constructor(audio) { this.audio = audio; }
    connect(target) { return target; }
    start(time = 0) { this.audio.starts.push(time); }
    stop() {}
  }
  class Audio extends EventTarget {
    state = 'suspended';
    currentTime = 0;
    sampleRate = 100;
    starts = [];
    resumes = [];
    destination = new Node(this);
    constructor() { super(); instances.push(this); }
    transition(state) { this.state = state; this.dispatchEvent(new Event('statechange')); }
    resume() {
      return new Promise((resolve, reject) => this.resumes.push({
        allow: () => { this.transition('running'); resolve(); },
        deny: () => reject(new Error('Autoplay blocked')),
      }));
    }
    suspend() { this.transition('suspended'); return Promise.resolve(); }
    close() { this.transition('closed'); return Promise.resolve(); }
    createGain() { return new Node(this); }
    createOscillator() { return new Node(this); }
    createDynamicsCompressor() { return new Node(this); }
    createConvolver() { if (rejectReverb) throw new Error('Reverb unavailable'); return new Node(this); }
    createBufferSource() { return new Node(this); }
    createBiquadFilter() { return new Node(this); }
    createBuffer(channels, length, rate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { duration: length / rate, getChannelData: (channel) => data[channel] };
    }
  }
  globalThis.window = { webkitAudioContext: Audio };
  globalThis.document = page;
  globalThis.setInterval = (fn) => { timers.set(++timerId, fn); return timerId; };
  globalThis.clearInterval = (id) => timers.delete(id);
  const tag = '\n// fixture:' + ++loadCount;
  try {
    const audio = await import('data:text/javascript;base64,' + Buffer.from(source + tag).toString('base64'));
    return { audio, page, timers, instances, restore() { Object.assign(globalThis, saved); } };
  } catch (error) {
    Object.assign(globalThis, saved);
    throw error;
  }
}

test('denied first gesture retries on the same context, then music begins once', async () => {
  const f = await fixture();
  try {
    const first = f.audio.unlockAudio();
    const a = f.instances[0];
    assert.equal(a.resumes.length, 1, 'resume called synchronously inside gesture');
    assert.equal(f.timers.size, 0);
    a.resumes[0].deny();
    await first;
    assert.equal(f.timers.size, 0);
    const second = f.audio.unlockAudio();
    a.resumes[1].allow();
    await second;
    assert.equal(f.instances.length, 1);
    assert.equal(f.timers.size, 1);
    assert.ok(a.starts.some((time) => time >= 0.06));
    const count = a.starts.length;
    f.audio.unlockAudio();
    assert.equal(a.starts.length, count, 'running context is not primed again');
    assert.equal(f.timers.size, 1);
  } finally { f.restore(); }
});

test('background/interruption stops scheduling and next gesture repairs denied automatic resume', async () => {
  const f = await fixture();
  try {
    const pending = f.audio.unlockAudio();
    const a = f.instances[0];
    a.resumes[0].allow();
    await pending;
    a.transition('interrupted');
    assert.equal(f.timers.size, 0);
    f.page.hidden = true;
    f.page.dispatchEvent(new Event('visibilitychange'));
    f.page.hidden = false;
    f.page.dispatchEvent(new Event('visibilitychange'));
    a.resumes[1].deny();
    await new Promise((resolve) => setImmediate(resolve));
    a.transition('interrupted');
    a.currentTime = 20;
    const retry = f.audio.unlockAudio();
    a.resumes[2].allow();
    await retry;
    assert.equal(f.timers.size, 1);
    assert.ok(a.starts.some((time) => time > 20));
    const total = a.starts.length;
    a.currentTime = 10000;
    [...f.timers.values()][0]();
    assert.ok(a.starts.length - total < 25, 'does not replay overdue beats');
  } finally { f.restore(); }
});

test('music-only release blocks every synthesized effect and keeps music available without reverb', async () => {
  const f = await fixture({ rejectReverb: true });
  try {
    f.audio.setSound(false);
    f.audio.unlockAudio();
    assert.equal(f.instances.length, 0);
    f.audio.setSound(true);
    f.audio.setMusic(false);
    const pending = f.audio.unlockAudio();
    const a = f.instances[0];
    a.resumes[0].allow();
    await pending;
    const total = a.starts.length;
    for (const fn of Object.values(f.audio.sfx)) fn(3);
    assert.equal(await f.audio.testSound(), false);
    assert.equal(a.starts.length, total);
    assert.equal(f.audio.getAudioStatus().effects, 'disabled');
    assert.equal(f.timers.size, 0);
    f.audio.setMusic(true);
    assert.equal(f.timers.size, 1);
    f.audio.setSound(false);
    assert.equal(f.timers.size, 0);
  } finally { f.restore(); }
});

