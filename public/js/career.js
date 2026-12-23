// 荣誉室的账本：累计数据和徽章。纯逻辑，网页和测试共用。
// 存档键 career。投篮时只在内存里记，一轮结束、暂停或离开时才写一次，不占出手的时间。

const table = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const count = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

const ADD = ['shots', 'made', 'perfect', 'rounds', 'sweeps', 'clutch', 'hardTitles', 'logos', 'worlds']; // 累加
const MAX = ['streak', 'roundPerfect', 'roundBest', 'apexStreak', 'dailyStreak']; // 取最高

const titleCount = (titles) => Object.values(table(titles)).reduce((n, v) => n + count(v), 0);

// glyph 是徽章中间的字；of 返回目前的进度，到 goal 就解锁
export const BADGES = [
  { id: 'first', glyph: '1', name: '开张', desc: '投进第一个球', goal: 1, of: (c) => c.made },
  { id: 'hundred', glyph: '100', name: '百球', desc: '累计投进 100 球', goal: 100, of: (c) => c.made },
  { id: 'thousand', glyph: '1K', name: '千球俱乐部', desc: '累计投进 1000 球', goal: 1000, of: (c) => c.made },
  { id: 'streak10', glyph: '10', name: '停不下来', desc: '连续投进 10 球', goal: 10, of: (c) => c.streak },
  { id: 'sweep', glyph: '5/5', name: '一架全收', desc: '比赛里一架 5 球全中', goal: 1, of: (c) => c.sweeps },
  { id: 'metronome', glyph: '准', name: '节拍器', desc: '一轮比赛 10 次完美出手', goal: 10, of: (c) => c.roundPerfect },
  { id: 'score20', glyph: '20', name: '20 分俱乐部', desc: '三分大赛单轮 20 分', goal: 20, of: (c) => c.roundBest },
  { id: 'score30', glyph: '30', name: '30 分之夜', desc: '三分大赛单轮 30 分', goal: 30, of: (c) => c.roundBest },
  { id: 'clutch', glyph: '3″', name: '大心脏', desc: '比赛最后 3 秒出手并投进', goal: 1, of: (c) => c.clutch },
  { id: 'champ', glyph: '冠', name: '三分王', desc: '拿下一次三分大赛冠军', goal: 1, of: (c) => c.titles },
  { id: 'dynasty', glyph: '冠×3', name: '三冠王朝', desc: '累计拿下 3 次冠军', goal: 3, of: (c) => c.titles },
  { id: 'hardchamp', glyph: '硬', name: '硬核冠军', desc: '在硬核难度夺冠', goal: 1, of: (c) => c.hardTitles },
  { id: 'daily3', glyph: '3天', name: '三天不断', desc: '每日挑战连续过关 3 天', goal: 3, of: (c) => c.dailyStreak },
  { id: 'daily7', glyph: '7天', name: '一周全勤', desc: '每日挑战连续过关 7 天', goal: 7, of: (c) => c.dailyStreak },
  { id: 'cast', glyph: '星', name: '群星会', desc: '用 10 位射手各打完一轮比赛', goal: 10, of: (c) => c.used.length },
  { id: 'sky', glyph: '空', name: '空中之王', desc: '跳投连续 3 次顶点出手', goal: 3, of: (c) => c.apexStreak },
  { id: 'world', glyph: '环', name: '环游世界', desc: '走完一次环游世界', goal: 1, of: (c) => c.worlds },
  { id: 'logo', glyph: 'LOGO', name: 'Logo 射手', desc: '跳投超远 Logo 点投进 10 球', goal: 10, of: (c) => c.logos },
];
const KNOWN = new Set(BADGES.map((b) => b.id));

function clean(raw) {
  const v = table(raw);
  const out = {};
  for (const key of [...ADD, ...MAX]) out[key] = count(v[key]);
  const ids = (list) => (Array.isArray(list) ? [...new Set(list.filter((x) => typeof x === 'string'))] : []);
  out.used = ids(v.used);
  out.badges = ids(v.badges).filter((id) => KNOWN.has(id));
  out.fresh = ids(v.fresh).filter((id) => out.badges.includes(id)); // 解锁了还没看过
  return out;
}

// 账本出现以前的成绩也算数：最佳分、环游纪录和跳投热区里都有
function seed(store) {
  const c = clean({});
  for (const spots of Object.values(table(store.get('jumpChart', null)))) {
    for (const [id, row] of Object.entries(table(spots))) {
      if (!Array.isArray(row)) continue;
      c.made += count(row[0]);
      c.shots += count(row[1]);
      if (id === 'logo') c.logos += count(row[0]);
    }
  }
  const used = new Set();
  for (const best of Object.values(table(store.get('records', null)))) {
    for (const [id, score] of Object.entries(table(table(best).contest))) {
      used.add(id);
      c.roundBest = Math.max(c.roundBest, count(score));
    }
    if (Object.keys(table(table(best).world)).length) c.worlds = 1;
  }
  c.used = [...used];
  return c;
}

