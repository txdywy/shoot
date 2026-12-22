// 跳投练习：点位、跳投手感和三种玩法（纯逻辑，网页和测试共用）
//
// 跳投和三分大赛的出手不一样：三分大赛讲究接球就投，很多人在上升途中就把球送出去；
// 跳投是先压低重心、蹬地跳起来，球举过头顶，在跳到最高点的那一下出手。
// 这里把每位射手的参数换成跳投版本：下蹲更深、跳得更高、滞空更久，出手甜点移到顶点。
import { stationPosition } from './shot.js';
import { idealJumpHeight } from './control.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// 起跳到落地这一段镜头用的“视觉重力”：比真实重力小一些，顶点附近更飘，滞空感更强。
// 球飞出去以后的物理仍然是真实重力。
export const JUMP_G_SCALE = 0.74;
// 下落比上升慢多少（三分大赛是 1.35）
export const JUMP_DESCENT = 1.6;
// 出手点：上升段走完 94% 时出手，基本就是跳到顶点
export const JUMP_RELEASE_PHASE = 0.94;

// 每个点位：x 向右为正（站在弧顶面向篮筐时的右手边），z 是离篮筐往场内的距离（米）
// zone：mid 中投、three 三分、deep 超远
const STATION_SPOT = (i) => stationPosition(i);
const mirror = (spot) => ({
  ...spot,
  id: spot.id.replace(/^r/, 'l'),
  name: spot.name.replace('右', '左'),
  short: spot.short.replace('右', '左'),
  x: -spot.x,
});
const RIGHT = [
  { id: 'rcorner3', name: '右侧底角三分', short: '右底角', zone: 'three', ...pick(STATION_SPOT(0)) },
  { id: 'rbase', name: '右侧底线中投', short: '右底线', zone: 'mid', x: 4.55, z: 0.35 },
  { id: 'rlow', name: '右侧低位', short: '右低位', zone: 'mid', x: 2.75, z: 1.3 },
  { id: 'rwing', name: '右侧 45° 中投', short: '右 45°', zone: 'mid', x: 3.5, z: 3.5 },
  { id: 'relbow', name: '右肘区', short: '右肘区', zone: 'mid', x: 2.44, z: 4.3 },
  { id: 'rwing3', name: '右侧 45° 三分', short: '右 45° 三分', zone: 'three', ...pick(STATION_SPOT(1)) },
];
function pick(p) {
  return { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 };
}

export const JUMP_SPOTS = [
  ...RIGHT,
  { id: 'ft', name: '罚球线', short: '罚球线', zone: 'mid', x: 0, z: 4.3 },
  { id: 'top', name: '弧顶中投', short: '弧顶中投', zone: 'mid', x: 0, z: 6.0 },
  { id: 'top3', name: '弧顶三分', short: '弧顶三分', zone: 'three', ...pick(STATION_SPOT(2)) },
  { id: 'logo', name: '超远 Logo', short: 'Logo', zone: 'deep', x: 0, z: 9.6 },
  ...RIGHT.map(mirror),
];

export const ZONE_TEXT = { mid: '中投', three: '三分', deep: '超远' };
export const ZONE_POINTS = { mid: 2, three: 3, deep: 4 };

export function jumpSpot(id) {
  return JUMP_SPOTS.find((s) => s.id === id) || JUMP_SPOTS.find((s) => s.id === 'ft');
}

export function spotDistance(spot) {
  return Math.hypot(spot.x, spot.z);
}

// 环游世界：绕着禁区一圈中投，最后一站弧顶三分收尾。投进才能去下一站
export const WORLD_ROUTE = ['rbase', 'rlow', 'rwing', 'relbow', 'ft', 'lelbow', 'lwing', 'llow', 'lbase', 'top3'];

// 60 秒挑战
export const CLOCK_SECONDS = 60;
export const APEX_STREAK = 3; // 连续几次顶点出手算“空中之王”

export const JUMP_MODES = {
  free: { name: '自由跳投', desc: '16 个点位随便挑，热区图记下每个点的命中率。' },
  world: { name: '环游世界', desc: '绕禁区 10 站，投进才能去下一站，看谁用时最短。' },
  clock: { name: '60 秒挑战', desc: '每投一球换一个随机点位：中投 2 分、三分 3 分、Logo 4 分，顶点出手再加分。' },
};

// 跳投版射手参数。原有的出手节奏、窗口、稳定性和弧度保留，只改起跳和出手时刻。
export function jumpShooter(s) {
  const m = s.motion || { dip: 0.06, jump: 0.2, fade: 0 };
  const jump = clamp(0.3 + m.jump * 0.75, 0.34, 0.56);
  const releasePhase = JUMP_RELEASE_PHASE;
  const motion = {
    dip: Math.min(0.16, m.dip * 1.4 + 0.03),
    jump,
    // 后仰型射手（诺维茨基、乔丹、科比）跳投时后仰更明显
    fade: Math.min(0.42, m.fade * 1.25),
  };
  // 跳得更高，出手点也跟着变高：站着的身高不变，多出来的是起跳高度
  const lift = idealJumpHeight({ releasePhase }, jump) - idealJumpHeight(s, m.jump);
  const sweet = s.sweetPower ?? 0.82;
  return {
    ...s,
    motion,
    releasePhase,
    descent: JUMP_DESCENT,
    jumpGravity: JUMP_G_SCALE,
    // 甜点在力度条靠上的位置：跳得越高才到
    sweetPower: clamp(0.62 + sweet * 0.32, 0.82, 0.9),
    release: Math.round((s.release + lift) * 1000) / 1000,
    // 中距离出手稍微平一点
    arc: s.arc - 1,
    jumpShot: true,
  };
}

