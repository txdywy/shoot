import { TEAM_PALETTES, LEGACY_ROSTER_META, HISTORICAL_SHOOTERS, CONTEST_TEAMS, seasonEra } from './roster-history.js';

// 球员投篮参数。数值是按每位球员公认的投篮风格换算出来的游戏参数，不是官方数据。
//
// fill      从按下到出手顶点的时间（秒），越小出手越快
// target    出手点在力度条上的位置（0-1），快出手的人在上升途中就出手，高点出手的人更晚
// zoneMs    命中判定窗口（毫秒），越大越稳定
// noise     出手的随机偏差系数，越小姿势越稳定
// arc       出手角度（度）
// heightCm  NBA 球员档案公布的登记身高（厘米）
// shootHand 主投手：right / left，调用方应默认 right（不等同于生活惯用手）
// release   游戏释放瞬间的球心离地高度（米），不是 NBA 实测数据
// hotSpot   最顺手的投篮点（0=右侧底角 … 4=左侧底角）
// ai        电脑模拟时每球的基础命中率
// motion    投篮动作：dip 下蹲深度、jump 起跳高度、fade 后仰距离（米），决定第一人称镜头怎么动
// form      出手姿势：setX 向主投侧的偏移量（米，非负）、setY 动画抬球高度参数、elbow 手肘外张、
//           oneMotion 一段式（球一路举上去不停顿）、follow 出手后手臂定住多久（秒）、push 往前推的幅度
// look      手臂外观：skin 肤色、tattoo 纹身（左右手臂）、band 护腕、sleeve 护臂（都用球队配色，不用队标）
// trait     个人特性，会在比赛中改变判定窗口

export const STATION_NAMES = ['右侧底角', '右侧 45°', '弧顶', '左侧 45°', '左侧底角'];

