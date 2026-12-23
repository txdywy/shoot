// 每日挑战：按北京时间的日期定题，所有人同一天拿到同一位射手和同一个玩法。纯逻辑，没有服务器。
// 过关（一星以上）攒连续天数；一天里可以反复试，只留最好的一次。
import { makeRng } from './contest.js';

const DAY_MS = 86400000;
const KEEP_DAYS = 60;

export const dayNumber = (ms = Date.now()) => Math.floor((ms + 8 * 3600000) / DAY_MS);
export const dayKey = (n) => new Date(n * DAY_MS).toISOString().slice(0, 10);

// 目标定法：用真实的投篮判定和物理模拟两种人（松手误差约 60 毫秒的普通玩家、约 35 毫秒的熟手）。
// 一星是普通玩家中位数的一半出头，二星接近他们的平常发挥，三星要熟手才稳。
export const DAILY_MODES = {
  contest: {
    name: '三分大赛一轮', unit: '分', seconds: 70, desc: '70 秒，27 个球。',
    goals: { easy: [16, 24, 32], normal: [14, 21, 29], hard: [11, 18, 26] },
  },
  quick: {
    name: '40 秒快投', unit: '分', seconds: 40, desc: '同样的五个点，只有 40 秒，来不及投完。',
    goals: { easy: [11, 18, 26], normal: [10, 16, 23], hard: [8, 14, 21] },
  },
  clock: {
    name: '60 秒跳投', unit: '分', desc: '每投一球换一个点位：中投 2 分、三分 3 分、Logo 4 分，顶点出手加分。',
    goals: { easy: [28, 44, 60], normal: [24, 38, 54], hard: [20, 33, 48] },
  },
  world: {
    name: '环游世界', unit: '秒', less: true, desc: '绕禁区投 10 站，投进才能去下一站，越快越好。',
    goals: { easy: [75, 52, 40], normal: [80, 56, 42], hard: [90, 62, 45] },
  },
};
// 周一到周日的玩法
const WEEK = ['contest', 'clock', 'quick', 'world', 'contest', 'clock', 'contest'];

// 每一轮把所有射手洗一遍牌，轮完之前不重复
function shuffled(ids, cycle) {
  const rng = makeRng(cycle * 7919 + 20261223);
  const list = [...ids];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export function dailySpec(n, ids) {
  const cycle = Math.floor(n / ids.length);
  const order = shuffled(ids, cycle);
  // 两轮交界处别连着两天同一个人
  if (order[0] === shuffled(ids, cycle - 1).at(-1)) order.push(order.shift());
  // 1970-01-01 是周四
  return { day: n, key: dayKey(n), shooter: order[n % ids.length], mode: WEEK[(n + 3) % 7], moneyRack: Math.floor(makeRng(n)() * 5) };
}

export function goalsFor(mode, difficulty) {
  const { goals } = DAILY_MODES[mode];
  return goals[difficulty] || goals.easy;
}

export function starsFor(mode, difficulty, value) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const { less } = DAILY_MODES[mode];
  return goalsFor(mode, difficulty).filter((g) => (less ? value <= g : value >= g)).length;
}

export const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// 比赛中顶上那行字：离下一颗星还差多少（计时玩法：现在这个时间还来得及拿几颗）
export function dailyHint(mode, difficulty, value) {
  const goals = goalsFor(mode, difficulty);
  if (DAILY_MODES[mode].less) {
    const stars = value > 0 ? starsFor(mode, difficulty, value) : 3;
    return stars ? `${goals[stars - 1]} 秒内 ${'★'.repeat(stars)}` : '先走完一圈';
  }
  const stars = starsFor(mode, difficulty, value);
  return stars === 3 ? '★★★ 到手' : `再得 ${goals[stars] - value} 分 ${'★'.repeat(stars + 1)}`;
}

const int = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
const table = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function createDaily(store) {
  function read() {
    const raw = table(store.get('daily', null));
    const days = {};
    for (const [key, row] of Object.entries(table(raw.days))) {
      if (!/^\d{4}-\d\d-\d\d$/.test(key) || !row || typeof row !== 'object') continue;
      days[key] = { stars: Math.min(3, int(row.stars)), best: Number.isFinite(row.best) ? row.best : 0, diff: String(row.diff || 'easy'), tries: int(row.tries) };
    }
    return { days, last: int(raw.last), streak: int(raw.streak), bestStreak: int(raw.bestStreak) };
  }
  // 今天还没过关时，昨天为止的连续天数仍然算着
  const current = (d, n) => (d.last === n || d.last === n - 1 ? d.streak : 0);

  return {
    status(n) {
      const d = read();
      return { ...(d.days[dayKey(n)] || { stars: 0, best: 0, diff: null, tries: 0 }), streak: current(d, n), bestStreak: d.bestStreak };
    },
    week(n) {
      const d = read();
      return Array.from({ length: 7 }, (_, i) => {
        const day = n - 6 + i;
        return { day, key: dayKey(day), stars: d.days[dayKey(day)]?.stars || 0, today: day === n };
      });
    },
    // 打完一次：存最好的一次，过关就续上连续天数
    finish(spec, difficulty, value) {
      const d = read();
      const stars = starsFor(spec.mode, difficulty, value);
      const row = d.days[spec.key] || { stars: 0, best: 0, diff: difficulty, tries: 0 };
      const { less } = DAILY_MODES[spec.mode];
      // 不同难度的分数不能直接比：先比星，同难度再比分
      const better = stars > row.stars || (stars === row.stars && (!row.best || (row.diff === difficulty && (less ? value < row.best : value > row.best))));
      const cleared = stars > 0 && !row.stars;
      if (better) Object.assign(row, { stars, best: value, diff: difficulty });
      row.tries += 1;
      d.days[spec.key] = row;
      if (cleared && spec.day > d.last) {
        d.streak = d.last === spec.day - 1 ? d.streak + 1 : 1;
        d.last = spec.day;
        d.bestStreak = Math.max(d.bestStreak, d.streak);
      }
      const keep = Object.keys(d.days).sort().slice(-KEEP_DAYS);
      d.days = Object.fromEntries(keep.map((key) => [key, d.days[key]]));
      store.set('daily', d);
      return { stars, cleared, better, best: row, streak: d.last > spec.day ? d.streak : current(d, spec.day) };
    },
  };
}

// 结算时的一句话
export function dailyVerdict(mode, difficulty, value, result) {
  const { less, unit } = DAILY_MODES[mode];
  const goals = goalsFor(mode, difficulty);
  const gap = (goal) => (less ? `快 ${(value - goal).toFixed(1)}` : `多 ${goal - value}`);
  if (!result.stars) return `${gap(goals[0])} ${unit}就过关，再来一次。`;
  const streak = result.streak > 1 ? `已经连续 ${result.streak} 天。` : '';
  if (result.stars === 3) return `三星拿满！${streak}`;
  return `过关！${streak}再${gap(goals[result.stars])} ${unit}就是 ${'★'.repeat(result.stars + 1)}。`;
}
