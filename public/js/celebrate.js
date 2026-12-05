// 进球庆祝的“导演”：根据这一球的情况决定放多大的特效。
// 纯函数，不碰页面，方便单元测试。等级 1~5：
// 1 普通命中 · 2 空心 / 花球 · 3 完美出手 / 超远 / 连中 3 · 4 完美花球 / 连中 5 / 关键球 · 5 整架全中 / 压哨绝杀 / 连中 10
// 没进就不庆祝（返回 null），保持安静。

const STREAK_TITLES = [
  [10, 'LEGENDARY', 'legend'],
  [8, 'UNSTOPPABLE', 'legend'],
  [5, 'ON FIRE', 'fire'],
  [3, 'HEATING UP', 'fire'],
];

// 几位射手的招牌时刻：连中 5、整架全中或压哨时换成他们的口号
export const SIGNATURES = {
  curry: { title: 'NIGHT NIGHT', eyebrow: '库里 · 晚安手势', motif: 'moon' },
  klay: { title: 'SPLASH!', eyebrow: '浪花兄弟', motif: 'splash' },
  allen: { title: 'BANG!', eyebrow: '雷·阿伦', motif: 'bang' },
  lillard: { title: 'DAME TIME', eyebrow: '利拉德时刻', motif: 'clock' },
  kobe: { title: 'MAMBA', eyebrow: '曼巴精神', motif: 'mamba' },
  lebron: { title: 'THE KING', eyebrow: '国王驾到', motif: 'crown' },
  jordan: { title: 'THE LAST SHOT', eyebrow: '飞人', motif: 'bang' },
  bird: { title: 'LARRY LEGEND', eyebrow: '大鸟传奇', motif: 'crown' },
  miller: { title: 'MILLER TIME', eyebrow: '米勒时刻', motif: 'clock' },
  dirk: { title: 'FADEAWAY', eyebrow: '金鸡独立', motif: 'bang' },
};

const PALETTES = {
  make: ['orange', 'amber'],
  swish: ['cyan', 'ice'],
  money: ['red', 'white', 'blue'],
  deep: ['green', 'lime'],
  perfect: ['gold', 'amber'],
  fire: ['ember', 'orange', 'gold'],
  legend: ['purple', 'pink', 'gold'],
  clutch: ['gold', 'red'],
  buzzer: ['red', 'gold', 'white'],
  rack: ['gold', 'white', 'pink'],
  signature: ['gold', 'white'],
};

const HOOP_COLORS = {
  make: 0xff8a2a, swish: 0x6ff6ff, money: 0xff4d6a, deep: 0x63ff7a, perfect: 0xffc83d,
  fire: 0xff5a14, legend: 0xc27bff, clutch: 0xffb02e, buzzer: 0xff3b3b, rack: 0xffd76a, signature: 0xffd76a,
};

const FLASH = { 3: 'gold', 4: 'gold', 5: 'white' };
const SHAKE = [0, 0, 0.006, 0.014, 0.022, 0.032];
const ZOOM = [1, 1, 1.012, 1.03, 1.045, 1.065];
const CONFETTI = [0, 0, 0, 70, 120, 210];
const SHELLS = [0, 0, 0, 2, 4, 9];
const HOLD_MS = [0, 950, 1050, 1350, 1550, 2100];
const BUZZ = [0, 10, 16, [18, 40, 28], [20, 40, 30, 40, 40], [30, 40, 30, 40, 30, 40, 90]];

function streakMilestone(streak) {
  if (streak >= 10 && streak % 5 === 0) return STREAK_TITLES[0];
  if (streak === 8) return STREAK_TITLES[1];
  if (streak === 5) return STREAK_TITLES[2];
  if (streak === 3) return STREAK_TITLES[3];
  return null;
}

/**
 * @param {object} shot
 * @param {boolean} shot.made
 * @param {boolean} [shot.perfectRelease]
 * @param {boolean} [shot.swish]
 * @param {'regular'|'money'|'deep'} [shot.type]
 * @param {number} [shot.points]
 * @param {boolean} [shot.practice]
 * @param {number} [shot.streak] 这一球之后的连中数
 * @param {'perfect'|'money'|null} [shot.rack] 这一球让整架 5 球全中
 * @param {boolean} [shot.buzzer] 出手后时间到、球在空中进了
 * @param {boolean} [shot.clutch] 最后 3 秒出手
 * @param {{id:string, colors?:{base:string, accent:string}}} [shot.shooter]
 */
