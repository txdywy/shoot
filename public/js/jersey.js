// 用 Canvas 画一件球衣背心（代表所选球员，不出现人物）
export function drawJersey(canvas, shooter, { back = true } = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const { base, accent, text } = shooter.colors;
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.scale(W / 200, H / 240);

  // 背心轮廓
  const body = new Path2D();
  body.moveTo(52, 8);
  body.quadraticCurveTo(70, 8, 74, 10);
  body.quadraticCurveTo(100, 44, 126, 10);
  body.quadraticCurveTo(130, 8, 148, 8);
  body.quadraticCurveTo(150, 40, 172, 64);
  body.lineTo(176, 226);
  body.quadraticCurveTo(100, 238, 24, 226);
  body.lineTo(28, 64);
  body.quadraticCurveTo(50, 40, 52, 8);
  body.closePath();

  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = base;
  ctx.fill(body);
  ctx.shadowColor = 'transparent';

  // 布料明暗
  ctx.save();
  ctx.clip(body);
  const g = ctx.createLinearGradient(0, 0, 200, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.28)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.12)');
  g.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 200, 240);
  // 网眼纹理
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < 240; y += 6) {
    for (let x = (y / 6) % 2 ? 3 : 0; x < 200; x += 6) ctx.fillRect(x, y, 2, 2);
  }
  // 侧边条
  ctx.fillStyle = accent;
  ctx.fillRect(24, 120, 7, 110);
  ctx.fillRect(169, 120, 7, 110);
  ctx.restore();

  // 领口、袖口滚边
  ctx.strokeStyle = accent;
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(52, 9);
  ctx.quadraticCurveTo(50, 40, 28, 64);
  ctx.moveTo(148, 9);
  ctx.quadraticCurveTo(150, 40, 172, 64);
  ctx.moveTo(74, 11);
  ctx.quadraticCurveTo(100, back ? 30 : 46, 126, 11);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const font = '"Arial Black", "Helvetica Neue", Impact, "PingFang SC", sans-serif';
  if (back) {
    // 背面：名字 + 号码
    const last = shooter.nameEn.split(' ').slice(-1)[0].toUpperCase();
    ctx.font = `900 ${last.length > 8 ? 15 : 18}px ${font}`;
    ctx.fillStyle = text;
    ctx.fillText(last, 100, 66);
    ctx.font = `900 92px ${font}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = accent === text ? base : accent;
    ctx.strokeText(shooter.number, 100, 140);
    ctx.fillStyle = text;
    ctx.fillText(shooter.number, 100, 140);
  } else {
    ctx.font = `900 ${shooter.team.length > 8 ? 17 : 22}px ${font}`;
    ctx.fillStyle = text;
    ctx.fillText(shooter.team, 100, 82);
    ctx.font = `900 64px ${font}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = accent === text ? base : accent;
    ctx.strokeText(shooter.number, 100, 140);
    ctx.fillStyle = text;
    ctx.fillText(shooter.number, 100, 140);
  }
  ctx.restore();
  return canvas;
}

export function jerseyDataUrl(shooter, opts = {}) {
  const c = document.createElement('canvas');
  c.width = 200 * (opts.scale || 2);
  c.height = 240 * (opts.scale || 2);
  drawJersey(c, shooter, opts);
  return c.toDataURL('image/png');
}
