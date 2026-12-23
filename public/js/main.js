import { createMeter } from './meter.js';
import { peakProfile, withPeakLook } from './peak-profile.js';
import { createTeamMark } from './team-marks.js';
import { rosterMatches, popularRoster, pickContestOpponents, ROSTER_PAGE_SIZE } from './selection.js';
import { paintResult, summarizeRound } from './result.js';
import { startSwipe, moveSwipe, readSwipe, swipeDeadline } from './swipe.js';
import { createWorld } from './scene.js';
import { createFx, detectFxTier } from './fx.js';
import { planCelebration, rackSweep } from './celebrate.js';
import { SHOOTERS, STATION_NAMES, getShooter, ratings } from './shooters.js';
import {
  Round, buildSpots, ROUND_SECONDS, TIEBREAK_SECONDS, qualify, finalOrder, champion, rank,
  makeRng, simulateRound, totalBalls,
} from './contest.js';
import {
  holdForValue, judgeRelease, jumpReleaseErrors, launchReticleShot, G, BALL_R, RIM_R,
  createBall, stepBall, isDecided, STEP, GRADE_TEXT, spotPosition, RIM_H, zoneFor, traceAimArc,
  perfectAim, PERFECT_REACH, PERFECT_REACH_JUMP, SWIPE_TEXT,
} from './shot.js';
import { cameraPath, staminaAt, shotControl, drawBias, cpuShooter, shotHandSign, baseEyeHeight, GRAB_SEC, MOVE_SEC, MOVE_LEAD_SEC, DESCENT_SCALE, releasePlan, idealJumpHeight, hangForPress, jumpCharge, risingTimeAtPower, fallFraction, touchAimX, aimDrag, aimCorrection, hoopProjection, reticleStart } from './control.js';
import { portraitMarkup } from './portraits.js';
import { photoPortraitReferences, preloadPortraitReactions } from './photo-portraits.js';
import { drawJersey, jerseyDataUrl } from './jersey.js';
import { paintReport, recentTrend } from './report.js';
import { createRecords, DIFF_TEXT } from './records.js';
import { createCareer, nextBadge, badgeCard, badgeStrip } from './career.js';
import { DAILY_MODES, createDaily, dailyHint, dailySpec, dailyVerdict, dayNumber, goalsFor, starText } from './daily.js';
import { coachStart, coachNext, COACH_MAKES } from './coach.js';
import { sfx, unlockAudio, previewShot, setEffects, setMusic, setMusicMode, vibrate } from './audio.js';
import {
  JUMP_SPOTS, JUMP_MODES, WORLD_ROUTE, CLOCK_SECONDS, APEX_STREAK, ZONE_TEXT, ZONE_POINTS, HEAT_COLORS,
  jumpShooter, jumpSpot, hangTime, clockPoints, nextClockSpot, addChart, heatLevel, advanceWorld, courtSvg,
} from './jumpshot.js';

const $ = (id) => document.getElementById(id);

// ---------- 设置与存档 ----------
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem('shoot.' + k);
      return v === null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('shoot.' + k, JSON.stringify(v));
    } catch (e) {
      /* 无痕模式等情况下存不了 */
    }
  },
};
// 默认轻松难度。这次更新后每个人先回到轻松一次（之前存过的选择也重置一次），之后再选什么就记住什么。
if (store.get('difficultyDefault', null) !== 'easy') {
  store.set('difficulty', 'easy');
  store.set('difficultyDefault', 'easy');
}
// 炸裂特效默认关（用户要求）。这次更新后每个人先回到关一次，之后再选什么就记住什么。
if (store.get('bigFxDefault', null) !== 'off') {
  store.set('bigFx', false);
  store.set('bigFxDefault', 'off');
}
const settings = {
  difficulty: store.get('difficulty', 'easy'),
  music: store.get('music', true),
  sfx: store.get('sfx', true),
  // 炸裂进球特效（大字标题、光芒、礼花、金币、彩蛋），默认关；关着时只留篮筐一圈小光和分数
  bigFx: store.get('bigFx', false),
  hintSeen: store.get('hintSeenSwipe', false),
};
if (!DIFF_TEXT[settings.difficulty]) settings.difficulty = 'easy';
const records = createRecords(store);
const daily = createDaily(store);
const career = createCareer(store); // 要在 records 之后：以前的成绩从那里补进来
// 从没投过球的人，第一次上场前先热身；以前玩过的不打扰
let needCoach = !store.get('coach', false) && !settings.hintSeen;
setMusic(settings.music);
setEffects(settings.sfx);

// ---------- 3D ----------
const canvas = $('gl');
let world;
try {
  world = createWorld(canvas);
} catch (e) {
  $('loading').querySelector('.loading-text').textContent = '这个浏览器打不开 3D 画面，请换用最新版浏览器试试。';
  throw e;
}
const { THREE, camera } = world;
const HOOP_LOOK = new THREE.Vector3(0, 2.95, 0);

let viewportW = window.innerWidth;
let viewportH = window.innerHeight;
let focalY;
const reticle = $('reticle');
const aimArc = $('aimArc');
const aimArcPath = $('aimArcPath');
const aimArcUnder = $('aimArcUnder');
const meter = $('meter');
const fxCanvas = $('fxCanvas');
const fxBanner = $('fxBanner');
const hudSpot = $('hudSpot');
const fxPlus = $('fxPlus');
// 2D 粒子层：手机上自动降档，系统开了“减少动态效果”就不放粒子
const fx = createFx(fxCanvas, { tier: detectFxTier(window) });
fx.resize(viewportW, viewportH);
let meterRect = null;
let scoreRect = null;
const FX_FORCED = /[?&]fx=/.test(location.search);
const COARSE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const swipeGuide = $('swipeGuide');
function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  viewportW = w;
  viewportH = h;
  world.resize(w, h);
  fx.resize(w, h);
  meterRect = null;
  scoreRect = null;
  focalY = h / (2 * Math.tan(camera.fov * Math.PI / 360));
  reseat(app.game);
}
// 转屏后视野变了，站着的眼睛高度要跟着换，不然出手点会偏高或偏低几厘米
function reseat(g) {
  if (!g || g.holding) return;
  const spot = g.kind === 'jump' ? jumpSpot(g.jump.spotId) : g.kind === 'practice' ? practiceSpotObj(g) : g.round.currentSpot;
  if (!spot || !g.camPos) return;
  if (g.camT < 1 && g.camTo) g.camTo = eyeFor(spot);
  else g.camPos = eyeFor(spot);
  // 暂停时不画新帧，改尺寸又会清空画布：补画一张，面板后面不会变黑
  if (g.paused) {
    placeCamera(g.camPos);
    world.render();
  }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 300));

// ---------- 屏幕切换 ----------
const SCREENS = ['loading', 'home', 'daily', 'honors', 'rules', 'select', 'money', 'jump', 'board', 'pause', 'roundEnd', 'jumpEnd'];
// 这几个页面是不透明的：打开时不用画 3D
const OPAQUE = new Set(['loading', 'daily', 'honors', 'select', 'money', 'jump', 'board', 'roundEnd', 'jumpEnd']);
let coverOpaque = true;
function show(id) {
  SCREENS.forEach((s) => $(s).classList.toggle('show', s === id));
  coverOpaque = OPAQUE.has(id);
  // 菜单里音乐大一点；进到比赛（没有页面盖着）就压低
  setMusicMode(id ? 'menu' : 'play');
}
function showHud(on) {
  $('hud').classList.toggle('show', on);
  $('touch').classList.toggle('show', on);
}

// ---------- 状态 ----------
const app = {
  screen: 'home',
  mode: null, // 'contest' | 'practice' | 'jump'
  jumpMode: ['free', 'world', 'clock'].includes(store.get('jumpMode', 'free')) ? store.get('jumpMode', 'free') : 'free',
  jumpSpot: 'ft',
  shooter: SHOOTERS[0],
  moneyRack: 2,
  contest: null,
  game: null, // 当前这一轮
};
resize();
world.arms.setShooter(withPeakLook(app.shooter));

// ---------- 首页 ----------
function refreshHome() {
  const best = records.top(settings.difficulty);
  const level = DIFF_TEXT[settings.difficulty];
  const honors = career.summary();
  $('homeBest').textContent = [
    best ? `${level}最佳 ${best.score} 分 · ${getShooter(best.id).nameCn}` : records.any() ? `${level}难度还没有成绩` : '',
    honors.titles ? `${honors.titles} 次夺冠` : '',
  ].filter(Boolean).join(' · ');
  const today = todaySpec();
  const state = daily.status(today.day);
  $('dailyBtnTask').textContent = `${getShooter(today.shooter).nameCn} · ${DAILY_MODES[today.mode].name}`;
  $('dailyBtnStars').textContent = starText(state.stars);
  $('dailyBtnStreak').textContent = state.streak ? `连续 ${state.streak} 天` : '';
  $('dailyBtn').classList.toggle('done', state.stars > 0);
  const fresh = honors.list.filter((b) => b.fresh).length;
  $('honorsBtn').textContent = fresh ? `荣誉室 · ${fresh} 枚新徽章` : '荣誉室';
  $('honorsBtn').classList.toggle('fresh', fresh > 0);
  document.querySelectorAll('#diffSeg button').forEach((b) => {
    b.classList.toggle('on', b.dataset.diff === settings.difficulty);
    b.setAttribute('aria-pressed', String(b.dataset.diff === settings.difficulty));
  });
  for (const id of ['musicBtn', 'pauseMusicBtn']) {
    const button = $(id);
    button.textContent = settings.music ? '音乐 开' : '音乐 关';
    button.setAttribute('aria-pressed', String(settings.music));
  }
  for (const id of ['sfxBtn', 'pauseSfxBtn']) {
    const button = $(id);
    button.textContent = settings.sfx ? '投篮声 开' : '投篮声 关';
    button.setAttribute('aria-pressed', String(settings.sfx));
  }
  for (const id of ['fxBtn', 'pauseFxBtn']) {
    const button = $(id);
    button.textContent = settings.bigFx ? '炸裂特效 开' : '炸裂特效 关';
    button.setAttribute('aria-pressed', String(settings.bigFx));
  }
}

$('diffSeg').addEventListener('click', (e) => {
  const d = e.target.dataset.diff;
  if (!d) return;
  settings.difficulty = d;
  store.set('difficulty', d);
  sfx.click();
  refreshHome();
});
for (const id of ['musicBtn', 'pauseMusicBtn']) {
  $(id).addEventListener('click', () => {
    settings.music = !settings.music;
    store.set('music', settings.music);
    setMusic(settings.music);
    if (settings.music) unlockAudio();
    refreshHome();
  });
}

for (const id of ['sfxBtn', 'pauseSfxBtn']) {
  $(id).addEventListener('click', () => {
    settings.sfx = !settings.sfx;
    store.set('sfx', settings.sfx);
    setEffects(settings.sfx);
    if (settings.sfx) previewShot(); // 打开就响一声刷网，马上知道音量合不合适
    refreshHome();
  });
}

for (const id of ['fxBtn', 'pauseFxBtn']) {
  $(id).addEventListener('click', () => {
    settings.bigFx = !settings.bigFx;
    store.set('bigFx', settings.bigFx);
    if (!settings.bigFx) clearCelebration();
    sfx.click();
    refreshHome();
  });
}

$('rulesBtn').addEventListener('click', () => {
  sfx.click();
  app.screen = 'rules';
  show('rules');
  $('rules').scrollTop = 0;
});

document.addEventListener('click', (e) => { if (e.isTrusted) unlockAudio(); }, { capture: true });
document.addEventListener('touchend', (e) => { if (e.isTrusted) unlockAudio(); }, { capture: true, passive: true });

// 所有 data-action 按钮
document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  unlockAudio();
  sfx.click();
  const a = btn.dataset.action;
  if (a === 'contest') {
    app.mode = 'contest';
    resetRoster();
    openSelect();
  } else if (a === 'practice') {
    app.mode = 'practice';
    resetRoster();
    openSelect();
  } else if (a === 'jump') {
    app.mode = 'jump';
    resetRoster();
    openSelect();
  } else if (a === 'daily') {
    openDaily();
  } else if (a === 'daily-go' || (a === 'jump-again' && app.game?.daily)) {
    startDaily();
  } else if (a === 'jump-menu' && app.game?.daily) {
    openDaily();
  } else if (a === 'honors') {
    openHonors();
  } else if (a === 'warmup') {
    startCoach(goHome);
  } else if (a === 'coach-skip') {
    endCoach(app.game);
  } else if (a === 'jump-again' && app.mode === 'practice') {
    startPractice();
  } else if (a === 'jump-go' || a === 'jump-again') {
    startJump();
  } else if (a === 'jump-menu' && app.mode === 'practice') {
    openSelect();
  } else if (a === 'jump-menu') {
    stopGame();
    showHud(false);
    openJump();
  } else if (a === 'back-home') {
    goHome();
  } else if (a === 'back-select') {
    openSelect();
  } else if (a === 'money-go' || a === 'rematch') {
    startContest();
  } else if (a === 'resume') {
    resume();
  } else if (a === 'restart') {
    restartRound();
  } else if (a === 'quit') {
    goHome();
  } else if (a === 'end-next') {
    afterRound();
  } else if (a === 'board-start' || a === 'board-next') {
    boardNext();
  }
});

function goHome() {
  stopGame();
  app.screen = 'home';
  world.drawBig('3-POINT CONTEST', 'SHOOT', 'ALL-STAR SATURDAY NIGHT');
  showHud(false);
  refreshHome();
  show('home');
}

// ---------- 每日挑战 ----------
const DAILY_IDS = SHOOTERS.map((s) => s.id);
function todaySpec() {
  return dailySpec(dayNumber(), DAILY_IDS);
}

function openDaily() {
  stopGame();
  showHud(false);
  app.screen = 'daily';
  const spec = todaySpec();
  const mode = DAILY_MODES[spec.mode];
  const state = daily.status(spec.day);
  const [, month, date] = spec.key.split('-').map(Number);
  $('dailyDate').textContent = `${month} 月 ${date} 日`;
  $('dailyPlayer').innerHTML = shooterTicket(rosterIndex.get(spec.shooter), '今日射手', state.stars ? 'made' : 'ready');
  $('dailyMode').textContent = mode.name;
  $('dailyDesc').textContent = mode.desc + (mode.seconds ? `花球架在 ${spec.moneyRack + 1} 号位。` : '');
  $('dailyGoals').innerHTML = goalsFor(spec.mode, settings.difficulty).map((goal, i) =>
    `<li class="${state.stars > i ? 'on' : ''}"><b>${'★'.repeat(i + 1)}</b><span>${goal} ${mode.unit}${mode.less ? '内' : ''}</span></li>`).join('');
  $('dailyLevel').textContent = `目标按${DIFF_TEXT[settings.difficulty]}难度，可以回首页换。`;
  const best = mode.less ? state.best.toFixed(1) : state.best;
  $('dailyBest').textContent = state.tries ? `今天最好：${best} ${mode.unit}（${DIFF_TEXT[state.diff] || ''}）· 试了 ${state.tries} 次` : '今天还没试过，不限次数。';
  $('dailyWeek').innerHTML = daily.week(spec.day).map((d) => {
    const label = '日一二三四五六'[(d.day + 4) % 7];
    return `<li class="${d.stars ? 'on' : ''}${d.today ? ' today' : ''}" aria-label="周${label}${d.stars ? ` ${d.stars} 星` : ' 未过关'}"><span>${d.today ? '今天' : label}</span><b>${d.stars || '·'}</b></li>`;
  }).join('');
  $('dailyStreak').textContent = state.streak
    ? `连续过关 ${state.streak} 天${state.stars ? '，明天再来' : '，今天过关就再加一天'}` : '拿到一星就算过关，连着几天都过关能解锁徽章。';
  show('daily');
  $('daily').scrollTop = 0;
}

function startDaily(spec = todaySpec()) {
  if (needCoach) return startCoach(() => startDaily(spec));
  const s = rosterIndex.get(spec.shooter);
  app.shooter = s;
  preloadPortraitReactions(s.id);
  world.arms.setShooter(withPeakLook(s));
  app.moneyRack = spec.moneyRack;
  const { seconds } = DAILY_MODES[spec.mode];
  if (seconds) playRound('daily', seconds, null, spec);
  else startJump(spec);
}

// 顶上那行：离下一颗星还差多少
function paintDailyHint(g) {
  if (!g.daily) return;
  const { mode } = g.daily;
  const value = mode === 'world' ? Math.ceil(g.jump.elapsed) : mode === 'clock' ? g.jump.score : g.round.score;
  const text = dailyHint(mode, settings.difficulty, value);
  if ($('hudTarget').textContent !== text) $('hudTarget').textContent = text;
}

// 结算页上的今日挑战结果；不是每日挑战就收起来
function paintDailyResult(g, id, value) {
  const host = $(id);
  host.hidden = !g.daily;
  if (!g.daily) return;
  const result = daily.finish(g.daily, settings.difficulty, value);
  career.daily(result.streak);
  host.innerHTML = `<b aria-label="${result.stars} 星">${starText(result.stars)}</b><p>${dailyVerdict(g.daily.mode, settings.difficulty, value, result)}</p>`;
}

