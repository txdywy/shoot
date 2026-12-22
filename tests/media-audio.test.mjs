import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaAudio, prefersMediaAudio } from '../public/js/media-audio.js';
import { createCourtAudio } from '../public/js/court-audio.js';

function fixture({ standalone = false, effectsEnabled = true } = {}) {
  const nodes = [];
  const page = { hidden: false };
  const writes = [];
  const nav = { audioSession: { set type(value) { writes.push(value); }, get type() { return writes[writes.length - 1]; } } };
  class AudioElement extends EventTarget {
    paused = true;
    readyState = 4;
    currentTime = 0;
    requests = [];
    constructor() { super(); nodes.push(this); }
    setAttribute() {}
    load() { this.currentTime = 0; this.ended = false; }
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
    play() {
      const at = this.currentTime;
      return new Promise((resolve, reject) => {
        this.requests.push({
          at,
          allow: () => { this.paused = false; resolve(); },
          deny: (name) => reject(Object.assign(new Error('Playback denied'), { name })),
        });
      });
    }
  }
  const makeAudio = () => new AudioElement();
  const courtAudio = standalone ? createCourtAudio({ makeAudio, urlFor: (file) => '/audio/' + file }) : null;
  const audio = createMediaAudio({ makeAudio, nav, page, musicURL: '/music.mp3', fxURL: '/fx.mp3', effectsEnabled, courtAudio });
  return { audio, nodes, page, nav, writes };
}

test('native media on Safari, Chrome for iOS and iPad desktop user agents', () => {
  assert.equal(prefersMediaAudio({ userAgent: 'iPhone Safari' }), true);
  assert.equal(prefersMediaAudio({ userAgent: 'iPhone CriOS' }), true);
  assert.equal(prefersMediaAudio({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 5 }), true);
  assert.equal(prefersMediaAudio({ userAgent: 'Macintosh', platform: 'MacIntel', maxTouchPoints: 0 }), false);
});

test('trusted test starts audible sprite synchronously with music disabled and retries autoplay denial', async () => {
  const f = fixture();
  f.audio.setMusic(false);
  const first = f.audio.unlock(true);
  assert.equal(f.nav.audioSession.type, 'playback');
  assert.equal(f.nodes.length, 2);
  const [track, fx] = f.nodes;
  assert.equal(track.requests.length, 0);
  assert.equal(fx.requests[0].at, .2);
  fx.requests[0].deny('NotAllowedError');
  assert.equal(await first, false);
  assert.equal(f.audio.status().effects, 'blocked');
  const retry = f.audio.unlock(true);
  fx.requests[1].allow();
  assert.equal(await retry, true);
  assert.equal(f.audio.status().effects, 'playing');
  f.audio.setSound(false);
  assert.equal(f.audio.status().state, 'disabled');
  assert.ok(fx.paused);
  assert.equal(await f.audio.unlock(true), false);
});

test('initial gesture primes one sprite, enables music, and background restores only music', async () => {
  const f = fixture();
  const start = f.audio.unlock();
  const [track, fx] = f.nodes;
  assert.equal(fx.requests[0].at, 0);
  assert.equal(track.requests.length, 1);
  assert.equal(track.loop, false);
  fx.requests[0].allow();
  track.requests[0].allow();
  assert.equal(await start, true);
  assert.equal(f.audio.status().effects, 'ready');
  assert.ok(fx.paused);
  const bounce = f.audio.play('bounce');
  assert.equal(fx.requests[1].at, 4.1);
  fx.requests[1].allow();
  assert.equal(await bounce, true);
  f.page.hidden = true;
  f.audio.visibilityChanged();
  assert.ok(track.paused && fx.paused);
  f.page.hidden = false;
  f.audio.visibilityChanged();
  assert.equal(track.requests.length, 2);
  assert.equal(fx.requests.length, 2);
  track.requests[1].allow();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.audio.status().music, 'playing');
  f.audio.setMusic(false);
  assert.ok(track.paused);
  assert.equal(f.audio.status().music, 'disabled');
});


async function readyEffects(f) {
  f.audio.setMusic(false);
  const start = f.audio.unlock();
  const sprite = f.nodes[1];
  sprite.requests[0].allow();
  await start;
  return sprite;
}

function progress(sprite, time) {
  sprite.currentTime = time;
  sprite.dispatchEvent(new Event('timeupdate'));
}

