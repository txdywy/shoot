// 出手报告：把一轮里每一球的出手时机（触屏是力道）画成一条带子，再用一句话说清楚下一轮该改什么。
// 纯函数，网页和测试共用；只在结算页和统计栏用，投篮过程中没有额外开销。
//
// 每一球记录 { timing, grade, fall, x, y, centered, swipe, made }：
// timing 以半个绿区为单位，0 最准，负数是早了（触屏是力道小了），正数是晚了（力道大了）。
// 握太久没出手的球记成 { timeout: true, swipe }：没有时机可画，但算进球数和建议。

const SPAN = 3; // 带子两端是 ±3 个半绿区，再偏的都贴在边上
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0);

function median(list) {
  if (!list.length) return 0;
  const s = [...list].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
}

const counts = (s) => Boolean(s) && (s.timeout === true || Number.isFinite(s.timing));

export function sideOf(shot) {
  if (shot.timeout) return 'timeout';
  if (shot.fall > 0) return 'fall';
  if (shot.grade === 'perfect') return 'perfect';
  if (shot.grade === 'good') return 'good';
  return shot.timing < 0 ? 'under' : 'over';
}

export function analyseShots(shots) {
  const list = shots.filter(counts);
  const count = { perfect: 0, good: 0, under: 0, over: 0, fall: 0, timeout: 0 };
  for (const s of list) count[sideOf(s)] += 1;
  const released = list.filter((s) => !s.timeout);
  const timed = released.filter((s) => !(s.fall > 0));
  const off = released.filter((s) => !s.centered);
  const swipe = list.length > 0 && list.filter((s) => s.swipe).length * 2 >= list.length;
  // 用中位数：一两球手滑不会把整轮的判断带歪
  const bias = median(timed.map((s) => clamp(s.timing, -SPAN, SPAN)));
  const spread = Math.sqrt(mean(timed.map((s) => (clamp(s.timing, -SPAN, SPAN) - bias) ** 2)));
  const aim = { x: mean(off.map((s) => s.x)), y: mean(off.map((s) => s.y)) };
  // 左偏右偏会互相抵消：平均下来还剩一半以上的偏移，才能说是往同一边偏
  const typical = mean(off.map((s) => Math.hypot(s.x, s.y)));
  return {
    total: list.length, count, swipe, bias, spread,
    inZone: count.perfect + count.good,
    offTarget: off.length,
    aim,
    aimSteady: off.length > 0 && Math.hypot(aim.x, aim.y) >= typical * 0.5,
  };
}

function aimWord({ x, y }) {
  if (Math.abs(x) >= Math.abs(y)) return x > 0 ? '右' : '左';
  return y > 0 ? '高' : '低';
}

// 一句话建议：先说影响最大的那一件事
export function shotAdvice(a) {
  const n = a.total;
  if (n < 3) return '多投几球，就能看出你的出手习惯。';
  if (a.count.timeout >= 2 && a.count.timeout / n >= 0.2) return `有 ${a.count.timeout} 球握太久，超时算没投进。到绿区就松手。`;
  if (a.count.fall / n >= 0.3) {
    return a.swipe ? '好几球是划完停住才松手，力道掉了。划到绿区就松。' : '好几球是过了最高点才出手。再早一点点松手。';
  }
  if (a.offTarget / n >= 0.35) {
    return a.aimSteady ? `准星常常偏${aimWord(a.aim)}了。先对准篮筐，再${a.swipe ? '上划' : '蓄力'}。`
      : `准星每球偏的方向都不一样。先在篮筐上停稳，再${a.swipe ? '上划' : '蓄力'}。`;
  }
  if (a.bias <= -0.6) return a.swipe ? '整体力道偏小，往上多划一点点。' : '整体出手偏早，晚一点点松手。';
  if (a.bias >= 0.6) return a.swipe ? '整体力道偏大，收一点点。' : '整体出手偏晚，早一点点松手。';
  if (a.inZone / n >= 0.7) return a.count.perfect / n >= 0.5 ? '节奏像节拍器一样稳，保持住。' : '基本都在绿区里，再往中间那条亮线靠。';
  if (a.spread >= 1.2) return a.swipe ? '力道忽大忽小。每一球划同样的距离，会稳很多。' : '节奏忽快忽慢。跟着抬手的动作数拍子，会稳很多。';
  return '方向和力度都不错，多盯着绿区中间的亮线。';
}