// 卡通肤色色票按球员单独调色；光照由场景决定，不对照片像素取样。
const ORIGINAL_SHOOTERS = [
  {
    id: 'curry',
    nameCn: '斯蒂芬·库里',
    nameEn: 'Stephen Curry',
    team: 'WARRIORS',
    number: '30',
    heightCm: 188, shootHand: 'right',
    colors: { base: '#1D428A', accent: '#FFC72C', text: '#FFC72C' },
    style: '出手极快，球在上升途中就离手，弧线高，越投越热。',
    honors: '三分大赛冠军 2015、2021',
    fill: 0.56, target: 0.80, zoneMs: 128, noise: 0.55, arc: 49, release: 2.30,
    hotSpot: 2, ai: 0.64,
    sweetPower: 0.68, releasePhase: 0.69,
    motion: { dip: 0.06, jump: 0.16, fade: 0 },
    form: { setX: 0.04, setY: 0.83, elbow: 0.12, oneMotion: true, follow: 0.45, push: 0.2 },
    look: { skin: '#b77952', tattoo: { right: 'wrist', left: 'wrist' }, band: null, sleeve: null },
    trait: { type: 'heat', name: '越投越热', desc: '连中 3 球后进入火热状态，判定窗口 +25%' },
  },
  {
    id: 'klay',
    nameCn: '克莱·汤普森',
    nameEn: 'Klay Thompson',
    team: 'WARRIORS',
    number: '11',
    heightCm: 196, shootHand: 'right',
    colors: { base: '#1D428A', accent: '#FFC72C', text: '#FFFFFF' },
    style: '接球就投，动作最简洁，出手节奏像节拍器一样稳。',
    honors: '三分大赛冠军 2016',
    fill: 0.52, target: 0.84, zoneMs: 118, noise: 0.6, arc: 46, release: 2.54,
    hotSpot: 1, ai: 0.61,
    sweetPower: 0.73, releasePhase: 0.76,
    motion: { dip: 0.03, jump: 0.14, fade: 0 },
    form: { setX: 0.12, setY: 1.00, elbow: 0.05, oneMotion: false, follow: 0.6, push: 0.15 },
    look: { skin: '#c29273', tattoo: { right: null, left: null }, band: null, sleeve: null },
    trait: { type: 'streak', name: '手感爆棚', desc: '连中 4 球后判定窗口 +35%，断了就清零' },
  },
  {
    id: 'allen',
    nameCn: '雷·阿伦',
    nameEn: 'Ray Allen',
    team: 'SONICS',
    number: '34',
    heightCm: 196, shootHand: 'right',
    colors: { base: '#00653A', accent: '#FFC200', text: '#FFFFFF' },
    style: '教科书式的投篮姿势，每一次出手都几乎一模一样。',
    honors: '三分大赛冠军 2001',
    fill: 0.62, target: 0.86, zoneMs: 122, noise: 0.35, arc: 47, release: 2.57,
    hotSpot: 0, ai: 0.62,
    sweetPower: 0.83, releasePhase: 0.88,
    motion: { dip: 0.07, jump: 0.26, fade: 0 },
    form: { setX: 0.24, setY: 1.07, elbow: 0.0, oneMotion: false, follow: 0.5, push: 0.1 },
    look: { skin: '#81543c', tattoo: { right: null, left: null }, band: null, sleeve: null },
    trait: { type: 'pure', name: '完美姿势', desc: '随机偏差最小，完美出手判定更宽' },
  },
  {
    id: 'miller',
    nameCn: '雷吉·米勒',
    nameEn: 'Reggie Miller',
    team: 'PACERS',
    number: '31',
    heightCm: 201, shootHand: 'right',
    colors: { base: '#002D62', accent: '#FDBB30', text: '#FDBB30' },
    style: '出手快、弧线高，越到最后越敢投，关键时刻最冷血。',
    honors: '著名关键先生',
    fill: 0.58, target: 0.82, zoneMs: 112, noise: 0.6, arc: 48, release: 2.53,
    hotSpot: 4, ai: 0.58,
    sweetPower: 0.77, releasePhase: 0.79,
    motion: { dip: 0.05, jump: 0.18, fade: 0.08 },
    form: { setX: 0.20, setY: 1.00, elbow: 1.0, oneMotion: false, follow: 0.35, push: 0.25 },
    look: { skin: '#744733', tattoo: { right: null, left: null }, band: 'both', sleeve: null },
    trait: { type: 'clutch', name: '关键先生', desc: '最后 15 秒判定窗口 +30%' },
  },
  {
    id: 'bird',
    nameCn: '拉里·伯德',
    nameEn: 'Larry Bird',
    team: 'CELTICS',
    number: '33',
    heightCm: 206, shootHand: 'right',
    colors: { base: '#007A33', accent: '#FFFFFF', text: '#FFFFFF' },
    style: '出手点高、节奏从容，大赛前就问别人谁来争第二。',
    honors: '三分大赛冠军 1986、1987、1988',
    fill: 0.7, target: 0.88, zoneMs: 114, noise: 0.5, arc: 46, release: 2.68,
    hotSpot: 3, ai: 0.6,
    sweetPower: 0.86, releasePhase: 0.90,
    motion: { dip: 0.08, jump: 0.08, fade: 0 },
    form: { setX: 0.24, setY: 1.15, elbow: 0.45, oneMotion: false, follow: 0.4, push: 0.05 },
    look: { skin: '#eac3a5', tattoo: { right: null, left: null }, band: null, sleeve: null },
    trait: { type: 'money', name: '花球大师', desc: '花球判定窗口 +30%' },
  },
  {
    id: 'dirk',
    nameCn: '德克·诺维茨基',
    nameEn: 'Dirk Nowitzki',
    team: 'MAVERICKS',
    number: '41',
    heightCm: 213, shootHand: 'right',
    colors: { base: '#00538C', accent: '#B8C4CA', text: '#FFFFFF' },
    style: '七尺长人的高点出手，节奏偏慢但几乎没法干扰。',
    honors: '三分大赛冠军 2006',
    fill: 0.76, target: 0.9, zoneMs: 110, noise: 0.5, arc: 45, release: 2.97,
    hotSpot: 2, ai: 0.58,
    sweetPower: 0.92, releasePhase: 0.96,
    motion: { dip: 0.05, jump: 0.16, fade: 0.32 },
    form: { setX: 0.25, setY: 1.28, elbow: 0.2, oneMotion: false, follow: 0.4, push: 0.0 },
    look: { skin: '#e4b392', tattoo: { right: null, left: null }, band: null, sleeve: null },
    trait: { type: 'deep', name: '高点出手', desc: '超远球判定窗口不缩小，还 +15%' },
  },
  {
    id: 'lillard',
    nameCn: '达米恩·利拉德',
    nameEn: 'Damian Lillard',
    team: 'BLAZERS',
    number: '0',
    heightCm: 188, shootHand: 'right',
    colors: { base: '#111111', accent: '#E03A3E', text: '#FFFFFF' },
    style: '从 logo 附近也敢出手，射程无限，越远越兴奋。',
    honors: '三分大赛冠军 2023、2024、2026',
    fill: 0.6, target: 0.84, zoneMs: 112, noise: 0.6, arc: 46, release: 2.34,
    hotSpot: 2, ai: 0.6,
    sweetPower: 0.71, releasePhase: 0.72,
    motion: { dip: 0.06, jump: 0.18, fade: 0.04 },
    form: { setX: 0.08, setY: 0.90, elbow: 0.25, oneMotion: true, follow: 0.4, push: 0.3 },
    look: { skin: '#87573e', tattoo: { right: 'sleeve', left: 'forearm' }, band: null, sleeve: null },
    trait: { type: 'logo', name: 'Dame Time', desc: '超远球判定窗口 +35%' },
  },
  {
    id: 'jordan',
    nameCn: '迈克尔·乔丹',
    nameEn: 'Michael Jordan',
    team: 'BULLS',
    number: '23',
    heightCm: 198, shootHand: 'right',
    colors: { base: '#CE1141', accent: '#000000', text: '#FFFFFF' },
    style: '中距离之王，三分不是强项，但投丢一球后会更专注。',
    honors: '6 次总冠军',
    fill: 0.64, target: 0.86, zoneMs: 92, noise: 0.85, arc: 45, release: 2.64,
    hotSpot: 1, ai: 0.5,
    sweetPower: 0.89, releasePhase: 0.95,
    motion: { dip: 0.07, jump: 0.34, fade: 0.12 },
    form: { setX: 0.12, setY: 1.15, elbow: 0.1, oneMotion: false, follow: 0.35, push: 0.1 },
    look: { skin: '#76472e', tattoo: { right: null, left: null }, band: 'left-high', sleeve: null },
    trait: { type: 'killer', name: '杀手本能', desc: '投丢后下一球判定窗口 +30%' },
  },
  {
    id: 'kobe',
    nameCn: '科比·布莱恩特',
    nameEn: 'Kobe Bryant',
    team: 'LAKERS',
    number: '24',
    heightCm: 198, shootHand: 'right',
    colors: { base: '#FDB927', accent: '#552583', text: '#552583' },
    style: '后仰节奏、弧线偏高，体能好，越投越稳，不会疲劳。',
    honors: '5 次总冠军',
    fill: 0.66, target: 0.87, zoneMs: 96, noise: 0.8, arc: 48, release: 2.63,
    hotSpot: 3, ai: 0.51,
    sweetPower: 0.85, releasePhase: 0.89,
    motion: { dip: 0.06, jump: 0.3, fade: 0.15 },
    form: { setX: 0.11, setY: 1.16, elbow: 0.15, oneMotion: false, follow: 0.4, push: 0.05 },
    look: { skin: '#a26847', tattoo: { right: null, left: 'upper' }, band: null, sleeve: 'right' },
    trait: { type: 'mamba', name: '曼巴精神', desc: '后面几个点不会疲劳，判定窗口不缩小' },
  },
  {
    id: 'lebron',
    nameCn: '勒布朗·詹姆斯',
    nameEn: 'LeBron James',
    team: 'LAKERS',
    number: '23',
    heightCm: 206, shootHand: 'right',
    colors: { base: '#552583', accent: '#FDB927', text: '#FDB927' },
    style: '力量型投篮，出手平、球速快，远距离不吃力但稳定性一般。',
    honors: '4 次总冠军',
    fill: 0.68, target: 0.86, zoneMs: 94, noise: 0.85, arc: 44, release: 2.66,
    hotSpot: 2, ai: 0.52,
    sweetPower: 0.80, releasePhase: 0.83,
    motion: { dip: 0.1, jump: 0.24, fade: 0.05 },
    form: { setX: 0.17, setY: 1.08, elbow: 0.35, oneMotion: false, follow: 0.35, push: 0.35 },
    look: { skin: '#704a38', tattoo: { right: 'sleeve', left: 'sleeve' }, band: 'right', sleeve: null },
    trait: { type: 'power', name: '力量出手', desc: '超远球判定窗口不缩小' },
  },
];