test('same-frame cheer, UI, and bounce do not cut off a swish or shorten its tail', async () => {
  const f = fixture();
  const fx = await readyEffects(f);
  const swish = f.audio.play('swish');
  assert.equal(fx.requests[1].at, 4.75);
  assert.equal(await f.audio.play('cheer'), false);
  assert.equal(await f.audio.play('click'), false);
  assert.equal(await f.audio.play('bounce'), false);
  assert.equal(fx.requests.length, 2);
  fx.requests[1].allow();
  await swish;
  progress(fx, 4.91);
  assert.equal(fx.paused, false, 'no other impact means the full cue plays');
  progress(fx, 5.28);
  assert.ok(fx.paused);
});

test('rim, board, then net each play their attack in media time without a pause between impacts', async () => {
  const f = fixture();
  const fx = await readyEffects(f);
  const rim = f.audio.play('rim');
  assert.equal(fx.requests[1].at, 2.6);
  assert.equal(await f.audio.play('rim'), false, 'same-frame duplicate is ignored');
  const board = f.audio.play('board');
  const net = f.audio.play('swish');
  fx.requests[1].allow();
  assert.equal(await rim, true);
  progress(fx, 2.72);
  assert.equal(fx.requests.length, 2, 'current impact has not played its full attack');
  progress(fx, 2.74);
  assert.equal(fx.currentTime, 3.5);
  assert.equal(fx.paused, false, 'continuation seeks the same unlocked element');
  assert.equal(fx.requests.length, 2, 'do not call play() again on WebKit while it is already running');
  assert.equal(await board, true);
  progress(fx, 3.64);
  assert.equal(fx.currentTime, 4.75);
  assert.equal(fx.requests.length, 2);
  assert.equal(await net, true);
  progress(fx, 5.28);
  assert.ok(fx.paused);
});

test('critical attacks preempt crowd audio, and hiding or muting clears queued impacts', async () => {
  const f = fixture();
  const fx = await readyEffects(f);
  const cheer = f.audio.play('cheer');
  fx.requests[1].allow();
  await cheer;
  const board = f.audio.play('board');
  assert.equal(fx.currentTime, 3.5);
  const queued = f.audio.play('rim');
  assert.equal(fx.requests.length, 2);
  await board;
  f.page.hidden = true;
  f.audio.visibilityChanged();
  assert.equal(await queued, false);
  assert.ok(fx.paused);
  f.page.hidden = false;
  f.audio.visibilityChanged();
  const net = f.audio.play('swish');
  const next = f.audio.play('rim');
  fx.requests[2].allow();
  await net;
  f.audio.setSound(false);
  assert.equal(await next, false);
  assert.ok(fx.paused);
});

test('duplicate gesture hooks and the manual test leave a healthy audio session alone', async () => {
  const f = fixture();
  const first = f.audio.unlock();
  assert.equal(f.audio.unlock(), first);
  const [track, fx] = f.nodes;
  fx.requests[0].allow();
  track.requests[0].allow();
  await first;
  assert.equal(await f.audio.unlock(), true);
  assert.equal(f.writes.length, 1);
  assert.equal(fx.requests.length, 1);
  assert.equal(track.requests.length, 1);
  const manual = f.audio.unlock(true);
  assert.equal(f.writes.length, 1);
  assert.equal(fx.requests[1].at, .2);
  fx.requests[1].allow();
  assert.equal(await manual, true);
  f.audio.setSound(false);
});


test('a play request marked unpaused but unbuffered still waits for real playback on first test', async () => {
  const f = fixture();
  f.audio.setMusic(false);
  const initial = f.audio.unlock();
  const fx = f.nodes[1];
  fx.paused = false;
  fx.readyState = 0;
  const testTone = f.audio.unlock(true);
  assert.equal(fx.requests.length, 2);
  assert.equal(fx.requests[1].at, 0.2);
  let settled = false;
  testTone.then(() => { settled = true; });
  await new Promise(r => setImmediate(r));
  assert.equal(settled,false);
  fx.readyState = 4;
  fx.requests[1].allow();
  fx.requests[0].allow();
  assert.equal(await testTone,true);
  await initial;
  f.audio.setSound(false);
});

async function startedCourt({ effectsEnabled = true } = {}) {
  const f = fixture({ standalone: true, effectsEnabled });
  f.audio.setMusic(!effectsEnabled);
  const primed = f.audio.unlock();
  const sprite = effectsEnabled ? f.nodes[1] : null;
  const clips = f.nodes.slice(effectsEnabled ? 2 : 1);
  assert.equal(clips.length, 6);
  (sprite || f.nodes[0]).requests[0].allow();
  await primed;
  for (const clip of clips) {
    assert.equal(clip.requests[0].at, 0);
    clip.requests[0].allow();
    await new Promise((resolve) => setImmediate(resolve));
    progress(clip, 0.04);
    assert.ok(clip.paused, 'trusted prewarm stops well before sound');
  }
  return { f, sprite, clips };
}