// ---------- 荣誉室 ----------
function openHonors() {
  app.screen = 'honors';
  const h = career.summary();
  const stats = [
    ['三分冠军', `${h.titles} 次`],
    ['投进', `${h.made} 球`],
    ['命中率', h.accuracy === null ? '—' : `${h.accuracy}%`],
    ['完美出手', `${h.perfect} 次`],
  ];
  $('honorStats').innerHTML = stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  const next = nextBadge(h.list);
  $('honorNext').textContent = !next ? `${h.list.length} 枚徽章全部到手！`
    : next.goal > 1 && next.value ? `最近的一枚：${next.name}，${next.desc}，还差 ${next.goal - next.value}。`
      : `下一枚可以试试：${next.name}，${next.desc}。`;
  const champions = h.champions.filter(([id]) => rosterIndex.has(id));
  $('honorTitles').innerHTML = champions.map(([id, n]) => shooterTicket(rosterIndex.get(id), `夺冠 ${n} 次`, 'made')).join('');
  $('honorTitlesEmpty').hidden = champions.length > 0;
  const cell = (d, kind, unit) => {
    const best = records.top(d, kind);
    const value = best && (kind === 'world' ? best.score.toFixed(1) : best.score);
    return best ? `<td><b>${value}</b> ${unit}<small>${getShooter(best.id).nameCn}</small></td>` : '<td class="none">—</td>';
  };
  $('honorBests').innerHTML = Object.entries(DIFF_TEXT).map(([d, name]) =>
    `<tr><th scope="row">${name}</th>${cell(d, 'contest', '分')}${cell(d, 'world', '秒')}${cell(d, 'clock', '分')}</tr>`).join('');
  const got = h.list.filter((b) => b.unlocked).length;
  $('honorCount').textContent = `${got} / ${h.list.length}`;
  $('honorBadges').innerHTML = h.list.map(badgeCard).join('');
  career.seen();
  show('honors');
  $('honors').scrollTop = 0;
}

// 结算页上亮一下这次新解锁的徽章
function paintBadges(id) {
  const got = career.save();
  const host = $(id);
  host.hidden = !got.length;
  host.innerHTML = got.length ? `<h3>解锁新徽章</h3>${badgeStrip(got)}` : '';
  if (got.length) career.seen(got.map((b) => b.id));
}
// 中途离开也不丢这几球
window.addEventListener('pagehide', () => career.save());

// ---------- 选球员 ----------
const jerseyCache = {};
function jerseyImg(s, back = true) {
  const key = s.id + (back ? 'b' : 'f');
  if (!jerseyCache[key]) jerseyCache[key] = jerseyDataUrl(s, { back, scale: 1 });
  return jerseyCache[key];
}

const roster = { era: 'all', limit: ROSTER_PAGE_SIZE };
const kitLabels = { home: '主场款', road: '客场款', alternate: '特别版' };
const catalog = popularRoster(SHOOTERS.map(shooter => ({
  ...withPeakLook(shooter), peakSeason: peakProfile(shooter)?.season,
})));
const rosterIndex = new Map(SHOOTERS.map(shooter => [shooter.id, shooter]));
const editions = new Map(catalog.map(shooter => [shooter.id, shooter]));
const markCache = new Map();
function teamMark(shooter) {
  const s = editions.get(shooter.id) || shooter;
  const team = s.teamCode || s.team;
  const key = `${team}:${s.teamYear ?? ''}`;
  if (!markCache.has(key)) markCache.set(key, createTeamMark(team, { year: s.teamYear }).outerHTML);
  return markCache.get(key);
}

function shooterTicket(s, note, mood = 'ready') {
  const p = peakProfile(s);
  return `<div class="player-ticket"><div class="ticket-portrait">${portraitMarkup(s, mood)}</div>
    <div class="ticket-copy"><b>${s.nameCn}</b><small>${note} · ${p?.season || ''} ${p?.team || s.team} #${p?.number || s.number}</small></div>
    <span class="ticket-mark">${teamMark(s)}</span></div>`;
}

function featuredLineup() {
  const picks = [['curry', '库里'], ['jordan', '乔丹'], ['kobe', '科比'], ['lebron', '詹姆斯']];
  $('homeLineup').innerHTML = picks
    .filter(([id]) => rosterIndex.has(id))
    .map(([id, label]) => {
      const shooter = rosterIndex.get(id);
      return `<div class="home-star"><div class="home-star-art">${portraitMarkup(shooter, 'made')}${teamMark(shooter)}</div><span>${label}</span></div>`;
    }).join('');
}

function resetRoster() {
  roster.era = 'all';
  roster.limit = ROSTER_PAGE_SIZE;
  $('rosterSearch').value = '';
  $('rosterChampions').checked = false;
  $('rosterStyle').value = 'all';
  $('rosterFilters').open = false;
}

function renderRoster({ keepFocus = false } = {}) {
  const grid = $('shooterGrid');
  const query = $('rosterSearch').value;
  const champions = $('rosterChampions').checked;
  const style = $('rosterStyle').value;
  const filtered = query.trim() || roster.era !== 'all' || champions || style !== 'all';
  const matches = rosterMatches(catalog, { era: roster.era, query, champions, style });
  const newFocusIndex = keepFocus ? grid.children.length : -1;
  grid.replaceChildren();
  grid.dataset.single = String(matches.length === 1);
  for (const s of matches.slice(0, roster.limit)) {
    const best = records.get(settings.difficulty, 'contest', s.id);
    const r = ratings(s);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'shooter-card';
    card.dataset.num = s.number;
    card.dataset.shooter = s.id;
    card.style.setProperty('--c1', s.colors.base);
    const count = s.contestTitles?.length || 0;
    const honor = count ? `${count > 1 ? count + ' 届' : ''}三分冠军` : '时代射手';
    const years = count ? s.contestTitles.join(' · ') : '';
    const p = peakProfile(s);
    card.innerHTML = `
      <div class="shooter-card-meta"><span class="shooter-honor${count ? ' is-champion' : ''}">${honor}</span>${teamMark(s)}</div>
      <div class="shooter-portrait">${portraitMarkup(s, 'ready')}</div>
      <div class="cn">${s.nameCn}</div>
      <div class="en">${s.nameEn}</div>
      <div class="shooter-edition"><b>${p?.season || ''}</b><span>${p?.team || s.team} · #${s.number}</span>${p ? `<small>${kitLabels[p.jersey]}</small>` : ''}</div>
      ${years ? `<div class="shooter-years">夺冠：${years}</div>` : ''}
      ${best ? `<span class="shooter-best">${DIFF_TEXT[settings.difficulty]}最佳 ${best} 分</span>` : ''}
      <div class="trait">${s.trait.name}</div>
      <div class="style">${s.style}</div>
      <div class="bars">
        <div class="bar"><span>出手</span><i style="--w:${r.speed}%"></i></div>
        <div class="bar"><span>稳定</span><i style="--w:${r.steady}%"></i></div>
        <div class="bar"><span>弧度</span><i style="--w:${r.arc}%"></i></div>
      </div>`;
    grid.appendChild(card);
  }
  const more = $('rosterMore');
  more.hidden = matches.length <= roster.limit;
  more.textContent = `再显示 ${Math.max(0, Math.min(ROSTER_PAGE_SIZE, matches.length - roster.limit))} 位射手`;
  $('rosterCount').textContent = `已展示 ${Math.min(matches.length, roster.limit)} / ${matches.length} 位射手`;
  $('rosterEmpty').hidden = matches.length !== 0;
  $('rosterGroupTitle').textContent = filtered ? '筛选结果' : '热门球星';
  $('rosterGroupNote').textContent = filtered ? '' : '全明星精选 · 非人气榜';
  $('rosterEras').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.era === roster.era)));
  if (newFocusIndex >= 0) grid.children[newFocusIndex]?.focus();
}

$('shooterGrid').addEventListener('click', (event) => {
  const button = event.target.closest('[data-shooter]');
  const s = rosterIndex.get(button?.dataset.shooter);
  if (!s || app.screen !== 'select') return;
  unlockAudio();
  sfx.click();
  app.shooter = s;
  preloadPortraitReactions(s.id);
  world.arms.setShooter(withPeakLook(s));
  if (app.mode === 'practice') startPractice();
  else if (app.mode === 'jump') openJump();
  else openMoney();
});
$('rosterSearch').addEventListener('input', (event) => {
  if (event.isComposing) return;
  roster.limit = ROSTER_PAGE_SIZE;
  renderRoster();
});
$('rosterSearch').addEventListener('compositionend', () => {
  roster.limit = ROSTER_PAGE_SIZE;
  renderRoster();
});
$('rosterChampions').addEventListener('change', () => {
  roster.limit = ROSTER_PAGE_SIZE;
  renderRoster();
});
$('rosterStyle').addEventListener('change', () => {
  roster.limit = ROSTER_PAGE_SIZE;
  renderRoster();
});
$('rosterEras').addEventListener('click', (event) => {
  const button = event.target.closest('[data-era]');
  if (!button) return;
  roster.era = button.dataset.era;
  roster.limit = ROSTER_PAGE_SIZE;
  renderRoster();
});
$('rosterMore').addEventListener('click', () => {
  roster.limit += ROSTER_PAGE_SIZE;
  renderRoster({ keepFocus: true });
});

function openSelect() {
  app.screen = 'select';
  $('selectTitle').textContent = app.mode === 'practice' ? '自由练习：选择射手'
    : app.mode === 'jump' ? '跳投练习：选择射手' : '三分大赛：选择你的射手';
  renderRoster();
  show('select');
  $('select').scrollTop = 0;
}

// ---------- 选花球架 ----------
function openMoney() {
  app.screen = 'money';
  const s = app.shooter;
  app.moneyRack = s.hotSpot;
  const p = peakProfile(s);
  $('moneyPlayer').innerHTML = `<div class="player-kit"><img alt="" src="${jerseyImg(s, false)}" />${teamMark(s)}</div><div class="t">
    <b>${s.nameCn}</b><span class="money-edition">${p?.season || ''} ${p?.team || s.team} · #${p?.number || s.number}</span>
    ${p ? `<span>${p.uniform}</span>` : ''}<span>${s.trait.name}：${s.trait.desc}</span></div>`;
  const references = $('moneyReferences');
  const portraitRef = photoPortraitReferences[s.id];
  const refs = [...(portraitRef ? [portraitRef] : []), ...(p?.refs || []).filter(ref => ref.url !== portraitRef?.url)];
  references.hidden = !refs.length;
  references.open = false;
  const links = $('peakSourceList');
  links.replaceChildren();
  for (const ref of refs) {
    if (!ref.url.startsWith('https://')) continue;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = ref.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = ref.label;
    item.append(link);
    if (ref.licenseUrl) {
      const license = document.createElement('a');
      license.href = ref.licenseUrl;
      license.target = '_blank';
      license.rel = 'noopener noreferrer';
      license.textContent = ref.licenseLabel;
      item.append(' · ', license, ' · ', ref.treatment ?? '已裁切、去背景与微调曝光');
    }
    links.append(item);
  }
  drawMoneyCourt();
  show('money');
}

function drawMoneyCourt() {
  const svg = $('moneyCourt');
  const s = app.shooter;
  const sc = 10; // 1 米 = 10 单位
  const toXY = (p) => [(p.x * sc).toFixed(1), (p.z * sc).toFixed(1)];
  let html = `
    <rect x="-80" y="-12" width="160" height="112" rx="6" fill="#c98b52" opacity="0.9"/>
    <rect x="-24.4" y="-12" width="48.8" height="57.9" fill="#1d3e8a" opacity="0.9"/>
    <path d="M -67.1 -12 L -67.1 27.2 A 72.4 72.4 0 0 0 67.1 27.2 L 67.1 -12" fill="none" stroke="#fff" stroke-width="1.2"/>
    <circle cx="0" cy="0" r="2.3" fill="none" stroke="#ff5a1f" stroke-width="1"/>
    <line x1="-9" y1="-3.8" x2="9" y2="-3.8" stroke="#fff" stroke-width="1.2"/>`;
  buildSpots(app.moneyRack).forEach((spot) => {
    const [x, y] = toXY(spotPosition(spot));
    if (spot.kind === 'deep') {
      html += `<circle cx="${x}" cy="${y}" r="4" fill="#5cff3a" stroke="#fff" stroke-width="0.8"/><text x="${x}" y="${+y + 10}" font-size="5" fill="#fff" text-anchor="middle">超远 3 分</text>`;
      return;
    }
    const on = spot.station === app.moneyRack;
    const hot = spot.station === s.hotSpot;
    html += `<g class="spot" data-station="${spot.station}" role="button" tabindex="0" aria-label="${spot.station + 1} 号位 ${STATION_NAMES[spot.station]}" aria-pressed="${on}">
      <circle cx="${x}" cy="${y}" r="8" fill="${on ? '#ffd23f' : 'rgba(5,10,24,0.75)'}" stroke="${on ? '#fff' : '#ffd23f'}" stroke-width="1.2"/>
      <text x="${x}" y="${+y + 2.2}" font-size="6.5" font-weight="900" fill="${on ? '#1a1300' : '#fff'}" text-anchor="middle">${spot.station + 1}</text>
      ${hot ? `<text x="${x}" y="${+y - 10.5}" font-size="4.6" fill="#ffd23f" text-anchor="middle">顺手</text>` : ''}
    </g>`;
  });
  svg.innerHTML = html;
  svg.querySelectorAll('.spot').forEach((g) => {
    g.addEventListener('click', () => {
      app.moneyRack = +g.dataset.station;
      sfx.click();
      drawMoneyCourt();
    });
  });
  $('moneyHint').innerHTML = `花球架放在 <b>${app.moneyRack + 1} 号位（${STATION_NAMES[app.moneyRack]}）</b>，这一架 5 个球每个 2 分。<br>标着“顺手”的是 ${s.nameCn} 最舒服的位置，判定窗口更大。`;
}

// ---------- 三分大赛流程 ----------
function startContest() {
  stopGame();
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  const rng = makeRng(seed);
  const others = pickContestOpponents(catalog, app.shooter.id, rng);
  const field = [{ id: app.shooter.id, me: true }, ...others.map(s => ({ id: s.id, me: false }))];
  field.forEach((f) => {
    if (!f.me) f.r1 = simulateRound(cpuShooter(getShooter(f.id), settings.difficulty), rng).score;
  });
  app.contest = { rng, field, phase: 'qualifying', finalists: null, tieGroup: null, championSaved: false };
  showBoard('intro');
}

function entryRow(entry, score, opts = {}) {
  const s = getShooter(entry.id);
  const p = peakProfile(s);
  const cls = [entry.me ? 'me' : '', opts.out ? 'out' : '', opts.cut ? 'cut' : '', opts.winner ? 'winner' : ''].join(' ');
  const sc = score === null || score === undefined ? `<span class="sc wait">${opts.waitText || '待出场'}</span>` : `<span class="sc">${score}</span>`;
  return `<li class="${cls}"><span class="pl">${opts.place || ''}</span><span class="board-player-art">${portraitMarkup(s, opts.winner ? 'made' : 'ready')}${teamMark(s)}</span><span class="nm"><b>${s.nameCn}${entry.me ? '（你）' : ''}</b><span>${p ? p.season + ' · ' + p.team : s.nameEn}</span></span>${sc}</li>`;
}