// 练习时的统计栏：最近 5 球有 3 球以上往同一边偏，就提一句
export function recentTrend(shots) {
  const last = shots.slice(-12).filter(counts).slice(-5);
  if (last.length < 3) return '';
  const side = last.map(sideOf);
  const many = (key) => side.filter((s) => s === key).length >= 3;
  const swipe = last[last.length - 1].swipe;
  if (many('under')) return swipe ? '最近力道偏小' : '最近偏早';
  if (many('over')) return swipe ? '最近力道偏大' : '最近偏晚';
  if (many('timeout')) return '最近握太久了';
  if (many('fall')) return swipe ? '最近松手太慢' : '最近过了顶点';
  if (many('perfect')) return '手感正热';
  return '';
}

const W = 300;
const H = 50;
const MID = 19;
const toX = (timing) => W / 2 + (clamp(timing, -SPAN, SPAN) / SPAN) * (W / 2 - 10);

// 带子：中间绿区、正中亮线；实心橙点是进了，空心是没进。同一位置的点上下错开
export function stripSvg(shots, swipe = false) {
  const list = shots.filter((s) => s && Number.isFinite(s.timing));
  const lo = toX(-1);
  const hi = toX(1);
  const lanes = new Map();
  const dots = list.map((s) => {
    const x = toX(s.timing);
    const slot = Math.round(x / 9);
    const lane = lanes.get(slot) || 0;
    lanes.set(slot, lane + 1);
    const y = MID + (lane % 2 ? 1 : -1) * Math.min(12, Math.ceil(lane / 2) * 6);
    const cls = s.fall > 0 ? ' fall' : '';
    return `<circle class="${s.made ? 'made' : 'miss'}${cls}" cx="${x.toFixed(1)}" cy="${y}" r="4"/>`;
  }).join('');
  const [left, right] = swipe ? ['力道小', '力道大'] : ['早', '晚'];
  return `<rect class="rail" x="2" y="2" width="${W - 4}" height="34" rx="9"/>
    <rect class="zone" x="${lo.toFixed(1)}" y="2" width="${(hi - lo).toFixed(1)}" height="34"/>
    <line class="sweet" x1="${W / 2}" y1="2" x2="${W / 2}" y2="36"/>${dots}
    <text x="4" y="${H - 3}">${left}</text><text x="${W / 2}" y="${H - 3}" text-anchor="middle">绿区</text><text x="${W - 4}" y="${H - 3}" text-anchor="end">${right}</text>`;
}

export function reportSummary(a) {
  const [under, over] = a.swipe ? ['力道小', '力道大'] : ['偏早', '偏晚'];
  return [
    `完美 ${a.count.perfect}`, `绿区 ${a.count.good}`,
    a.count.under ? `${under} ${a.count.under}` : '', a.count.over ? `${over} ${a.count.over}` : '',
    a.count.fall ? `过顶 ${a.count.fall}` : '', a.count.timeout ? `超时 ${a.count.timeout}` : '', a.offTarget ? `准星偏 ${a.offTarget}` : '',
  ].filter(Boolean).join(' · ');
}

// 填进结算页的“出手节奏”一栏；没有出手就整栏收起
export function paintReport(host, shots) {
  const a = analyseShots(shots);
  host.hidden = a.total === 0;
  if (!a.total) return a;
  host.querySelector('[data-report-count]').textContent = reportSummary(a);
  const strip = host.querySelector('[data-report-strip]');
  strip.innerHTML = stripSvg(shots, a.swipe);
  strip.setAttribute('aria-label', `每一球的出手${a.swipe ? '力道' : '时机'}：${reportSummary(a)}`);
  host.querySelector('[data-report-advice]').textContent = shotAdvice(a);
  return a;
}
