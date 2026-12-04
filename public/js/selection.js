export const ROSTER_PAGE_SIZE = 12;
export const ERAS = Object.freeze({
  all: '全部年代',
  classic: '80–90 年代',
  '2000s': '2000 年代',
  '2010s': '2010 年代',
  '2020s': '2020 年代',
});

const normalize = (value) => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export function rosterMatches(shooters, { era = 'all', champions = false, query = '' } = {}) {
  const wanted = Object.hasOwn(ERAS, era) ? era : 'all';
  const tokens = String(query).split(/\s+/u).map(normalize).filter(Boolean);
  return shooters.filter((shooter) => {
    if (wanted !== 'all' && shooter.era !== wanted) return false;
    if (champions && !shooter.contestTitles?.length) return false;
    if (!tokens.length) return true;
    const names = [shooter.nameCn, shooter.nameEn, shooter.id, shooter.team, shooter.teamCode, shooter.teamCn, shooter.number, ...(shooter.aliases ?? [])].map(normalize);
    return tokens.every(token => names.some(name => name.includes(token)));
  });
}

// Keep each match to an eight-player field, but give every era represented in
// the roster a seat before passing any remaining seats to the shuffled queue.
export function pickContestOpponents(shooters, selectedId, random = Math.random) {
  const pool = shooters.filter(s => s.id !== selectedId);
  for (let i = pool.length - 1; i > 0; i--) {
    const index = Math.floor(random() * (i + 1));
    [pool[i], pool[index]] = [pool[index], pool[i]];
  }
  const seats = new Set();
  for (const era of Object.keys(ERAS).filter(era => era !== 'all')) {
    const player = pool.find(s => s.era === era);
    if (player) seats.add(player.id);
  }
  for (const player of pool) {
    if (seats.size >= 7) break;
    seats.add(player.id);
  }
  return pool.filter(player => seats.has(player.id));
}