let boardAction = null;
function showBoard(kind, { earnedByPlayoff } = {}) {
  const c = app.contest;
  const list = $('boardList');
  const btns = $('boardBtns');
  const start = $('boardStart');
  const result = $('boardResult');
  result.hidden = true;
  $('boardBadges').hidden = true;
  const spotlight = $('boardLineup');
  spotlight.hidden = true;
  spotlight.replaceChildren();
  let winningShooter = null;
  start.hidden = true;
  btns.innerHTML = '';
  boardAction = null;
  const setStart = (label) => { start.textContent = label; start.hidden = false; };
  showHud(false);
  app.screen = 'board';
  let html = '';
  if (kind === 'intro') {
    $('boardPhase').textContent = 'ROUND 1 · 首轮';
    $('boardTitle').textContent = '8 位射手参赛';
    $('boardSub').textContent = '首轮前三名进决赛。你第一个出场，其他人的成绩在你投完后揭晓。';
    c.field.forEach((f) => {
      html += entryRow(f, null, { waitText: f.me ? '马上出场' : '待出场' });
    });
    setStart('开始比赛');
    boardAction = () => {
      const start = () => playRound('qualifying', ROUND_SECONDS);
      if (needCoach) startCoach(start);
      else start();
    };
  } else if (kind === 'r1') {
    const entries = c.field.map((f) => ({ ...f, score: f.r1 }));
    const q = c.qualifyResult;
    $('boardPhase').textContent = 'ROUND 1 · 首轮成绩';
    const ranked = rank(entries);
    const inFinal = (e) => q.finalists.some((x) => x.id === e.id);
    const tied = (e) => q.tie && q.tie.players.some((x) => x.id === e.id);
    ranked.forEach((e, i) => {
      html += entryRow(e, e.score, { place: e.place, out: !inFinal(e) && !tied(e), cut: i === 2 });
    });
    const me = entries.find((e) => e.me);
    if (q.tie && q.tie.players.some((x) => x.me)) {
      $('boardTitle').textContent = '第三名同分，加赛！';
      paintResult(result, 'tie', { caption: `你拿到 ${me.score} 分，加赛再争一个席位。` });
      $('boardSub').textContent = `${q.tie.players.length} 人同为 ${q.tie.score} 分，争 ${q.tie.spots} 个决赛名额，加赛 30 秒。`;
      setStart('开始加赛');
      boardAction = () => playRound('tiebreak', TIEBREAK_SECONDS.qualifying);
    } else if (inFinal(me)) {
      $('boardTitle').textContent = '你进决赛了！';
      paintResult(result, 'advance', { caption: `首轮 ${me.score} 分，拿到决赛席位。` });
      $('boardSub').textContent = '决赛按首轮分数从低到高出场，三分大赛冠军就在这一轮。';
      btns.innerHTML = '<button class="btn primary" data-action="board-next">进入决赛</button>';
      boardAction = () => showBoard('finalIntro');
    } else {
      const gap = ranked[2].score - me.score;
      $('boardTitle').textContent = gap > 0 && gap <= 3 ? '惜别首轮' : '首轮完赛 · 未晋级';
      paintResult(result, 'close', { caption: gap > 0 ? `距离晋级线还有 ${gap} 分。下一轮，从第一个球重新来。` : '再给自己一轮，试试不同的出手节奏。' });
      $('boardSub').textContent = `你拿了 ${me.score} 分，第三名是 ${ranked[2].score} 分。`;
      btns.innerHTML = '<button class="btn primary" data-action="board-next">看决赛结果</button><button class="btn" data-action="rematch">再比一次</button>';
      boardAction = () => {
        simulateFinalWithoutMe();
        showBoard('final');
      };
    }
  } else if (kind === 'tieAI') {
    // AI 之间的加赛直接模拟
    $('boardPhase').textContent = 'ROUND 1 · 首轮成绩';
    $('boardTitle').textContent = '决赛名单';
    $('boardSub').textContent = '';
    btns.innerHTML = '';
  } else if (kind === 'finalIntro') {
    const order = finalOrder(c.finalists);
    c.finalOrder = order;
    const myIdx = order.findIndex((e) => e.me);
    // 排在你前面的已经投完
    order.forEach((e, i) => {
      if (!e.me && i < myIdx && e.r2 === undefined) e.r2 = simulateRound(cpuShooter(getShooter(e.id), settings.difficulty), c.rng).score;
    });
    $('boardPhase').textContent = 'FINAL · 决赛';
    $('boardTitle').textContent = '冠军争夺战';
    if (Number.isFinite(earnedByPlayoff)) paintResult(result, 'advance', { caption: `加赛拿到 ${earnedByPlayoff} 分，成功晋级。下一轮，争冠军。` });
    const before = order.filter((e, i) => i < myIdx);
    const leader = before.length ? Math.max(...before.map((e) => e.r2)) : null;
    $('boardSub').textContent = leader !== null ? `前面的人已经投完，最高 ${leader} 分。你要投 ${leader + 1} 分才能领先。` : '你首轮分数最低，第一个出场。';
    order.forEach((e, i) => {
      html += entryRow(e, i < myIdx ? e.r2 : null, { place: i + 1, waitText: e.me ? '轮到你' : '待出场' });
    });
    setStart('开始决赛');
    boardAction = () => playRound('final', ROUND_SECONDS, leader);
  } else if (kind === 'final') {
    const order = c.finalOrder || finalOrder(c.finalists);
    order.forEach((e) => {
      if (e.r2 === undefined) e.r2 = simulateRound(cpuShooter(getShooter(e.id), settings.difficulty), c.rng).score;
    });
    const res = champion(order.map((e) => ({ ...e, score: e.r2 })));
    $('boardPhase').textContent = 'FINAL · 决赛成绩';
    const ranked = rank(order.map((e) => ({ ...e, score: e.r2 })));
    ranked.forEach((e) => {
      html += entryRow(e, e.score, { place: e.place });
    });
    if (res.tie && res.tie.some((x) => x.me) && !c.finalTieDone) {
      $('boardTitle').textContent = '冠军同分，加赛 60 秒！';
      paintResult(result, 'tie', { caption: '直到加赛分出胜负，才会颁发冠军奖杯。' });
      $('boardSub').textContent = '决赛平分要加赛，分高的拿冠军。';
      setStart('开始加赛');
      boardAction = () => playRound('finalTie', TIEBREAK_SECONDS.final);
    } else {
      let winner = c.finalTieWinner || res.winner;
      if (!winner) {
        // AI 之间平分：模拟加赛
        let tied = res.tie;
        let guard = 0;
        while (!winner && guard < 20) {
          const ot = tied.map((t) => ({ ...t, score: simulateRound(cpuShooter(getShooter(t.id), settings.difficulty), c.rng, { seconds: TIEBREAK_SECONDS.final }).score }));
          const r = champion(ot);
          winner = r.winner;
          tied = r.tie || tied;
          guard += 1;
        }
        winner = winner || tied[0];
      }
      const ws = getShooter(winner.id);
      winningShooter = ws;
      const iWon = winner.me;
      const myFinal = ranked.find(e => e.me);
      const myFirst = c.field.find(e => e.me)?.r1;
      const winnerFinal = ranked.find(e => e.id === winner.id)?.score;
      const runner = Math.max(...ranked.filter(e => e.id !== winner.id).map(e => e.score));
      const tiedFinal = winnerFinal === runner;
      // If a playoff broke the tie, the winner leads the board even when regulation scores stayed equal.
      const finalRank = [...ranked].sort((a, b) => Number(b.id === winner.id) - Number(a.id === winner.id));
      html = finalRank.map((entry, i) => entryRow(entry, entry.score, { place: i === 0 ? 1 : Math.max(2, entry.place), winner: i === 0 })).join('');
      $('boardTitle').textContent = iWon ? '你是三分大赛冠军！' : `${ws.nameCn} 夺冠`;
      $('boardSub').textContent = tiedFinal ? '下方为常规决赛得分，冠军由加赛决出。' : '下方为常规决赛得分。';
      if (iWon) {
        paintResult(result, 'champion', { caption: tiedFinal
          ? `常规决赛 ${myFinal.score} 分，加赛拿下冠军！`
          : `决赛 ${myFinal.score} 分，领先 ${myFinal.score - runner} 分夺冠。` });
      } else if (myFinal) {
        const gap = winnerFinal - myFinal.score;
        paintResult(result, gap <= 2 ? 'close' : 'podium', {
          tag: Math.max(2, myFinal.place) === 2 ? '决赛亚军' : '决赛季军',
          caption: gap === 0 ? `你在决赛拿到 ${myFinal.score} 分，冠军最后由加赛决出。`
            : `你在决赛拿到 ${myFinal.score} 分，距离冠军成绩差 ${gap} 分。`,
        });
      } else {
        paintResult(result, 'close', { caption: `你的首轮成绩是 ${myFirst} 分。记住投顺的那个点位，下场再来。` });
      }
      btns.innerHTML = '<button class="btn primary" data-action="rematch">再比一次</button><button class="btn ghost" data-action="contest">换个射手</button><button class="btn ghost" data-action="back-home">回首页</button>';
      if (iWon && !c.championSaved) {
        c.championSaved = true;
        career.title(app.shooter.id, settings.difficulty);
        paintBadges('boardBadges');
      }
    }
  }
  list.innerHTML = html;
  if (!result.hidden) {
    spotlight.hidden = false;
    if (winningShooter) {
      spotlight.innerHTML = shooterTicket(winningShooter, '本场冠军', 'made') +
        (winningShooter.id !== app.shooter.id ? shooterTicket(app.shooter, '你的射手', 'miss') : '');
    } else {
      const mood = result.dataset.mood === 'advance' ? 'made' : result.dataset.mood === 'close' ? 'miss' : 'ready';
      spotlight.innerHTML = shooterTicket(app.shooter, '你的射手', mood);
    }
  }
  show('board');
  $('board').scrollTop = 0;
  if (!result.hidden) $('boardTitle').focus({ preventScroll: true });
}

function boardNext() {
  if (boardAction) {
    const a = boardAction;
    boardAction = null;
    a();
  }
}

function simulateFinalWithoutMe() {
  const c = app.contest;
  let finalists = c.qualifyResult.finalists;
  if (c.qualifyResult.tie) {
    // AI 争最后名额：直接模拟加赛
    const t = c.qualifyResult.tie;
    const ot = t.players.map((p) => ({ ...p, ot: simulateRound(cpuShooter(getShooter(p.id), settings.difficulty), c.rng, { seconds: 30 }).score + c.rng() * 0.01 }));
    ot.sort((a, b) => b.ot - a.ot);
    finalists = [...finalists, ...ot.slice(0, t.spots)];
  }
  c.finalists = finalists.map((f) => ({ ...f }));
  c.finalOrder = finalOrder(c.finalists);
}

function afterRound() {
  const g = app.game;
  if (g?.daily) return startDaily();
  if (app.mode === 'practice' || app.mode === 'jump') return;
  const c = app.contest;
  const kind = g.kind;
  const score = g.round.score;
  if (!g.finished || g.resultContinued) return;
  g.resultContinued = true;
  if (kind === 'qualifying') {
    c.field.find((f) => f.me).r1 = score;
    const entries = c.field.map((f) => ({ ...f, score: f.r1 }));
    c.qualifyResult = qualify(entries);
    const q = c.qualifyResult;
    if (q.tie && !q.tie.players.some((x) => x.me)) {
      // 第三名并列但跟你无关：AI 加赛决定
      const t = q.tie;
      const ot = t.players.map((p) => ({ ...p, ot: simulateRound(cpuShooter(getShooter(p.id), settings.difficulty), c.rng, { seconds: 30 }).score + c.rng() * 0.01 }));
      ot.sort((a, b) => b.ot - a.ot);
      q.finalists = [...q.finalists, ...ot.slice(0, t.spots)];
      q.tie = null;
    }
    if (!q.tie) c.finalists = q.finalists.map((f) => ({ ...f }));
    showBoard('r1');
  } else if (kind === 'tiebreak') {
    const t = c.qualifyResult.tie;
    const ot = t.players.map((p) => ({
      ...p,
      ot: p.me ? score : simulateRound(cpuShooter(getShooter(p.id), settings.difficulty), c.rng, { seconds: TIEBREAK_SECONDS.qualifying }).score,
    }));
    // 加赛同分时你优先晋级（省去再加赛一轮）
    ot.sort((a, b) => b.ot - a.ot || (a.me ? -1 : b.me ? 1 : 0));
    const mine = ot.find((x) => x.me).ot;
    c.finalists = [...c.qualifyResult.finalists, ...ot.slice(0, t.spots)].map((f) => ({ ...f }));
    const iAdvance = c.finalists.some((f) => f.me);
    c.qualifyResult = { finalists: c.finalists, tie: null };
    if (iAdvance) {
      showBoard('finalIntro', { earnedByPlayoff: mine });
    } else {
      c.finalists = c.finalists.filter((f) => !f.me);
      c.finalOrder = finalOrder(c.finalists);
      showTieLoss(mine, ot);
    }
  } else if (kind === 'final') {
    c.finalOrder.find((e) => e.me).r2 = score;
    showBoard('final');
  } else if (kind === 'finalTie') {
    const order = c.finalOrder;
    const top = Math.max(...order.map((e) => e.r2));
    const tied = order.filter((e) => e.r2 === top);
    const ot = tied.map((e) => ({ ...e, ot: e.me ? score : simulateRound(cpuShooter(getShooter(e.id), settings.difficulty), c.rng, { seconds: TIEBREAK_SECONDS.final }).score }));
    ot.sort((a, b) => b.ot - a.ot || (a.me ? -1 : 1));
    c.finalTieDone = true;
    c.finalTieWinner = ot[0];
    showBoard('final');
  }
}

function showTieLoss(mine, ot) {
  app.screen = 'board';
  $('boardStart').hidden = true;
  $('boardBadges').hidden = true;
  paintResult($('boardResult'), 'close', { caption: `加赛拿到 ${mine} 分。深呼吸，再挑战一次。` });
  $('boardLineup').innerHTML = shooterTicket(app.shooter, '你的射手', 'miss');
  $('boardLineup').hidden = false;
  $('boardPhase').textContent = '加赛结果';
  $('boardTitle').textContent = '加赛惜败';
  $('boardSub').textContent = `加赛你投了 ${mine} 分。`;
  $('boardList').innerHTML = ot.map((e, i) => entryRow(e, e.ot, { place: i + 1 })).join('');
  $('boardBtns').innerHTML = '<button class="btn primary" data-action="board-next">看决赛结果</button>';
  boardAction = () => showBoard('final');
  show('board');
  $('board').scrollTop = 0;
  $('boardTitle').focus({ preventScroll: true });
}

// ---------- 一轮比赛 ----------

function newGame(kind, seconds) {
  const round = new Round({ moneyRack: app.moneyRack, seconds });
  return {
    kind,
    round,
    seconds,
    started: false,
    countdown: 3.2,
    paused: false,
    holding: false,
    holdStart: 0,
    clockAt: null,
    biasSample: null,
    fatiguePct: -1,
    pointer: null,
    key: null,
    readyAt: 0,
    flying: [],
    streak: 0,
    missedLast: false,
    over: false,
    finished: false,
    camFrom: null,
    camTo: null,
    camT: 1,
    target: null,
    practiceSpot: 2,
    practiceMade: 0,
    practiceShots: 0,
    session: {}, // 练习里每个点位的命中/出手
    perfects: 0,
    daily: null, // 每日挑战的题目
    coach: null, // 第一次玩的热身
    shotLog: [], // 每一球的出手时机，结算页的“出手节奏”用
    bestStreak: 0,
    buzzerPlayed: false,
    lastTick: 99,
  };
}

function eyeFor(spot) {
  // 跳投点位直接给出坐标；三分大赛的球架按编号算位置
  const p = spot.kind ? spotPosition(spot) : spot;
  const len = Math.hypot(p.x, p.z) || 1;
  const shooter = shotShooter();
  const m = motionOf(shooter);
  const distance = len + 0.35;
  const handY = HAND_D * Math.tan((camera.fov * Math.PI) / 360) * 0.42 * (shooter.form?.setY ?? 1);
  const baseY = baseEyeHeight(shooter.release, idealJumpHeight(shooter, m.jump), HOOP_LOOK.y, distance + m.fade * 0.5, handY, HAND_D + 0.05);
  return new THREE.Vector3(p.x * distance / len, baseY, p.z * distance / len);
}

// ---------- 投篮动作（第一人称） ----------
// 真实的跳投：接球 → 下蹲蓄力（球落到胸前）→ 蹬地起跳，球举到额头上方 → 在跳到最高点附近出手 → 落地。
// 每个人按自己的举球与发力节奏到达甜点；它不必等到完全跳到最高。
const DEFAULT_MOTION = { dip: 0.06, jump: 0.2, fade: 0 };
function motionOf(s) {
  return s.motion || DEFAULT_MOTION;
}
function motionPlan(s, fill = s.fill, jumpScale = 1) {
  const base = motionOf(s);
  const m = { ...base, jump: base.jump * jumpScale };
  // 跳投练习用更小的“视觉重力”，顶点附近更飘（球飞出去仍是真实重力）
  return { ...m, ...releasePlan(s, holdForValue(s.target, fill), m.jump, G * (s.jumpGravity ?? 1)) };
}
// 这一球用哪套出手参数：跳投练习换成跳投版，其余就是射手本身
function shotShooter() {
  return app.game?.jumpShooter || app.shooter;
}
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

// t：从按下开始的秒数；rel：出手时刻（还没出手为 null）。返回镜头的上下/后仰位移和手里球的位置进度
function motionAt(plan, t, rel) {
  let dy = 0;
  let back = 0;
  let lift = 0; // 0 = 胸前，1 = 举到头顶出手点
  let dip = 0; // 0~1 下蹲程度
  if (rel !== null && rel < plan.takeoff && t > rel) {
    // 没起跳就出手：原地出手，然后站直
    dip = Math.sin(Math.PI * (rel / plan.takeoff)) * Math.max(0, 1 - (t - rel) / 0.2);
    dy = -plan.dip * dip;
    return { dy, back, lift: 1, dip, done: t - rel > 0.25 };
  }
  if (t < plan.takeoff) {
    const p = t / plan.takeoff;
    dip = Math.sin(Math.PI * p);
    dy = -plan.dip * dip;
    lift = 0.25 * smooth(p);
    return { dy, back, lift, dip, done: false };
  }
  const airElapsed = t - plan.takeoff;
  const ta = airElapsed <= plan.tUp ? airElapsed : plan.tUp + (airElapsed - plan.tUp) / (plan.descent ?? DESCENT_SCALE);
  if (t < plan.land) {
    dy = plan.v0 * ta - 0.5 * (plan.g ?? G) * ta * ta;
    back = plan.fade * smooth(ta / plan.air);
    lift = 0.25 + 0.75 * smooth(ta / plan.liftTime);
    if (rel === null && ta > plan.tUp) lift -= 0.65 * smooth((ta - plan.tUp) / plan.tUp);
    return { dy, back, lift, dip: 0, done: false };
  }
  // 落地缓冲
  const tl = t - plan.land;
  const land = Math.min(0.06, 0.03 + plan.jump * 0.1);
  const settle = Math.min(1, tl / 0.26);
  dy = -land * 6.75 * settle * (1 - settle) ** 2;
  back = plan.fade * (1 - smooth(tl / 0.5));
  return { dy, back, lift: 1, dip: 0, done: tl > 0.5 };
}

function placeCamera(pos) {
  camera.position.copy(pos);
  camera.lookAt(HOOP_LOOK);
}

function playRound(kind, seconds, target = null, dailyTask = null) {
  stopGame();
  app.mode = 'contest';
  const g = newGame(kind, seconds);
  g.target = target;
  g.daily = dailyTask;
  app.game = g;
  world.setRacks(g.round.spots);
  world.setHandBall(g.round.currentBall.type);
  const eye = eyeFor(g.round.currentSpot);
  placeCamera(eye);
  g.camPos = eye.clone();
  setupHud();
  app.screen = 'play';
  show(null);
  showHud(true);
  startCountdown(g);
}

function startPractice() {
  stopGame();
  app.mode = 'practice';
  const g = newGame('practice', Infinity);
  g.started = true;
  g.countdown = 0;
  app.game = g;
  // 练习：每个点一架普通球，无限循环
  g.practiceSpots = buildSpots(-1);
  world.setRacks(g.practiceSpots);
  setPracticeSpot(2, true);
  setupHud();
  app.screen = 'play';
  show(null);
  showHud(true);
  g.readyAt = now() + 0.2;
  updateHint();
  // 从没玩过的人第一次进自由练习，也先看着提示投几球
  if (needCoach) attachCoach(g, null);
}