export function planCelebration(shot) {
  if (!shot?.made) return null;
  const type = shot.type || 'regular';
  const streak = shot.streak || 0;
  const sig = SIGNATURES[shot.shooter?.id] || null;
  const milestone = streakMilestone(streak);

  let level = 1;
  let kind = 'make';
  let title = 'BUCKET';
  let eyebrow = '';
  const up = (l, k, t) => {
    if (l >= level) {
      level = l;
      kind = k;
      title = t;
    }
  };
  if (shot.swish) up(2, 'swish', 'SWISH');
  if (type === 'money') up(2, 'money', 'MONEY BALL');
  if (shot.perfectRelease) up(3, 'perfect', 'PERFECT');
  if (type === 'deep') up(3, 'deep', 'DEEP THREE');
  if (shot.perfectRelease && type !== 'regular') up(4, type === 'deep' ? 'deep' : 'money', type === 'deep' ? 'DEEP PERFECT' : 'MONEY PERFECT');
  if (shot.clutch) up(4, 'clutch', 'CLUTCH');
  let motif = null;
  if (milestone) {
    const [n, t, k] = milestone;
    up(n >= 10 ? 5 : n >= 5 ? 4 : 3, k, t);
    eyebrow = `连中 ${streak}`;
    if (n === 5 && sig) {
      title = sig.title;
      kind = 'signature';
      eyebrow = `${sig.eyebrow} · 连中 ${streak}`;
      motif = sig.motif;
    }
  }
  if (shot.rack) {
    up(5, 'rack', shot.rack === 'money' ? 'MONEY RACK' : 'PERFECT RACK');
    eyebrow = shot.rack === 'money' ? '花球架 5 球全中' : '整架 5 球全中';
    if (sig) motif = sig.motif;
  }
  if (shot.buzzer) {
    up(5, 'buzzer', 'BUZZER BEATER');
    eyebrow = '压哨绝杀';
    if (sig) motif = sig.motif;
  }

  const grade = shot.perfectRelease ? (shot.swish ? '完美空心' : '完美进球') : shot.swish ? '空心入网' : '命中';
  const typeLabel = type === 'money' ? '花球' : type === 'deep' ? '超远球' : '';
  const sub = [
    shot.practice ? '' : `+${shot.points ?? 1} 分`,
    typeLabel,
    grade,
    streak >= 3 && !eyebrow ? `连中 ${streak}` : '',
  ].filter(Boolean).join(' · ');

  const colors = shot.shooter?.colors;
  const teamConfetti = colors ? [colors.accent, colors.base, 'white', 'gold'] : ['gold', 'white', 'cyan', 'pink'];
  const palette = PALETTES[kind] || PALETTES.make;
  const fiery = kind === 'fire' || kind === 'legend' || streak >= 5;
  const shellSets = kind === 'money'
    ? [['red', 'white'], ['blue', 'white'], ['gold', 'white']]
    : kind === 'buzzer' ? [['red', 'gold'], ['gold', 'white'], ['white', 'red']]
      : [['gold', 'white'], palette.slice(0, 2), ['cyan', 'white'], ['pink', 'gold'], ['green', 'white'], ['purple', 'gold']];

  return {
    level, kind, title, eyebrow, sub,
    swish: !!shot.swish,
    palette,
    confetti: CONFETTI[level],
    confettiColors: kind === 'money' ? ['red', 'white', 'blue', 'gold'] : teamConfetti,
    coins: type === 'money' ? (shot.rack ? 46 : level >= 4 ? 30 : 18) : 0,
    shells: SHELLS[level],
    shellColors: shellSets,
    embers: fiery ? (level >= 5 ? 110 : 70) : 0,
    emberColors: kind === 'legend' ? ['purple', 'pink', 'gold', 'white'] : ['ember', 'orange', 'amber', 'gold'],
    glitter: level >= 5 ? 90 : 0,
    motif,
    flash: level >= 3 ? (kind === 'buzzer' ? 'red' : fiery ? 'fire' : FLASH[level]) : null,
    rays: level >= 3,
    shake: SHAKE[level],
    zoom: ZOOM[level],
    hoop: { color: HOOP_COLORS[kind] ?? HOOP_COLORS.make, level, pillar: level >= 3 },
    jumbotron: level >= 3 ? [title, sub.split(' · ')[0] || grade, shot.shooter?.nameEn?.toUpperCase?.() || ''] : null,
    vibrate: BUZZ[level],
    holdMs: HOLD_MS[level],
  };
}

// 这一球之后这一架是否 5 球全中：返回 'money'（全花球架）、'perfect' 或 null
export function rackSweep(round, shot) {
  if (!round || !shot || shot.practice) return null;
  const spot = round.spots?.[shot.spot];
  if (!spot || spot.kind !== 'rack') return null;
  const shots = round.results.filter((r) => r.spot === shot.spot);
  if (shots.length !== spot.balls.length || shots.some((r) => r.made !== true)) return null;
  return spot.moneyRack ? 'money' : 'perfect';
}