test('fixed files start at prepared cues, play board/floor/rim/net concurrently, and prove media time past silence', async () => {
  const { f, sprite, clips } = await startedCourt();
  assert.deepEqual(clips.map((clip) => clip.src), ['board', 'floor', 'floor-soft', 'rim', 'rim-soft', 'net'].map((name) => '/audio/court-' + name + '-v2.mp3'));
  const keys = ['board', 'bounce', 'rim', 'swish'];
  const plays = keys.map((key) => f.audio.play(key));
  const used = [0, 1, 3, 5].map((i) => clips[i]);
  for (const clip of used) {
    assert.equal(clip.requests[1].at, 0.105, 'a warm clip skips its quiet lead-in');
    clip.requests[1].allow();
    progress(clip, 0.13);
    assert.equal(clip.paused, false);
  }
  assert.ok(keys.every((key) => f.audio.status().court[key].state === 'loading'));
  assert.equal(await f.audio.play('cheer'), false);
  for (const clip of used) progress(clip, 0.17);
  assert.deepEqual(await Promise.all(plays), [true, true, true, true]);
  assert.ok(keys.every((key) => f.audio.status().court[key].lastAudible));
  assert.equal(sprite.requests.length, 1, 'no duplicate sprite fallback');
  f.audio.setSound(false);
  assert.ok(clips.every((clip) => clip.paused));
});

test('denied fixed-source cue stops the clip before one sprite fallback', async () => {
  const { f, sprite, clips } = await startedCourt();
  const board = f.audio.play('board');
  clips[0].requests[1].deny('NotAllowedError');
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(clips[0].paused);
  assert.equal(f.audio.status().court.board.state, 'blocked');
  assert.equal(sprite.requests[1].at, 3.5);
  sprite.requests[1].allow();
  assert.equal(await board, true);
  f.audio.setSound(false);
  assert.equal(sprite.requests.length, 2);
});

test('muting or hiding a pending standalone cue cannot trigger fallback', async () => {
  const { f, sprite, clips } = await startedCourt();
  const rim = f.audio.play('rim');
  clips[3].requests[1].allow();
  progress(clips[3], 0.06);
  f.page.hidden = true;
  f.audio.visibilityChanged();
  assert.equal(await rim, false);
  assert.ok(clips[3].paused);
  assert.equal(sprite.requests.length, 1);
});



test('a completed cue is recognized even when every progress callback was delayed', async () => {
  const { f, sprite, clips } = await startedCourt();
  const clip = clips[0];
  const played = f.audio.play('board');
  clip.requests[1].allow();
  // Simulate a busy main thread that handles pause/ended only after the
  // native clock has advanced through the entire preloaded impact.
  clip.currentTime = .552;
  clip.ended = true;
  clip.paused = true;
  clip.dispatchEvent(new Event('pause'));
  clip.dispatchEvent(new Event('ended'));
  assert.equal(await played, true);
  assert.ok(f.audio.status().court.board.lastAudible > 0);
  assert.equal(sprite.requests.length, 1, 'never play an audible clip a second time via fallback');
  f.audio.setSound(false);
});

test('slow BGM decode only issues one play request across shot gestures and keeps media position', async () => {
  const f = fixture({ standalone: true });
  const first = f.audio.unlock();
  const [track, sprite, ...clips] = f.nodes;
  sprite.requests[0].allow();
  for (const clip of clips) {
    clip.requests[0].allow();
    progress(clip, 0.04);
  }
  // Simulate WebKit: paused=false as soon as play() queues, decode may arrive later.
  track.paused = false;
  track.currentTime = 2.45;
  f.audio.setMode('play');
  f.audio.unlock();
  f.audio.unlock();
  f.audio.setMusic(true);
  f.audio.setSound(true);
  assert.equal(track.requests.length, 1);
  track.requests[0].allow();
  await first;
  const fired = f.audio.play('board');
  clips[0].requests[1].allow();
  progress(clips[0], 0.17);
  assert.equal(await fired, true);
  f.audio.unlock();
  progress(track, 3.14);
  assert.equal(track.currentTime, 3.14);
  assert.equal(track.requests.length, 1);
  assert.equal(track.paused, false);
  assert.equal(f.writes.length, 1);
  f.audio.setSound(false);
});