// 上手热身：借自由练习的场地，不走表。学会了（或点跳过）就去 next
function startCoach(next) {
  needCoach = false;
  startPractice();
  attachCoach(app.game, next);
}

function attachCoach(g, next) {
  needCoach = false;
  g.coach = { next, ...coachStart(COARSE) };
  $('practiceBar').classList.remove('show');
  $('hintBar').classList.remove('show');
  $('coachSkip').textContent = next === goHome ? '回首页' : next ? '直接上场' : '知道了';
  paintCoach(g);
  $('coach').hidden = false;
}

function paintCoach(g) {
  const c = g.coach;
  $('coachLine').textContent = c.line;
  $('coachDots').innerHTML = Array.from({ length: COACH_MAKES }, (_, i) => `<i class="${i < c.makes ? 'on' : ''}"></i>`).join('');
}

function coachEvent(g, event) {
  if (!g.coach || g.coach.done) return;
  g.coach = coachNext(g.coach, event);
  paintCoach(g);
  if (!g.coach.done) return;
  store.set('coach', true);
  // 要去比赛的话停一下再走，看得清“学会了”
  if (g.coach.next) {
    g.over = true;
    cancelHold(g);
  }
  g.coachTimer = setTimeout(() => endCoach(g), 1700);
}

function endCoach(g) {
  if (!g?.coach || app.game !== g) return;
  clearTimeout(g.coachTimer);
  if (g.paused) { // 正好按了暂停：等继续以后再走
    g.coachTimer = setTimeout(() => endCoach(g), 500);
    return;
  }
  store.set('coach', true);
  const { next } = g.coach;
  g.coach = null;
  $('coach').hidden = true;
  if (next) return next();
  $('practiceBar').classList.add('show');
  renderPracticeBar();
}

const PRACTICE_SPOT = [0, 1, 3, 5, 6, 2, 4]; // 练习的第几个点：0-4 是五个位置，5、6 是超远球
function practiceSpotObj(g) {
  return g.practiceSpots[PRACTICE_SPOT[g.practiceSpot]];
}

function setPracticeSpot(i, instant = false) {
  const g = app.game;
  g.practiceSpot = i;
  const spot = practiceSpotObj(g);
  world.setHandBall(spot.balls[0].type);
  const eye = eyeFor(spot);
  moveCamera(g, eye, instant);
  g.readyAt = now() + (instant ? 0.1 : MOVE_SEC);
  renderPracticeBar();
  updateSpotLabel();
}

// ---------- 跳投练习 ----------
// 跳投版射手参数：下蹲更深、跳得更高、在顶点出手。三种玩法：自由跳投、环游世界、60 秒挑战。
const ZONE_FILL = { mid: '#24407c', three: '#6a3ad8', deep: '#1f9a4c' };
function jumpBallType(spot) {
  return spot.zone === 'deep' ? 'deep' : 'regular';
}
function jumpChartFor(id) {
  const all = store.get('jumpChart', {});
  return all && typeof all[id] === 'object' && all[id] ? all[id] : {};
}
function saveJumpChart(id, chart) {
  const all = store.get('jumpChart', {}) || {};
  all[id] = chart;
  store.set('jumpChart', all);
}
function jumpBestText(mode, id) {
  const best = mode === 'free' ? 0 : records.get(settings.difficulty, mode, id);
  if (!best) return '';
  const level = DIFF_TEXT[settings.difficulty];
  return mode === 'world' ? `${level}最快 ${best.toFixed(1)} 秒` : `${level}最高 ${best} 分`;
}

function openJump() {
  app.mode = 'jump';
  app.screen = 'jump';
  renderJumpMenu();
  show('jump');
  $('jump').scrollTop = 0;
}

function jumpMarkers(mode, chart, selected) {
  if (mode === 'world') {
    return WORLD_ROUTE.map((id, i) => ({
      spot: jumpSpot(id), fill: i === WORLD_ROUTE.length - 1 ? ZONE_FILL.three : '#13213d',
      stroke: '#ffd23f', label: String(i + 1), on: i === 0,
      sub: i === 0 ? '起点' : i === WORLD_ROUTE.length - 1 ? '终点' : '',
    }));
  }
  if (mode === 'clock') {
    return JUMP_SPOTS.map((spot) => ({ spot, fill: ZONE_FILL[spot.zone], stroke: '#ffffffaa', label: String(ZONE_POINTS[spot.zone]) }));
  }
  return JUMP_SPOTS.map((spot) => {
    const row = chart[spot.id];
    const level = heatLevel(row);
    const on = spot.id === selected;
    return {
      spot, on,
      fill: HEAT_COLORS[level],
      stroke: on ? '#ffd23f' : '#ffffffb0',
      label: level === 'none' ? '' : String(Math.round((row[0] / row[1]) * 100)),
      ink: level === 'warm' || level === 'cool' ? '#0b1328' : '#fff',
      sub: on ? spot.short : '',
    };
  });
}

function renderJumpMenu() {
  const s = app.shooter;
  const js = jumpShooter(s);
  const mode = app.jumpMode;
  $('jumpPlayer').innerHTML = shooterTicket(s, `跳投起跳 ${Math.round(js.motion.jump * 100)} 厘米`);
  $('jumpModes').querySelectorAll('[data-jm]').forEach((b) => {
    const on = b.dataset.jm === mode;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  const best = jumpBestText(mode, s.id);
  $('jumpModeDesc').textContent = JUMP_MODES[mode].desc + (best ? ` ${s.nameCn}${best}。` : '');
  const chart = jumpChartFor(s.id);
  $('jumpCourt').innerHTML = courtSvg(jumpMarkers(mode, chart, app.jumpSpot), { route: mode === 'world' ? WORLD_ROUTE : null, pick: mode === 'free' });
  let hint;
  if (mode === 'free') {
    const spot = jumpSpot(app.jumpSpot);
    const row = chart[spot.id];
    hint = `<b>${spot.name}</b> · ${ZONE_TEXT[spot.zone]} · 离篮筐 ${Math.hypot(spot.x, spot.z).toFixed(1)} 米${row ? ` · 你在这里 ${row[0]}/${row[1]}` : ''}<br>点球场换点位，比赛里也能随时换。颜色是 ${s.nameCn} 在每个点的命中率：蓝冷红热（投满 3 球才显示）。`;
  } else if (mode === 'world') {
    hint = '从右侧底线出发，沿着禁区走一圈，最后在弧顶投三分。没进就留在原地再投。';
  } else {
    hint = `顶点出手每球再加 1 分，连续 ${APEX_STREAK} 次顶点出手再加 1 分。最后 3 秒出手算关键球。`;
  }
  $('jumpHint').innerHTML = `${hint}<br><span class="jump-tip">跳投节奏：按住下蹲 → 蹬地起跳 → 跳到最高点松手。力度条绿区一直到顶，顶到最上面就是“顶点出手”。</span>`;
}

$('jumpModes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-jm]');
  if (!b || !JUMP_MODES[b.dataset.jm]) return;
  sfx.click();
  app.jumpMode = b.dataset.jm;
  store.set('jumpMode', app.jumpMode);
  renderJumpMenu();
});
$('jumpCourt').addEventListener('click', (e) => {
  const el = e.target.closest('[data-spot]');
  if (!el || app.jumpMode !== 'free') return;
  sfx.click();
  app.jumpSpot = jumpSpot(el.dataset.spot).id;
  renderJumpMenu();
});

function startJump(dailyTask = null) {
  stopGame();
  app.mode = 'jump';
  const mode = dailyTask ? dailyTask.mode : app.jumpMode;
  const g = newGame('jump', Infinity);
  g.jumpShooter = jumpShooter(app.shooter);
  g.daily = dailyTask;
  const first = mode === 'world' ? WORLD_ROUTE[0] : mode === 'clock' ? nextClockSpot(null).id : app.jumpSpot;
  g.jump = {
    mode, spotId: first,
    apex: 0, apexStreak: 0, bestApex: 0, hangBest: 0,
    score: 0, made: 0, shots: 0,
    world: { stop: 0, shots: 0, done: false },
    timeLeft: mode === 'clock' ? CLOCK_SECONDS : 0,
    clockEnd: 0, startedAt: 0, elapsed: 0, finalTime: 0,
    done: false,
    chart: jumpChartFor(app.shooter.id),
    session: {},
  };
  app.game = g;
  world.setRacks([]);
  const spot = jumpSpot(first);
  world.setHandBall(jumpBallType(spot));
  const eye = eyeFor(spot);
  placeCamera(eye);
  g.camPos = eye.clone();
  setupHud();
  renderJumpBar();
  closeJumpPicker(g);
  app.screen = 'play';
  show(null);
  showHud(true);
  if (mode === 'free') {
    g.started = true;
    g.countdown = 0;
    g.readyAt = now() + 0.2;
    updateHint();
  } else {
    startCountdown(g);
  }
}

function setJumpSpot(g, id, { instant = false, lead = true } = {}) {
  g.jump.spotId = id;
  const spot = jumpSpot(id);
  world.setHandBall(jumpBallType(spot));
  const eye = eyeFor(spot);
  if (instant) {
    moveCamera(g, eye, true);
    g.readyAt = now() + 0.1;
  } else {
    moveCamera(g, eye);
    g.readyAt = now() + MOVE_SEC + (lead ? MOVE_LEAD_SEC : 0);
  }
  updateSpotLabel();
  renderJumpBar();
}

function jumpNextBall(g) {
  const j = g.jump;
  renderJumpBar();
  if (j.done) {
    g.readyAt = Infinity;
  } else if (j.mode === 'world') {
    // 等这一球有结果：进了去下一站，没进原地再投。
    // 蓄力超时这一球当场就判了没进（resolveJump 已经排好下一次出手），不能再锁住
    if (g.flying.some((f) => !f.decided)) g.readyAt = Infinity;
  } else if (j.mode === 'clock') {
    setJumpSpot(g, nextClockSpot(j.spotId).id);
  } else {
    g.readyAt = now() + GRAB_SEC;
  }
}

function resolveJump(g, f, made) {
  const j = g.jump;
  const spotId = f.shot.spotId;
  if (!f.timeout) {
    j.shots += 1;
    addChart(j.chart, spotId, made);
    addChart(j.session, spotId, made);
    saveJumpChart(app.shooter.id, j.chart);
  }
  if (made) {
    j.made += 1;
    g.practiceMade += 1;
    if (f.shot.apex) j.hangBest = Math.max(j.hangBest, f.shot.hang || 0);
  }
  if (j.mode === 'clock' && made) {
    j.score += f.shot.points || 0;
    const v = $('hudScore');
    v.textContent = String(j.score);
    v.dataset.cycle = v.dataset.cycle === '1' ? '0' : '1';
    v.classList.add('bump');
    bigScreen();
  }
  if (j.mode === 'world' && !j.done) {
    j.world = advanceWorld(j.world, made);
    if (j.world.done) {
      j.done = true;
      j.finalTime = j.startedAt ? Math.max(0, now() - j.startedAt) : j.elapsed;
      g.readyAt = Infinity;
      lastTimeText = '';
      updateJumpTime(g);
      sfx.buzzer();
    } else if (made) {
      setJumpSpot(g, WORLD_ROUTE[j.world.stop], { lead: false });
    } else {
      g.readyAt = now() + GRAB_SEC;
    }
  }
  renderJumpBar();
}

function jumpLabel(g, shot, judge, fall, centered) {
  if (shot.apex) {
    const streak = g.jump.apexStreak;
    if (streak >= APEX_STREAK) return `空中之王 · 连续 ${streak} 次顶点`;
    return `顶点出手 · 滞空 ${(shot.hang || 0).toFixed(2)} 秒`;
  }
  if (fall) return '过了顶点 · 下落出手';
  if (judge.grade === 'perfect' && !centered) return '顶点时机对了';
  return '';
}

function renderJumpBar() {
  const g = app.game;
  if (!g || g.kind !== 'jump') return;
  const j = g.jump;
  let stats;
  let score;
  if (j.mode === 'world') {
    const stop = Math.min(j.world.stop + 1, WORLD_ROUTE.length);
    stats = j.done ? `10 站全部完成 · 出手 ${j.world.shots}` : `第 ${stop}/${WORLD_ROUTE.length} 站 · 出手 ${j.world.shots} · 顶点 ${j.apex}`;
    score = j.world.stop;
  } else if (j.mode === 'clock') {
    stats = `${j.made}/${j.shots} 命中 · 顶点 ${j.apex}${j.apexStreak >= 2 ? ` · 连续顶点 ${j.apexStreak}` : ''}`;
    score = j.score;
  } else {
    const pct = j.shots ? Math.round((j.made / j.shots) * 100) : 0;
    const trend = recentTrend(g.shotLog);
    stats = `${j.made}/${j.shots} · ${pct}% · 顶点 ${j.apex} · 最长连中 ${g.bestStreak}${trend ? ` · ${trend}` : ''}`;
    score = j.made;
  }
  if ($('jumpStats').textContent !== stats) $('jumpStats').textContent = stats;
  if (j.mode !== 'clock') $('hudScore').textContent = String(score);
  const free = j.mode === 'free';
  if ($('jumpPick').hidden === free) $('jumpPick').hidden = !free;
  if ($('jumpEndBtn').hidden === free) $('jumpEndBtn').hidden = !free;
}

// 比赛里换点位：小球场浮层
function openJumpPicker(g) {
  if (!g || g.kind !== 'jump' || g.jump.mode !== 'free' || g.jump.done) return;
  cancelHold(g);
  clearMeter();
  g.picker = true;
  $('jumpPickerCourt').innerHTML = courtSvg(jumpMarkers('free', g.jump.chart, g.jump.spotId), { pick: true });
  $('jumpPicker').hidden = false;
}
function closeJumpPicker(g) {
  if (g) g.picker = false;
  $('jumpPicker').hidden = true;
}
$('jumpPick').addEventListener('click', (e) => {
  e.stopPropagation();
  sfx.click();
  openJumpPicker(app.game);
});
$('jumpEndBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const g = app.game;
  if (!g || g.kind !== 'jump' || g.jump.done) return;
  sfx.click();
  cancelHold(g);
  closeJumpPicker(g);
  stopCountdown(g);
  g.jump.done = true;
  g.readyAt = Infinity;
  world.handBall.visible = false;
});
$('jumpPickerClose').addEventListener('click', (e) => {
  e.stopPropagation();
  sfx.click();
  closeJumpPicker(app.game);
});
$('jumpPickerCourt').addEventListener('click', (e) => {
  e.stopPropagation();
  const el = e.target.closest('[data-spot]');
  const g = app.game;
  if (!el || !g || g.kind !== 'jump') return;
  sfx.click();
  const id = jumpSpot(el.dataset.spot).id;
  app.jumpSpot = id;
  closeJumpPicker(g);
  if (id !== g.jump.spotId) setJumpSpot(g, id, { lead: false });
});
for (const id of ['jumpBar', 'jumpPicker']) $(id).addEventListener('pointerdown', (e) => e.stopPropagation());

function updateJumpTime(g) {
  const j = g.jump;
  let t;
  let text;
  if (j.mode === 'clock') {
    t = j.timeLeft;
    text = t < 10 ? t.toFixed(1) : Math.ceil(t).toString();
  } else if (j.mode === 'world') {
    t = j.done ? j.finalTime : j.elapsed;
    text = t.toFixed(1);
  } else {
    return;
  }
  if (text === lastTimeText) return;
  lastTimeText = text;
  $('hudTime').textContent = text;
  $('hudTime').parentElement.classList.toggle('low', j.mode === 'clock' && t <= 10 && t > 0);
  if (j.mode === 'world') paintDailyHint(g);
  // 场馆大屏是贴图，环游世界只按整秒刷新，省一点开销
  const big = j.mode === 'world' ? Math.floor(t).toString() : t > 0 ? text : '0.0';
  if (big !== j.bigText) {
    j.bigText = big;
    world.setClock(big);
  }
}

function syncJumpTime(g, at) {
  const j = g.jump;
  if (!g.started || g.paused || j.done || j.mode === 'free') return;
  if (!j.startedAt) {
    j.startedAt = at;
    j.clockEnd = at + CLOCK_SECONDS;
  }
  if (j.mode === 'world') {
    j.elapsed = Math.max(0, at - j.startedAt);
    updateJumpTime(g);
    return;
  }
  j.timeLeft = Math.max(0, j.clockEnd - at);
  updateJumpTime(g);
  const t = j.timeLeft;
  if (t <= 5 && t > 0 && Math.ceil(t) < g.lastTick) {
    g.lastTick = Math.ceil(t);
    sfx.tick();
  }
  if (t > 0) return;
  j.done = true;
  g.over = true;
  cancelHold(g);
  world.handBall.visible = false;
  if (!g.buzzerPlayed) {
    sfx.buzzer();
    world.buzzer();
    g.buzzerPlayed = true;
    feedback('时间到', 'bad');
  }
}

