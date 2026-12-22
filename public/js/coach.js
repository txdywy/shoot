// 第一次玩的上手热身：不走表，每一球之后只说一件最该改的事。投进两球就算学会。纯逻辑。
import { sideOf } from './report.js';

export const COACH_MAKES = 2;
export const COACH_SHOTS = 6; // 一直没进也不留人，比赛里慢慢找

export function coachStart(touch) {
  return {
    touch, shots: 0, makes: 0, done: false,
    line: touch ? '按住屏幕，往上划，力度条到绿区就松手' : '按住鼠标或空格，力度条到绿区就松手',
  };
}

function fix(state, e) {
  const t = state.touch;
  if (e.type === 'tap') return '只按住不会出球。按住以后往上划一下';
  if (e.type === 'timeout') return '握太久了。力度条一到绿区就松手';
  const side = sideOf(e);
  if (side === 'fall') return t ? '划完就松手，停住力道会往下掉' : '过了最高点才松手，早一点点';
  if (side === 'under') return t ? '力道小了，再往上多划一点' : '松早了，等力度条到绿区';
  if (side === 'over') return t ? '力道大了，少划一点' : '松晚了，一到绿区就松手';
  if (!e.centered) return t ? '圆圈偏了。先按住慢慢拖到篮筐上，再往上划' : '圆圈偏了。按住时拖动鼠标或按方向键，对准篮筐';
  return '就差一点，照这个感觉再来一球';
}

export function coachNext(state, event) {
  const next = { ...state };
  if (event.type !== 'tap') next.shots += 1;
  if (event.made) next.makes += 1;
  if (next.makes >= COACH_MAKES) {
    next.done = true;
    next.line = '学会了，就是这个节奏';
  } else if (next.shots >= COACH_SHOTS) {
    next.done = true;
    next.line = '大概就是这样，手感在比赛里慢慢找';
  } else {
    next.line = event.made ? '进了！照这个节奏再进一球' : fix(state, event);
  }
  return next;
}