// Distinct, stable game timing marks by shooter; adding another entry does not move existing marks.
const POWER_MARKS = {
  peja: 0.733, hornacek: 0.695, ellis: 0.714, hodges: 0.683, price: 0.670,
  rice: 0.758, legler: 0.716, kerr: 0.689, lenard: 0.720, richardson: 0.739,
  kapono: 0.727, cook: 0.685, pierce: 0.783, jones: 0.752, love: 0.765,
  kyrie: 0.702, belinelli: 0.729, gordon: 0.691, booker: 0.725, harris: 0.722,
  hield: 0.687, towns: 0.796, herro: 0.708, mullin: 0.704, petrovic: 0.676,
  nash: 0.681, korver: 0.679, redick: 0.672, scott: 0.712, horry: 0.771,
  terry: 0.677, durant: 0.760, harden: 0.718,
};

const TRAITS = {
  pure: {type:'pure', name:'纯射手', desc:'完美出手区更宽'},
  money: {type:'money', name:'花球专注', desc:'花球判定窗口 +30%'},
  deep: {type:'deep', name:'超远射手', desc:'超远球判定窗口 ×1.15'},
  streak: {type:'streak', name:'手感爆棚', desc:'连中 4 球后判定窗口 +35%，断了就清零'},
  heat: {type:'heat', name:'越投越热', desc:'连中 3 球后判定窗口 +25%'},
  killer: {type:'killer', name:'迅速调整', desc:'上一球未进时，下一球判定窗口 +30%'},
  clutch: {type:'clutch', name:'最后一刻', desc:'剩余 15 秒时判定窗口 +30%'},
  power: {type:'power', name:'力量出手', desc:'超远球判定窗口不缩小'},
};

