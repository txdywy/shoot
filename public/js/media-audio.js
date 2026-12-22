import { createCourtAudio } from './court-audio.js';

// iOS (包括使用 WebKit 的 Chrome) 走系统媒体输出；桌面也可以用作回退。
const CUES = {
  test: [0.20, 0.57], click: [1.0, 0.20], gather: [1.5, 0.29], squeak: [1.5, 0.29],
  release: [2.0, 0.31], rim: [2.6, 0.58], board: [3.5, 0.32], bounce: [4.1, 0.35],
  swish: [4.75, 0.53], money: [5.55, 0.85], cheer: [6.7, 1.80], groan: [8.8, 0.76],
  tick: [9.85, 0.25], buzzer: [10.4, 0.93],
};

const IMPACTS = new Set(['swish', 'rim', 'board']);
const MAX_QUEUED_IMPACTS = 3;
const IMPACT_ATTACK = 0.13;
const READY = Promise.resolve(true);
const priority = (cue) => cue === 'test' ? 4 : IMPACTS.has(cue) ? 3 : cue === 'bounce' ? 2 : 1;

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
  musicURL = new URL('../audio/arena-loop-v3.mp3', import.meta.url).href,
  fxURL = new URL('../audio/arena-fx-v2.mp3', import.meta.url).href,
  effectsEnabled = true,
  // effectsEnabled 只管旧的合成音效合集；投篮声走 courtAudio，两者互不依赖
  courtAudio = createCourtAudio({ makeAudio }),
} = {}) {
  let music = null;
  let sprite = null;
  let enabled = true;
  let musicOn = true;
  let effectsOn = true;
  let mode = 'menu';
  let unlocked = false;
  let primed = false;
  let soundState = 'idle';
  let musicState = 'idle';
  let timer = null;
  let cueSequence = 0;
  let musicSequence = 0;
  let musicRequest = null;
  let musicStarted = false;
  let recoveryTimer = null;
  let recoveryUsed = false;
  let courtWarmupRequested = false;
  let lastUnlockAt = -Infinity;
  let unlockPending = null;
  let activeCue = null;
  const pendingImpacts = [];

  function init() {
    if (music && (!effectsEnabled || sprite)) return;
    const track = makeAudio();
    const effects = effectsEnabled ? makeAudio() : null;
    for (const element of (effects ? [track, effects] : [track])) {
      element.preload = 'auto';
      element.playsInline = true;
      element.setAttribute('playsinline', '');
    }
    track.loop = false;
    track.src = musicURL;
    if (effects) effects.src = fxURL;
    // Some WebKit media stacks seek to 0 on native loop and never finish
    // seeking. The longer, joined track avoids the old ten-second seam;
    // reload only at its natural end so ordinary shots never touch BGM.
    track.addEventListener('ended', () => {
      if (track !== music || !track.ended || !wantsMusic() || musicRequest) return;
      try { track.load(); } catch { /* same element keeps its trusted playback */ }
      startMusic();
    });
    track.addEventListener('error', () => { musicState = 'failed'; });
    track.addEventListener('pause', () => {
      if (track !== music || !track.paused || track.ended) return;
      if (musicState === 'playing') musicState = 'paused';
      scheduleMusicRecovery();
    });
    track.addEventListener('playing', () => {
      if (track === music && wantsMusic()) musicState = 'playing';
    });
    track.addEventListener('timeupdate', () => {
      // Renew the one-shot recovery budget once decoding and time progress resume.
      if (track === music && !track.paused) recoveryUsed = false;
    });
    effects?.addEventListener('error', () => {
      interruptCue();
      primed = false;
      soundState = 'failed';
    });
    effects?.addEventListener('pause', () => {
      // System audio interruption can pause the element without changing page visibility.
      if (soundState === 'playing' && activeCue && effects.paused) {
        primed = false;
        interruptCue();
      }
    });
    effects?.addEventListener('timeupdate', () => {
      if (soundState === 'playing' && activeCue && !effects.seeking && effects.currentTime >= activeCue.end - 0.015) {
        activeCue.finish();
      } else if (soundState === 'playing') {
        activeCue?.advanceAfterAttack();
      }
    });
    effects?.addEventListener('ended', () => activeCue?.finish());
    music = track;
    sprite = effects;
    applyVolume();
  }

  const effectsActive = () => enabled && effectsOn && !page?.hidden;

  function applyVolume() {
    // iOS may always use device volume; muted settings use pause instead.
    try {
      if (music) music.volume = mode === 'play' ? 0.25 : 0.55;
      if (sprite) sprite.volume = 1;
    } catch {
      // Volume control is optional on mobile.
    }
  }

  function setAudioSession() {
    try {
      const session = nav?.audioSession;
      if (session && session.type !== 'playback') session.type = 'playback';
    } catch {
      // Older Safari and other browsers don't support AudioSession.
    }
  }

  function clearPendingImpacts() {
    while (pendingImpacts.length) pendingImpacts.shift().resolve(false);
  }

  function interruptCue() {
    ++cueSequence;
    activeCue = null;
    clearPendingImpacts();
    if (timer !== null) clearTimeout(timer);
    timer = null;
    sprite?.pause();
    if (soundState === 'playing' || soundState === 'loading') soundState = primed ? 'ready' : 'paused';
  }

  function wantsMusic() {
    return music && enabled && musicOn && !page?.hidden && unlocked;
  }

  function clearMusicRecovery() {
    if (recoveryTimer !== null) clearTimeout(recoveryTimer);
    recoveryTimer = null;
  }

  function scheduleMusicRecovery() {
    if (!wantsMusic() || !musicStarted || recoveryUsed || musicRequest || recoveryTimer !== null) return;
    // A genuine system pause can happen without visibilitychange. Retry once,
    // at the existing media position, rather than restarting for each shot.
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null;
      if (wantsMusic() && music.paused) {
        recoveryUsed = true;
        startMusic();
      }
    }, 80);
  }

  function pauseMusic() {
    clearMusicRecovery();
    ++musicSequence;
    musicRequest = null;
    recoveryUsed = false;
    if (musicState === 'playing' || musicState === 'loading') musicState = 'paused';
    music?.pause();
  }

  function startMusic() {
    if (!wantsMusic()) return Promise.resolve(false);
    // play() sets paused=false before decoding begins. Neither a pending play
    // nor a buffering track should be re-issued on touchend/click/shot.
    if (musicRequest) return musicRequest;
    if (!music.paused && !music.ended) return READY;
    clearMusicRecovery();
    const track = music;
    const seq = ++musicSequence;
    musicState = 'loading';
    try {
      // Do not await before this call; Safari associates it with the current gesture.
      const request = Promise.resolve(track.play()).then(() => {
        if (seq !== musicSequence) {
          if (!wantsMusic()) track.pause();
          return false;
        }
        musicStarted = true;
        musicState = track.paused ? 'paused' : 'playing';
        return !track.paused;
      }).catch((error) => {
        if (seq === musicSequence) musicState = failure(error);
        return false;
      }).finally(() => {
        if (musicRequest === request) musicRequest = null;
      });
      musicRequest = request;
      return request;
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
    const startedAt = Date.now();
    if (timer !== null) clearTimeout(timer);
    timer = null;
    soundState = 'loading';
    const finish = () => {
      if (seq !== cueSequence) return;
      if (timer !== null) clearTimeout(timer);
      timer = null;
      activeCue = null;
      soundState = 'ready';
      if (pendingImpacts.length && enabled && !page?.hidden) {
        const next = pendingImpacts.shift();
        // Seek the same already-playing element without pausing between hits.
        // This preserves the iOS media element's existing playback permission.
        playCue(next.key).then(next.resolve);
        return;
      }
      sprite.pause();
    };
    function advanceAfterAttack() {
      if (seq !== cueSequence || !IMPACTS.has(key) || !pendingImpacts.length || sprite.seeking) return false;
      if (sprite.currentTime < start + IMPACT_ATTACK) return false;
      finish();
      return true;
    }
    const expedite = () => {
      if (seq !== cueSequence || soundState !== 'playing' || advanceAfterAttack()) return;
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(monitor, 15);
    };
    function monitor() {
      if (seq !== cueSequence) return;
      if (advanceAfterAttack()) return;
      if ((!sprite.seeking && sprite.currentTime >= end - 0.015) || sprite.ended || Date.now() >= deadline) {
        finish();
        return;
      }
      timer = setTimeout(monitor, 15);
    }
    let deadline = Infinity;
    activeCue = { key, startedAt, end, finish, advanceAfterAttack, expedite };
    function onError(error) {
      if (seq !== cueSequence) return false;
      interruptCue();
      soundState = failure(error);
      primed = false;
      return false;
    }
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
    // WebKit can leave a redundant play() pending after a seek on an
    // already-playing element. Leave it playing and advance on media time.
    const continuing = !sprite.paused && !sprite.ended && (sprite.readyState ?? 2) >= 2;
    seek();
    try {
      return (continuing ? READY : Promise.resolve(sprite.play())).then(() => {
        if (seq !== cueSequence) {
          if (!enabled || page?.hidden) sprite.pause();
          return false;
        }
        primed = true;
        if (primer) {
          finish();
        } else {
          soundState = 'playing';
          // Use media time so a slow seek doesn't clip the requested effect.
          deadline = Date.now() + (length + 1) * 1000;
          timer = setTimeout(monitor, pendingImpacts.length ? 15 : Math.max(15, (length - 0.04) * 1000));
        }
        return true;
      }).catch(onError);
    } catch (error) {
      return Promise.resolve(onError(error));
    }
  }

  function playSprite(key) {
    if (!sprite || !enabled || page?.hidden || !unlocked || !Object.prototype.hasOwnProperty.call(CUES, key)) return Promise.resolve(false);
    if (activeCue?.key === 'test') return Promise.resolve(false);
    if (IMPACTS.has(activeCue?.key)) {
      if (!IMPACTS.has(key)) return Promise.resolve(false);
      const now = Date.now();
      const last = pendingImpacts[pendingImpacts.length - 1] || activeCue;
      if (last.key === key && now - last.startedAt < 70) return Promise.resolve(false);
      if (pendingImpacts.length >= MAX_QUEUED_IMPACTS) return Promise.resolve(false);
      return new Promise((resolve) => {
        pendingImpacts.push({ key, startedAt: now, resolve });
        activeCue.expedite();
      });
    }
    if (activeCue?.key && priority(activeCue.key) > priority(key)) return Promise.resolve(false);
    return playCue(key);
  }

  function play(key, speed) {
    if (!effectsActive() || !unlocked) return Promise.resolve(false);
    if (courtAudio && (IMPACTS.has(key) || key === 'bounce')) {
      // Do not let the common sprite mask a court transient.
      if (activeCue?.key && activeCue.key !== 'test' && !IMPACTS.has(activeCue.key)) interruptCue();
      return courtAudio.play(key, speed).then(({ audible, fallback }) => {
        if (audible) return true;
        return fallback && effectsActive() ? playSprite(key) : false;
      });
    }
    if (courtAudio?.active() && key !== 'test') return Promise.resolve(false);
    return playSprite(key);
  }

  function unlock(test = false) {
    if (!enabled || page?.hidden || (test && !effectsEnabled)) return Promise.resolve(false);
    if (!effectsEnabled) {
      const court = effectsOn ? courtAudio : null;
      if (!musicOn && !court) return Promise.resolve(false);
      if (!unlocked || !music) {
        setAudioSession();
        try { init(); } catch {
          musicState = 'failed';
          return Promise.resolve(false);
        }
        unlocked = true;
      }
      // 音乐和投篮声都必须在这次点击里直接开播，iOS 才放行
      const track = startMusic();
      court?.prime();
      return track;
    }
    const now = Date.now();
    if (!test && unlocked && primed && courtWarmupRequested
      && (!musicOn || musicRequest || (!music?.paused && !music?.ended))) return musicRequest || READY;
    // The same interaction may arrive as touchend, click and a gameplay call.
    if (!test && unlockPending && now - lastUnlockAt < 180
      && (soundState === 'loading' || musicState === 'loading')) return unlockPending;
    lastUnlockAt = now;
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
    if (test) clearPendingImpacts();
    const effect = test ? playCue('test')
      : !primed && soundState !== 'loading' ? playCue(null, true) : Promise.resolve(primed);
    const track = startMusic();
    if (!courtWarmupRequested || test) {
      courtWarmupRequested = true;
      courtAudio?.prime();
    }
    if (test) return effect;
    unlockPending = Promise.all([effect, track]).then(([a, b]) => a || b);
    return unlockPending;
  }

  function status() {
    const m = enabled && musicOn ? musicState : 'disabled';
    const fx = !enabled || !effectsOn || !(effectsEnabled || courtAudio) ? 'disabled'
      : effectsEnabled ? soundState : unlocked ? 'ready' : 'idle';
    const state = !enabled ? 'disabled'
      : [m, fx].includes('playing') ? 'playing'
      : [m, fx].includes('loading') ? 'loading'
      : [m, fx].includes('blocked') ? 'blocked'
      : [m, fx].includes('failed') ? 'failed'
      : [m, fx].includes('ready') ? 'ready'
      : [m, fx].includes('paused') ? 'paused' : 'idle';
    return { engine: 'media', state, music: m, effects: fx, court: courtAudio?.status() };
  }

  return {
    unlock,
    status,
    play,
    setSound(on) {
      enabled = Boolean(on);
      courtAudio?.setActive(effectsActive());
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
    setEffects(on) {
      effectsOn = Boolean(on);
      courtAudio?.setActive(effectsActive());
      if (!effectsOn) interruptCue();
      else if (unlocked) courtAudio?.prime();
    },
    visibilityChanged() {
      courtAudio?.setActive(effectsActive());
      if (page?.hidden) {
        interruptCue();
        pauseMusic();
      } else if (enabled && unlocked) {
        startMusic();
      }
    },
  };
}



