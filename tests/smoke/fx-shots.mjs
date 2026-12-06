// 临时：拍蓄力槽各元素状态和松手特效（合并前删除）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../public');
const out = path.join(here, 'fx-out');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const ctx = await browser.newContext(devices['Pixel 7']);
const page = await ctx.newPage();
await page.addInitScript(() => { localStorage.setItem('shoot.difficulty', '"hard"'); localStorage.setItem('shoot.difficultyDefault', '"easy"'); });
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(base);
await page.waitForSelector('#home.show', { timeout: 30000 });
await page.waitForTimeout(500);
console.log('fxBtn', await page.locator('#fxBtn').textContent());
await page.click('[data-action="practice"]');
await page.locator('.shooter-card').first().click();
await page.waitForFunction(() => { const g = window.__shoot.app.game; return g && g.started && g.camT >= 1 && performance.now() / 1000 >= g.readyAt; }, null, { timeout: 30000 });
await page.waitForTimeout(800);
await page.evaluate(() => {
  document.getElementById('touch').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 600 }));
});
const box = await page.locator('#meter').boundingBox();
const clip = { x: Math.max(0, box.x - 150), y: Math.max(0, box.y - 70), width: Math.min(412 - Math.max(0, box.x - 150), box.width + 190), height: box.height + 120 };
const down = () => page.evaluate(() => {
  document.getElementById('touch').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 600 }));
});
const frames = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i += 1) await new Promise(requestAnimationFrame); }, n);
const ensureHold = async () => {
  if (await page.evaluate(() => window.__shoot.app.game.holding && window.__shoot.app.game.motion)) return;
  await page.evaluate(() => document.getElementById('touch').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 9, pointerType: 'touch' })));
  await page.waitForFunction(() => { const g = window.__shoot.app.game; return !g.holding && g.flying.length === 0 && performance.now() / 1000 >= g.readyAt; }, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await down();
  await page.waitForTimeout(100);
};
// 定格：暂停游戏，手动推进粒子 t 秒（蓄力时按当前元素持续喷），CSS 动画停在 ms
const sim = (opts) => page.evaluate(({ steps, charge, ms, from }) => {
  const { app, fx } = window.__shoot;
  const g = app.game;
  g.paused = true;
  const meter = document.getElementById('meter');
  const r = meter.querySelector('.meter-track').getBoundingClientRect();
  const dt = 1 / 30;
  if (from) {
    const power = +meter.style.getPropertyValue('--charge');
    fx.charge(r.left + r.width / 2, r.bottom - r.height * power, power, from, dt, { bottom: r.bottom, half: r.width / 2 });
  }
  for (let i = 0; i < steps; i += 1) {
    if (charge) {
      const power = +meter.style.getPropertyValue('--charge');
      fx.charge(r.left + r.width / 2, r.bottom - r.height * power, power, meter.dataset.energy, dt, { bottom: r.bottom, half: r.width / 2 });
    }
    fx.update(dt);
  }
  fx.render();
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; }
}, opts);
const thaw = () => page.evaluate(() => {
  for (const a of document.getAnimations()) a.play();
  window.__shoot.app.game.paused = false;
});
const states = { '1-ice': [0.2, 0], '2-thunder': [0.5, 0], '3-fire': [0.86, 0], '4-sweet': ['sweet', 0], '5-over': ['over', 0], '6-fall': [0.7, 1], 'T1-ice2thunder': [0.5, 0, 'ignite', 5], 'T2-thunder2fire': [0.86, 0, 'gather', 5], 'T3-fire2sweet': ['sweet', 0, 'surge', 7] };
for (const [name, [k, falling, from, steps]] of Object.entries(states)) {
  await ensureHold();
  await page.evaluate(({ k, falling }) => {
    const g = window.__shoot.app.game;
    window.__z = [g.sweetLo, g.sweetHi];
    const p = k === 'sweet' ? g.motion.plan.sweetPower : k === 'over' ? Math.min(0.995, g.sweetHi + 0.06) : g.sweetLo * k;
    window.__hold = setInterval(() => {
      g.swipe.active = true; g.swipe.power = p; g.swipe.lastLift = performance.now() / 1000 + (falling ? -0.24 : 10);
    }, 16);
  }, { k, falling });
  await frames(4);
  await page.evaluate(() => window.__shoot.fx.clear());
  await sim({ steps: steps || 30, charge: true, ms: 400, from });
  await page.screenshot({ path: path.join(out, `m${name}.jpg`), type: 'jpeg', quality: 72, scale: 'css', clip });
  if (name === '4-sweet') await page.screenshot({ path: path.join(out, `full-sweet.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
  if (name === '3-fire') await page.screenshot({ path: path.join(out, `full-fire.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
  await page.evaluate(() => clearInterval(window.__hold));
  await thaw();
}
await page.evaluate(() => {
  const st = window.setTimeout.bind(window);
  window.setTimeout = (f, ms, ...a) => st(f, ms >= 400 && ms <= 900 ? 60000 : ms, ...a);
});
for (const name of ['7-rel-perfect', '8-rel-over', '9-rel-weak']) {
  await ensureHold();
  const info = await page.evaluate((name) => {
    const g = window.__shoot.app.game;
    window.__shoot.fx.clear();
    g.aimX = g.aimX0 = 0; g.aimY = g.aimY0 = 0;
    const p = name === '7-rel-perfect' ? g.motion.plan.sweetPower : name === '8-rel-over' ? Math.min(0.995, g.sweetHi + 0.08) : g.sweetLo * 0.55;
    g.swipe.active = true; g.swipe.power = p; g.swipe.lastLift = performance.now() / 1000;
    document.getElementById('touch').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, clientX: 200, clientY: 600 }));
    g.paused = true;
    return document.getElementById('meter').dataset.release;
  }, name);
  console.log('release', name, info);
  await sim({ steps: 3, charge: false, ms: 100 });
  await page.screenshot({ path: path.join(out, `m${name}.jpg`), type: 'jpeg', quality: 72, scale: 'css', clip });
  await sim({ steps: 9, charge: false, ms: 380 });
  await page.screenshot({ path: path.join(out, `m${name}-b.jpg`), type: 'jpeg', quality: 72, scale: 'css', clip });
  await thaw();
}
console.log('zone', JSON.stringify(await page.evaluate(() => window.__z)));
console.log('errors', JSON.stringify(errors));
await browser.close();
server.close();
