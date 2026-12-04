import { peakProfile, withPeakLook } from './peak-profile.js';

function periodGraphics(ctx, p, accent) {
  if (!p) return;
  const year = Number.parseInt(p.season, 10);
  const text = p.uniform;
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  if (/细条纹|竖条|直条纹|针条|细竖线|pinstripe/i.test(text) || p.teamCode === 'ORL' && year < 1998) {
    ctx.globalAlpha = .30;
    ctx.lineWidth = 1.5;
    for (let x = 37; x < 175; x += 10) {
      ctx.beginPath();
      ctx.moveTo(x, 63);
      ctx.lineTo(x - 1, 233);
      ctx.stroke();
    }
  } else if (/Flo-Jo|斜向宽|斜金带/i.test(text)) {
    ctx.globalAlpha = .72;
    ctx.beginPath();
    ctx.moveTo(19, 172); ctx.lineTo(177, 109); ctx.lineTo(184, 137); ctx.lineTo(21, 201);
    ctx.closePath();
    ctx.fill();
  } else if (p.teamCode === 'UTA' && year >= 1996 && year < 2004) {
    ctx.globalAlpha = .43;
    ctx.beginPath();
    ctx.moveTo(20, 195); ctx.lineTo(60, 155); ctx.lineTo(91, 173); ctx.lineTo(124, 145); ctx.lineTo(179, 198);
    ctx.lineTo(180, 219); ctx.lineTo(20, 221);
    ctx.closePath();
    ctx.fill();
  } else if (p.teamCode === 'POR') {
    ctx.globalAlpha = .78;
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(24, 202); ctx.lineTo(176, 131); ctx.stroke();
    ctx.strokeStyle = p.jersey === 'home' ? '#141318' : '#f5f1e8';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(24, 209); ctx.lineTo(176, 138); ctx.stroke();
  } else if (p.teamCode === 'MIN' && year < 2013) {
    ctx.globalAlpha = .6;
    for (const x of [26, 166]) {
      ctx.beginPath();
      ctx.moveTo(x, 108); ctx.lineTo(x+9, 132); ctx.lineTo(x, 151); ctx.lineTo(x+9, 170); ctx.lineTo(x, 194);
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (p.teamCode === 'OKC' || p.teamCode === 'MIA' || p.teamCode === 'LAL') {
    ctx.globalAlpha = .64;
    ctx.fillRect(32, 105, 3, 126);
    ctx.fillRect(165, 105, 3, 126);
  }
  ctx.restore();
}

// 用 Canvas 画一件球衣背心（代表所选球员，不出现人物）
export function drawJersey(canvas, shooter, { back = true } = {}) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const p = peakProfile(shooter);
  shooter = withPeakLook(shooter);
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
  periodGraphics(ctx, p, accent);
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
    if (p?.teamCode === 'GSW' && Number.parseInt(p.season, 10) >= 2010) {
      ctx.save();
      ctx.translate(100, 73);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI*2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-15, 5); ctx.lineTo(15, 5); ctx.moveTo(-11, 11); ctx.lineTo(-11, -7);
      ctx.moveTo(10, 11); ctx.lineTo(10, -7); ctx.moveTo(-15, 5); ctx.quadraticCurveTo(-12, -2, -11, -7);
      ctx.quadraticCurveTo(0, 9, 10, -7); ctx.quadraticCurveTo(12, 1, 15, 5); ctx.stroke();
      ctx.restore();
    } else ctx.fillText(shooter.team, 100, 82);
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