test('unexpected system pause gets one position-preserving retry; muting cannot trigger it', async () => {
  const f = fixture();
  let initial = f.audio.unlock();
  const [track, sprite] = f.nodes;
  sprite.requests[0].allow();
  track.requests[0].allow();
  await initial;
  progress(track, 4.2);
  track.pause();
  await new Promise((resolve) => setTimeout(resolve, 105));
  assert.equal(track.requests.length, 2);
  assert.equal(track.requests[1].at, 4.2);
  f.audio.unlock();
  f.audio.unlock();
  assert.equal(track.requests.length, 2);
  track.requests[1].allow();
  await new Promise((resolve) => setImmediate(resolve));
  f.audio.setMusic(false);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(track.requests.length, 2);
  assert.ok(track.paused);
});



test('restart music only after a natural end, bypassing native seek-to-zero looping', async () => {
  const f = fixture();
  const ready = f.audio.unlock();
  const [track, sprite] = f.nodes;
  sprite.requests[0].allow();
  track.requests[0].allow();
  await ready;
  track.currentTime = 83;
  track.ended = true;
  track.pause();
  track.dispatchEvent(new Event('ended'));
  assert.equal(track.requests.length, 2);
  assert.equal(track.requests[1].at, 0);
  track.requests[1].allow();
  await new Promise(r => setImmediate(r));
  assert.equal(track.paused, false);
  f.audio.setMusic(false);
  track.ended = true;
  track.dispatchEvent(new Event('ended'));
  assert.equal(track.requests.length, 2, 'never loop when muted');
});


test('music-only mode creates no effects elements and plays through gameplay gestures', async () => {
  const nodes = [];
  class Track extends EventTarget {
    paused = true;
    currentTime = 0;
    plays = 0;
    setAttribute() {}
    play() { this.paused = false; this.plays++; return Promise.resolve(); }
    pause() { this.paused = true; this.dispatchEvent(new Event('pause')); }
  }
  const music = createMediaAudio({
    effectsEnabled:false, courtAudio:null, musicURL:'/music.mp3', fxURL:'/never-load.mp3',
    makeAudio:() => { const node=new Track(); nodes.push(node); return node; },
    page:{hidden:false},
  });
  music.setMusic(false);
  assert.equal(await music.unlock(), false);
  assert.equal(nodes.length, 0);
  music.setMusic(true);
  assert.equal(await music.unlock(), true);
  for (const key of ['click','tick','buzzer','gather','release','rim','board','bounce','swish','cheer']) {
    assert.equal(await music.play(key), false);
  }
  assert.equal(await music.unlock(true), false);
  assert.equal(await music.unlock(), true);
  assert.equal(nodes.length, 1);
  assert.equal(nodes[0].src, '/music.mp3');
  assert.equal(nodes[0].plays, 1);
  assert.equal(music.status().effects, 'disabled');
  assert.equal(music.status().music, 'playing');
  nodes[0].currentTime = 5.24;
  music.setMusic(false);
  assert.ok(nodes[0].paused);
  music.setMusic(true);
  assert.equal(nodes[0].currentTime, 5.24);
  assert.equal(nodes[0].plays, 2);
});

test('shot sounds work without the old sprite, pick soft or hard by speed, and switch off apart from the music', async () => {
  const { f, clips } = await startedCourt({ effectsEnabled: false });
  assert.ok(!f.nodes.some((node) => node.src === '/fx.mp3'), 'the retired sprite is never created');
  const [, floor, floorSoft, rim, rimSoft] = clips;
  f.audio.play('rim', 5);
  f.audio.play('bounce', 3);
  assert.equal(rim.requests.length, 2);
  assert.equal(floorSoft.requests.length, 2);
  f.audio.play('rim', 1);
  assert.equal(rimSoft.requests.length, 1, 'soft and hard rim share one cooldown');
  assert.equal(floor.requests.length, 1);
  assert.equal(await f.audio.play('cheer'), false);

  f.audio.setEffects(false);
  assert.ok(clips.every((clip) => clip.paused));
  assert.equal(await f.audio.play('swish'), false);
  assert.equal(f.audio.status().effects, 'disabled');
  assert.equal(f.nodes.find((node) => node.src === '/music.mp3').paused, false, 'music keeps playing');
  f.audio.setEffects(true);
  assert.equal(f.audio.status().effects, 'ready');
  f.audio.play('swish');
  assert.equal(clips[5].requests.length, 2);
  f.audio.setSound(false);
});

test('shot sounds unlock on the first gesture even when music is off', async () => {
  const f = fixture({ standalone: true, effectsEnabled: false });
  f.audio.setMusic(false);
  f.audio.unlock();
  const [music, ...clips] = f.nodes;
  assert.equal(music.requests.length, 0);
  assert.equal(clips.length, 6);
  assert.ok(clips.every((clip) => clip.requests.length === 1));
  f.audio.setSound(false);
});
