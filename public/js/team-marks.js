// Original in-game pennants. City imagery and era palettes, not replicas of team logos.
const SVG = 'http://www.w3.org/2000/svg';
const fill = (d, color) => ['path', { d, fill: color }];
const stroke = (d, color, width = 2.25) =>
  ['path', { d, fill: 'none', stroke: color, 'stroke-width': width, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }];
const orb = (cx, cy, r, color) => ['circle', { cx, cy, r, fill: color }];
const GOLD = '#ffdb7b';
const WHITE = '#fff4dd';
const profiles = {
  warriors: ['#18346b', GOLD, [
    stroke('M8 25h32M13 32V17m22 15V17M8 25q5-1 5-8 11 16 22 0 0 7 5 8', GOLD, 2),
    orb(24, 13, 2.3, WHITE),
  ]],
  sonics: ['#004a37', GOLD, [
    fill('M7 32v-6l5-4 5 4v-7l4 2 2-7h2l2 7 4-3v9l4-4 6 4v5z', GOLD),
    stroke('M8 35h32M18 16q6-4 12 0m-6-3v-3', WHITE, 1.5),
  ]],
  pacers: ['#162a4e', GOLD, [
    orb(30, 23, 9, GOLD),
    stroke('M11 17h10M8 23h12m-8 6h8', WHITE, 2.15),
    stroke('M23 20q6 4 15 3m-10 7q0-8 6-13', '#162a4e', 1.4),
  ]],
  celtics: ['#12614a', '#83e0b1', [
    fill('M24 19c-6-10-15-3-10 3-8 2-5 11 2 11 4 0 7-4 8-7 2 5 5 7 9 6 7-2 6-10-1-11 5-6-3-12-8-2z', WHITE),
    stroke('M24 24q0 9-5 13', WHITE, 2),
  ]],
  mavericks: ['#173e77', '#a9d2e5', [
    fill('M12 34l7-7-3-6 6-5 4-5 3 4 6 3 4 8-8 2-5-5-2 6 6 5z', WHITE),
    stroke('M14 35h20', '#a9d2e5', 1.8), orb(31, 21, 1, '#173e77'),
  ]],
  blazers: ['#341f2a', '#fc807e', [
    stroke('M8 28l16-15 9 2-17 16m-1 3 17-16 8 2-17 16', '#fc807e', 3),
    stroke('M11 31l16-15m-6 19 17-16', WHITE, 1.2),
  ]],
  bulls: ['#6d2332', '#ffaf99', [
    fill('M24 18l-6-2q-6 4-10-3 0 11 8 11l2 8 6 3 6-3 2-8q8 0 8-11-4 7-10 3z', WHITE),
    stroke('M20 24h1m6 0h1m-5 6h2', '#6d2332', 1.7),
  ]],
  lakers: ['#522870', GOLD, [
    orb(24, 22, 9, GOLD),
    stroke('M17 18q8 0 14 7m-11 5q-1-9 9-15', '#522870', 1.45),
    stroke('M9 31h8m14 1h8M10 14h4m21 2h4', WHITE, 2),
  ]],
  kings: ['#482d68', '#c9c4ed', [
    fill('M11 19l8 4 5-9 5 9 8-4-3 13H14z', WHITE),
    stroke('M15 35h18', '#c9c4ed', 2.5),
    orb(11, 17, 2, '#c9c4ed'), orb(24, 12, 2, '#c9c4ed'), orb(37, 17, 2, '#c9c4ed'),
  ]],
  jazz: ['#3d2b65', '#a4decf', [
    stroke('M8 30l9-11 4 5 7-11 12 17', '#a4decf', 2),
    fill('M26 22l9-3v9q-2 4-6 2-1-3 4-4v-3l-5 2v7q-3 4-7 2-1-3 5-4z', WHITE),
  ]],
  heat: ['#682631', GOLD, [
    fill('M25 12q7 5 5 11 3 0 4-3 4 13-10 15-12-1-10-10 2 1 4-2-1-6 7-11z', GOLD),
    stroke('M11 26h26m-16-1 1 10m6-10-1 10', WHITE, 1.7),
  ]],
  magic: ['#173d77', '#8dd6ff', [
    fill('M30 10l2.6 9 9 1-7 5 2 9-7-5-8 5 3-8-7-5 9-2z', WHITE),
    stroke('M8 23l11-5m-8 12 10-4m-5 10 7-3', '#8dd6ff', 2),
  ]],
  cavaliers: ['#621c38', GOLD, [
    stroke('M14 33l20-20m-15 9 7 7m-13 5 4-2-3-3z', GOLD),
    fill('M10 10h9l4 5-3 4-5-3-5 1z', WHITE), orb(33, 28, 4, WHITE),
  ]],
  bullets: ['#8a233d', '#b3cde8', [
    orb(23, 23, 8, WHITE),
    stroke('M18 27q7 0 12-9m-6-2q0 9 5 11', '#8a233d', 1.1),
    stroke('M9 32h12m-9 4h11m9-5h7M9 15h4m22-1h3', '#b3cde8', 1.7),
  ]],
  nuggets: ['#202b52', GOLD, [
    fill('M8 32l11-14 5 6 6-12 10 20z', '#b9e1f1'),
    stroke('M12 33h24m-7-15 3 3 2-1', GOLD, 2), orb(14, 15, 3, GOLD),
  ]],
  suns: ['#38245e', '#ff9b61', [
    orb(26, 22, 7, '#ff9b61'),
    stroke('M15 13l4 4m8-7v4m9 0-4 4m7 4h-4m1 8-4-4m-6 6 1 4M9 25l8-1m-5 9 7-5', GOLD, 2),
  ]],
  raptors: ['#4d245d', '#ff8c9d', [
    stroke('M13 31q-3-9 7-15m-2 17q0-10 11-17m-5 20q0-11 12-16', WHITE, 3.5),
    orb(14, 16, 2, '#ff8c9d'), orb(36, 32, 2, '#ff8c9d'),
  ]],
  wolves: ['#183a53', '#9ad7c1', [
    fill('M10 28l7-9v-7l7 6 7-6v7l7 9-8 4-6 6-7-8z', WHITE),
    fill('M20 27l4 2 4-2-4 7z', '#183a53'),
    stroke('M16 24h3m10 0h3', '#183a53', 1.4),
  ]],
  spurs: ['#252732', '#bde9e4', [
    stroke('M19 12v12q0 7 7 7h11m-7-4 5 4-4 4M12 15h7', WHITE, 3),
    fill('M13 25l1.4 3.5 3.6.6-2.9 2.4.8 3.5-3-2-3.1 2 .9-3.5-2.8-2.4 3.6-.6z', '#bde9e4'),
  ]],
  rockets: ['#831e38', '#f4b2a1', [
    fill('M26 10q7 8 5 17l-5 4-5-4q-2-9 5-17z', WHITE),
    orb(26, 21, 2, '#831e38'),
    stroke('M21 23l-5 7 5-1m10-6 5 7-5-1m-8 4-3 4m7-4v5m-14-4 4-1', '#f4b2a1', 1.8),
  ]],
  nets: ['#252730', '#bdcadd', [
    stroke('M12 16h24m-22 0 6 16h8l6-16M15 21l13 11m5-11L20 32m-2-14 13 10m-2-10L17 28', WHITE, 1.65),
    orb(24, 11, 2.2, '#bdcadd'),
  ]],
  jersey: ['#243667', '#ef9b90', [
    stroke('M12 17h24m-22 0 5 16h10l5-16M15 22l12 11m6-11L21 33', WHITE, 1.8),
    orb(24, 13, 2.8, '#ef9b90'), stroke('M10 11h7m14 0h7', '#ef9b90', 1.6),
  ]],
  hawks: ['#8a2539', '#ffca83', [
    fill('M9 20l11 3 5-7 12-3-6 8 6 1-8 4-4 9-5-8-7-1z', WHITE),
    orb(29, 20, 1.15, '#8a2539'), stroke('M10 31l8-1m-4 5 7-2', '#ffca83', 1.8),
  ]],
  clippers: ['#263a68', '#f3a2aa', [
    fill('M13 28h23l-6 5H19zm11-16v14H14l10-14zm2 3 9 11h-9z', WHITE),
    stroke('M9 36q5 3 10 0t10 0 10 0', '#f3a2aa', 1.7),
  ]],
  thunder: ['#155179', '#ffd16c', [
    fill('M29 11 15 25h9l-5 12 16-16h-9z', GOLD),
    stroke('M8 18h10m-7 13h7m16-1h6m-3-12h3', WHITE, 1.7),
  ]],
};
const aliases = {
  gsw: 'warriors', sea: 'sonics', supersonics: 'sonics', ind: 'pacers',
  bos: 'celtics', dal: 'mavericks', por: 'blazers', trailblazers: 'blazers',
  chi: 'bulls', lal: 'lakers', sac: 'kings', uta: 'jazz', mia: 'heat', orl: 'magic',
  cle: 'cavaliers', wsb: 'bullets', den: 'nuggets', phx: 'suns', tor: 'raptors',
  min: 'wolves', timberwolves: 'wolves', sas: 'spurs', hou: 'rockets', bkn: 'nets', njn: 'jersey',
  atl: 'hawks', lac: 'clippers', okc: 'thunder',
};
const generic = ['#31364d', '#c2c9e3', [
  orb(24, 24, 10, '#f6b564'),
  stroke('M15 24h18m-9-10v20m-7-3q10-7 0-14m14 14q-10-7 0-14', '#4a302e', 1.2),
]];
const keyFor = (team) => {
  if (typeof team !== 'string' || team.length > 64) return '';
  const key = team.trim().toLowerCase().split(/[\s-]+/).at(-1);
  return Object.hasOwn(aliases, key) ? aliases[key] : key;
};

