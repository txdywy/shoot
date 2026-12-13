// 缓存空槽、满槽两张小贴图。只有绿区或甜点改变时重画渐变和刻度，
// 蓄力期间只复制分界线两侧的矩形，指示灯和出手反馈由 CSS 单独合成。
export function createMeter(canvas) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  const layer = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c.getContext('2d');
  };
  const empty = layer();
  const full = layer();
  let lastLo, lastHi, lastSweet;
  let split = -1;

  function prepare(lo, hi, sweet) {
    if (lastLo === lo && lastHi === hi && lastSweet === sweet) return;
    lastLo = lo;
    lastHi = hi;
    lastSweet = sweet;
    const ramp = full.createLinearGradient(0, h, 0, 0);
    for (const [stop, color] of [
      [0, '#0b3f8a'], [.16, '#1690f0'], [.3, '#5fe4ff'], [.34, '#a8f4ff'],
      [.42, '#6a5cff'], [.56, '#a36bff'], [.68, '#f03a9a'], [.76, '#ff2a4a'],
      [.84, '#ff4a12'], [.94, '#ff8a12'], [1, '#ffcc2a'],
    ]) ramp.addColorStop(lo * stop, color);
    ramp.addColorStop((lo + hi) / 2, '#fff4c4');
    ramp.addColorStop(hi, '#ffd040');
    if (hi < 1) {
      ramp.addColorStop(Math.min(hi + .05, 1), '#ff2232');
      ramp.addColorStop(1, '#a8001a');
    }
    for (const c of [empty, full]) {
      c.clearRect(0, 0, w, h);
      c.save();
      c.beginPath();
      const r = w / 2;
      c.arc(r, r, r, Math.PI, 2 * Math.PI);
      c.arc(r, h - r, r, 0, Math.PI);
      c.clip();
      c.fillStyle = c === full ? ramp : '#101828';
      c.fillRect(0, 0, w, h);
      const gloss = c.createLinearGradient(0, 0, w, 0);
      gloss.addColorStop(0, '#00000088');
      gloss.addColorStop(.4, c === full ? '#ffffff47' : '#ffffff14');
      gloss.addColorStop(.64, '#ffffff00');
      gloss.addColorStop(1, '#00000077');
      c.fillStyle = gloss;
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff55';
      for (let y = h / 10; y < h; y += h / 10) {
        c.fillRect(0, y, w * .21, 2);
        c.fillRect(w * .79, y, w * .21, 2);
      }
      const top = h * (1 - hi);
      const bottom = h * (1 - lo);
      c.fillStyle = '#42ff8840';
      c.fillRect(0, top, w, bottom - top);
      c.fillStyle = '#61ff9f';
      c.fillRect(0, top, w, 4);
      c.fillRect(0, bottom - 4, w, 4);
      // 甜点对应判定时刻，并不总在绿区正中。
      c.fillStyle = '#fffbe2';
      c.shadowColor = '#ffc732';
      c.shadowBlur = 8;
      c.fillRect(0, h * (1 - sweet) - 3, w, 6);
      c.restore();
    }
    split = -1;
    fill(0);
  }

  function fill(power) {
    const next = Math.max(0, Math.min(h, Math.round(h * (1 - power))));
    if (next === split) return;
    // 初始铺满，之后只更新两次采样之间变化的窄条。
    const y = split < 0 ? 0 : Math.min(next, split);
    const size = split < 0 ? h : Math.abs(next - split);
    const source = next < split ? full : empty;
    ctx.clearRect(0, y, w, size);
    ctx.drawImage(source.canvas, 0, y, w, size, 0, y, w, size);
    split = next;
  }

  return { prepare, fill };
}
