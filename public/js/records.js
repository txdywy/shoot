// 最佳成绩：三个难度各记各的。
// 存档键 records：{ easy: { contest: {球员: 分}, world: {球员: 秒}, clock: {球员: 分} }, normal: …, hard: … }
export const DIFF_TEXT = { easy: '轻松', normal: '标准', hard: '硬核' };
const KINDS = ['contest', 'world', 'clock'];
// 环游世界比快，其余比高
const better = (kind, a, b) => (kind === 'world' ? a < b : a > b);
const valid = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const table = (v) => (v && typeof v === 'object' ? v : {});

export function createRecords(store) {
  const data = {};
  const saved = store.get('records', null);
  for (const d of Object.keys(DIFF_TEXT)) {
    data[d] = {};
    for (const kind of KINDS) {
      data[d][kind] = Object.fromEntries(Object.entries(table(table(table(saved)[d])[kind])).filter(([, v]) => valid(v)));
    }
  }

  function put(difficulty, kind, id, value) {
    if (!valid(value)) return false;
    const row = data[difficulty][kind];
    if (row[id] !== undefined && !better(kind, value, row[id])) return false;
    row[id] = value;
    return true;
  }

  if (!saved) {
    // 以前的成绩没记难度，都归到最宽松的“轻松”，免得一个轻松的高分把硬核纪录占住。旧键原样留着。
    const jump = table(store.get('jumpBest', null));
    for (const [id, v] of Object.entries(table(store.get('bests', null)))) put('easy', 'contest', id, v);
    const top = table(store.get('best', null));
    if (top.id) put('easy', 'contest', top.id, top.score);
    for (const kind of ['world', 'clock']) {
      for (const [id, v] of Object.entries(table(jump[kind]))) put('easy', kind, id, v);
    }
    store.set('records', data);
  }

  // 另一个标签页也可能刚破了纪录：写之前先把存档里更好的成绩并进来，不互相盖掉
  function merge() {
    const now = table(store.get('records', null));
    for (const d of Object.keys(data)) {
      for (const kind of KINDS) {
        for (const [id, v] of Object.entries(table(table(now[d])[kind]))) put(d, kind, id, v);
      }
    }
  }

  return {
    get: (difficulty, kind, id) => data[difficulty][kind][id] ?? 0,
    // 破了纪录才存，返回有没有破
    save(difficulty, kind, id, value) {
      merge();
      const record = put(difficulty, kind, id, value);
      if (record) store.set('records', data);
      return record;
    },
    // 这个难度下最好的一次（默认看三分大赛）
    top(difficulty, kind = 'contest') {
      let best = null;
      for (const [id, score] of Object.entries(data[difficulty][kind])) {
        if (!best || better(kind, score, best.score)) best = { id, score };
      }
      return best;
    },
    any: () => Object.values(data).some((d) => Object.keys(d.contest).length > 0),
  };
}