// Keep one original motif per franchise, then echo a few era palettes for throwbacks.
function seasonPalette(key, year, base, edge) {
  if (!Number.isInteger(year)) return [base, edge];
  if (key === 'nuggets' && year >= 2003 && year <= 2017) return ['#235c7d', '#b6e8ff'];
  if (key === 'rockets' && year < 1996) return ['#9a2940', '#ffd367'];
  if (key === 'cavaliers' && year < 1994) return ['#1f4a7d', '#ffae77'];
  if (key === 'warriors' && year < 1998) return ['#284d92', '#ffe285'];
  return [base, edge];
}

function element(doc, tag, attributes) {
  const node = doc.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

export function createTeamMark(team, { className = 'team-mark', year, doc = globalThis.document } = {}) {
  const key = keyFor(team);
  const [base, edge, symbols] = Object.hasOwn(profiles, key) ? profiles[key] : generic;
  const mark = element(doc, 'svg', { class: className, viewBox: '0 0 48 48', 'aria-hidden': 'true', focusable: 'false' });
  const frame = 'M8 4h32l4 5v24l-5 5-15 7-15-7-5-5V9z';
  const [periodBase, periodEdge] = seasonPalette(key, year, base, edge);
  const details = [
    fill(frame, periodBase),
    stroke(frame, periodEdge, 1.9),
    stroke('M8 10v22l4 4m24 0 4-4V10', WHITE, .75),
    ...symbols,
  ];
  for (const [tag, attributes] of details) mark.appendChild(element(doc, tag, attributes));
  return mark;
}
