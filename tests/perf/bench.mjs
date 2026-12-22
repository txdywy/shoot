// 性能基准：用无头 Chromium 打开游戏，进入自由练习，一边连续投篮一边测 6 秒帧时间。
// 软件渲染下的绝对数值比真机慢得多，只用来做前后对比。
// 用法：node tests/perf/bench.mjs [秒数]
// BENCH_ROOT=别的 public 目录 可以测另一份代码（CI 用它对比 main 和改动后的版本）；
// BENCH_OUT=文件 把结果追加成 JSON 行。
import http from 'node:http';
import http2 from 'node:http2';
import os from 'node:os';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.env.BENCH_ROOT || path.resolve(here, '../../public'));
const secs = Number(process.argv[2] || 6);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(root, url === '/' ? 'index.html' : url);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

async function bench(ctxOpts, label, { celebrate = false } = {}) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  // 当成玩过的人：不弹第一次玩的上手热身
  await page.addInitScript(() => { localStorage.setItem('shoot.coach', 'true'); });
  // 庆祝场景测完整的炸裂特效（现在默认关）
  if (celebrate) await page.addInitScript(() => { localStorage.setItem('shoot.bigFx', 'true'); localStorage.setItem('shoot.bigFxDefault', '"off"'); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(base + (process.env.BENCH_QUERY || ''));
  await page.waitForSelector('#home.show', { timeout: 30000 });
  await page.click('[data-action="practice"]');
  await page.locator('.shooter-card').first().click();
  await page.waitForFunction(() => window.__shoot.app.game && window.__shoot.app.game.kind === 'practice');
  await page.waitForTimeout(1500);
  const box = await page.locator('#touch').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  const fill = await page.evaluate(() => window.__shoot.app.shooter.fill);
  const holdMs = fill * 0.9 * 1000;

  const m0 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  await page.evaluate((s) => {
    window.__frames = [];
    let last = performance.now();
    const end = last + s * 1000;
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (t < end) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, secs);
  const stopAt = Date.now() + secs * 1000;
  // 庆祝场景：每 1.4 秒放一次 4~5 档进球特效（招牌彩蛋、连中 10、完美花球），看特效那一下有没有掉帧
  if (celebrate) {
    let k = 0;
    while (Date.now() < stopAt) {
      await page.evaluate((i) => {
        const { app, celebrate: play } = window.__shoot;
        const g = app.game;
        g.streak = [5, 10, 3][i % 3];
        play(g, { perfectRelease: true, phys: { swish: true }, shot: { type: i % 3 === 2 ? 'money' : 'regular', points: 2, practice: true }, clutch: false });
      }, k);
      k += 1;
      await page.waitForTimeout(1400);
    }
  }
  while (!celebrate && Date.now() < stopAt) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.waitForTimeout(holdMs);
    await page.mouse.up();
    await page.waitForTimeout(500);
  }
  await page.waitForTimeout(300);
  const m1 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const r = await page.evaluate(() => {
    const f = window.__frames.slice(2).sort((a, b) => a - b);
    const avg = f.reduce((a, b) => a + b, 0) / f.length;
    const info = window.__shoot.world.renderer.info.render;
    return {
      frames: f.length,
      avgMs: +avg.toFixed(1),
      fps: +(1000 / avg).toFixed(1),
      p95Ms: +f[Math.floor(f.length * 0.95)].toFixed(1),
      maxMs: +f[f.length - 1].toFixed(1),
      // 明显的一顿（超过平均帧 2.5 倍）
      hitches: f.filter((x) => x > Math.max(50, avg * 2.5)).length,
      calls: info.calls,
      triangles: info.triangles,
      pixelRatio: window.__shoot.world.renderer.getPixelRatio(),
      canvas: `${window.__shoot.world.renderer.domElement.width}x${window.__shoot.world.renderer.domElement.height}`,
    };
  });
  r.layouts = m1.LayoutCount - m0.LayoutCount;
  r.styleRecalcs = m1.RecalcStyleCount - m0.RecalcStyleCount;
  r.scriptMsPerFrame = +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / r.frames).toFixed(2);
  r.heapMB = +(m1.JSHeapUsedSize / 1048576).toFixed(1);
  console.log(label, JSON.stringify(r));
  if (process.env.BENCH_OUT) fs.appendFileSync(process.env.BENCH_OUT, `${JSON.stringify({ label: label.trim(), ...r })}\n`);
  await ctx.close();
}

// 首次打开：HTTP/2 + Brotli + 每趟 250 毫秒、4 Mbps，接近国内手机访问境外站点。
// 看脚本多久下载齐、一共要几趟，以及多久能看到首页（软件渲染的预热时间也在里面）。
async function benchLoad() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shoot-tls-'));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
    '-keyout', key, '-out', cert], { stdio: 'ignore' });
  const packed = new Map();
  const h2 = http2.createSecureServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, url === '/' ? 'index.html' : url);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const type = types[path.extname(file)];
    const headers = { 'content-type': type || 'application/octet-stream', 'cache-control': 'no-cache' };
    if (type) {
      headers['content-encoding'] = 'br';
      if (!packed.has(file)) packed.set(file, zlib.brotliCompressSync(fs.readFileSync(file), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }));
    }
    res.writeHead(200, headers);
    res.end(packed.get(file) || fs.readFileSync(file));
  });
  await new Promise((r) => h2.listen(0, '127.0.0.1', r));
  const runs = [];
  for (let i = 0; i < 3; i += 1) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'], ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 250, downloadThroughput: 500000, uploadThroughput: 200000 });
    await page.goto(`https://127.0.0.1:${h2.address().port}/?dpr=1`, { waitUntil: 'commit' });
    await page.waitForSelector('#home.show', { timeout: 60000 });
    runs.push(await page.evaluate(() => {
      const scripts = performance.getEntriesByType('resource').filter((e) => /\/(js|vendor)\//.test(e.name));
      return {
        scriptsReadyMs: Math.round(Math.max(...scripts.map((e) => e.responseEnd))),
        homeMs: Math.round(performance.now()),
        scriptRequests: scripts.length,
        scriptKB: Math.round(scripts.reduce((n, e) => n + e.encodedBodySize, 0) / 1024),
      };
    }));
    await ctx.close();
  }
  h2.close();
  runs.sort((a, b) => a.scriptsReadyMs - b.scriptsReadyMs);
  const r = runs[1];
  console.log('load', JSON.stringify(r));
  if (process.env.BENCH_OUT) fs.appendFileSync(process.env.BENCH_OUT, `${JSON.stringify({ label: 'load', ...r })}\n`);
}

try {
  await benchLoad();
  await bench({ ...devices['Pixel 7'] }, 'phone ');
  await bench({ viewport: { width: 1280, height: 760 } }, 'desktop');
  await bench({ ...devices['Pixel 7'] }, 'phone-fx', { celebrate: true });
} finally {
  await browser.close();
  server.close();
}
