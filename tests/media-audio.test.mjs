import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaAudio, prefersMediaAudio } from '../public/js/media-audio.js';

function fixture() {
  const nodes = [];
  const page = { hidden: false };
  const nav = { audioSession: {} };
  class AudioElement extends EventTarget {
    paused = true;
    currentTime = 0;
    requests = [];
    constructor() { super(); nodes.push(this); }
    setAttribute() {}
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
  const audio = createMediaAudio({ makeAudio: () => new AudioElement(), nav, page, musicURL: '/music.mp3', fxURL: '/fx.mp3' });
  return { audio, nodes, page, nav };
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

test('initial gesture primes one sprite, enables looping music, and background restores only music', async () => {
  const f = fixture();
  const start = f.audio.unlock();
  const [track, fx] = f.nodes;
  assert.equal(fx.requests[0].at, 0);
  assert.equal(track.requests.length, 1);
  assert.equal(track.loop, true);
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