function showJumpEnd(g) {
  const j = g.jump;
  const s = app.shooter;
  closeJumpPicker(g);
  const level = DIFF_TEXT[settings.difficulty];
  let big;
  let unit = '';
  let note = '';
  if (j.mode === 'world') {
    const done = j.world.done;
    big = done ? j.finalTime.toFixed(1) : `${j.world.stop}`;
    unit = done ? '秒' : `/ ${WORLD_ROUTE.length} 站`;
    if (done) {
      const prev = records.get(settings.difficulty, 'world', s.id);
      const time = Math.round(j.finalTime * 10) / 10;
      if (records.save(settings.difficulty, 'world', s.id, time)) {
        note = prev ? `新纪录 · ${level}难度快了 ${(prev - time).toFixed(1)} 秒` : `${s.nameCn}第一次在${level}难度环游成功`;
      } else {
        note = `${level}最快 ${prev.toFixed(1)} 秒`;
      }
    }
  } else if (j.mode === 'clock') {
    big = String(j.score);
    unit = '分';
    const prev = records.get(settings.difficulty, 'clock', s.id);
    if (records.save(settings.difficulty, 'clock', s.id, j.score)) {
      note = prev ? `新纪录 · ${level}难度多了 ${j.score - prev} 分` : `${s.nameCn}在${level}难度的第一个成绩`;
    } else if (prev) {
      note = `${level}最高 ${prev} 分`;
    }
  } else {
    big = `${j.made}`;
    unit = `/ ${j.shots} 球`;
  }
  $('jumpEndPhase').textContent = `${g.daily ? '今日挑战' : '跳投练习'} · ${JUMP_MODES[j.mode].name}`;
  $('jumpEndScore').textContent = big;
  $('jumpEndUnit').textContent = unit;
  $('jumpEndLineup').innerHTML = shooterTicket(s, '跳投射手', note.startsWith('新纪录') || note.includes('第一') ? 'hot' : 'ready');
  $('jumpEndNote').textContent = note;
  const pct = j.shots ? `${Math.round((j.made / j.shots) * 100)}%` : '—';
  const stats = [
    ['命中', `${j.made}/${j.shots}`],
    ['命中率', pct],
    ['顶点出手', `${j.apex} 次`],
    ['最长滞空', j.hangBest ? `${j.hangBest.toFixed(2)} 秒` : '—'],
  ];
  $('jumpEndLine').innerHTML = stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  const markers = JUMP_SPOTS.filter((spot) => j.session[spot.id]).map((spot) => sessionMarker(spot, j.session[spot.id]));
  if (j.world.done) career.world();
  finishPracticePage(g, markers, g.daily ? '看今日挑战' : '换玩法或点位', j.mode === 'world' ? Math.round(j.finalTime * 10) / 10 : j.score);
}

// 自由练习也有个小结：总命中、每个点位的命中和出手节奏
function showPracticeEnd(g) {
  const pct = g.practiceShots ? Math.round((g.practiceMade / g.practiceShots) * 100) : 0;
  $('jumpEndPhase').textContent = '自由练习';
  $('jumpEndScore').textContent = g.practiceMade;
  $('jumpEndUnit').textContent = `/ ${g.practiceShots} 球`;
  $('jumpEndLineup').innerHTML = shooterTicket(app.shooter, '练习射手', pct >= 60 ? 'hot' : 'ready');
  $('jumpEndNote').textContent = '';
  const stats = [
    ['命中', `${g.practiceMade}/${g.practiceShots}`],
    ['命中率', `${pct}%`],
    ['完美出手', `${g.perfects} 次`],
    ['最长连中', `${g.bestStreak} 球`],
  ];
  $('jumpEndLine').innerHTML = stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  const markers = Object.entries(g.session).map(([index, row]) => {
    const spot = g.practiceSpots[PRACTICE_SPOT[index]];
    return sessionMarker({ id: `p${index}`, ...spotPosition(spot) }, row);
  });
  finishPracticePage(g, markers, '换个射手');
}

// 结算页的小球场：样本少时只分冷暖
function sessionMarker(spot, row) {
  const pct = row[0] / row[1];
  const level = row[1] >= 3 ? heatLevel(row) : pct >= 0.5 ? 'warm' : 'cool';
  return { spot, fill: HEAT_COLORS[level], label: row[1] > 9 ? String(row[0]) : `${row[0]}/${row[1]}`, ink: level === 'warm' || level === 'cool' ? '#0b1328' : '#fff' };
}

function finishPracticePage(g, markers, menuText, value = 0) {
  paintDailyResult(g, 'jumpEndDaily', value);
  $('jumpEndCourt').innerHTML = courtSvg(markers);
  $('jumpEndCourtWrap').hidden = !markers.length;
  $('jumpEnd').querySelector('[data-action="jump-menu"]').textContent = menuText;
  paintReport($('jumpEndReport'), g.shotLog);
  paintBadges('jumpEndBadges');
  app.screen = 'jumpEnd';
  show('jumpEnd');
  $('jumpEnd').scrollTop = 0;
  $('jumpAgain').focus({ preventScroll: true });
}

function startCountdown(g) {
  const el = $('countdown');
  let n = 3;
  el.innerHTML = `<span>${n}</span>`;
  sfx.tick();
  g.cdTimer = setInterval(() => {
    if (g.paused) return;
    n -= 1;
    if (n > 0) {
      el.innerHTML = `<span>${n}</span>`;
      sfx.tick();
    } else if (n === 0) {
      el.innerHTML = '<span>开始!</span>';
      g.started = true;
      g.clockAt = now();
      g.readyAt = now() + 0.15;
      sfx.buzzer();
      updateHint();
    } else {
      el.innerHTML = '';
      clearInterval(g.cdTimer);
    }
  }, 750);
}

// 倒计时没走完就结束或离开：停掉计时器，别在结算页背后再喊一次“开始”
function stopCountdown(g) {
  clearInterval(g?.cdTimer);
  stopResumeCount(g);
  $('countdown').innerHTML = '';
}

function stopGame() {
  const g = app.game;
  if (g) {
    clearTimeout(g.faceTimer);
    clearTimeout(g.coachTimer);
    career.save();
    cancelHold(g);
    g.flying.forEach((f) => world.release(f.slot));
  }
  app.game = null;
  closeJumpPicker(null);
  $('coach').hidden = true;
  world.handBall.visible = false;
  world.arms.reset();
  clearMeter();
  clearCelebration();
  stopCountdown(g);
}

function restartRound() {
  const g = app.game;
  if (!g) return goHome();
  if (g.coach) return startCoach(g.coach.next);
  if (g.daily) return startDaily(g.daily);
  if (g.kind === 'practice') return startPractice();
  if (g.kind === 'jump') return startJump();
  playRound(g.kind, g.seconds, g.target);
}

function pause() {
  const g = app.game;
  if (!g || g.finished) return;
  if (g.paused) {
    // 正在倒数准备继续时又按了暂停：回到暂停页，时间仍然停着
    if (g.resumeTimer) {
      stopResumeCount(g);
      showPause();
    }
    return;
  }
  syncRoundTime(g, now());
  g.paused = true;
  g.pausedAt = now();
  cancelHold(g);
  clearMeter();
  clearCelebration();
  showPause();
}

function showPause() {
  show('pause');
  $('pause').querySelector('button').focus({preventScroll: true});
}

// 走表的比赛暂停回来先数三下再走表，不会一点“继续”就丢掉两三秒。练习不计时，马上接着投。
const RESUME_BEAT_MS = 550;
function timed(g) {
  if (!g.started || g.over) return false;
  if (g.kind === 'practice') return false;
  if (g.kind === 'jump') return g.jump.mode !== 'free' && !g.jump.done;
  return !g.round.allTaken;
}
function stopResumeCount(g) {
  if (!g?.resumeTimer) return;
  clearInterval(g.resumeTimer);
  g.resumeTimer = null;
  $('countdown').innerHTML = '';
}

function resume() {
  const g = app.game;
  if (!g || !g.paused || g.finished || g.resumeTimer) return;
  if (!timed(g)) return resumeNow(g);
  show(null);
  if ($('pause').contains(document.activeElement)) document.activeElement.blur();
  world.render();
  let n = 3;
  const el = $('countdown');
  el.innerHTML = `<span>${n}</span>`;
  g.resumeTimer = setInterval(() => {
    n -= 1;
    if (n > 0) {
      el.innerHTML = `<span>${n}</span>`;
      return;
    }
    stopResumeCount(g);
    if (app.game === g) resumeNow(g);
  }, RESUME_BEAT_MS);
}

function resumeNow(g) {
  const t = now();
  const gap = Math.max(0, t - g.pausedAt);
  if (Number.isFinite(g.readyAt)) g.readyAt += gap;
  if (g.endAt) g.endAt += gap;
  if (g.jump?.clockEnd) g.jump.clockEnd += gap;
  if (g.jump?.startedAt) g.jump.startedAt += gap;
  if (g.motion) g.motion.start += gap;
  g.paused = false;
  g.clockAt = g.started ? t : null;
  show(null);
  if ($('pause').contains(document.activeElement)) document.activeElement.blur();
  lastFrame = performance.now();
}

// 点过 HUD 上的按钮后把焦点还给球场：不然电脑上按空格会再点一次按钮，而不是投篮。
// 键盘操作（detail 为 0）时保留焦点，方便接着按 Tab。
$('hud').addEventListener('click', (e) => {
  if (e.detail && e.target.closest('button')) document.activeElement?.blur();
}, { capture: true });
// 球场示意图上的点位也能用键盘选：Enter / 空格等于点一下，重画以后焦点留在选中的点上
for (const id of ['moneyCourt', 'jumpCourt', 'jumpPickerCourt']) {
  $(id).addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const spot = e.target.closest('.spot[tabindex]');
    if (!spot) return;
    e.preventDefault();
    e.stopPropagation();
    const { station, spot: name } = spot.dataset;
    spot.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    $(id).querySelector(station !== undefined ? `[data-station="${station}"]` : `[data-spot="${name}"]`)?.focus();
  });
}

$('pauseBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

// 手机把 3D 画面收回去（切后台、内存紧张）时先暂停，免得黑屏里继续走表；恢复后点“继续”接着投
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  pause();
});

// ---------- HUD ----------
// 端区大屏：射手名字和比分
function bigScreen() {
  const g = app.game;
  const s = app.shooter;
  if (!g || !s) return;
  if (g.kind === 'practice') world.drawBig(s.nameEn.toUpperCase(), `#${s.number}`, 'PRACTICE');
  else if (g.kind === 'jump') world.drawBig(s.nameEn.toUpperCase(), g.jump.mode === 'clock' ? String(g.jump.score) : `#${s.number}`, g.daily ? 'DAILY CHALLENGE' : 'JUMP SHOT');
  else world.drawBig(s.nameEn.toUpperCase(), String(g.round.score), g.daily ? 'DAILY CHALLENGE' : g.kind === 'final' ? 'CHAMPIONSHIP ROUND' : '3-POINT CONTEST');
}

function setupHud() {
  const g = app.game;
  $('hud').classList.remove('in-flight');
  const s = app.shooter;
  drawJersey($('hudJersey'), s, { back: true });
  $('hudName').textContent = s.nameCn;
  setPortrait(g, 'ready');
  updateStamina(g);
  $('hudScore').textContent = '0';
  scoreRect = null;
  // 这位射手的球队配色先画好，彩带第一次用到时不用现画
  if (s?.colors) fx.prewarm([s.colors.accent, s.colors.base]);
  $('hudScore').classList.remove('bump');
  const jump = g.kind === 'jump';
  const practice = g.kind === 'practice' || jump;
  const clock = jump && g.jump.mode === 'clock';
  world.setClock(practice ? '' : '');
  lastTimeText = '';
  bigScreen();
  $('hudTime').parentElement.style.display = practice && !clock && !(jump && g.jump.mode === 'world') ? 'none' : '';
  $('hudTimeLabel').textContent = jump && g.jump.mode === 'world' ? '用时' : '剩余';
  $('hudScore').parentElement.querySelector('.label').textContent = practice && !clock ? '命中' : '得分';
  $('hudDots').style.display = practice ? 'none' : '';
  $('hud').classList.toggle('no-dots', practice);
  $('practiceBar').classList.toggle('show', g.kind === 'practice');
  $('jumpBar').classList.toggle('show', jump);
  meter.classList.toggle('jump', jump);
  $('hudTarget').textContent = g.target !== null && g.target !== undefined ? `领先需要 ${g.target + 1} 分` : '';
  paintDailyHint(g);
  $('hud').classList.toggle('has-target', !!$('hudTarget').textContent);
  $('hudStreak').classList.remove('show');
  if (!practice) renderDots();
  updateTime();
  updateSpotLabel();
  $('hintBar').classList.remove('show');
}

function renderDots() {
  const g = app.game;
  const el = $('hudDots');
  if (!g.dotGroups) {
    const nodes = document.createDocumentFragment();
    g.dotGroups = [];
    g.dotElements = [];
    g.dotResult = [];
    for (const spot of g.round.spots) {
      const group = document.createElement('div');
      group.className = 'grp';
      for (const ball of spot.balls) {
        const dot = document.createElement('i');
        dot.className = ball.type;
        group.appendChild(dot);
        g.dotElements.push(dot);
      }
      nodes.appendChild(group);
      g.dotGroups.push(group);
    }
    el.replaceChildren(nodes);
  }
  const current = g.round.spotIndex;
  if (g.currentDotGroup !== current) {
    g.dotGroups[g.currentDotGroup]?.classList.remove('cur');
    g.dotGroups[current]?.classList.add('cur');
    g.currentDotGroup = current;
  }
  g.round.results.forEach((res, i) => {
    if (res.made === null || g.dotResult[i] === res.made) return;
    g.dotElements[i].classList.add(res.made ? 'made' : 'miss');
    g.dotResult[i] = res.made;
  });
}

function updateTime() {
  const g = app.game;
  if (!g || g.kind === 'practice') return;
  if (g.kind === 'jump') return updateJumpTime(g);
  const t = g.round.timeLeft;
  const text = t < 10 ? t.toFixed(1) : Math.ceil(t).toString();
  if (text === lastTimeText) return;
  lastTimeText = text;
  $('hudTime').textContent = text;
  $('hudTime').parentElement.classList.toggle('low', t <= 10 && t > 0);
  world.setClock(t > 0 ? text : '0.0');
}
let lastTimeText = '';

function updateSpotLabel() {
  const g = app.game;
  if (!g) return;
  let text = '';
  if (g.kind === 'jump') {
    const spot = jumpSpot(g.jump.spotId);
    text = `<b>${spot.name}</b> · ${ZONE_TEXT[spot.zone]}${g.jump.mode === 'clock' ? ` ${ZONE_POINTS[spot.zone]} 分` : ''}`;
  } else if (g.kind === 'practice') {
    const spot = practiceSpotObj(g);
    text = spot.kind === 'deep' ? '<b>超远球</b> · 三分线外 6 英尺' : `<b>${spot.station + 1} 号位</b> · ${STATION_NAMES[spot.station]}`;
  } else {
    const spot = g.round.currentSpot;
    if (!spot) text = '';
    else if (spot.kind === 'deep') text = '<b>超远球</b> · 3 分';
    else text = `<b>${spot.station + 1} 号位</b> · ${STATION_NAMES[spot.station]}${spot.moneyRack ? ' · <b>花球架</b>' : ''}${spot.station === app.shooter.hotSpot ? ' · 顺手位置' : ''}`;
  }
  $('hudSpot').innerHTML = text;
}

function renderPracticeBar() {
  const g = app.game;
  const names = ['1', '2', '超远', '3', '超远', '4', '5'];
  // 按场上顺序排列按钮：1,2,超远左,3,超远右,4,5 → 映射到 practiceSpot 索引
  const order = [0, 1, 5, 2, 6, 3, 4];
  const group = $('practiceSpots');
  if (group.dataset.selected !== String(g.practiceSpot)) {
    group.dataset.selected = String(g.practiceSpot);
    group.innerHTML = order
      .map((idx, i) => `<button data-ps="${idx}" class="${g.practiceSpot === idx ? 'on' : ''}">${names[i]}</button>`)
      .join('');
  }
  const pct = g.practiceShots ? Math.round((g.practiceMade / g.practiceShots) * 100) : 0;
  const trend = recentTrend(g.shotLog);
  $('practiceStats').textContent = `${g.practiceMade}/${g.practiceShots} · ${pct}% · 最长连中 ${g.bestStreak}${trend ? ` · ${trend}` : ''}`;
  $('hudScore').textContent = String(g.practiceMade);
}
$('practiceSpots').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ps]');
  if (!b || !app.game || app.game.kind !== 'practice') return;
  e.stopPropagation();
  sfx.click();
  if (app.game.over) return;
  cancelHold(app.game);
  setPracticeSpot(+b.dataset.ps);
});
$('practiceEndBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  const g = app.game;
  if (!g || g.kind !== 'practice' || g.over) return;
  sfx.click();
  if (!g.practiceShots) return goHome();
  cancelHold(g);
  g.over = true; // 等空中的球落定再结算
  world.handBall.visible = false;
});
$('practiceSpots').addEventListener('pointerdown', (e) => e.stopPropagation());

function updateHint() {
  const hint = $('hintBar');
  const show = !settings.hintSeen && !app.game?.coach && app.game && app.game.started;
  if (show) hint.textContent = matchMedia('(pointer: coarse)').matches
    ? '按住瞄准 · 向上划 · 绿区松手'
    : '按住空格蓄力 · 方向键对准篮筐 · 绿区松手';
  hint.classList.toggle('show', !!show);
}

function feedback(text, cls) {
  const el = $('feedback');
  el.textContent = text;
  el.dataset.cycle = el.dataset.cycle === '1' ? '0' : '1';
  el.className = `feedback show ${cls}`;
}

