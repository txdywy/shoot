// 临时：给进球特效拍分镜截图（合并前删除）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../public');
const out = path.join(here, 'fx-out');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  const file = path.resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const errors = [];

async function shoot(viewport, label, query, shooter, scenes) {
  const ctx = await browser.newContext(viewport);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
  await page.goto(base + query);
  await page.waitForSelector('#home.show', { timeout: 30000 });
  await page.click('[data-action="practice"]');
  await page.locator(`.shooter-card[data-shooter="${shooter}"]`).click();
  await page.waitForFunction(() => {
    const g = window.__shoot.app.game;
    return g && g.started && g.camT >= 1 && performance.now() / 1000 >= g.readyAt;
  }, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  // 定格：暂停游戏循环，手动把粒子、3D 和 CSS 动画推进到 t 秒
  const freeze = (t, start = 0) => page.evaluate(({ t, start }) => {
    const { app, fx, world } = window.__shoot;
    app.game.paused = true;
    const dt = 1 / 30;
    for (let x = start; x < t - 1e-6; x += dt) { fx.update(dt); world.update(dt); }
    fx.render(); world.render();
    for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
  }, { t, start });
  const thaw = () => page.evaluate(() => {
    for (const a of document.getAnimations()) a.play();
    window.__shoot.app.game.paused = false;
  });
  const snap = (name) => page.screenshot({ path: path.join(out, `${label}-${name}.jpg`), type: 'jpeg', quality: 62, scale: 'css' });

  if (scenes.includes('meter')) {
    await page.evaluate(() => {
      const touch = document.getElementById('touch');
      touch.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 600 }));
    });
    for (const [name, k] of [['charge-low', 0.35], ['charge-surge', 0.8], ['charge-sweet', 1]]) {
      await page.evaluate((k) => {
        const g = window.__shoot.app.game;
        if (!g.swipe) { g.holdStart = performance.now() / 1000 - g.motion.plan.ideal * k; return; }
        g.swipe.active = true;
        g.swipe.power = k === 1 ? g.motion.plan.sweetPower : g.sweetLo * k;
        g.swipe.lastLift = performance.now() / 1000 + 10;
      }, k);
      for (let i = 0; i < 8; i += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
      await snap(name);
    }
    await page.evaluate(() => {
      const g = window.__shoot.app.game;
      g.aimX = g.aimX0 = 0; g.aimY = g.aimY0 = 0;
      if (g.swipe) { g.swipe.power = g.motion.plan.sweetPower; g.swipe.lastLift = performance.now() / 1000; }
      const touch = document.getElementById('touch');
      touch.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 600 }));
    });
    await freeze(0.12);
    await snap('release-perfect');
    await thaw();
    await page.waitForTimeout(3500);
  }

  const cases = {
    make: { perfect: false, swish: false, type: 'regular', points: 1, streak: 0 },
    swish: { perfect: false, swish: true, type: 'regular', points: 1, streak: 0 },
    perfect: { perfect: true, swish: true, type: 'regular', points: 1, streak: 0 },
    money: { perfect: true, swish: true, type: 'money', points: 2, streak: 1 },
    signature: { perfect: false, swish: true, type: 'regular', points: 1, streak: 5 },
    buzzer: { perfect: true, swish: true, type: 'money', points: 2, streak: 2, over: true },
  };
  for (const name of scenes.filter((s) => cases[s])) {
    const c = cases[name];
    await page.evaluate((c) => {
      const { app, celebrate, clearFx } = window.__shoot;
      clearFx();
      const g = app.game;
      g.paused = true;
      g.streak = c.streak;
      g.over = !!c.over;
      const st = window.setTimeout;
      window.setTimeout = () => 0;
      try {
        celebrate(g, { perfectRelease: c.perfect, phys: { swish: c.swish }, shot: { type: c.type, points: c.points, practice: false } });
      } finally {
        window.setTimeout = st;
        g.over = false;
      }
    }, c);
    let last = 0;
    for (const [i, t] of [[1, 0.22], [2, 0.55], [3, 1.0]]) {
      await freeze(t, last);
      last = t;
      await snap(`${name}-${i}`);
    }
    await page.evaluate(() => window.__shoot.clearFx());
    await thaw();
  }
  const perf = await page.evaluate(async () => {
    const { app, celebrate, fx } = window.__shoot;
    const g = app.game;
    const t0 = performance.now();
    let frames = 0;
    g.over = true;
    celebrate(g, { perfectRelease: true, phys: { swish: true }, shot: { type: 'money', points: 2, practice: false } });
    g.over = false;
    let peak = 0;
    while (performance.now() - t0 < 2000) { await new Promise(requestAnimationFrame); frames += 1; peak = Math.max(peak, fx.alive); }
    return { tier: fx.tier, lite: fx.lite, peak, fps: frames / 2 };
  });
  console.log(label, JSON.stringify(perf));
  await ctx.close();
}

await shoot({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, 'phone', '?dpr=1&fx=high', 'curry',
  ['meter', 'make', 'swish', 'perfect', 'money', 'signature', 'buzzer']);
await shoot({ viewport: { width: 1280, height: 720 } }, 'desk', '?dpr=1', 'kobe', ['perfect', 'buzzer']);
await browser.close();
server.close();
console.log('errors', JSON.stringify(errors));
