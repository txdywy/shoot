// 临时：拍蓄力槽各状态（合并前删除）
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
for (const name of ['0-start', '1-low', '2-surge', '3-sweet', '4-over']) {
  if (!(await page.evaluate(() => window.__shoot.app.game.holding && window.__shoot.app.game.motion))) {
    await page.evaluate(() => document.getElementById('touch').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 9, pointerType: 'touch' })));
    await page.waitForFunction(() => { const g = window.__shoot.app.game; return !g.holding && g.flying.length === 0 && performance.now() / 1000 >= g.readyAt; }, null, { timeout: 30000 });
    await page.waitForTimeout(400);
    await down();
    await page.waitForTimeout(100);
  }
  await page.evaluate((name) => {
    const g = window.__shoot.app.game;
    window.__z = [g.sweetLo, g.sweetHi];
    const p = { '0-start': g.sweetLo * 0.12, '1-low': g.sweetLo * 0.35, '2-surge': g.sweetLo * 0.85, '3-sweet': g.motion.plan.sweetPower, '4-over': Math.min(0.995, g.sweetHi + 0.06) }[name];
    g.swipe.active = true; g.swipe.power = p; g.swipe.lastLift = performance.now() / 1000 + 10;
  }, name);
  for (let i = 0; i < 3; i += 1) await page.evaluate(() => new Promise(requestAnimationFrame));
  await page.evaluate(() => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = 400; } });
  await page.screenshot({ path: path.join(out, `m${name}.jpg`), type: 'jpeg', quality: 70, scale: 'css', clip });
  if (name === '2-surge') await page.screenshot({ path: path.join(out, `full-surge.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
  if (name === '3-sweet') await page.screenshot({ path: path.join(out, `full-sweet.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
  await page.evaluate(() => { for (const a of document.getAnimations()) a.play(); });
}
console.log('zone', JSON.stringify(await page.evaluate(() => window.__z)));
console.log('errors', JSON.stringify(errors));
await browser.close();
server.close();