function missPopup(text) {
  const el = document.createElement('div');
  el.className = 'pop miss';
  el.textContent = text;
  $('popups').appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

// ---------- 力度条 ----------
function currentContext(g) {
  if (g.kind === 'jump') {
    const spot = jumpSpot(g.jump.spotId);
    return {
      difficulty: settings.difficulty,
      ballType: spot.zone === 'deep' ? 'deep' : 'regular',
      station: -1,
      streak: g.streak,
      missedLast: g.missedLast,
      timeLeft: g.jump.mode === 'clock' ? g.jump.timeLeft : undefined,
      spotIndex: 0,
    };
  }
  if (g.kind === 'practice') {
    const spot = practiceSpotObj(g);
    return {
      difficulty: settings.difficulty,
      ballType: spot.balls[0].type,
      station: spot.kind === 'rack' ? spot.station : -1,
      streak: g.streak,
      missedLast: g.missedLast,
      spotIndex: 0,
    };
  }
  const spot = g.round.currentSpot;
  const ball = g.round.currentBall;
  return {
    difficulty: settings.difficulty,
    ballType: ball.type,
    station: spot.kind === 'rack' ? spot.station : -1,
    streak: g.streak,
    missedLast: g.missedLast,
    timeLeft: g.round.timeLeft,
    spotIndex: g.round.spotIndex,
  };
}

const meterArt = createMeter($('meterInk'));
const meterZone = $('meterZone');
function layoutMeter(g) {
  clearMeter();
  const s = shotShooter();
  const ctx = g.shotContext;
  const zone = zoneFor(s, ctx);
  const plan = g.motion.plan;
  const targetSec = plan.ideal;
  const toPct = (sec) => 100 * jumpCharge(Math.max(0, Math.min(plan.turn, sec)), plan);
  const lo = toPct(targetSec - zone / 2000);
  const hi = toPct(targetSec + zone / 2000);
  g.sweetLo = lo / 100;
  g.sweetHi = hi / 100;
  meterArt.prepare(g.sweetLo, g.sweetHi, plan.sweetPower);
  // 绿区叠层只在换球时摆一次位置，进绿区提亮、呼吸光都靠 CSS 合成
  Object.assign(meterZone.style, { bottom: `${lo}%`, height: `${hi - lo}%` });
  setMeterFill(0);
  $('meterMark').style.display = 'none';
  meter.dataset.energy = 'ignite';
  meter.classList.add('show');
}

// 量固定外框，避开槽身弹跳动画；窗口尺寸变化时才需要重新测量。
function meterTip(power) {
  if (!meterRect) {
    const r = meter.getBoundingClientRect();
    if (!r.height) return null;
    meterRect = { x: r.left + r.width / 2, bottom: r.bottom, h: r.height, half: r.width / 2 };
  }
  return { x: meterRect.x, y: meterRect.bottom - meterRect.h * Math.max(0, Math.min(1, power)), bottom: meterRect.bottom, half: meterRect.half };
}

// 画面和指示灯使用同一个力度采样。
let meterPct = -1;
let meterHide = 0;
function setMeterFill(pct) {
  const v = Math.round(pct * 10) / 10;
  if (v === meterPct) return;
  meterPct = v;
  meterArt.fill(v / 100);
  meter.style.setProperty('--charge', String(v / 100));
}

function clearMeter() {
  clearTimeout(meterHide);
  meter.classList.remove('show', 'perfect', 'good', 'bad');
  meter.removeAttribute('data-ready');
  meter.removeAttribute('data-energy');
  meter.removeAttribute('data-release');
}

function updateChargeLights(g, phase, power, ready) {
  // Full power deserves its own cue even for shooters whose timing band
  // reaches the jump apex. Keep the real green timing indicator unchanged.
  // 跳投练习的绿区一直到顶点：跳到最高就是“燃”，不算过力
  const energy = phase === 'fall' ? 'fall' : (power >= 1 && !g.jumpShooter) || power > g.sweetHi ? 'over'
    : ready ? 'sweet' : power >= g.sweetLo * .72 ? 'surge' : power >= g.sweetLo * .32 ? 'gather' : 'ignite';
  if (meter.dataset.energy !== energy) meter.dataset.energy = energy;
  return energy;
}

function showMeterResult(g, grade, ms, power, visual = grade) {
  meter.removeAttribute('data-ready');
  meter.removeAttribute('data-energy');
  meter.dataset.release = visual;
  if (power !== null) {
    meter.style.setProperty('--impact-at', `${Math.max(3, Math.min(97, power))}%`);
    const tip = meterTip(power / 100);
    if (tip) fx.release(tip.x, tip.y, visual);
  }
  meter.classList.add('show', grade);
  clearTimeout(meterHide);
  meterHide = setTimeout(() => {
    if (app.game === g && !g.holding) clearMeter();
  }, ms);
}

function getStamina(g) {
  return staminaAt(g.round.attempts, g.round.timeLeft, g.seconds, g.kind === 'practice' || g.kind === 'jump');
}

function updateStamina(g) {
  const panel = $('stamina');
  const hide = g.kind === 'practice' || g.kind === 'jump';
  if (panel.hidden !== hide) panel.hidden = hide;
  if (hide) return;
  const value = Math.round(getStamina(g) * 50) * 2;
  if (value === g.fatiguePct) return;
  g.fatiguePct = value;
  $('staminaPct').textContent = String(value) + '%';
  $('staminaBar').value = value;
  panel.dataset.tired = String(value <= 42);
  panel.dataset.strained = String(value <= 68 && value > 42);
  const label = panel.querySelector('.stamina-label > span');
  if (label) label.textContent = value <= 42 ? '疲劳' : value <= 68 ? '吃力' : '体力';
}

function setPortrait(g, mood) {
  const face = $('hudPortrait');
  if (face.dataset.star !== app.shooter.id || face.dataset.mood !== mood) {
    face.dataset.star = app.shooter.id;
    face.dataset.mood = mood;
    face.innerHTML = portraitMarkup(app.shooter, mood, { eager: true });
  }
  clearTimeout(g.faceTimer);
  if (mood !== 'ready') {
    g.faceTimer = setTimeout(() => { if (app.game === g) setPortrait(g, 'ready'); }, 1000);
  }
}

function projectReticle() {
  const p = camera.position;
  return hoopProjection(p.y, Math.hypot(p.x, p.z), HOOP_LOOK.y, RIM_H, RIM_R, focalY, viewportH);
}

function showReticle(g, spot) {
  const x = Math.round(viewportW / 2 + g.aimX * spot.radius);
  const y = Math.round(spot.y - g.aimY * spot.radius);
  if (x !== g.reticleX || y !== g.reticleY || !reticle.classList.contains('show')) {
    g.reticleX = x;
    g.reticleY = y;
    reticle.style.transform = `translate3d(${x}px,${y}px,0)`;
  }
  const centered = Math.hypot(g.aimX, g.aimY) <= g.control.aimTolerance;
  if (g.reticleCentered !== centered || !reticle.classList.contains('show')) {
    g.reticleCentered = centered;
    reticle.classList.toggle('centered', centered);
  }
}

const AIM_KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
function advanceKeyAim(g, at) {
  if (!g.aimKeys?.size || at <= g.aimKeyAt) return;
  const dt = at - g.aimKeyAt;
  for (const [key, since] of g.aimKeys) {
    const [x, y] = AIM_KEYS[key];
    const held = Math.max(0, g.aimKeyAt - since);
    if (x) g.aimX = aimCorrection(g.aimX, x, dt, false, held);
    if (y) g.aimY = aimCorrection(g.aimY, y, dt, false, held);
  }
  g.aimKeyAt = at;
}

function canShoot(g, at = now()) {
  if (!g || g.paused || !g.started || g.over || g.finished || g.holding) return false;
  if (at < g.readyAt || g.camT < 1) return false;
  if (g.kind === 'jump') return !g.jump.done && !g.picker;
  if (g.kind !== 'practice' && (!g.round.currentBall || g.round.timeLeft <= 0)) return false;
  return true;
}

function startHold(at = now(), swipe = false) {
  const g = app.game;
  unlockAudio();
  if (g) syncRoundTime(g, at);
  // A press can arrive between the end of a move and its next animation frame.
  if (g && !g.paused && g.camT < 1 && g.camTo && at >= g.readyAt) moveCamera(g, g.camTo, true);
  if (!canShoot(g, at)) return false;
  // 下一球开始蓄力：篮筐附近的光芒、星芒、边缘光和标题马上让开，不挡视线、不打断节奏
  calmCelebration();
  g.holding = true;
  g.gripAngle = world.handBall.rotation.x;
  g.holdStart = at;
  g.swipe = null;
  const s = shotShooter();
  const bias = drawBias(g);
  g.control = shotControl(s, getStamina(g), bias,
    settings.difficulty, g.kind === 'practice' || g.kind === 'jump');
  g.shotContext = { ...currentContext(g), ...g.control };
  const initialAim = reticleStart(bias, RIM_R);
  g.aimX0 = g.aimX = initialAim.x;
  g.aimY0 = g.aimY = initialAim.y;
  g.arcAt = -Infinity;
  g.arcPath = '';
  g.arcPose = null;
  g.aimKeys?.clear();
  g.motion = { start: at, rel: null, plan: motionPlan(s, g.control.fill, g.control.jumpScale) };
  if (!swipe) hangForPress(g.motion.plan, zoneFor(s, g.shotContext));
  layoutMeter(g);
  meter.dataset.phase = 'rise';
  const spot = projectReticle();
  g.aimProjection = spot;
  showReticle(g, spot);
  reticle.classList.add('show');
  sfx.gather();
  if (!settings.hintSeen) {
    settings.hintSeen = true;
    store.set('hintSeenSwipe', true);
    updateHint();
  }
  return true;
}

function clearInput(g) {
  const pointer = g.pointer;
  g.pointer = null;
  g.swipe = null;
  swipeGuide.hidden = true;
  g.key = null;
  g.aimKeys?.clear();
  if (pointer !== null && touchEl.hasPointerCapture?.(pointer)) touchEl.releasePointerCapture(pointer);
  reticle.classList.remove('show');
  aimArc.classList.remove('show');
}

function cancelHold(g) {
  if (!g || !g.holding) return;
  g.holding = false;
  g.motion = null;
  clearInput(g);
  clearMeter();
}

function swipePoseTime(frame, plan) {
  if (!frame.fall) return risingTimeAtPower(frame.power, plan);
  const raised = risingTimeAtPower(frame.chargedPower, plan);
  return raised + (plan.land - raised) * frame.fall;
}

function updateSwipeGuide(g, frame) {
  const good = frame.active && frame.power >= g.sweetLo && frame.power <= g.sweetHi;
  const state = good ? 'good' : !frame.active ? 'aim' : frame.fall > 0 ? 'fall' : frame.power > g.sweetHi ? 'over' : 'sweep';
  if (swipeGuide.hidden || swipeGuide.dataset.state !== state) {
    swipeGuide.dataset.state = state;
    swipeGuide.textContent = {aim:'↑ 上划投篮', sweep:'松手出球', fall:'力道回落', good:'绿区 · 松手', over:'力道过了'}[state];
  }
  if (swipeGuide.hidden) swipeGuide.hidden = false;
}

function endHold(g, at = now()) {
  if (!g?.holding || settleTimeout(g, at)) return;
  syncRoundTime(g, at);
  if (!g.holding || g.over) return;
  if (g.swipe) {
    const sample = readSwipe(g.swipe, at);
    // Repositioning or tapping does not throw the ball or reroll its aim.
    if (!sample.active) {
      if (!g.swipeHintShown) {
        g.swipeHintShown = true;
        feedback('向上划，松手投篮', 'good');
      }
      coachEvent(g, { type: 'tap' });
      cancelHold(g);
      return;
    }
    const hold = swipePoseTime(sample, g.motion.plan);
    g.motion.start = at - hold;
    shoot(g, hold, sample);
  } else {
    advanceKeyAim(g, at);
    shoot(g, Math.max(0, at - g.holdStart));
  }
}

function eventSec(e) {
  const t = e.timeStamp / 1000;
  const current = now();
  return t > 0 && t <= current + 0.05 && t >= current - 1.5 ? Math.min(t, current) : current;
}

const touchEl = $('touch');
touchEl.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  const at = eventSec(e);
  const swipe = e.pointerType === 'touch' || e.pointerType === 'pen';
  if (!startHold(at, swipe)) return;
  e.preventDefault();
  const g = app.game;
  g.pointer = e.pointerId;
  g.pointerX = e.clientX;
  g.pointerY = e.clientY;
  if (swipe) {
    g.swipe = startSwipe(e.clientX, e.clientY, at, viewportH);
    updateSwipeGuide(g, readSwipe(g.swipe, at));
  }
  try { touchEl.setPointerCapture(e.pointerId); } catch {}
});
function moveAim(g, e, at) {
  let { clientX: x, clientY: y } = e;
  if (g.swipe) {
    // Process the real samples in timestamp order before checking the final
    // sample for expiry. A valid lift in the batch may have extended its deadline.
    for (const sub of e.getCoalescedEvents?.() ?? []) {
      if (sub.timeStamp >= e.timeStamp) continue;
      const t = eventSec(sub);
      if (t <= g.swipe.at) continue;
      if (g.swipe.active && settleTimeout(g, t)) return;
      moveSwipe(g.swipe, sub.clientX, sub.clientY, t);
    }
    if (g.swipe.active && settleTimeout(g, at)) return;
    moveSwipe(g.swipe, x, y, at);
    x = touchAimX(g.pointerX, g.swipe.x);
    y = g.swipe.aimY;
  }
  // Convert the drag with the same scale throughout the gesture, even while jumping.
  const spot = g.aimProjection;
  const cx = viewportW / 2;
  g.aimX = (aimDrag(cx + g.aimX0 * spot.radius, g.pointerX, x, viewportW) - cx) / spot.radius;
  g.aimY = (spot.y - aimDrag(spot.y - g.aimY0 * spot.radius, g.pointerY, y, viewportH)) / spot.radius;
}
window.addEventListener('pointermove', (e) => {
  const g = app.game;
  if (!g?.holding || g.pointer !== e.pointerId) return;
  moveAim(g, e, eventSec(e));
});
window.addEventListener('pointerup', (e) => {
  const g = app.game;
  if (!g?.holding || g.pointer !== e.pointerId) return;
  if (e.isTrusted) unlockAudio();
  e.preventDefault();
  const at = eventSec(e);
  moveAim(g, e, at);
  endHold(g, at);
});
// Capture can be revoked when changing the viewport or crossing a HUD
// control. Keep the gesture until the OS actually cancels or releases it.
window.addEventListener('pointercancel', (e) => {
  if (app.game?.pointer === e.pointerId) cancelHold(app.game);
});
touchEl.addEventListener('contextmenu', (e) => e.preventDefault());
const interactive = (el) => el instanceof Element && el.closest('button, a, input, select, textarea, [contenteditable], [role="button"]');
window.addEventListener('keydown', (e) => {
  if (e.isTrusted) unlockAudio();
  const g = app.game;
  if (!g || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (!e.repeat && app.screen === 'play' && !g.finished) g.paused && !g.resumeTimer ? resume() : pause();
    return;
  }
  if (app.screen !== 'play' || g.paused || g.finished || interactive(e.target)) return;
  if (e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    if (!e.repeat && startHold(eventSec(e))) g.key = e.code;
  } else if (g.holding && g.key && Object.hasOwn(AIM_KEYS, e.code)) {
    e.preventDefault();
    if (e.repeat) return;
    const at = eventSec(e);
    advanceKeyAim(g, at);
    (g.aimKeys ??= new Map()).set(e.code, at);
    g.aimKeyAt = at;
    const [x, y] = AIM_KEYS[e.code];
    g.aimX = aimCorrection(g.aimX, x, 0, true);
    g.aimY = aimCorrection(g.aimY, y, 0, true);
  }
});
window.addEventListener('keyup', (e) => {
  const g = app.game;
  if (!g?.holding) return;
  const at = eventSec(e);
  if (g.key === e.code) {
    e.preventDefault();
    endHold(g, at);
  } else if (g.aimKeys?.has(e.code)) {
    e.preventDefault();
    advanceKeyAim(g, at);
    g.aimKeys.delete(e.code);
  }
});
window.addEventListener('blur', () => cancelHold(app.game));

// ---------- 出手 ----------
const tmpV = new THREE.Vector3();

const tmpQ = new THREE.Quaternion();
function releaseFrame(g, hold, swipe) {
  const plan = g.motion.plan;
  const fall = swipe?.fall ?? fallFraction(hold, plan.turn, plan.land);
  // Map displayed power on descent to its equivalent rise time. The separate
  // landing penalty then works consistently for the guide and the shot.
  const timingHold = swipe ? risingTimeAtPower(swipe.power, plan)
    : fall ? risingTimeAtPower(jumpCharge(hold, plan), plan) : hold;
  return { fall, judge: judgeRelease(timingHold, shotShooter(), g.shotContext) };
}

const arcOrigin = new THREE.Vector3();
const arcProjection = new THREE.Vector3();
function updateAimArc(g, at, hold, swipe) {
  // A drag gets the next frame. When only charge changes, limit how often
  // we solve the preview. The real release always uses the exact event time.
  const last = g.arcPose;
  const moved = !last || g.aimX !== last.x || g.aimY !== last.y ||
    last.w !== viewportW || last.h !== viewportH;
  if (!moved && (hold === last.hold || at - g.arcAt < 1 / 30)) return;
  // 拖动时也限到约 45 次/秒：120Hz 手机上每帧重算弧线和 SVG 太费，看起来没有差别。
  if (moved && last && last.w === viewportW && last.h === viewportH && at - g.arcAt < 1 / 45) return;
  g.arcAt = at;
  g.arcPose = { x: g.aimX, y: g.aimY, hold, w: viewportW, h: viewportH };
  const { fall, judge } = releaseFrame(g, hold, swipe);
  const s = shotShooter();
  const err = jumpReleaseErrors(judge, s, fall, null); // never consume actual shot randomness
  camera.updateWorldMatrix(true, false);
  arcOrigin.copy(world.handBall.position).applyMatrix4(camera.matrixWorld);
  let d = '';
  let first = true;
  let lastX, lastY;
  const steady = judge.grade === 'perfect' && !fall && Math.hypot(g.aimX, g.aimY) <= g.control.aimTolerance;
  const aim = steady ? perfectAim(g.aimX, g.aimY, g.jumpShooter ? PERFECT_REACH_JUMP : PERFECT_REACH) : { x: g.aimX, y: g.aimY };
  traceAimArc(arcOrigin, s.arc, err, aim.x, aim.y, fall, p => {
    arcProjection.set(p.x, p.y, p.z).project(camera);
    if (!Number.isFinite(arcProjection.x + arcProjection.y) || Math.abs(arcProjection.z) > 1) {
      first = true;
      return;
    }
    const px = Math.round((arcProjection.x + 1) * viewportW / 2);
    const py = Math.round((1 - arcProjection.y) * viewportH / 2);
    if (!first && px === lastX && py === lastY) return;
    d += `${first ? 'M' : 'L'}${px} ${py}`;
    first = false;
    lastX = px;
    lastY = py;
  });
  if (d !== g.arcPath || !aimArc.classList.contains('show')) {
    g.arcPath = d;
    aimArcPath.setAttribute('d', d);
    aimArcUnder.setAttribute('d', d);
    aimArc.classList.toggle('show', d.includes('L'));
  }
}

