// Fixed-source court sounds avoid relying on seeks inside a shared effects sprite.
const FILES = Object.freeze({
  board: 'court-board-v1.mp3',
  bounce: 'court-floor-v1.mp3',
  rim: 'court-rim-v1.mp3',
  swish: 'court-net-v1.mp3',
});
const PRIME_TIME = 0.035;
const AUDIBLE_TIME = 0.15; // Assets have 120 ms of quiet leading PCM for trusted prewarm.
const START_TIMEOUT = 1800;
const COOLDOWN = 65;
const PRIME_RETRY = 500;

export function createCourtAudio({
  makeAudio = () => new Audio(),
  urlFor = (file) => new URL('../audio/' + file, import.meta.url).href,
} = {}) {
  const clips = new Map();
  let initialized = false;
  let active = true;

  function cancel(clip, state = clip.primed ? 'ready' : 'idle', fallback = false) {
    const job = clip.job;
    clip.job = null;
    if (job?.timer != null) clearTimeout(job.timer);
    clip.state = state;
    clip.audio.pause();
    job?.resolve({ audible: false, fallback });
  }

  function progress(clip) {
    const { audio, job } = clip;
    if (!job || audio.paused || audio.seeking) return;
    const elapsed = audio.currentTime;
    if (!Number.isFinite(elapsed) || elapsed < (job.prime ? PRIME_TIME : AUDIBLE_TIME)) return;
    clip.primed = true;
    if (job.prime) {
      cancel(clip, 'ready');
      return;
    }
    if (clip.state !== 'playing') {
      clip.state = 'playing';
      clip.lastAudible = Date.now();
      if (job.timer != null) clearTimeout(job.timer);
      job.timer = null;
      job.resolve({ audible: true, fallback: false });
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    for (const [key, file] of Object.entries(FILES)) {
      try {
        const audio = makeAudio();
        const clip = { audio, primed: false, state: 'idle', lastAudible: null, lastRequest: -Infinity, lastPrime: -Infinity, job: null };
        clips.set(key, clip);
        audio.preload = 'auto';
        audio.playsInline = true;
        audio.setAttribute('playsinline', '');
        audio.src = urlFor(file);
        audio.volume = 1;
        for (const event of ['timeupdate', 'playing', 'seeked']) {
          audio.addEventListener(event, () => progress(clip));
        }
        audio.addEventListener('ended', () => {
          progress(clip);
          cancel(clip);
        });
        audio.addEventListener('pause', () => {
          if (!clip.job || !audio.paused) return;
          const mayFallback = clip.state !== 'playing' && !clip.job.prime;
          cancel(clip, 'paused', mayFallback);
        });
        audio.addEventListener('error', () => {
          const mayFallback = Boolean(clip.job && !clip.job.prime && clip.state !== 'playing');
          clip.primed = false;
          cancel(clip, 'failed', mayFallback);
        });
      } catch {
        // An unavailable element does not stop other court effects or music.
      }
    }
  }

  function run(clip, prime) {
    if (!active) return Promise.resolve({ audible: false, fallback: false });
    if (clip.job) {
      const previous = clip.job;
      if (previous.timer != null) clearTimeout(previous.timer);
      previous.resolve({ audible: false, fallback: false });
      // Keep this fixed element unlocked when an impact supersedes a primer.
      clip.job = null;
    }
    const { audio } = clip;
    const job = { prime, timer: null, resolve: null };
    const result = new Promise((resolve) => { job.resolve = resolve; });
    clip.job = job;
    clip.state = prime ? 'warming' : 'loading';
    try { audio.currentTime = 0; } catch { /* unopened media begins at zero */ }
    const fail = (state) => {
      if (clip.job !== job) {
        if (!clip.job && !active) audio.pause();
        return;
      }
      if (clip.state === 'playing') return;
      clip.primed = false;
      cancel(clip, state, !prime);
    };
    try {
      // This happens in the same trusted callback for prewarm and for gesture-driven impacts.
      Promise.resolve(audio.play()).then(() => {
        if (clip.job === job) progress(clip);
        else if (!clip.job) audio.pause();
      }).catch((error) => fail(error?.name === 'NotAllowedError' ? 'blocked' : 'failed'));
    } catch (error) {
      fail(error?.name === 'NotAllowedError' ? 'blocked' : 'failed');
    }
    const deadline = Date.now() + START_TIMEOUT;
    function tick() {
      if (clip.job !== job) return;
      progress(clip);
      if (clip.job !== job || clip.state === 'playing') return;
      if (Date.now() >= deadline) fail('failed');
      else job.timer = setTimeout(tick, 15);
    }
    if (clip.job === job) job.timer = setTimeout(tick, 15);
    return result;
  }

  return {
    prime() {
      if (!active) return;
      init();
      const now = Date.now();
      for (const clip of clips.values()) {
        if (!clip.primed && !clip.job && now - clip.lastPrime >= PRIME_RETRY) {
          clip.lastPrime = now;
          run(clip, true);
        }
      }
    },
    play(key) {
      if (!active) return Promise.resolve({ audible: false, fallback: false });
      init();
      const clip = clips.get(key);
      if (!clip) return Promise.resolve({ audible: false, fallback: true });
      const now = Date.now();
      if (now - clip.lastRequest < COOLDOWN) return Promise.resolve({ audible: false, fallback: false });
      clip.lastRequest = now;
      return run(clip, false);
    },
    active() {
      return [...clips.values()].some((clip) => clip.job && !clip.job.prime);
    },
    setActive(on) {
      active = Boolean(on);
      if (!active) for (const clip of clips.values()) cancel(clip);
    },
    status() {
      return Object.fromEntries(Object.keys(FILES).map((key) => {
        const clip = clips.get(key);
        return [key, {
          state: !active ? 'disabled' : clip?.state || 'idle',
          position: clip?.audio.currentTime || 0,
          duration: Number.isFinite(clip?.audio.duration) ? clip.audio.duration : null,
          lastAudible: clip?.lastAudible ?? null,
        }];
      }));
    },
  };
}

