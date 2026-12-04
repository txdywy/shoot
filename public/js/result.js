import { maxScore, totalBalls } from './contest.js';

const looks = Object.freeze({
  champion: { tag: '冠军时刻', heading: '今晚属于你', caption: '观众席起立，冠军奖杯到手。', icon: 'trophy' },
  record: { tag: '球员新纪录', heading: '刷新纪录！', caption: '这一轮，值得贴上纪念章。', icon: 'medal' },
  advance: { tag: '成功晋级', heading: '决赛见！', caption: '球场灯亮着，下一轮还有你的名字。', icon: 'flag' },
  tie: { tag: '加赛时刻', heading: '还没分出胜负', caption: '把下一轮当成全新的一轮。', icon: 'clock' },
  close: { tag: '下场再来', heading: '把遗憾留在这一球', caption: '擦擦汗，再来一轮。', icon: 'towel' },
  podium: { tag: '决赛完赛', heading: '站上了决赛场', caption: '留住这一轮的好球，下次再冲冠军。', icon: 'medal' },
  lead: { tag: '单轮领先', heading: '占住领先位', caption: '这一轮已经投完，看看最终榜单。', icon: 'flag' },
  round: { tag: '单轮完赛', heading: '终场哨响', caption: '每一次出手，都算数。', icon: 'hoop' },
});

export function summarizeRound({ round, seconds, target, previousBest = 0 }) {
  const { score, made, attempts, spots, timeLeft, results } = round;
  const maximum = maxScore(spots);
  const record = score > previousBest;
  const remaining = Math.max(0, totalBalls(spots) - attempts);
  const delta = Number.isFinite(target) ? score - target : null;
  let streak = 0;
  let bestStreak = 0;
  for (const shot of results) {
    streak = shot?.made === true ? streak + 1 : 0;
    bestStreak = Math.max(bestStreak, streak);
  }
  const racks = spots.map((spot, index) => {
    const hit = results.filter(shot => shot.spot === index && shot.made === true);
    return {
      label: spot.kind === 'deep' ? (spot.side === 0 ? '左超远' : '右超远') : `${spot.station + 1}号架${spot.moneyRack ? ' · 花球' : ''}`,
      made: hit.length, total: spot.balls.length, points: hit.reduce((total, shot) => total + shot.points, 0),
    };
  });
  const outcome = delta === null ? '' : delta > 0 ? `领先 ${delta} 分` : delta === 0 ? '与领先者同分' : `落后 ${-delta} 分`;
  return {
    score, maximum, made, attempts, remaining, bestStreak, racks, record, outcome,
    accuracy: attempts ? Math.round(made / attempts * 100) : null,
    duration: Math.round(Math.min(seconds, Math.max(0, seconds - timeLeft))),
    mood: record ? 'record' : delta > 0 ? 'lead' : delta === 0 ? 'tie' : delta < 0 || score === 0 ? 'close' : 'round',
  };
}

// Static, inline court stickers. Art is decorative; the written result carries the meaning.
const props = Object.freeze({
  trophy: '<path d="M164 42h14v7q0 13-16 14m-30-21h-14v7q0 13 16 14" fill="none" stroke="#ffd279" stroke-width="5"/><path d="M130 35h36l-3 22q-2 13-11 15v10h10v7h-27v-7h10V72q-9-2-11-15z" fill="#ffc35a"/><path d="m148 43 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff4ba" stroke-width="1.3"/>',
  medal: '<path d="m130 30 11 29 7-10 7 10 11-29m-36 0h12l6 19 6-19h12" fill="#fc70b7"/><circle cx="148" cy="63" r="18" fill="#ffd775"/><path d="m148 50 3.5 8 8.5 1-6 6 1 8-7-4-7 4 1-8-6-6 8.5-1z" fill="#fff1b3" stroke-width="1.1"/>',
  flag: '<path d="M128 77V31" fill="none" stroke="#d5fff1" stroke-width="5"/><path d="M131 31h41l-11 12 11 13h-41z" fill="#6ff0ca"/><path d="m143 48 13-9" stroke="#143d6c" stroke-width="4"/>',
  clock: '<circle cx="149" cy="54" r="23" fill="#c0acff"/><path d="M149 40v15l9 5m-13-32h8" fill="none" stroke-width="4"/><circle cx="149" cy="55" r="2" fill="#0b1532"/>',
  towel: '<path d="m136 44 28 9-11 29-28-9z" fill="#8ce7e2"/><path d="m133 51 26 8m-29 0 26 8m-29 0 26 8" fill="none" stroke="#e0fffb" stroke-width="2"/>',
  hoop: '<path d="M125 34h48v31h-48z" fill="#91cfff"/><path d="M138 46h21v16h-21z" fill="none" stroke="#f1f8ff" stroke-width="2"/><path d="m143 66 4 15h8l4-15m-12 14 8-12m0 12-8-12" fill="none" stroke="#e4f2ff" stroke-width="2"/><path d="M138 65h25" stroke="#ff8a56" stroke-width="4"/>',
});

