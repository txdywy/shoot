// iOS (包括使用 WebKit 的 Chrome) 走系统媒体输出；桌面也可以用作回退。
const CUES = {
  test: [0.20, 0.57], click: [1.0, 0.20], gather: [1.5, 0.29], squeak: [1.5, 0.29],
  release: [2.0, 0.31], rim: [2.6, 0.58], board: [3.5, 0.32], bounce: [4.1, 0.35],
  swish: [4.75, 0.53], money: [5.55, 0.85], cheer: [6.7, 1.80], groan: [8.8, 0.76],
  tick: [9.85, 0.25], buzzer: [10.4, 0.93],
};

export function prefersMediaAudio(nav = globalThis.navigator) {
  return Boolean(nav && (/iPhone|iPad|iPod/i.test(nav.userAgent || '')
    || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)));
}

function failure(error) {
  return error?.name === 'NotAllowedError' ? 'blocked' : 'failed';
}

export function createMediaAudio({
  makeAudio = () => new Audio(),
  nav = globalThis.navigator,
  page = globalThis.document,
  musicURL = new URL('../audio/arena-loop-v1.mp3', import.meta.url).href,
  fxURL = new URL('../audio/arena-fx-v1.mp3', import.meta.url).href,
} = {}) {
  let music = null;
  let sprite = null;
  let enabled = true;
  let musicOn = true;
  let mode = 'menu';
  let unlocked = false;
  let primed = false;
  let soundState = 'idle';
  let musicState = 'idle';
  let timer = null;
  let cueSequence = 0;
  let musicSequence = 0;

  function init() {
    if (music && sprite) return;
    const track = makeAudio();
    const effects = makeAudio();
    for (const element of [track, effects]) {
      element.preload = 'auto';
      element.playsInline = true;
      element.setAttribute('playsinline', '');
    }
    track.loop = true;
    track.src = musicURL;
    effects.src = fxURL;
    track.addEventListener('error', () => { musicState = 'failed'; });
    track.addEventListener('pause', () => {
      if (musicState === 'playing' && track.paused) musicState = 'paused';
    });
    effects.addEventListener('error', () => {
      primed = false;
      soundState = 'failed';
    });
    music = track;
    sprite = effects;
    applyVolume();
  }

  function applyVolume() {
    // iOS may always use device volume; muted settings use pause instead.
    try {
      if (music) music.volume = mode === 'play' ? 0.25 : 0.55;
      if (sprite) sprite.volume = 0.9;
    } catch {
      // Volume control is optional on mobile.
    }
  }

  function setAudioSession() {
    try {
      if (nav?.audioSession) nav.audioSession.type = 'playback';
    } catch {
      // Older Safari and other browsers don't support AudioSession.
    }
  }

  function interruptCue() {
    ++cueSequence;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    sprite?.pause();
    if (soundState === 'playing' || soundState === 'loading') soundState = primed ? 'ready' : 'paused';
  }

  function pauseMusic() {
    ++musicSequence;
    music?.pause();
    if (musicState === 'playing' || musicState === 'loading') musicState = 'paused';
  }

  function startMusic(fromGesture = false) {
    if (!music || !enabled || !musicOn || page?.hidden || !unlocked) return Promise.resolve(false);
    if (musicState === 'playing' && !music.paused) return Promise.resolve(true);
    if (musicState === 'loading' && !fromGesture) return Promise.resolve(false);
    const seq = ++musicSequence;
    musicState = 'loading';
    try {
      // Do not await before this call; Safari associates it with the current gesture.
      return Promise.resolve(music.play()).then(() => {
        if (seq !== musicSequence) return false;
        musicState = 'playing';
        return true;
      }).catch((error) => {
        if (seq === musicSequence) musicState = failure(error);
        return false;
      });
    } catch (error) {
      musicState = failure(error);
      return Promise.resolve(false);
    }
  }

  function playCue(key, primer = false) {
    if (!sprite || !enabled || page?.hidden || !unlocked) return Promise.resolve(false);
    const cue = primer ? [0, 0.08] : CUES[key];
    if (!cue) return Promise.resolve(false);
    const [start, length] = cue;
    const end = start + length;
    const seq = ++cueSequence;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    soundState = 'loading';
    const finish = () => {
      if (seq !== cueSequence) return;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      sprite.pause();
      soundState = 'ready';
    };
    // iOS can reject early seeks until metadata is known. Keep the play() call
    // in the gesture and retry the same seek on metadata, without restarting.
    function seek() {
      try {
        sprite.currentTime = start;
      } catch {
        sprite.addEventListener('loadedmetadata', () => {
          if (seq === cueSequence) {
            try { sprite.currentTime = start; } catch { /* still unavailable */ }
          }
        }, { once: true });
      }
    }
    seek();
    try {
      return Promise.resolve(sprite.play()).then(() => {
        if (seq !== cueSequence) return false;
        primed = true;
        if (primer) {
          finish();
        } else {
          soundState = 'playing';
          // Use media time so a slow seek doesn't clip the requested effect.
          const deadline = Date.now() + (length + 1) * 1000;
          const monitor = () => {
            if (seq !== cueSequence) return;
            if (sprite.currentTime >= end - 0.015 || sprite.ended || Date.now() >= deadline) {
              finish();
              return;
            }
            timer = setTimeout(monitor, 15);
          };
          timer = setTimeout(monitor, Math.max(15, (length - 0.04) * 1000));
        }
        return true;
      }).catch((error) => {
        if (seq === cueSequence) {
          soundState = failure(error);
          primed = false;
        }
        return false;
      });
    } catch (error) {
      soundState = failure(error);
      primed = false;
      return Promise.resolve(false);
    }
  }

  function unlock(test = false) {
    if (!enabled || page?.hidden) return Promise.resolve(false);
    setAudioSession();
    try {
      init();
    } catch {
      soundState = 'failed';
      musicState = 'failed';
      return Promise.resolve(false);
    }
    unlocked = true;
    // Recovery and retry calls are made synchronously with the trusted event.
    // Start the audible diagnostic first so the music cannot steal its gesture.
    const effect = test ? playCue('test')
      : !primed && soundState !== 'loading' ? playCue(null, true) : Promise.resolve(primed);
    const track = startMusic(true);
    return test ? effect : Promise.all([effect, track]).then(([a, b]) => a || b);
  }

  function status() {
    const m = enabled && musicOn ? musicState : 'disabled';
    const fx = enabled ? soundState : 'disabled';
    const state = !enabled ? 'disabled'
      : [m, fx].includes('playing') ? 'playing'
      : [m, fx].includes('loading') ? 'loading'
      : [m, fx].includes('blocked') ? 'blocked'
      : [m, fx].includes('failed') ? 'failed'
      : [m, fx].includes('ready') ? 'ready'
      : [m, fx].includes('paused') ? 'paused' : 'idle';
    return { engine: 'media', state, music: m, effects: fx };
  }

  return {
    unlock,
    status,
    play: playCue,
    setSound(on) {
      enabled = Boolean(on);
      if (!enabled) {
        interruptCue();
        pauseMusic();
      } else {
        startMusic();
      }
    },
    setMusic(on) {
      musicOn = Boolean(on);
      if (!musicOn) pauseMusic();
      else startMusic();
    },
    setMode(value) {
      mode = value;
      applyVolume();
    },
    visibilityChanged() {
      if (page?.hidden) {
        interruptCue();
        pauseMusic();
      } else if (enabled && unlocked) {
        startMusic();
      }
    },
  };
}