export function createCareer(store) {
  let pending = null;
  const reset = () => { pending = clean({}); };
  reset();

  const titles = () => table(store.get('titles', null));
  const read = () => clean(store.get('career', null));
  function apply(c) {
    for (const key of ADD) c[key] += pending[key];
    for (const key of MAX) c[key] = Math.max(c[key], pending[key]);
    c.used = [...new Set([...c.used, ...pending.used])];
    return c;
  }
  const view = (c) => ({ ...c, titles: titleCount(titles()) });
  const earned = (c) => {
    const v = view(c);
    return BADGES.filter((b) => !c.badges.includes(b.id) && b.of(v) >= b.goal).map((b) => b.id);
  };

  if (!store.get('career', null)) {
    const c = seed(store);
    c.badges = earned(c); // 以前就达到的直接点亮，不当成新消息
    store.set('career', c);
  }

  return {
    // 一球落定
    shot({ made, perfect = false, streak = 0, sweep = false, clutch = false, logo = false, apexStreak = 0 }) {
      pending.shots += 1;
      if (perfect) pending.perfect += 1;
      pending.apexStreak = Math.max(pending.apexStreak, apexStreak);
      if (!made) return;
      pending.made += 1;
      pending.streak = Math.max(pending.streak, streak);
      if (sweep) pending.sweeps += 1;
      if (clutch) pending.clutch += 1;
      if (logo) pending.logos += 1;
    },
    // 打完一轮三分大赛
    round({ id, score, perfects }) {
      pending.rounds += 1;
      pending.roundBest = Math.max(pending.roundBest, count(score));
      pending.roundPerfect = Math.max(pending.roundPerfect, count(perfects));
      pending.used = [...new Set([...pending.used, id])];
    },
    world() { pending.worlds += 1; },
    daily(streak) { pending.dailyStreak = Math.max(pending.dailyStreak, count(streak)); },
    title(id, difficulty) {
      const all = titles();
      store.set('titles', { ...all, [id]: count(all[id]) + 1 });
      if (difficulty === 'hard') pending.hardTitles += 1;
    },
    // 写进存档，返回这次新解锁的徽章。先读再加：另一个标签页记的也留着
    save() {
      const c = apply(read());
      reset();
      const got = earned(c);
      c.badges.push(...got);
      c.fresh = [...new Set([...c.fresh, ...got])];
      store.set('career', c);
      return BADGES.filter((b) => got.includes(b.id));
    },
    // 看过的徽章不再标“新”
    seen(ids) {
      const c = read();
      const left = ids ? c.fresh.filter((id) => !ids.includes(id)) : [];
      if (left.length === c.fresh.length) return;
      c.fresh = left;
      store.set('career', c);
    },
    summary() {
      const c = view(apply(read()));
      const byShooter = Object.entries(titles()).map(([id, n]) => [id, count(n)]).filter(([, n]) => n);
      byShooter.sort((a, b) => b[1] - a[1]);
      return {
        ...c,
        accuracy: c.shots ? Math.round((c.made / c.shots) * 100) : null,
        champions: byShooter,
        list: BADGES.map((b) => {
          const value = Math.min(b.goal, b.of(c));
          return { ...b, value, unlocked: c.badges.includes(b.id), fresh: c.fresh.includes(b.id) };
        }),
      };
    },
  };
}

// 离解锁最近的一枚（按完成比例），一枚都没动过时先推荐最容易的
export function nextBadge(list) {
  const open = list.filter((b) => !b.unlocked);
  return open.reduce((best, b) => (!best || b.value / b.goal > best.value / best.goal ? b : best), null);
}

const medal = (b) => `<svg class="badge-medal" viewBox="0 0 64 70" aria-hidden="true" focusable="false">
  <path d="M20 40 14 66l11-6 7 8 7-8 11 6-6-26z" class="ribbon"/>
  <path d="M32 3 55 16v26L32 55 9 42V16z" class="rim"/><path d="M32 9 50 19v20L32 49 14 39V19z" class="face"/>
  <text x="32" y="${b.glyph.length > 3 ? 33 : 35}" text-anchor="middle" font-size="${[0, 19, 17, 13.5, 10.5][Math.min(4, b.glyph.length)]}">${b.glyph}</text></svg>`;

export function badgeCard(b) {
  const state = b.unlocked ? '已解锁' : b.goal > 1 ? `${b.value}/${b.goal}` : '未解锁';
  return `<li class="badge${b.unlocked ? ' on' : ''}">${medal(b)}${b.fresh ? '<em>新</em>' : ''}<b>${b.name}</b><span>${b.desc}</span>
    <i style="--w:${Math.round((b.value / b.goal) * 100)}%" aria-hidden="true"></i><small>${state}</small></li>`;
}

// 结算页上的“新徽章”
export function badgeStrip(badges) {
  return badges.map((b) => `<div class="badge-win">${medal(b)}<div><b>${b.name}</b><span>${b.desc}</span></div></div>`).join('');
}