function resultArt(look) {
  const soft = look.icon === 'towel';
  const lifted = look.icon === 'trophy' || look.icon === 'medal' || look.icon === 'flag';
  return `<svg class="result-art" viewBox="0 0 190 135" focusable="false" aria-hidden="true">
    <ellipse cx="99" cy="111" rx="77" ry="14" fill="#080f23" opacity=".66"/>
    <path d="M25 109h143m-39-13 16 13-16 13M49 97l-13 12 13 12" fill="none" stroke="currentColor" stroke-width="1.1" opacity=".32"/>
    <g class="result-confetti" fill="currentColor">
      <path d="m24 30 5 7 6 1-5 4-1 7-4-5-7-1 5-4zm85-14 2 5 5 2-5 2-2 5-2-5-5-2 5-2zm64 53 2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>
      <path d="m15 68 6-3 3 3-7 4zm149-52 6 3-3 5-6-3z" fill="#ff8ccf"/>
      <circle cx="41" cy="20" r="2.5"/><circle cx="113" cy="39" r="2.5"/><circle cx="180" cy="41" r="2"/>
    </g>
    <g class="result-mascot" stroke="#11152a" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round">
      <path d="M59 86 54 102m37-15 5 15" fill="none" stroke-width="4"/>
      <path d="M57 99q-12-1-14 6-1 4 5 4h13l2-6zM94 100q10-2 15 5 2 5-4 5H93l-4-6z" fill="#f9f0df"/>
      <path d="${lifted ? 'M48 64 36 54l-4-10m72 21 12-12 2-10' : 'M48 67 37 78l-2 7m68-16 11 10 5-3'}" fill="none" stroke-width="4"/>
      <circle cx="76" cy="65" r="32" fill="#fb8a42"/>
      <path d="M47 54q29-24 57-6m-60 22q27-8 64 3M72 34q-9 16-8 37 1 16 10 26M90 36q14 24 7 45-3 9-9 14" fill="none" stroke="#ac452c" stroke-width="1.9"/>
      <path d="M49 55q8-17 23-19" fill="none" stroke="#ffce8a"/>
      <ellipse cx="63" cy="72" rx="4" ry="2" fill="#ffb1a3" stroke="none"/><ellipse cx="89" cy="72" rx="4" ry="2" fill="#ffb1a3" stroke="none"/>
      ${soft ? '<path d="m64 68 4-2 3 2m11 0 3-2 4 2m-15 11q3-4 7 0" fill="none"/>' : '<path d="M66 66q2-4 5 0m11 0q2-4 5 0" fill="none"/><path d="M72 74h10q-4 9-10 0z" fill="#fff1dd" stroke-width="1.7"/>'}
    </g>
    <g class="result-prop" stroke="#101931" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round">${props[look.icon]}</g>
  </svg>`;
}

export function resultDecoration(mood, { tag, heading, caption } = {}) {
  const key = Object.hasOwn(looks, mood) ? mood : 'round';
  const look = looks[key];
  return { mood: key, tag: tag || look.tag, heading: heading || look.heading, caption: caption || look.caption, art: resultArt(look) };
}

export function paintResult(host, mood, copy) {
  const model = resultDecoration(mood, copy);
  host.dataset.mood = model.mood;
  host.hidden = false;
  host.querySelector('[data-result-tag]').textContent = model.tag;
  host.querySelector('[data-result-heading]').textContent = model.heading;
  host.querySelector('[data-result-caption]').textContent = model.caption;
  // Only the fixed vector drawing is inserted as markup.
  host.querySelector('[data-result-art]').innerHTML = model.art;
}