// 滞空时间：从蹬地到出手的秒数
export function hangTime(plan, releaseAt) {
  return Math.max(0, Math.min(releaseAt, plan.land) - plan.takeoff);
}

// 一球的得分（60 秒挑战）
export function clockPoints(spot, { apex = false, apexStreak = 0 } = {}) {
  let points = ZONE_POINTS[spot.zone] || 2;
  if (apex) points += 1;
  if (apex && apexStreak >= APEX_STREAK) points += 1;
  return points;
}

// 下一个随机点位：不重复上一个，也不总在同一侧来回跑太远
export function nextClockSpot(currentId, rng = Math.random) {
  const pool = JUMP_SPOTS.filter((s) => s.id !== currentId);
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

// 热区图：每个点的命中/出手
export function addChart(chart, spotId, made) {
  const row = chart[spotId] || [0, 0];
  chart[spotId] = [row[0] + (made ? 1 : 0), row[1] + 1];
  return chart;
}

// 冷热颜色等级：none（没投过或太少）、cold、cool、warm、hot
export function heatLevel(row) {
  if (!row || row[1] < 3) return 'none';
  const pct = row[0] / row[1];
  if (pct >= 0.6) return 'hot';
  if (pct >= 0.45) return 'warm';
  if (pct >= 0.3) return 'cool';
  return 'cold';
}

export const HEAT_COLORS = { none: '#1a2547', cold: '#2f62ff', cool: '#62b8ff', warm: '#ffb23c', hot: '#ff4d2e' };

// 环游世界的进度：投进去下一站，没进原地再来
export function advanceWorld(state, made) {
  const next = { ...state, shots: state.shots + 1 };
  if (made) next.stop += 1;
  next.done = next.stop >= WORLD_ROUTE.length;
  return next;
}

// 小球场示意图（SVG），1 米 = 10 个单位。opts.spots: [{ spot, fill, stroke, label, sub, on, data }]
export function courtSvg(markers = [], { route = null, pick = false } = {}) {
  const sc = 10;
  let html = `
    <rect x="-80" y="-18" width="160" height="124" rx="7" fill="#c98b52" opacity="0.92"/>
    <rect x="-24.4" y="-15.75" width="48.8" height="57.9" fill="#1d3e8a" opacity="0.9"/>
    <circle cx="0" cy="42.1" r="18.3" fill="none" stroke="#fff" stroke-width="0.9" opacity="0.8"/>
    <path d="M -67.1 -15.75 L -67.1 27.2 A 72.4 72.4 0 0 0 67.1 27.2 L 67.1 -15.75" fill="none" stroke="#fff" stroke-width="1.2"/>
    <line x1="-80" y1="-15.75" x2="80" y2="-15.75" stroke="#fff" stroke-width="1.2"/>
    <circle cx="0" cy="0" r="2.3" fill="none" stroke="#ff5a1f" stroke-width="1"/>
    <line x1="-9" y1="-3.8" x2="9" y2="-3.8" stroke="#fff" stroke-width="1.2"/>`;
  if (route && route.length > 1) {
    const d = route.map((id, i) => {
      const s = jumpSpot(id);
      return `${i ? 'L' : 'M'}${(s.x * sc).toFixed(1)} ${(s.z * sc).toFixed(1)}`;
    }).join('');
    html += `<path d="${d}" fill="none" stroke="#ffd23f" stroke-width="1" stroke-dasharray="2.4 2" opacity="0.85"/>`;
  }
  for (const m of markers) {
    const x = (m.spot.x * sc).toFixed(1);
    const y = (m.spot.z * sc).toFixed(1);
    const r = m.on ? 6.4 : 5.2;
    html += `<g class="spot${m.on ? ' on' : ''}" data-spot="${m.spot.id}"${pick ? ` role="button" tabindex="0" aria-label="${m.spot.name}" aria-pressed="${!!m.on}"` : ''}>
      <circle cx="${x}" cy="${y}" r="${r + 3.2}" fill="transparent"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="${m.fill}" stroke="${m.stroke || '#fff'}" stroke-width="${m.on ? 1.6 : 0.9}"/>
      ${m.label ? `<text x="${x}" y="${(+y + 2).toFixed(1)}" font-size="5.2" font-weight="900" fill="${m.ink || '#fff'}" text-anchor="middle">${m.label}</text>` : ''}
      ${m.sub ? `<text x="${x}" y="${(+y + r + 5.4).toFixed(1)}" font-size="4.2" font-weight="800" fill="#fff" text-anchor="middle" paint-order="stroke" stroke="#3a2412" stroke-width="1.4">${m.sub}</text>` : ''}
    </g>`;
  }
  return html;
}
