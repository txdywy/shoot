// NBA 全明星三分大赛规则（2020 年至今的赛制）
// - 弧线上 5 个投篮点，每个点一架 5 个球：前 4 个普通球 1 分，第 5 个花球 2 分
// - 其中一架由球员自选位置，整架都是花球（每球 2 分）
// - 第 2、3 号点之间和第 3、4 号点之间各有一个超远球，离三分线约 6 英尺，每球 3 分
// - 每轮 70 秒，满分 40 分
// - 首轮前三名进决赛，决赛按首轮分数从低到高出场
// - 平分时加赛：首轮加赛 30 秒，决赛加赛 60 秒

export const ROUND_SECONDS = 70;
export const TIEBREAK_SECONDS = { qualifying: 30, final: 60 };
export const FINALISTS = 3;
export const POINTS = { regular: 1, money: 2, deep: 3 };

// 投篮顺序：5 架球 + 2 个超远球
export function buildSpots(moneyRack = 4) {
  const spots = [];
  const rack = (station) => {
    const allMoney = station === moneyRack;
    const balls = [];
    for (let i = 0; i < 5; i += 1) {
      const type = allMoney || i === 4 ? 'money' : 'regular';
      balls.push({ type, points: POINTS[type] });
    }
    return { kind: 'rack', station, moneyRack: allMoney, balls };
  };
  const deep = (side) => ({ kind: 'deep', side, balls: [{ type: 'deep', points: POINTS.deep }] });
  spots.push(rack(0), rack(1), deep(0), rack(2), deep(1), rack(3), rack(4));
  return spots;
}

export function maxScore(spots) {
  return spots.reduce((sum, s) => sum + s.balls.reduce((a, b) => a + b.points, 0), 0);
}

export function totalBalls(spots) {
  return spots.reduce((sum, s) => sum + s.balls.length, 0);
}

// 一轮比赛的计分状态（不含渲染）
export class Round {
  constructor({ moneyRack = 4, seconds = ROUND_SECONDS } = {}) {
    this.spots = buildSpots(moneyRack);
    this.seconds = seconds;
    this.timeLeft = seconds;
    this.spotIndex = 0;
    this.ballIndex = 0;
    this.score = 0;
    this.made = 0;
    this.attempts = 0;
    this.results = []; // 按投篮顺序记录 { spot, ball, type, points, made }
    this.over = false;
  }

  get currentSpot() {
    return this.spots[this.spotIndex] || null;
  }

  get currentBall() {
    const spot = this.currentSpot;
    return spot ? spot.balls[this.ballIndex] || null : null;
  }

  get ballsLeft() {
    let n = 0;
    this.spots.forEach((s, i) => {
      if (i > this.spotIndex) n += s.balls.length;
      else if (i === this.spotIndex) n += s.balls.length - this.ballIndex;
    });
    return n;
  }

  // 出手：返回这次出手的记录，之后用 resolve 填结果
  take() {
    if (this.over) return null;
    const spot = this.currentSpot;
    const ball = this.currentBall;
    if (!spot || !ball) return null;
    const shot = {
      index: this.attempts,
      spot: this.spotIndex,
      ball: this.ballIndex,
      type: ball.type,
      points: ball.points,
      made: null,
    };
    this.attempts += 1;
    this.results.push(shot);
    this.ballIndex += 1;
    if (this.ballIndex >= spot.balls.length) {
      this.spotIndex += 1;
      this.ballIndex = 0;
    }
    return shot;
  }

  get rackFinished() {
    return this.ballIndex === 0 && this.spotIndex > 0;
  }

  get allTaken() {
    return this.spotIndex >= this.spots.length;
  }

  resolve(shot, made) {
    if (!shot || shot.made !== null) return;
    shot.made = !!made;
    if (made) {
      this.score += shot.points;
      this.made += 1;
    }
  }

  tick(dt) {
    if (this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) this.over = true;
  }
}

// 排名：分数高在前；同分的打上 tie 标记
export function rank(entries) {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  return sorted.map((e, i) => ({ ...e, place: sorted.findIndex((x) => x.score === e.score) + 1, index: i }));
}

// 首轮晋级：前三名进决赛。返回 { finalists, tie }，tie 表示第 3 名有并列需要加赛
export function qualify(entries, slots = FINALISTS) {
  const ranked = rank(entries);
  if (ranked.length <= slots) return { finalists: ranked, tie: null };
  const cut = ranked[slots - 1].score;
  const above = ranked.filter((e) => e.score > cut);
  const atCut = ranked.filter((e) => e.score === cut);
  if (above.length + atCut.length <= slots) {
    return { finalists: [...above, ...atCut], tie: null };
  }
  return { finalists: above, tie: { score: cut, players: atCut, spots: slots - above.length } };
}

// 决赛出场顺序：按首轮分数从低到高
export function finalOrder(finalists) {
  return [...finalists].sort((a, b) => a.score - b.score);
}

// 决赛冠军，若第一名并列返回 tie
export function champion(entries) {
  const ranked = rank(entries);
  const top = ranked.filter((e) => e.score === ranked[0].score);
  return top.length === 1 ? { winner: top[0], tie: null } : { winner: null, tie: top };
}

// 可复现的随机数（mulberry32）
export function makeRng(seed = Date.now()) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 电脑球员模拟一轮。按球员的命中率、特性和体力逐球模拟，偶尔会有投不完的情况
export function simulateRound(shooter, rng, { moneyRack = shooter.hotSpot, seconds = ROUND_SECONDS } = {}) {
  const spots = buildSpots(moneyRack);
  let score = 0;
  let made = 0;
  let attempts = 0;
  let streak = 0;
  let missedLast = false;
  // 节奏：每球 1.4~2.0 秒，换点 1.6 秒
  const pace = 1.4 + rng() * 0.6;
  let time = 0;
  const total = totalBalls(spots);
  for (let si = 0; si < spots.length; si += 1) {
    const spot = spots[si];
    if (si > 0) time += 1.6;
    for (let bi = 0; bi < spot.balls.length; bi += 1) {
      time += pace * (0.85 + rng() * 0.3);
      if (time > seconds) return { score, made, attempts, total };
      const ball = spot.balls[bi];
      let p = shooter.ai;
      if (spot.kind === 'deep') {
        p *= shooter.trait.type === 'deep' || shooter.trait.type === 'logo' ? 0.95 : 0.78;
      }
      if (spot.kind === 'rack' && spot.station === shooter.hotSpot) p += 0.05;
      if (ball.type === 'money' && shooter.trait.type === 'money') p += 0.08;
      if (streak >= 3 && (shooter.trait.type === 'heat' || shooter.trait.type === 'streak')) p += 0.07;
      if (missedLast && shooter.trait.type === 'killer') p += 0.08;
      if (seconds - time < 15 && shooter.trait.type === 'clutch') p += 0.08;
      if (shooter.trait.type !== 'mamba') p -= si * 0.008;
      p = Math.max(0.05, Math.min(0.95, p));
      attempts += 1;
      if (rng() < p) {
        score += ball.points;
        made += 1;
        streak += 1;
        missedLast = false;
      } else {
        streak = 0;
        missedLast = true;
      }
    }
  }
  return { score, made, attempts, total };
}