function shoot(g, hold, swipe = null) {
  g.holding = false;
  clearInput(g);
  if (g.motion) g.motion.rel = hold;
  const s = shotShooter();
  const ctx = g.shotContext;
  const plan = g.motion.plan;
  const { fall, judge } = releaseFrame(g, hold, swipe);
  const err = jumpReleaseErrors(judge, s, fall);
  const offset = Math.hypot(g.aimX, g.aimY);
  const centered = offset <= g.control.aimTolerance;
  const perfect = judge.grade === 'perfect' && centered && !fall;
  // 用真实松手时间计算手和镜头的位置，避免低帧率时取到上一帧的出手高度。
  const pose = motionAt(g.motion.plan, hold, null);
  const hp = handPose();
  chargeBallPosition(tmpV, s, hp, pose);
  world.handBall.rotation.x = g.gripAngle - pose.lift * 0.9;
  world.arms.hold(tmpV, BALL_R * hp.scale, pose.lift);
  world.arms.release();
  placeCamera(motionCamera(camTmp, g.camPos, pose));
  camera.localToWorld(tmpV);
  const from = { x: tmpV.x, y: tmpV.y, z: tmpV.z };
  // 亮“完美出手”的球一定进
  const aim = perfect ? perfectAim(g.aimX, g.aimY, g.jumpShooter ? PERFECT_REACH_JUMP : PERFECT_REACH) : { x: g.aimX, y: g.aimY };
  const { velocity, spin } = launchReticleShot(from, s.arc, err, aim.x, aim.y, fall);
  const ballType = ctx.ballType;
  const shot = takeHeldBall(g);
  const entry = { timing: judge.timing, grade: judge.grade, fall, x: g.aimX, y: g.aimY, centered, swipe: !!swipe, made: false };
  g.shotLog.push(entry);
  if (perfect) g.perfects += 1;
  if (g.kind === 'practice') shot.spotKey = g.practiceSpot;
  const slot = world.launch(ballType, from);
  slot.mesh.scale.copy(world.handBall.scale);
  slot.mesh.quaternion.copy(world.handBall.getWorldQuaternion(tmpQ));
  const trail = perfect ? (g.streak >= 5 ? 'fire' : 'gold') : g.streak >= 3 ? 'fire' : null;
  const clutch = g.kind === 'jump' ? g.jump.mode === 'clock' && g.jump.timeLeft <= 3
    : g.kind !== 'practice' && g.round.timeLeft <= 3;
  if (shot.jump) {
    shot.apex = perfect;
    shot.hang = hangTime(plan, hold);
    g.jump.apexStreak = perfect ? g.jump.apexStreak + 1 : 0;
    g.jump.bestApex = Math.max(g.jump.bestApex, g.jump.apexStreak);
    if (perfect) g.jump.apex += 1;
    shot.apexStreak = g.jump.apexStreak;
    if (g.jump.mode === 'clock') shot.points = clockPoints(jumpSpot(shot.spotId), { apex: perfect, apexStreak: g.jump.apexStreak });
  }
  g.flying.push({ slot, shot, entry, perfectRelease: perfect, trail, clutch, aimX: g.aimX, aimY: g.aimY, fall, phys: createBall(from, velocity, spin), acc: 0, decided: false, evIdx: 0, judge, life: 0 });
  world.handBall.visible = false;
  updateStamina(g);

  // 力度条反馈
  const m = meter;
  const pct = 100 * (swipe?.power ?? jumpCharge(hold, plan));
  m.dataset.phase = fall ? 'fall' : 'rise';
  setMeterFill(pct);
  const mark = $('meterMark');
  mark.style.display = 'block';
  mark.style.bottom = `${pct}%`;
  const cls = perfect ? 'perfect' : centered && ['perfect','good'].includes(judge.grade) ? 'good' : 'bad';
  // 失误分三种样子：过力是爆火，力道不足是冒烟，下落出手是火灭了冒烟
  const visual = fall ? 'late' : cls !== 'bad' ? cls
    : pct / 100 > g.sweetHi ? 'over' : pct / 100 < g.sweetLo ? 'weak' : 'bad';
  showMeterResult(g, cls, perfect ? 820 : visual === 'over' ? 560 : 460, pct, visual);
  const aimLabel = centered ? '' : ' · 准星偏离';
  let label = fall ? '下落出手' : judge.grade === 'perfect' && aimLabel ? (swipe ? '力道正好' : '时机准确') : (swipe ? SWIPE_TEXT : GRADE_TEXT)[judge.grade];
  if (shot.jump) label = jumpLabel(g, shot, judge, fall, centered) || label;
  feedback(label + aimLabel, cls);
  sfx.release(perfect);
  vibrate(perfect ? 18 : 8);

  prepareNextBall(g);
}

function takeHeldBall(g) {
  const ballType = g.shotContext.ballType;
  let shot;
  if (g.kind === 'jump') {
    const spotId = g.jump.spotId;
    shot = { type: ballType, points: 0, practice: g.jump.mode !== 'clock', jump: true, spotId };
    g.practiceShots += 1;
  } else if (g.kind === 'practice') {
    shot = { type: ballType, points: 0, practice: true };
    g.practiceShots += 1;
  } else {
    const before = g.round.spotIndex;
    const bi = g.round.ballIndex;
    world.takeRackBall(before, bi);
    shot = g.round.take();
  }
  g.biasSample = null;
  return shot;
}

function settleTimeout(g, at) {
  if (!g?.holding) return false;
  const deadline = g.swipe ? swipeDeadline(g.swipe) : g.holdStart + g.motion.plan.land;
  if (at < deadline) return false;
  // Unblock ordering even if a lagged frame crosses both clocks at once.
  // A ball whose charge expired first is a miss; after the game buzzer it is unattempted.
  syncRoundTime(g, deadline);
  if (!g.holding || g.over) return true;
  g.shotLog.push({ timeout: true, swipe: !!g.swipe, made: false });
  cancelHold(g);
  world.handBall.visible = false;
  world.arms.hide();
  const shot = takeHeldBall(g);
  resolveShot(g, { shot, phys: { made: false }, timeout: true });
  setMeterFill(0);
  meter.dataset.phase = 'timeout';
  showMeterResult(g, 'bad', 420, 3, 'timeout');
  feedback('蓄力超时 · 下一球', 'bad');
  vibrate(12);
  prepareNextBall(g);
  return true;
}

function prepareNextBall(g) {
  // 下一个球
  if (g.kind === 'jump') {
    jumpNextBall(g);
  } else if (g.kind === 'practice') {
    g.readyAt = now() + GRAB_SEC;
    renderPracticeBar();
  } else {
    renderDots();
    if (g.round.allTaken) {
      g.readyAt = Infinity;
    } else if (g.round.rackFinished) {
      g.readyAt = now() + MOVE_SEC + MOVE_LEAD_SEC;
      moveCamera(g, eyeFor(g.round.currentSpot));
      world.setHandBall(g.round.currentBall.type);
      updateSpotLabel();
    } else {
      g.readyAt = now() + GRAB_SEC;
      world.setHandBall(g.round.currentBall.type);
    }
  }
}

function moveCamera(g, to, instant = false) {
  if (instant) {
    g.camPos = to.clone();
    g.camT = 1;
    placeCamera(to);
    return;
  }
  g.camFrom = (g.camPos || camera.position).clone();
  g.camTo = to.clone();
  g.camT = 0;
}

// ---------- 进球庆祝 ----------
// celebrate.js 决定这一球放多大（1~5 档），这里把它分给各个图层：
// 篮筐 3D 光效、2D 粒子、大字标题、屏幕边缘光、旋转光芒、镜头冲击、大屏和震动。
const FLASHES = [0, 4, 6, 10, 14, 20];
const BANNER_KIND = { swish: 'swish', money: 'money', deep: 'deep', fire: 'fire', legend: 'legend', buzzer: 'buzzer' };
const RAY_COLOR = { swish: '#7ff4ff', money: '#ff6a8a', deep: '#8dff6e', fire: '#ff7a2a', legend: '#d59bff', buzzer: '#ff4a4a' };
const rimV = new THREE.Vector3();
let fxTimers = [];
let bigRestore = false;

function fxLater(ms, fn) {
  fxTimers.push(setTimeout(fn, ms));
}

// 重新播放一个 CSS 动画：先拿掉开关再打开。只有动画还在放时才需要读一次布局（读布局会卡一下）
function replay(el, attr, value = '') {
  if (el.hasAttribute(attr)) {
    el.removeAttribute(attr);
    void el.offsetWidth;
  }
  el.setAttribute(attr, value);
}

// 收起上一次庆祝的标题、闪光和计时器（连续进球时新的庆祝接管画面）
function resetOverlays() {
  fxTimers.forEach(clearTimeout);
  fxTimers = [];
  fxBanner.hidden = true;
  hudSpot.classList.remove('fx-dim');
  fxPlus.removeAttribute('data-on');
  if (bigRestore) {
    bigRestore = false;
    bigScreen();
  }
}

function clearCelebration() {
  resetOverlays();
  fx.clear();
  fx.render();
  world.hoopFx?.reset();
}

function calmCelebration() {
  fx.calm();
  world.hoopFx?.calm();
  if (!fxBanner.hidden && !fxBanner.classList.contains('out')) {
    fxBanner.classList.add('out');
    fxLater(340, () => { fxBanner.hidden = true; hudSpot.classList.remove('fx-dim'); });
  }
}

function rimOnScreen() {
  rimV.set(0, RIM_H, 0);
  const d = camera.position.distanceTo(rimV);
  rimV.project(camera);
  const r = (RIM_R / Math.max(1, d)) * focalY * camera.zoom;
  return { x: (rimV.x + 1) / 2 * viewportW, y: (1 - rimV.y) / 2 * viewportH, r: Math.max(12, Math.min(90, r)) };
}

function celebrateMake(g, f) {
  const s = app.shooter;
  const plan = planCelebration({
    made: true,
    perfectRelease: f.perfectRelease,
    swish: !!f.phys.swish,
    type: f.shot.type,
    points: f.shot.points,
    practice: !!f.shot.practice,
    streak: g.streak,
    rack: f.shot.practice || f.shot.jump ? null : rackSweep(g.round, f.shot),
    buzzer: !f.shot.practice && g.over,
    clutch: !!f.clutch,
    shooter: s && { id: s.id, colors: s.colors, nameEn: s.nameEn },
  });
  if (!plan) return null;
  if (!settings.bigFx) return plainMake(g, f, plan);
  const bannerWasUp = !fxBanner.hidden;
  resetOverlays();
  $('popups').replaceChildren();
  const rim = rimOnScreen();
  fx.score(plan, rim);
  if (fx.tier !== 'min') world.hoopFx?.play(plan.hoop);

  // 大字标题
  fxBanner.hidden = true;
  fxBanner.className = `fx-banner l${plan.level}`;
  fxBanner.dataset.kind = BANNER_KIND[plan.kind] || 'gold';
  fxBanner.querySelector('.fx-eyebrow').textContent = plan.eyebrow;
  const title = fxBanner.querySelector('.fx-title');
  title.textContent = plan.title;
  title.style.setProperty('--len', String(Math.max(6, plan.title.length)));
  fxBanner.querySelector('.fx-sub').textContent = plan.sub;
  hudSpot.classList.add('fx-dim');
  // 从隐藏到显示动画会自己重新开始；只有上一条标题还挂着时才要强制重排一次
  if (bannerWasUp) void fxBanner.offsetWidth;
  fxBanner.hidden = false;
  fxLater(plan.holdMs, () => fxBanner.classList.add('out'));
  fxLater(plan.holdMs + 340, () => { fxBanner.hidden = true; hudSpot.classList.remove('fx-dim'); });

  // +N 飞向比分牌
  if (!f.shot.practice) {
    if (!scoreRect) scoreRect = $('hudScore').getBoundingClientRect();
    const box = scoreRect;
    fxPlus.textContent = `+${f.shot.points}`;
    fxPlus.classList.toggle('money', f.shot.type === 'money');
    fxPlus.style.setProperty('--x', `${Math.round(rim.x)}px`);
    fxPlus.style.setProperty('--y', `${Math.round(rim.y - rim.r * 1.6)}px`);
    fxPlus.style.setProperty('--dx', `${Math.round(box.left + box.width / 2 - rim.x)}px`);
    fxPlus.style.setProperty('--dy', `${Math.round(box.top + box.height / 2 - rim.y + rim.r * 1.6)}px`);
    replay(fxPlus, 'data-on');
    fxLater(1050, () => fxPlus.removeAttribute('data-on'));
  }

  // 3 档以上：屏幕边缘光、篮筐后旋转光芒、镜头冲击、大屏换字
  // 边缘光和光芒都画在粒子画布上（以前用整屏的 CSS 混合层和超大锥形渐变，手机上很吃力）
  if (plan.flash) fx.vignette(plan.flash, { gold: 0.9, fire: 1.2, red: 1.4, white: 1.5 }[plan.flash] || 0.9);
  if (plan.rays && fx.tier === 'high') fx.rays(rim.x, rim.y, { color: RAY_COLOR[plan.kind] || '#ffd76a', life: 1 + plan.level * 0.2 });
  if (plan.jumbotron) {
    world.drawBig(...plan.jumbotron);
    bigRestore = true;
    fxLater(2600, () => {
      bigRestore = false;
      bigScreen();
    });
  }
  if (plan.vibrate) vibrate(plan.vibrate);
  g.celebrateUntil = now() + plan.holdMs / 1000 + 0.35;
  return plan;
}

// 炸裂特效关掉时的进球反馈：篮筐一圈小光和几颗火花、一行小字、+N 飞向比分牌，不挡视线也不占节奏
function plainMake(g, f, plan) {
  resetOverlays();
  $('popups').replaceChildren();
  const rim = rimOnScreen();
  fx.score({ ...plan, level: 1, confetti: 0, coins: 0, shells: 0, embers: 0, glitter: 0, motif: null }, rim);
  const el = document.createElement('div');
  el.className = 'pop made';
  el.textContent = plan.sub.split(' · ').filter((t) => !/分$/.test(t)).join(' · ');
  $('popups').appendChild(el);
  setTimeout(() => el.remove(), 1000);
  if (!f.shot.practice) {
    if (!scoreRect) scoreRect = $('hudScore').getBoundingClientRect();
    const box = scoreRect;
    fxPlus.textContent = `+${f.shot.points}`;
    fxPlus.classList.toggle('money', f.shot.type === 'money');
    fxPlus.style.setProperty('--x', `${Math.round(rim.x)}px`);
    fxPlus.style.setProperty('--y', `${Math.round(rim.y - rim.r * 1.6)}px`);
    fxPlus.style.setProperty('--dx', `${Math.round(box.left + box.width / 2 - rim.x)}px`);
    fxPlus.style.setProperty('--dy', `${Math.round(box.top + box.height / 2 - rim.y + rim.r * 1.6)}px`);
    replay(fxPlus, 'data-on');
    fxLater(1050, () => fxPlus.removeAttribute('data-on'));
  }
  return { ...plan, level: 1, plain: true };
}

function resolveShot(g, f) {
  const made = f.phys.made;
  const s = app.shooter;
  if (f.entry) f.entry.made = made;
  if (made) {
    g.streak += 1;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
    g.missedLast = false;
  } else {
    g.streak = 0;
    g.missedLast = true;
  }
  setPortrait(g, made ? (g.streak >= 3 ? 'hot' : 'made') : 'miss');
  if (f.shot.jump) {
    resolveJump(g, f, made);
  } else if (f.shot.practice) {
    if (made) g.practiceMade += 1;
    if (f.shot.spotKey !== undefined) addChart(g.session, f.shot.spotKey, made);
    renderPracticeBar();
  } else {
    g.round.resolve(f.shot, made);
    if (made) {
      const v = $('hudScore');
      v.textContent = String(g.round.score);
      v.dataset.cycle = v.dataset.cycle === '1' ? '0' : '1';
      v.classList.add('bump');
      bigScreen();
    }
    renderDots();
  }
  if (made) paintDailyHint(g);
  if (g.coach) coachEvent(g, f.timeout ? { type: 'timeout' } : { type: 'shot', ...f.entry });
  else if (!f.timeout) {
    career.shot({
      made, perfect: f.perfectRelease, streak: g.streak, clutch: f.clutch && !f.shot.jump,
      sweep: made && !f.shot.practice && !f.shot.jump && !!rackSweep(g.round, f.shot),
      logo: f.shot.spotId === 'logo', apexStreak: f.shot.apexStreak,
    });
  }
  if (made) {
    const plan = celebrateMake(g, f);
    if (f.shot.type !== 'regular' && !f.shot.practice && !f.shot.jump) sfx.money();
    sfx.cheer(f.shot.type !== 'regular' || g.streak >= 4);
    world.burstFlashes(Math.max(f.shot.type === 'regular' ? 4 : 10, FLASHES[plan?.level || 0]));
    world.setCheer(f.shot.type !== 'regular' || g.streak >= 4 ? 1 : 0.55);
  } else {
    if (!f.timeout) missPopup(f.phys.touchedRim ? '弹框而出' : '没进');
    if (f.phys.touchedRim) sfx.groan();
    world.setCheer(0.12);
  }
  // 火热状态
  const hotNeed = s.trait.type === 'streak' ? 4 : 3;
  const hot = g.streak >= hotNeed && (s.trait.type === 'heat' || s.trait.type === 'streak');
  const el = $('hudStreak');
  if (hot) {
    el.textContent = `${s.trait.name} · 连中 ${g.streak}`;
    el.classList.add('show');
  } else if (g.streak >= 3) {
    el.textContent = `连中 ${g.streak}`;
    el.classList.add('show');
  } else {
    el.classList.remove('show');
  }
  if (g.streak >= 8) el.dataset.level = '3';
  else if (g.streak >= 5) el.dataset.level = '2';
  else el.removeAttribute('data-level');
}

