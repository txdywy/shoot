// 临时：拍首页、暂停菜单和特效关闭后的进球（合并前删除）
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
for (const [label, vp] of [['p7', devices['Pixel 7']], ['se', devices['iPhone SE']]]) {
  const ctx = await browser.newContext(vp);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: ${e.message}`));
  await page.goto(base);
  await page.waitForSelector('#home.show', { timeout: 30000 });
  await page.waitForTimeout(600);
  const snap = (n) => page.screenshot({ path: path.join(out, `${label}-${n}.jpg`), type: 'jpeg', quality: 60, scale: 'css' });
  await snap('home');
  await page.click('#fxBtn');
  await page.click('[data-action="practice"]');
  await page.locator('.shooter-card').first().click();
  await page.waitForFunction(() => { const g = window.__shoot.app.game; return g && g.started && g.camT >= 1; }, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  await page.click('#pauseBtn');
  await page.waitForTimeout(300);
  await snap('pause');
  await page.click('#pause [data-action="resume"]');
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const { app, celebrate } = window.__shoot;
    const g = app.game; g.streak = 5;
    celebrate(g, { perfectRelease: true, phys: { swish: true }, shot: { type: 'money', points: 2, practice: true }, clutch: false });
  });
  await page.waitForTimeout(250);
  await snap('plain');
  console.log(label, 'scroll', await page.evaluate(() => document.getElementById('home').scrollHeight));
  await ctx.close();
}
console.log('errors', JSON.stringify(errors));
await browser.close();
server.close();