function historicalMeta(teamCode, teamYear, titles, medalTeams) {
  return {
    teamCode, teamYear, contestTitles: titles,
    contestWinTeams: medalTeams || Object.fromEntries(titles.map(year => [year, teamCode])),
    era: seasonEra(titles[0] ?? teamYear),
    role: titles.length ? 'champion' : 'legend',
  };
}

function historicalShooter(row) {
  const [id, nameCn, nameEn, palette, teamCode, teamYear, number, heightCm, titles,
    trait, style, [fill, target, zoneMs, noise, arc, release, hotSpot, ai], skin,
    shootHand = 'right', aliases = []] = row;
  const [team, base, accent, text] = TEAM_PALETTES[palette];
  const tall = heightCm >= 203;
  const quick = fill <= 0.57;
  return {
    id, nameCn, nameEn, aliases, team, number, heightCm, shootHand,
    ...historicalMeta(teamCode, teamYear, titles, CONTEST_TEAMS[id]),
    colors: {base, accent, text},
    style, honors: titles.length ? '三分大赛冠军 ' + titles.join('、') : '历史射手',
    fill, target, zoneMs, noise, arc, release, hotSpot, ai,
    sweetPower: POWER_MARKS[id],
    releasePhase: quick ? 0.74 : tall ? 0.88 : 0.82,
    motion: {dip: quick ? 0.048 : 0.078, jump: tall ? 0.19 : quick ? 0.16 : 0.195,
      fade: trait === 'killer' ? 0.065 : id === 'harden' ? 0.085 : 0},
    form: {setX: hotSpot === 0 || hotSpot === 4 ? 0.15 : 0.10,
      setY: tall ? 1.16 : 0.94, elbow: trait === 'power' ? 0.43 : 0.18,
      oneMotion: quick || id === 'harden', follow: trait === 'pure' ? 0.59 : 0.46, push: quick ? 0.25 : 0.15},
    look: {skin, tattoo: {right:null, left:null}, band: null, sleeve: null},
    trait: TRAITS[trait],
  };
}

// Keep original ID order for saved selections, keyboard navigation, and stable links.
export const SHOOTERS = [
  ...ORIGINAL_SHOOTERS.map(s => ({...s, aliases: [], ...historicalMeta(...LEGACY_ROSTER_META[s.id])})),
  ...HISTORICAL_SHOOTERS.map(historicalShooter),
];

export function getShooter(id) {
  return SHOOTERS.find((s) => s.id === id) || SHOOTERS[0];
}

// 给选人卡片用的三项评分（0-100）
export function ratings(s) {
  const clamp = (v) => Math.max(10, Math.min(99, Math.round(v)));
  return {
    speed: clamp(100 - (s.fill - 0.5) * 220),
    steady: clamp((s.zoneMs - 80) * 1.4 + (1 - s.noise) * 40 + 30),
    arc: clamp((s.arc - 42) * 11 + 20),
  };
}