function handleEvents(g, f) {
  const ev = f.phys.events;
  while (f.evIdx < ev.length) {
    const e = ev[f.evIdx];
    f.evIdx += 1;
    if (e.type === 'rim') {
      sfx.rim(e.speed);
      world.hitRim(e.speed);
      world.kickNet(0.4 + e.speed * 0.3, f.phys.v.x, f.phys.v.z);
    } else if (e.type === 'board') {
      sfx.board(e.speed);
      world.hitBoard(e.speed);
    } else if (e.type === 'net') {
      sfx.swish(!f.phys.touchedRim);
      world.kickNet(Math.min(2.4, e.speed * 0.35), f.phys.v.x * 0.45, f.phys.v.z * 0.45);
    } else if (e.type === 'floor') {
      sfx.bounce(e.speed);
    }
  }
}

// ---------- 结束 ----------
function finishRound(g) {
  if (g.finished) return;
  g.finished = true;
  cancelHold(g);
  clearMeter();
  clearCelebration();
  world.handBall.visible = false;
  showHud(false);
  if (g.kind === 'practice') return showPracticeEnd(g);
  stopCountdown(g);
  if (g.kind === 'jump') return showJumpEnd(g);
  paintReport($('endReport'), g.shotLog);
  const previousBest = records.get(settings.difficulty, 'contest', app.shooter.id);
  const summary = summarizeRound({ round: g.round, seconds: g.seconds, target: g.target, previousBest });
  const phase = { qualifying: 'ROUND 1 · 首轮', tiebreak: '首轮加赛', final: 'FINAL · 决赛', finalTie: '决赛加赛', daily: '今日挑战' }[g.kind];
  $('endPhase').textContent = phase;
  $('endScore').textContent = summary.score;
  $('endScore').nextElementSibling.textContent = `/ ${summary.maximum}`;
  const stats = [
    ['命中', `${summary.made}/${summary.attempts}`],
    ['命中率', summary.accuracy === null ? '—' : `${summary.accuracy}%`],
    ['最长连中', `${summary.bestStreak} 球`],
    ['用时', `${summary.duration} 秒`],
  ];
  $('endLine').innerHTML = stats.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  $('endUnused').textContent = summary.remaining ? `${summary.remaining} 球未出手` : '全部出手';
  $('endRacks').innerHTML = summary.racks.map(r => `<li class="r"><span>${r.label}</span><b>${r.points} 分</b><small>${r.made}/${r.total} 命中</small></li>`).join('');
  $('endNote').textContent = [
    summary.record ? `${app.shooter.nameCn}${DIFF_TEXT[settings.difficulty]}难度${previousBest ? `新高 · 比原纪录多 ${summary.score - previousBest} 分` : '首个得分纪录'}` : '',
    summary.outcome,
  ].filter(Boolean).join(' · ');
  paintResult($('endResult'), summary.mood, summary.record && !previousBest ? {
    tag: '首个成绩', heading: '第一次登榜！', caption: '收好这枚贴纸。下一轮，试着超过自己。',
  } : undefined);
  $('roundLineup').innerHTML = shooterTicket(app.shooter, '本轮射手', summary.record ? 'hot' : summary.mood === 'close' ? 'miss' : 'ready');
  records.save(settings.difficulty, 'contest', app.shooter.id, summary.score);
  paintDailyResult(g, 'endDaily', summary.score);
  $('endNext').textContent = g.daily ? '再试一次' : '看榜单';
  $('endDailyBack').hidden = !g.daily;
  career.round({ id: app.shooter.id, score: summary.score, perfects: g.perfects });
  paintBadges('endBadges');
  app.screen = 'roundEnd';
  show('roundEnd');
  $('roundEnd').scrollTop = 0;
  $('endNext').focus({ preventScroll: true });
}

// ---------- 主循环 ----------
function now() {
  return performance.now() / 1000;
}

let lastFrame = performance.now();
let idleT = 0;
let idlePaint = -Infinity;

function frame(t) {
  requestAnimationFrame(frame);
  const frameGap = Math.max(0, (t - lastFrame) / 1000);
  lastFrame = t;
  let dt = Math.min(frameGap, 0.1);
  const g = app.game;
  if (coverOpaque || document.hidden || g?.paused) return;

  if (!g) {
    // Menu only: cap the decorative background at about 30 fps.
    // Gameplay never uses this cap or samples it for adaptive resolution.
    if (t - idlePaint < 32) return;
    dt = Math.min(0.1, (t - idlePaint) / 1000);
    idlePaint = t;
    idleT += dt * 0.08;
    const r = 9.5;
    camera.position.set(Math.sin(idleT) * r, 2.6 + Math.sin(idleT * 0.7) * 0.4, Math.cos(idleT) * r * 0.9 + 1.5);
    camera.lookAt(HOOP_LOOK);
  } else if (!g.paused) {
    stepGame(g, dt);
  }
  world.update(dt);
  world.render();
  fx.update(dt);
  fx.render();
  if (g && !g.finished) {
    // 庆祝那一两秒是短暂的高峰，不拿它来降 3D 清晰度（换分辨率本身会卡一下）；
    // 特效自己会量帧时间，吃力就改放精简版
    if (now() < (g.celebrateUntil || 0)) world.quality.skip(t);
    else world.quality.sample(frameGap, t);
    // 手机上 3D 已经降清晰度说明吃力了，粒子也跟着减量
    if (!FX_FORCED) fx.setLite((COARSE && world.quality.level < 1.5) || fx.slow);
  }
  if (stats) stats(t);
}

// 网址后面加 ?stats 显示帧率、帧时间、绘制调用、三角形数和渲染分辨率，方便在真机上看性能
const stats = new URLSearchParams(location.search).has('stats') ? (() => {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;left:6px;top:calc(6px + env(safe-area-inset-top));z-index:99;pointer-events:none;'
    + 'font:600 11px/1.35 ui-monospace,Menlo,monospace;color:#9effc8;background:rgba(0,0,0,.6);padding:4px 6px;border-radius:6px;white-space:pre';
  document.body.appendChild(el);
  let from = 0;
  let frames = 0;
  let worst = 0;
  let prev = 0;
  return (t) => {
    if (prev) worst = Math.max(worst, t - prev);
    prev = t;
    frames += 1;
    if (!from) from = t;
    if (t - from < 500) return;
    const info = world.renderer.info.render;
    el.textContent = `${(frames * 1000 / (t - from)).toFixed(0)} fps  ${((t - from) / frames).toFixed(1)} ms  max ${worst.toFixed(0)}\n`
      + `${info.calls} calls  ${(info.triangles / 1000).toFixed(1)}k tris  dpr ${world.renderer.getPixelRatio()}`;
    from = t;
    frames = 0;
    worst = 0;
  };
})() : null;

// 手里的球在相机前 HAND_D 米处，按屏幕大小缩放，让它在手机竖屏和电脑横屏上看起来都差不多大
const HAND_D = 0.62;
const HAND_POSE = { hh: 0, hw: 0, scale: 1 };
function handPose() {
  const hh = HAND_D * Math.tan((camera.fov * Math.PI) / 360);
  const hw = hh * camera.aspect;
  const scale = Math.max(0.22, Math.min(0.75, (0.13 * 2 * hw) / 0.24));
  world.handBall.scale.setScalar(scale);
  HAND_POSE.hh = hh;
  HAND_POSE.hw = hw;
  HAND_POSE.scale = scale;
  return HAND_POSE;
}

const camTmp = new THREE.Vector3();
// Contest time follows monotonic wall time, not the clamped physics delta.
function syncRoundTime(g, at) {
  if (g.kind === 'jump') return syncJumpTime(g, at);
  if (!g.started || g.paused || g.over || g.kind === 'practice' || g.round.allTaken) return;
  const from = g.clockAt ?? at;
  if (at < from) return;
  g.clockAt = at;
  g.round.tick(at - from);
  updateTime();
  updateStamina(g);
  const t = g.round.timeLeft;
  if (t <= 5 && t > 0 && Math.ceil(t) < g.lastTick) {
    g.lastTick = Math.ceil(t);
    sfx.tick();
  }
  if (!g.round.over) return;
  g.over = true;
  cancelHold(g);
  world.handBall.visible = false;
  if (!g.buzzerPlayed) {
    sfx.buzzer();
    world.buzzer();
    g.buzzerPlayed = true;
    feedback('时间到', 'bad');
  }
}

function chargeBallPosition(out, shooter, hp, motion) {
  const lift = motion?.lift ?? 0;
  const dip = motion?.dip ?? 0;
  const form = shooter.form || {};
  const setX = Math.abs(form.setX ?? 0.06);
  const setY = form.setY ?? 1;
  const height = form.oneMotion ? smooth(lift) : lift * lift;
  return out.set(
    shotHandSign(shooter) * hp.hw * (0.3 - (0.3 - setX) * smooth(lift)),
    hp.hh * (-0.62 - 0.12 * dip + (0.62 + 0.42 * setY) * height),
    -HAND_D - 0.05 * lift,
  );
}

function motionCamera(out, base, motion, bob = 0) {
  out.copy(base);
  out.y += bob + (motion?.dy ?? 0);
  if (motion?.back) {
    const len = Math.hypot(out.x, out.z) || 1;
    out.x += out.x / len * motion.back;
    out.z += out.z / len * motion.back;
  }
  return out;
}

function stepGame(g, dt) {
  const s = shotShooter();
  const at = now();
  settleTimeout(g, at);
  syncRoundTime(g, at);

  // 镜头移动（换架时小跑过去，镜头随步子轻轻起伏）
  let stepBob = 0;
  if (g.camT < 1 && g.camTo) {
    // 与可接球时刻共用时钟，暂停或掉帧后不会额外等镜头。
    // 结束按钮等把可接球时刻设成无穷时，镜头按帧走完，不停在半路。
    if (Number.isFinite(g.readyAt)) g.camT = Math.max(0, Math.min(1, 1 - (g.readyAt - at) / MOVE_SEC));
    else g.camT = Math.min(1, g.camT + dt / MOVE_SEC);
    if (!g.camPos) g.camPos = new THREE.Vector3();
    cameraPath(g.camPos, g.camFrom, g.camTo, g.camT);
    if (fx.tier !== 'min') stepBob = -0.029 * Math.sin(g.camT * Math.PI * 4) ** 2 * Math.sin(g.camT * Math.PI);
  }
  if (!g.camPos) g.camPos = camera.position.clone();

  // 投篮动作：镜头跟着下蹲、起跳、后仰、落地
  const hb = world.handBall;
  const hp = handPose();
  let mo = null;
  const swipe = g.holding && g.swipe ? readSwipe(g.swipe, at) : null;
  if (g.holding) advanceKeyAim(g, at);
  if (g.motion) {
    const poseAt = swipe ? swipePoseTime(swipe, g.motion.plan) : at - g.motion.start;
    mo = motionAt(g.motion.plan, poseAt, g.motion.rel);
    if (mo.done && !g.holding) g.motion = null;
  }
  if (g.holding) {
    const plan = g.motion.plan;
    const hold = Math.max(0, at - g.holdStart);
    const phase = (swipe ? swipe.fall > 0 : hold >= plan.turn) ? 'fall' : 'rise';
    if (meter.dataset.phase !== phase) meter.dataset.phase = phase;
    const power = swipe?.power ?? jumpCharge(hold, plan);
    setMeterFill(100 * power);
    const ready = phase === 'rise' && (!swipe || swipe.active)
      && power >= g.sweetLo && power <= g.sweetHi;
    if (meter.hasAttribute('data-ready') !== ready) meter.toggleAttribute('data-ready', ready);
    const energy = updateChargeLights(g, phase, power, ready);
    const tip = meterTip(power);
    if (tip) fx.charge(tip.x, tip.y, power, energy, dt, tip);
    if (swipe) updateSwipeGuide(g, swipe);
    // 球从胸前沿着身体举到出手点：每个人的出手点高低、偏右多少不同；一段式的人一路举上去不停顿
    const L = mo ? mo.lift : 0;
    hb.visible = true;
    chargeBallPosition(hb.position, s, hp, mo);
    hb.rotation.x = g.gripAngle - L * 0.9;
    world.arms.hold(hb.position, BALL_R * hb.scale.x, L);
  } else if (!world.arms.busy() && (canShoot(g) || (g.started && !g.over && now() >= g.readyAt - 0.25 && g.camT >= 1))) {
    // 拿球：从右下方抬进画面
    const ready = smooth(1 - (g.readyAt - at) / 0.25);
    if (g.kind === 'practice' || g.kind === 'jump' || g.round.currentBall) {
      if (!hb.visible) hb.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      hb.visible = true;
      hb.position.set(shotHandSign(s) * hp.hw * (0.3 + (1 - ready) ** 2 * 0.5), hp.hh * (-0.62 - (1 - ready) * 0.6) + Math.sin(at * 3) * 0.003, -HAND_D);
      world.arms.hold(hb.position, BALL_R * hb.scale.x, 0);
    }
  } else {
    hb.visible = false;
    world.arms.hide();
  }
  world.armPose.hp = hp;
  world.armPose.d = HAND_D;
  placeCamera(motionCamera(camTmp, g.camPos, mo, stepBob));
  if (g.holding) {
    showReticle(g, projectReticle());
    const hold = swipe ? swipePoseTime(swipe, g.motion.plan) : Math.max(0, at - g.holdStart);
    updateAimArc(g, at, hold, swipe);
  }

  // 飞行的球：固定步长物理
  let inFlight = false;
  for (let i = g.flying.length - 1; i >= 0; i -= 1) {
    const f = g.flying[i];
    f.acc += dt;
    while (f.acc >= STEP) {
      stepBall(f.phys);
      f.acc -= STEP;
    }
    handleEvents(g, f);
    world.placeFlying(f.slot, f.phys.p, f.phys.w, dt);
    if (f.trail && !f.decided && fx.tier !== 'min') world.hoopFx?.trail(f.slot, f.trail, dt);
    if (f.slot.mesh.scale.x < 1) f.slot.mesh.scale.setScalar(Math.min(1, f.slot.mesh.scale.x + dt * 3.5));
    if (!f.decided && isDecided(f.phys)) {
      f.decided = true;
      resolveShot(g, f);
    }
    if (!f.decided && f.phys.t < 1.4 && (f.phys.v.y > 0 || f.phys.p.y > RIM_H + 0.35)) inFlight = true;
    if (f.decided) {
      f.life += dt;
      if (f.life > 2.2 || f.phys.done) {
        world.release(f.slot);
        g.flying.splice(i, 1);
      }
    }
  }
  if (inFlight !== g.inFlight) {
    g.inFlight = inFlight;
    $('hud').classList.toggle('in-flight', inFlight);
  }

  // 跳投挑战结束：时间到（或环游世界走完），等最后一个球落定再结算
  if (g.kind === 'jump' && g.jump.done && !g.finished && g.flying.every((f) => f.decided)) {
    if (!g.endAt) g.endAt = Math.max(now() + 1.1, g.celebrateUntil || 0);
    if (now() >= g.endAt) finishRound(g);
  }
  // 点了结束练习：空中的球落定就出小结
  if (g.kind === 'practice' && g.over && !g.coach && !g.finished && g.flying.every((f) => f.decided)) {
    if (!g.endAt) g.endAt = Math.max(now() + 0.5, g.celebrateUntil || 0);
    if (now() >= g.endAt) finishRound(g);
  }
  // 一轮结束：时间到或者全部投完，且所有球都有结果
  if (g.kind !== 'practice' && g.kind !== 'jump' && !g.finished) {
    const allDecided = g.flying.every((f) => f.decided);
    if ((g.over || g.round.allTaken) && allDecided) {
      if (!g.endAt) g.endAt = Math.max(now() + (g.over ? 0.9 : 1.3), g.celebrateUntil || 0);
      if (g.round.allTaken && !g.over) {
        g.over = true;
        g.round.over = true;
      }
      if (now() >= g.endAt) finishRound(g);
    }
  }
}

// ---------- 启动 ----------
featuredLineup();
refreshHome();
requestAnimationFrame(() => {
  // 预热失败时仍允许驱动按需编译，避免停留在加载页。
  try { world.warmup(); } catch (error) { console.warn('3D 预热失败', error); }
  requestAnimationFrame((t) => {
    lastFrame = t;
    show('home');
    frame(t);
  });
});

// 给自动化测试用
window.__shoot = { app, world, RIM_H, SHOOTERS, fx, celebrate: celebrateMake, clearFx: clearCelebration, resolveShot };
