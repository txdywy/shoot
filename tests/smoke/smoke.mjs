// 浏览器冒烟测试：起一个静态服务器，用无头 Chromium 模拟手机打开游戏，
// 走一遍 选人 → 花球架 → 上场 → 投篮 → 一轮结束 → 榜单，以及自由练习。
// 有任何页面报错就失败。截图存到 tests/smoke/out/。
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';
import worker from '../../src/index.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../public');
const out = path.join(here, 'out');
fs.mkdirSync(out, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webp': 'image/webp' };
// Exercise the production Worker for MP3 requests, including native Range
// seeks to the rim cue, instead of a static server that ignores bytes ranges.
function assetPath(url) {
  const pathname = decodeURIComponent(url.pathname);
  const file = path.resolve(root, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
  return file.startsWith(root + path.sep) && fs.existsSync(file) && !fs.statSync(file).isDirectory() ? file : null;
}
const server = http.createServer(async (req, res) => {
  const addr = 'http://127.0.0.1:' + server.address().port;
  const url = new URL(req.url, addr);
  const file = assetPath(url);
  if (!file) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  if (url.pathname.startsWith('/audio/')) {
    try {
      const audio = await worker.fetch(new Request(url, {headers:req.headers, method:req.method}), {
        ASSETS: { async fetch(input) {
          const data = await fs.promises.readFile(file);
          return new Response(input.method === 'HEAD' ? null : data, {headers:{
            'Content-Type':'audio/mpeg', 'Content-Length':String(data.length),
          }});
        }},
      });
      const body = Buffer.from(await audio.arrayBuffer());
      res.writeHead(audio.status, Object.fromEntries(audio.headers));
      res.end(body);
    } catch (error) {
      res.writeHead(500);
      res.end(String(error));
    }
  } else {
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

// CI 的截图附件在有些环境里下载不到：PRINT_SHOTS=1 时把关键画面缩成 JPEG 打进日志。
const shots = [];
async function peek(page, name, animations = 'allow') {
  if (process.env.PRINT_SHOTS !== '1') return;
  shots.push([name, (await page.screenshot({ type: 'jpeg', quality: 62, scale: 'css', animations })).toString('base64')]);
}

// 除了专门测上手热身的那一段，都当成玩过的人
async function veteran(ctx) {
  await ctx.addInitScript(() => { try { localStorage.setItem('shoot.coach', 'true'); } catch { /* about:blank */ } });
}

const errors = [];
function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${label}] console: ${m.text()}`);
  });
}

async function hold(page, ms) {
  const box = await page.locator('#touch').boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height * 0.6;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}

// Use the real input and release paths with seeded aim and timing, so the
// rendering assertion isn't affected by the runner's frame or input latency.
async function checkMeter(page, mobile) {
  if (mobile) {
    await page.waitForFunction(() => {
      const g = window.__shoot.app.game;
      return g.camT >= 1 && performance.now() / 1000 >= g.readyAt;
    });
    const stages = await page.evaluate(async () => {
      const { app, fx } = window.__shoot;
      const g = app.game;
      const touch = document.getElementById('touch');
      const meter = document.getElementById('meter');
      const input = type => touch.dispatchEvent(new PointerEvent(type, {
        bubbles:true, cancelable:true, pointerId:32, pointerType:'touch',
        isPrimary:true, button:0, clientX:140, clientY:280,
      }));
      input('pointerdown');
      if (!g.holding) throw new Error('charge fixture did not start holding');
      const waitFrame = () => new Promise(requestAnimationFrame);
      const result = [];
      let sparks = 0;
      let layers = null;
      for (const [p, falling] of [[.12,false],[.55,false],[.86,false],[1,false],[2,false],[1,true]]) {
        g.swipe.active = true;
        g.swipe.power = p === 2 ? 1 : p === 1 ? g.motion.plan.sweetPower : g.sweetLo * p;
        g.swipe.lastLift = performance.now() / 1000 + (falling ? -.24 : 10);
        await waitFrame();
        await waitFrame();
        sparks = Math.max(sparks, fx.alive);
        result.push([meter.dataset.energy, meter.hasAttribute('data-ready')]);
        if (p === 1 && !falling) {
          const zone = meter.querySelector('.meter-zone').getBoundingClientRect();
          layers = {
            // 两层都在 0.7~1 之间呼吸
            glow: Number(getComputedStyle(meter.querySelector('.meter-energy'), '::before').opacity) > .6,
            halo: Number(getComputedStyle(meter.querySelector('.meter-halo')).opacity) > .6,
            zone: zone.height > 2,
          };
        }
      }
      const tip = meter.querySelector('.meter-tip').getBoundingClientRect();
      const track = meter.querySelector('.meter-track').getBoundingClientRect();
      input('pointercancel');
      result.push([meter.dataset.energy ?? null,meter.classList.contains('show')]);
      return {rungs:result, fullPowerInBand:g.sweetHi>=1, sparks, tier:fx.tier, layers,
        tipInside: tip.bottom >= track.top - 2 && tip.bottom <= track.bottom + 2};
    });
    assert.deepEqual(stages.rungs, [['ignite',false],['gather',false],['surge',false],
      ['sweet',true],['over',stages.fullPowerInBand],['fall',false],[null,false]]);
    assert.ok(stages.tipInside, 'the glowing tip rides on the energy bar');
    assert.deepEqual(stages.layers, {glow: true, halo: true, zone: true}, 'sweet state brightens the bar, halo and green zone');
    if (stages.tier !== 'min') assert.ok(stages.sparks > 0, 'charging sheds sparks from the bar');
  }
  async function release(offTarget, late = false) {
    await page.waitForFunction(() => {
      const g = window.__shoot.app.game;
      return g.camT >= 1 && performance.now() / 1000 >= g.readyAt;
    });
    return page.evaluate(({ mobile, offTarget, late }) => {
      const { app:{ game:g }, fx } = window.__shoot;
      const panel = document.getElementById('meter');
      const flash = panel.querySelector('.meter-flash');
      const touch = document.getElementById('touch');
      const at = performance.now();
      const props = { bubbles:true, cancelable:true, pointerId:31, pointerType:'touch',
        isPrimary:true, button:0, clientX:140, clientY:280 };
      const event = type => mobile ? new PointerEvent(type === 'down' ? 'pointerdown' : 'pointerup', props)
        : new KeyboardEvent(type === 'down' ? 'keydown' : 'keyup', { code:'Space' });
      function send(type) {
        const e = event(type);
        Object.defineProperty(e, 'timeStamp', { value:at });
        (mobile ? touch : window).dispatchEvent(e);
      }
      fx.clear();
      send('down');
      if (!g.holding) throw new Error('meter fixture did not start holding');
      const fresh = !panel.classList.contains('perfect') && getComputedStyle(flash).display === 'none';
      const aim = offTarget ? g.control.aimTolerance + 1 : 0;
      g.aimX = g.aimX0 = aim;
      g.aimY = g.aimY0 = 0;
      if (mobile) {
        g.swipe.active = true;
        g.swipe.power = g.motion.plan.sweetPower;
        g.swipe.lastLift = at / 1000 - (late ? .35 : 0);
      } else {
        g.holdStart = at / 1000 - (late ? (g.motion.plan.peak + g.motion.plan.land) / 2 : g.motion.plan.ideal);
      }
      const before = fx.alive;
      const hang = g.motion.plan.turn - g.motion.plan.peak;
      send('up');
      return {
        hang,
        fresh, shots: g.practiceShots, perfect: panel.classList.contains('perfect'),
        caption: document.getElementById('feedback').textContent,
        flash: getComputedStyle(flash).display,
        burst: fx.alive - before, tier: fx.tier,
        charge: +panel.style.getPropertyValue('--charge'),
        grade: panel.dataset.release, flightPerfect: g.flying.at(-1)?.perfectRelease,
        trail: g.flying.at(-1)?.trail ?? null,
        pointer: getComputedStyle(panel).pointerEvents,
      };
    }, { mobile, offTarget, late });
  }
  const perfect = await release(false);
  assert.deepEqual([perfect.fresh, perfect.shots, perfect.perfect, perfect.caption, perfect.flash, perfect.pointer],
    [true,2,true,'完美出手','block','none']);
  assert.ok(perfect.charge > 0 && perfect.charge <= 1);
  assert.equal(perfect.flightPerfect,true);
  // Dirk: a key or mouse press gets extra room past the apex, a swipe keeps its own power rules.
  assert.ok(mobile ? perfect.hang === 0 : perfect.hang > .02, `hang ${perfect.hang}`);
  assert.equal(perfect.trail,'gold');
  if (perfect.tier !== 'min') assert.ok(perfect.burst >= 12, `perfect release burst ${perfect.burst}`);
  if (process.env.SHOOT_CAPTURE_LIGHTS && mobile) {
    await page.waitForTimeout(120);
    await page.screenshot({path: path.join(out,'perfect-release.png')});
  }
  const offTarget = await release(true);
  assert.deepEqual([offTarget.shots,offTarget.flightPerfect,offTarget.grade],[3,false,'bad']);
  if (offTarget.tier !== 'min') assert.ok(offTarget.burst < perfect.burst);
  const late = await release(false,true);
  assert.deepEqual([late.shots,late.flightPerfect,late.grade,late.caption],
    [4,false,'late','下落出手']);
  await page.emulateMedia({ reducedMotion:'reduce' });
  try {
    const quiet = await release(false);
    assert.deepEqual([quiet.fresh,quiet.shots,quiet.perfect,quiet.caption],
      [true,5,true,'完美出手']);
    await page.waitForFunction(() => !document.getElementById('meter').classList.contains('show'));
  } finally {
    await page.emulateMedia({ reducedMotion:'no-preference' });
  }
}

// Feed a real ball through the existing physics and score resolution. Setting
// its last approach makes rim/swish/miss deterministic without changing rules.
async function checkScoreFx(page, mobile) {
  const banner = page.locator('#fxBanner');
  await page.evaluate(() => { for (const f of window.__shoot.app.game.flying) f.decided = true; });
  // 炸裂特效默认关：先从暂停菜单打开，测完整特效
  await page.locator('#pauseBtn').click();
  assert.equal(await page.locator('#pauseFxBtn').getAttribute('aria-pressed'), 'false', 'big make effects default off');
  await page.locator('#pauseFxBtn').click();
  assert.equal(await page.locator('#pauseFxBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('#pause [data-action="resume"]').click();
  const simulate = async (kind, perfectRelease = false, streak = 0) => {
    await banner.waitFor({state:'hidden'});
    return page.evaluate(async ({kind,perfectRelease,streak}) => {
      const {createBall,RIM_H} = await import('/js/shot.js');
      const {app,world,fx} = window.__shoot, g = app.game;
      g.streak = streak;
      fx.clear(); // 只数这一球放出的粒子
      const start = {x:kind==='miss' ? 2 : 0, y:RIM_H+.008, z:0};
      const phys = createBall(start,{x:0,y:-3,z:0});
      if (kind==='make') { phys.swish=false; phys.touchedRim=true; }
      if (kind==='miss') phys.belowRim = true;
      const f = {slot:world.launch('regular',start),shot:{practice:true,type:'regular',points:0},
        perfectRelease, phys, decided:false, acc:0, evIdx:0, life:0};
      const before = g.practiceMade;
      g.flying.push(f);
      const end = performance.now()+4000;
      while (!f.decided && performance.now()<end) await new Promise(requestAnimationFrame);
      if (!f.decided) throw new Error('score fixture never resolved');
      await new Promise(requestAnimationFrame);
      const el = document.getElementById('fxBanner');
      return {
        made: f.phys.made, delta:g.practiceMade-before, hidden:el.hidden,
        level: el.hidden ? 0 : +el.className.match(/l(\d)/)[1],
        title: el.hidden ? null : el.querySelector('.fx-title').textContent,
        sub: el.hidden ? null : el.querySelector('.fx-sub').textContent,
        particles: fx.alive, tier: fx.tier,
        flash: fx.flash,
        hoop: world.hoopFx.alive,
        pointer: getComputedStyle(el).pointerEvents,
      };
    }, {kind,perfectRelease,streak});
  };
  const pick = (r) => [r.made, r.delta, r.hidden, r.level, r.title, r.flash, r.pointer];
  const make = await simulate('make');
  assert.deepEqual(pick(make), [true,1,false,1,'BUCKET',null,'none']);
  const swish = await simulate('swish');
  assert.deepEqual(pick(swish), [true,1,false,2,'SWISH',null,'none']);
  const miss = await simulate('miss',true);
  assert.deepEqual(pick(miss), [false,0,true,0,null,null,'none']);
  const perfect = await simulate('swish',true);
  assert.deepEqual(pick(perfect), [true,1,false,3,'PERFECT','gold','none']);
  assert.match(perfect.sub, /完美空心/);
  assert.equal(await page.locator('#popups .pop').count(),0,'a make shows no miss caption');
  if (perfect.tier !== 'min') {
    assert.ok(perfect.particles > swish.particles && swish.particles > 0, `particles ${make.particles}/${swish.particles}/${perfect.particles}`);
    assert.ok(perfect.hoop > 0, 'rim sparks fly in 3D');
  }
  if (process.env.SHOOT_CAPTURE_LIGHTS && mobile) {
    await page.waitForTimeout(260);
    await page.screenshot({path:path.join(out,'perfect-bucket.png')});
    await banner.waitFor({state:'hidden'});
    await simulate('swish',true,4);
    await page.waitForTimeout(380);
    await page.screenshot({path:path.join(out,'signature-fire.png')});
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  try {
    const reduced = await simulate('swish',true);
    assert.equal(reduced.title,'PERFECT');
    await page.locator('#pauseBtn').click();
    assert.equal(await banner.getAttribute('hidden'),'');
    await page.locator('#pause [data-action="resume"]').click();
  } finally {
    await page.emulateMedia({reducedMotion:'no-preference'});
  }
  // 炸裂特效开关：从暂停菜单关掉后，进球只有一行小字和篮筐小光，没有大标题、边缘光和 3D 光柱；选择会记住
  await page.locator('#pauseBtn').click();
  await page.locator('#pauseFxBtn').click();
  assert.equal(await page.locator('#pauseFxBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => localStorage.getItem('shoot.bigFx')), 'false');
  await page.locator('#pause [data-action="resume"]').click();
  const plain = await simulate('swish',true,5);
  assert.deepEqual([plain.made, plain.hidden, plain.flash, plain.hoop], [true, true, null, 0]);
  if (plain.tier !== 'min') assert.ok(plain.particles > 0 && plain.particles < perfect.particles, `plain particles ${plain.particles}`);
  assert.match(await page.locator('#popups .pop.made').textContent(), /完美空心/);
}

async function targetMs(page) {
  return page.evaluate(async () => {
    const s = window.__shoot.app.shooter;
    const { CHARGE_SCALE } = await import('/js/control.js');
    return s.fill * CHARGE_SCALE * Math.pow(s.target, 1 / 1.25) * 1000;
  });
}

async function assertStartVisible(page, selector, listSelector = null) {
  // Read before click() can scroll the off-screen control into view.
  assert.ok(await page.locator(selector).evaluate((el, list) => {
    const r = el.getBoundingClientRect();
    const screen = el.closest('.screen');
    const below = list ? document.querySelector(list).getBoundingClientRect().top : innerHeight;
    return screen.scrollTop === 0 && r.top >= 0 && r.left >= innerWidth / 2
      && r.bottom <= below && r.right <= innerWidth && r.height >= 44;
  }, listSelector), selector + ' must be visible at the top right');
}

async function run(viewport, label) {
  const ctx = await browser.newContext(viewport);
  await veteran(ctx);
  const page = await ctx.newPage();
  watch(page, label);
  const requestedEffects = [];
  page.on('request', request => {
    if (/\/audio\/(?:arena-fx|court-|speaker-check)/.test(request.url())) requestedEffects.push(new URL(request.url()).pathname);
  });
  await page.addInitScript(() => {
    // The obsolete all-sound preference must not suppress the retained music.
    try { localStorage.setItem('shoot.sound', 'false'); } catch { /* utility pages */ }
    const Audio = window.AudioContext || window.webkitAudioContext;
    window.audioCheck = { scheduled: 0, running: false, media: [], samples: [] };
    const mediaProto = HTMLMediaElement.prototype;
    const play = mediaProto.play;
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement && !window.audioCheck.media.includes(this)) window.audioCheck.media.push(this);
      return play.call(this);
    };
    if (!Audio) return;
    const orig = Audio.prototype.createOscillator;
    Audio.prototype.createOscillator = function () {
      if (this.state === 'running') window.audioCheck.running = true;
      window.audioCheck.scheduled++;
      return orig.call(this);
    };
    // Shot sounds are the only stereo buffers; the drum noise is mono.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.numberOfChannels === 2) window.audioCheck.samples.push({ duration: this.buffer.duration, offset: args[1] });
      return start.apply(this, args);
    };
  });
  // Software GPU on hosted CI: keep the CSS viewport unchanged while
  // lowering the drawing buffer, so physics/audio checks exercise gameplay.
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show', { timeout: 20000 });
  await page.screenshot({ path: path.join(out, `${label}-1-home.png`) });
  await peek(page, `${label}-home`);

  // 三分大赛
  await page.click('[data-action="contest"]');
  await page.waitForSelector('#select.show');
  if (viewport.isMobile) {
    await page.waitForFunction(() => window.audioCheck.media.some(a =>
      a.src.includes('arena-loop-v3.mp3') && !a.paused && a.currentTime > 0.15), null, {timeout: 15000});
    assert.equal(await page.evaluate(() => window.audioCheck.scheduled), 0);
  } else {
    await page.waitForFunction(() => window.audioCheck.running && window.audioCheck.scheduled >= 4, null, {timeout: 10000});
  }
  await page.screenshot({ path: path.join(out, `${label}-2-select.png`) });
  await page.locator('.shooter-card').first().click();
  await page.waitForSelector('#money.show');
  await assertStartVisible(page, '[data-action="money-go"]', '#moneyPlayer');
  await page.screenshot({ path: path.join(out, `${label}-3-money.png`) });
  await page.click('[data-action="money-go"]');
  await page.waitForSelector('#board.show');
  await assertStartVisible(page, '#boardStart', '#boardList');
  await page.screenshot({ path: path.join(out, `${label}-4-board.png`) });
  await page.click('#boardStart');
  await page.waitForFunction(() => window.__shoot.app.game && window.__shoot.app.game.started, null, { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(out, `${label}-5-play.png`) });

  // Dispatch a full pointer sequence in one browser task: software WebGL on
  // a busy runner can otherwise time out before the next CDP message.
  if (viewport.hasTouch) {
    const sequence = await page.evaluate(async () => {
      const { readSwipe } = await import('/js/swipe.js');
      const g = window.__shoot.app.game;
      const touch = document.getElementById('touch');
      const mark = document.getElementById('reticle');
      const send = (type, props) => touch.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, button: 0, pointerType: 'touch', ...props,
      }));
      const finger = {pointerId: 1, clientX: 150, clientY: 330, isPrimary: true};
      send('pointerdown', finger);
      const started = g.holding;
      const charging = document.getElementById('meter').dataset.phase === 'rise';
      const reticleShown = mark.classList.contains('show');
      const seed = g.biasSample;
      const low = readSwipe(g.swipe,performance.now()/1000 + .9);
      const origin = [g.aimX, g.aimY];
      send('pointerup', {...finger, pointerId: 2, isPrimary: false});
      const ignoredSecondFinger = g.holding;
      send('pointermove', {...finger, clientX: innerWidth-4, clientY: innerHeight-4});
      const bothAxes = g.aimX > origin[0] && g.aimY < origin[1];
      const noRimClamp = g.aimX > 4 && g.aimY < -4 && g.holding;
      send('pointerup', {...finger, clientX: innerWidth-4, clientY: innerHeight-4});
      return {started, charging, reticleShown, ignoredSecondFinger, bothAxes, noRimClamp,
        aimOnly: !low.active && low.power > 0 && low.power < .06,
        preservedBias: g.biasSample === seed, attempts: g.round.attempts, holding: g.holding};
    });
    assert.deepEqual(sequence, {started: true, charging: true, reticleShown: true,
      ignoredSecondFinger: true, bothAxes: true, noRimClamp: true, aimOnly: true,
      preservedBias: true, attempts: 0, holding: false});
    const samples = await page.evaluate(() => {
      const g = window.__shoot.app.game;
      const touch = document.getElementById('touch');
      const end = performance.now();
      function sample(type, i, batch = []) {
        const e = new PointerEvent(type, {
          bubbles: true, button: 0, pointerType: 'touch', pointerId: 7, isPrimary: true,
          clientX: 140 + i, clientY: 430 - 14 * i,
        });
        Object.defineProperty(e, 'timeStamp', { value: end - (6 - i) * 18 });
        if (batch.length) Object.defineProperty(e, 'getCoalescedEvents', { value: () => batch });
        return e;
      }
      return [false, true].map(combined => {
        touch.dispatchEvent(sample('pointerdown', 0));
        const moves = Array.from({length: 5}, (_, i) => sample('pointermove', i + 1));
        if (!combined) for (const e of moves) touch.dispatchEvent(e);
        touch.dispatchEvent(sample('pointermove', 6, combined ? moves : []));
        const state = [g.aimX, g.aimY, g.swipe.active, g.swipe.power];
        touch.dispatchEvent(sample('pointercancel', 6));
        return state;
      });
    });
    assert.equal(samples[0][2], true);
    assert.deepEqual(samples[0], samples[1], 'separate and coalesced input must aim the same');
  }
  // Flight guide must update in the visible HUD, never intercept input,
  // and disappear on cancellation without consuming or rerolling the ball.
  const guideCheck = await page.evaluate(async (mobile) => {
    const g = window.__shoot.app.game;
    const guide = document.querySelector('#aimArc');
    const path = document.querySelector('#aimArcPath');
    const fire = (type, x, y) => document.querySelector('#touch').dispatchEvent(new PointerEvent(type, {
      bubbles: true, button: 0, pointerId: 10, isPrimary: true,
      pointerType: mobile ? 'touch' : 'mouse', clientX: x, clientY: y,
    }));
    const afterFrames = async (check) => {
      for (let i = 0; i < 20; i++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (check()) return true;
        if (!g.holding) break;
      }
      return false;
    };
    fire('pointerdown', 150, 360);
    const {aimX:x, aimY:y, biasSample:seed} = g;
    const visible = await afterFrames(() => guide.classList.contains('show'));
    const initialArc = path.getAttribute('d');
    const ignoresPointer = getComputedStyle(guide).pointerEvents === 'none';
    fire('pointermove', 225, 357);
    const updated = await afterFrames(() => path.getAttribute('d') !== initialArc);
    // Cancel directly in this browser task. A screenshot or more protocol
    // round-trips here could let the real desktop hold expire on a slow CI VM.
    window.dispatchEvent(new Event('blur'));
    return {x,y,visible,initialArc,ignoresPointer,updated,
      hidden:!guide.classList.contains('show'), sameSeed:g.biasSample === seed, attempts:g.round.attempts};
  }, Boolean(viewport.hasTouch));
  assert.ok(Math.abs(guideCheck.x) <= .12 && guideCheck.y <= -.22 && guideCheck.y > -.56);
  assert.match(guideCheck.initialArc, /^M-?\d+ -?\d+L/);
  assert.deepEqual(
    [guideCheck.visible, guideCheck.ignoresPointer, guideCheck.updated, guideCheck.hidden, guideCheck.sameSeed, guideCheck.attempts],
    [true,true,true,true,true,0]);
  await page.locator('#pauseBtn').click();
  await page.waitForSelector('#pause.show');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#pause:not(.show)', {state:'hidden'});
  // 走表的比赛先数三下：时间停着，这时再暂停能回到暂停页
  const counting = await page.evaluate(() => {
    const g = window.__shoot.app.game;
    const count = document.getElementById('countdown');
    const shown = (id) => document.getElementById(id).classList.contains('show');
    const click = (sel) => document.querySelector(sel).click();
    click('#pauseBtn');
    if (!shown('pause')) click('#pauseBtn');
    const left = g.round.timeLeft;
    click('#pause [data-action="resume"]');
    const during = [count.textContent, g.paused, shown('pause')];
    click('#pauseBtn');
    const again = [count.textContent, g.paused, shown('pause')];
    click('#pause [data-action="resume"]');
    return { during, again, frozen: g.round.timeLeft === left };
  });
  assert.deepEqual(counting, { during: ['3', true, false], again: ['', true, true], frozen: true });
  await page.waitForFunction(() => !window.__shoot.app.game.paused, null, {timeout: 6000});
  const before = await page.evaluate(() => {
    const remaining = window.__shoot.app.game.round.timeLeft;
    const until = performance.now() + 350;
    while (performance.now() < until) { /* simulate a long frame */ }
    return remaining;
  });
  await page.waitForFunction(t => window.__shoot.app.game.round.timeLeft < t - 0.28, before, {timeout: 4000});
  const portrait = await page.locator('#hudPortrait .photo-portrait').boundingBox();
  assert.ok(portrait && portrait.width >= 40 && portrait.height >= 40);
  // 投 3 个球
  const t = await targetMs(page);
  for (let i = 0; i < 3; i += 1) {
    await page.waitForFunction(() => {
      const g = window.__shoot.app.game;
      return g && performance.now() / 1000 >= g.readyAt;
    }, null, { timeout: 5000 });
    await hold(page, i === 0 ? 70 : t);
    if (i === 0) {
      await page.waitForTimeout(450);
      await peek(page, `${label}-flight`);
      await page.screenshot({ path: path.join(out, `${label}-6-flight.png`) });
    }
  }
  // 等 3 个球都落定。CI 使用软件渲染，按物理状态等，不按固定时长等。
  await page.waitForFunction(() => {
    const r = window.__shoot.app.game.round;
    return r.attempts >= 3 && r.results.filter((x) => x.made !== null).length >= 3;
  }, null, { timeout: 20000 }).catch(() => {});
  const st = await page.evaluate(() => {
    const r = window.__shoot.app.game.round;
    return { attempts: r.attempts, resolved: r.results.filter((x) => x.made !== null).length, score: r.score };
  });
  console.log(label, 'after 3 shots', st);
  if (st.attempts !== 3) throw new Error(`expected 3 attempts, got ${st.attempts}`);
  if (st.resolved !== 3) throw new Error(`expected 3 resolved shots, got ${st.resolved}`);

  assert.ok(await page.locator('#staminaBar').evaluate(el => el.value < 100));

  if (viewport.hasTouch) {
    const sweep = async (expire) => page.evaluate(async (expire) => {
      const {game:g} = window.__shoot.app;
      const {readSwipe} = await import('/js/swipe.js');
      const touch = document.getElementById('touch');
      const leg = 25;
      const now = performance.now();
      const send = (type,x,y,step) => {
        const e = new PointerEvent(type,{
          bubbles:true,cancelable:true,button:0,pointerType:'touch',pointerId:4,clientX:x,clientY:y,isPrimary:true,
        });
        Object.defineProperty(e,'timeStamp',{value:now-(7-step)*leg});
        touch.dispatchEvent(e);
      };
      send('pointerdown', 150, 433, 0);
      const activeAim = g.aimX;
      for(let i=1;i<=6;i++) send('pointermove',150+4*i,433-13*i,i);
      const power = readSwipe(g.swipe,now/1000);
      const flyBefore=g.flying.length;
      if (expire) g.swipe.lastLift -= 1.18;
      send('pointerup',174,355,7);
      const f = g.flying.at(-1);
      return { power:power.power, charged:power.active, attempts:g.round.attempts,
        flew:g.flying.length>flyBefore, aimed:!expire && f?.aimX > activeAim + .6,
        hint: document.getElementById('feedback').textContent, release:document.getElementById('meter').dataset.release };
    }, expire);
    // Let the synthetic history fall strictly after readyAt.
    await page.waitForTimeout(225);
    const shot = await sweep(false);
    assert.ok(shot.charged && shot.power>.44 && shot.power<1, JSON.stringify(shot));
    assert.equal(shot.attempts,4);
    assert.equal(shot.flew,true);
    assert.equal(shot.aimed,true);
    await page.waitForFunction(() => {
      const g = window.__shoot.app.game;
      return g.camT >= 1 && g.readyAt + .23 <= performance.now()/1000;
    });
    const timeout = await sweep(true);
    assert.equal(timeout.attempts,5);
    assert.equal(timeout.flew,false);
    assert.equal(timeout.hint,'蓄力超时 · 下一球');
    assert.equal(timeout.release,'timeout');
  }

  // 快进到时间结束
  await page.evaluate(() => {
    window.__shoot.app.game.round.timeLeft = 0.2;
  });
  await page.waitForSelector('#roundEnd.show', { timeout: 8000 });
  await page.screenshot({ path: path.join(out, `${label}-7-end.png`) });
  // 出手节奏：每一球都画在带子上，并给一句建议
  const report = await page.evaluate(() => ({
    shown: !document.getElementById('endReport').hidden,
    dots: document.querySelectorAll('#endReport circle').length,
    logged: window.__shoot.app.game.shotLog.filter((s) => !s.timeout).length,
    timeouts: window.__shoot.app.game.shotLog.filter((s) => s.timeout).length,
    summary: document.querySelector('#endReport [data-report-count]').textContent,
    advice: document.querySelector('#endReport [data-report-advice]').textContent,
  }));
  assert.ok(report.shown && report.dots === report.logged && report.dots >= 3 && report.advice.length > 5, JSON.stringify(report));
  assert.equal(/超时/.test(report.summary), report.timeouts > 0, JSON.stringify(report));
  await page.locator('#endReport').scrollIntoViewIfNeeded();
  await peek(page, `${label}-end`);
  await page.keyboard.press('Enter');
  await page.waitForSelector('#board.show');
  await page.screenshot({ path: path.join(out, `${label}-8-r1.png`) });

  // 自由练习
  await page.evaluate(() => document.querySelector('[data-action="back-home"], [data-action="contest"]'));
  // Software GPU on hosted CI: keep the CSS viewport unchanged while
  // lowering the drawing buffer, so physics/audio checks exercise gameplay.
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show', { timeout: 20000 });
  assert.equal(await page.locator('#soundBtn, #audioTestBtn, #pauseAudioTestBtn').count(),0);
  await page.evaluate(async () => {
    window.readAudioStatus = (await import('/js/audio.js')).getAudioStatus;
  });
  await page.locator('#musicBtn').click();
  assert.equal(await page.locator('#musicBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => window.readAudioStatus().music), 'disabled');
  await page.locator('#musicBtn').click();
  assert.equal(await page.locator('#musicBtn').getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => window.readAudioStatus().music === 'playing');
  assert.equal(await page.evaluate(() => window.readAudioStatus().effects), 'ready');
  await page.locator('#sfxBtn').click();
  assert.equal(await page.locator('#sfxBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => window.readAudioStatus().effects), 'disabled');
  assert.equal(await page.evaluate(() => window.readAudioStatus().music), 'playing', 'the two switches are independent');
  await page.locator('#sfxBtn').click();
  assert.equal(await page.evaluate(() => window.readAudioStatus().effects), 'ready');
  await page.click('[data-action="practice"]');
  await page.locator('.shooter-card[data-shooter="dirk"]').click();
  await page.waitForFunction(() => window.__shoot.app.game && window.__shoot.app.game.kind === 'practice');
  await page.waitForTimeout(600);
  const t2 = await targetMs(page);
  await hold(page, t2);
  assert.equal(await page.evaluate(() => window.__shoot.app.game.practiceShots), 1);
  await checkMeter(page, Boolean(viewport.hasTouch));
  await checkScoreFx(page, Boolean(viewport.hasTouch));
  // Restart through the UI to clear the prior ball, so a real bounce cannot
  // restart the same clip while the fixture is measuring its attack.
  await page.locator('#pauseBtn').click();
  await page.locator('#pause [data-action="restart"]').click();
  assert.equal(await page.evaluate(() => window.__shoot.app.game.flying.length), 0);
  // All four real contacts must be heard.
  await page.evaluate(async () => {
    window.audioCheck.samples.length = 0;
    window.contactsAt = Date.now();
    const { createBall, BOARD_Z, BALL_R, RIM_H, RIM_R, RIM_TUBE } = await import('/js/shot.js');
    const { app, world } = window.__shoot;
    const g = app.game;
    const contacts = [
      [{x:.50,y:3.4,z:BOARD_Z+BALL_R+.002},{x:0,y:0,z:-5}],
      [{x:2,y:BALL_R+.002,z:4},{x:0,y:-5,z:0}],
      [{x:RIM_R+BALL_R+RIM_TUBE+.002,y:RIM_H,z:0},{x:-3,y:0,z:0}],
      [{x:0,y:RIM_H+.002,z:0},{x:0,y:-5,z:0}],
    ];
    window.checkedContacts = [];
    for (const [p, v] of contacts) {
      const f = {slot:world.launch('regular',p),shot:{practice:true,type:'regular',points:0},
        phys:createBall(p,v),decided:true,acc:0,evIdx:0,life:0};
      g.flying.push(f);
      window.checkedContacts.push(f);
    }
  });
  await page.waitForFunction(() => ['board','floor','rim','net'].every((key,i) =>
    window.checkedContacts[i].phys.events.slice(0,window.checkedContacts[i].evIdx).some(e=>e.type===key)
  ),null,{timeout:12000});
  if (viewport.isMobile) {
    await page.waitForFunction(() => {
      const { court } = window.readAudioStatus();
      const heard = (...keys) => keys.some(key => court[key].lastAudible >= window.contactsAt);
      return heard('board') && heard('swish') && heard('rim', 'rimSoft') && heard('bounce', 'bounceSoft');
    }, null, {timeout:12000});
  }
  const sound = await page.evaluate(() => ({
    status: window.readAudioStatus(), urls: window.audioCheck.media.map(a=>a.src),
    samples: window.audioCheck.samples,
  }));
  assert.equal(sound.status.music, 'playing');
  assert.equal(sound.status.effects, 'ready');
  assert.ok(sound.urls.every(url=>/arena-loop-v3|court-/.test(url)));
  if (!viewport.isMobile) {
    assert.ok(new Set(sound.samples.map(s => s.duration)).size >= 3 && sound.samples.length >= 4, JSON.stringify(sound.samples));
    assert.ok(sound.samples.every(s => s.offset > .1 && s.offset < .2), 'playback starts at the attack: ' + JSON.stringify(sound.samples));
  }
  assert.equal(new Set(requestedEffects).size, 6, requestedEffects.join());
  assert.ok(requestedEffects.every(url => /court-.*-v2\.mp3$/.test(url)), requestedEffects.join());
  assert.equal(await page.locator('#stamina').isVisible(), false);
  await page.locator('#practiceSpots button').nth(2).click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(out, `${label}-9-practice-deep.png`) });
  await peek(page, `${label}-practice`);
  // 结束练习：小结里有每个点位的命中
  await page.evaluate(() => {
    const { app, resolveShot } = window.__shoot;
    for (const [spotKey, made] of [[2, true], [2, true], [2, false], [0, true], [5, false]]) {
      app.game.practiceShots += 1;
      resolveShot(app.game, { shot: { practice: true, type: 'regular', points: 0, spotKey }, phys: { made } });
    }
  });
  await page.locator('#practiceEndBtn').click();
  await page.waitForSelector('#jumpEnd.show', { timeout: 8000 });
  assert.equal(await page.locator('#jumpEndPhase').innerText(), '自由练习');
  assert.equal(await page.locator('#jumpEndCourt .spot').count(), 3);
  assert.equal(await page.locator('#jumpEnd [data-action="jump-menu"]').innerText(), '换个射手');
  await peek(page, `${label}-practice-end`);
  await page.locator('#jumpAgain').click();
  await page.waitForFunction(() => window.__shoot.app.game?.kind === 'practice' && !window.__shoot.app.game.over);
  await page.goto(base + 'audio-check/');
  const check = page.locator('audio');
  assert.equal(await check.count(),7);
  assert.match(await check.first().getAttribute('src'), /arena-loop-v3\.mp3$/);
  await ctx.close();
}

// Drive the real tournament result transitions with deterministic round outcomes.
async function resultStory() {
  const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 320, height: 568 } });
  await veteran(context);
  const page = await context.newPage();
  watch(page, 'result-story');
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  async function finish(kind, shots, rival) {
    await page.waitForFunction(k => window.__shoot.app.game?.kind === k && window.__shoot.app.game.started, kind);
    await page.evaluate(({ shots, rival }) => {
      const { app } = window.__shoot;
      const g = app.game;
      for (let i = 0; i < shots; i++) g.round.resolve(g.round.take(), true);
      if (g.kind === 'qualifying') app.contest.field.filter(e => !e.me).forEach((e, i) => { e.r1 = rival + i; });
      if (g.kind === 'final') app.contest.finalOrder.filter(e => !e.me).forEach(e => { e.r2 = g.round.score; });
      g.round.timeLeft = 0;
      g.round.over = g.over = true;
      g.endAt = performance.now() / 1000 - .01;
    }, { shots, rival });
    await page.waitForSelector('#roundEnd.show');
  }
  const mood = selector => page.locator(selector).getAttribute('data-mood');
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show');
  assert.equal(await page.locator('#homeLineup .home-star').count(), 4);
  await page.locator('#home [data-action="contest"]').click();
  assert.equal(await page.locator('.shooter-card').count(), 12);
  assert.deepEqual(await page.locator('.shooter-card').evaluateAll(cards => cards.slice(0, 4).map(c => c.dataset.shooter)), ['curry', 'jordan', 'kobe', 'lebron']);
  assert.equal(await page.locator('#rosterFilters').evaluate(el => el.open), false);
  assert.match(await page.locator('.shooter-card[data-shooter="curry"] .shooter-edition').innerText(), /2015–16.*金州勇士.*#30/s);
  await page.screenshot({ path: path.join(out, 'peak-popular-phone.png'), animations: 'disabled' });
  const more = page.locator('#rosterMore');
  await more.click();
  assert.equal(await page.locator('.shooter-card').count(), 24, 'initial lineup should be paged for mobile');
  const search = page.locator('#rosterSearch');
  for (const [query, id, version] of [['LeBron', 'lebron', 'v6'], ['Ray Allen', 'allen', 'v4'], ['Lillard', 'lillard', 'v4'], ['Quentin Richardson', 'richardson', 'v4']]) {
    await search.fill(query);
    await page.locator(`[data-shooter="${id}"] .photo-portrait`).scrollIntoViewIfNeeded();
    await page.waitForFunction(({ id, version }) => {
      const image = document.querySelector(`[data-shooter="${id}"] .photo-portrait img`);
      return image?.complete && image.naturalWidth === 160 && image.getAttribute('src') === `/portraits/${version}/${id}.webp`;
    }, { id, version });
  }
  await page.locator('#rosterFilters summary').click();
  await page.locator('#rosterChampions').check();
  await page.locator('#rosterEras [data-era="classic"]').click();
  await search.fill('Hornacek');
  assert.equal(await page.locator('.shooter-card').count(), 1);
  assert.equal(await page.locator('.shooter-card[data-shooter="hornacek"] .team-mark').count(), 1);
  assert.match(await page.locator('.shooter-card .shooter-years').innerText(), /1998.*2000/);
  await page.locator('.shooter-card .photo-portrait').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const img = document.querySelector('[data-shooter="hornacek"] .photo-portrait img');
    return img?.complete && img.naturalWidth === 160 && img.getAttribute('src') === '/portraits/v1/hornacek.webp';
  });
  await page.locator('#rosterEras [data-era="2000s"]').click();
  await search.fill('斯杜加科维奇');
  const peja = page.locator('.shooter-card[data-shooter="peja"]');
  assert.equal(await page.locator('.shooter-card').count(), 1);
  assert.match(await peja.locator('.shooter-years').innerText(), /2002.*2003/);
  await peja.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const img = document.querySelector('[data-shooter="peja"] .photo-portrait img');
    return img?.complete && img.naturalWidth === 160 && img.getAttribute('src') === '/portraits/v1/peja.webp';
  });
  assert.ok(await page.locator('#select').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: path.join(out, 'historical-roster-phone.png'), animations: 'disabled' });
  await peja.click();
  assert.equal(await page.evaluate(() => window.__shoot.app.shooter.id), 'peja');
  assert.match(await page.locator('#moneyPlayer .money-edition').innerText(), /2003–04.*国王.*#16/);
  await page.locator('#moneyReferences summary').click();
  assert.ok(await page.locator('#peakSourceList a').count() >= 1);
  await page.locator('[data-action="money-go"]').click();
  await page.locator('#boardStart').click();
  await finish('qualifying', 27, 6);
  assert.equal(await mood('#endResult'), 'record');
  assert.equal(await page.locator('#endScore').innerText(), '40');
  assert.equal(await page.locator('#endRacks li').count(), 7);
  assert.match(await page.locator('#endLine').innerText(), /27 球/);
  assert.ok(await page.locator('#endNext').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await page.screenshot({ path: path.join(out, 'result-record-phone.png') });
  await peek(page, 'record');
  await page.locator('#endNext').click();
  assert.equal(await mood('#boardResult'), 'advance');
  await page.locator('#boardBtns [data-action="board-next"]').click();
  await page.locator('#boardStart').click();
  await finish('final', 9, 0);
  await page.locator('#endNext').click();
  assert.equal(await mood('#boardResult'), 'tie');
  assert.equal(await page.locator('.board-list .winner').count(), 0, 'a regulation tie must not award the trophy');
  await page.locator('#boardStart').click();
  await finish('finalTie', 27, 0);
  await page.locator('#endNext').click();
  assert.equal(await mood('#boardResult'), 'champion');
  assert.match(await page.locator('#boardLineup .ticket-copy b').innerText(), /佩贾/);
  assert.equal(await page.locator('#boardLineup .ticket-mark .team-mark').count(), 1);
  assert.equal(await page.locator('.board-list .winner.me').count(), 1);
  assert.match(await page.locator('#boardSub').innerText(), /加赛决出/);
  assert.equal(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('shoot.titles')))[0]), 1);
  assert.match(await page.locator('#boardBadges').innerText(), /三分王/);
  await page.waitForTimeout(500);
  await peek(page, 'champion', 'disabled');
  await page.screenshot({ path: path.join(out, 'result-champion-phone.png') });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('#boardResult .result-confetti').evaluate(el => getComputedStyle(el).animationName), 'none');
  const shooter = await page.evaluate(() => [window.__shoot.app.shooter.id, window.__shoot.app.moneyRack]);
  const replay = page.locator('#boardBtns [data-action="rematch"]');
  assert.ok(await replay.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  await replay.click();
  assert.equal(await page.locator('#boardResult').isVisible(), false);
  assert.deepEqual(await page.evaluate(() => [window.__shoot.app.shooter.id, window.__shoot.app.moneyRack]), shooter);
  await page.locator('#boardStart').click();
  await finish('qualifying', 1, 8);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.locator('#endNext').click();
  assert.equal(await mood('#boardResult'), 'close');
  assert.match(await page.locator('#boardTitle').innerText(), /未晋级/);
  assert.equal(await page.locator('.board-list .winner.me').count(), 0);
  assert.ok(await page.locator('#board').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.screenshot({ path: path.join(out, 'result-qualifying-loss-landscape.png') });
  await page.locator('#boardBtns [data-action="board-next"]').click();
  assert.equal(await mood('#boardResult'), 'close');
  assert.match(await page.locator('#boardResult [data-result-caption]').innerText(), /首轮成绩/);
  assert.equal(await page.locator('.board-list .winner.me').count(), 0);
  // Bests belong to the difficulty they were shot on.
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show');
  assert.match(await page.locator('#homeBest').innerText(), /轻松最佳 40 分 · 佩贾.* · 1 次夺冠/);
  await page.locator('#honorsBtn').click();
  await page.waitForSelector('#honors.show');
  assert.match(await page.locator('#honorStats').innerText(), /1 次/);
  assert.match(await page.locator('#honorTitles').innerText(), /佩贾[\s\S]*夺冠 1 次/);
  assert.equal(await page.locator('#honorBadges .badge').count(), 18);
  assert.ok(await page.locator('#honorBadges .badge.on').count() >= 3);
  assert.match(await page.locator('#honorBests').innerText(), /40 分/);
  assert.ok(await page.locator('#honors').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.waitForTimeout(400);
  await peek(page, 'honors', 'disabled');
  await page.locator('#honors').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await peek(page, 'honors-bottom');
  await page.locator('#honors [data-action="back-home"]').click();
  await page.locator('#diffSeg [data-diff="hard"]').click();
  assert.match(await page.locator('#homeBest').innerText(), /硬核难度还没有成绩/);
  await page.locator('#home [data-action="contest"]').click();
  await page.locator('#rosterSearch').fill('斯杜加科维奇');
  assert.equal(await page.locator('.shooter-card[data-shooter="peja"] .shooter-best').count(), 0);
  await page.evaluate(() => { document.querySelector('#diffSeg [data-diff="easy"]').click(); });
  await page.locator('#rosterSearch').fill('');
  await page.locator('#rosterSearch').fill('斯杜加科维奇');
  assert.match(await page.locator('.shooter-card[data-shooter="peja"] .shooter-best').innerText(), /轻松最佳 40 分/);
  assert.ok(await page.locator('#select').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await peek(page, 'records');
  await context.close();
}

// 跳投练习：选点位 → 出手 → 比赛里换点位 → 结算；60 秒挑战和环游世界走到结算页
async function jumpStory() {
  const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 320, height: 568 } });
  await veteran(context);
  const page = await context.newPage();
  watch(page, 'jump');
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show', { timeout: 20000 });
  await page.click('#home [data-action="jump"]');
  await page.locator('.shooter-card[data-shooter="curry"]').click();
  await page.waitForSelector('#jump.show');
  await assertStartVisible(page, '#jump [data-action="jump-go"]');
  await page.locator('#jumpModes [data-jm="free"]').click();
  assert.equal(await page.locator('#jumpCourt .spot').count(), 16);
  await page.locator('#jumpCourt [data-spot="relbow"]').click();
  assert.equal(await page.evaluate(() => window.__shoot.app.jumpSpot), 'relbow');
  assert.equal(await page.locator('#jumpCourt .spot.on').getAttribute('data-spot'), 'relbow');
  await page.screenshot({ path: path.join(out, 'jump-1-menu-phone.png') });
  await page.click('#jump [data-action="jump-go"]');
  await page.waitForFunction(() => window.__shoot.app.game?.kind === 'jump' && window.__shoot.app.game.started);
  const setup = await page.evaluate(() => {
    const g = window.__shoot.app.game;
    return { phase: g.jumpShooter.releasePhase, jump: g.jumpShooter.motion.jump, spot: g.jump.spotId,
      meter: document.getElementById('meter').classList.contains('jump'), bar: document.getElementById('jumpBar').classList.contains('show') };
  });
  assert.ok(setup.phase > 0.9 && setup.jump >= 0.34, JSON.stringify(setup));
  assert.equal(setup.spot, 'relbow');
  assert.ok(setup.meter && setup.bar);
  await page.waitForTimeout(500);
  await hold(page, 760);
  assert.equal(await page.evaluate(() => window.__shoot.app.game.practiceShots), 1);
  await page.waitForFunction(() => window.__shoot.app.game.jump.shots === 1, null, { timeout: 8000 });
  await page.locator('#jumpPick').click();
  assert.equal(await page.locator('#jumpPicker').isVisible(), true);
  assert.equal(await page.evaluate(() => window.__shoot.app.game.picker), true);
  // 键盘也能选点位：回车等于点一下
  await page.locator('#jumpPickerCourt [data-spot="logo"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => window.__shoot.app.game.jump.spotId), 'logo');
  // 点过 HUD 按钮后，空格是投篮，不是再点一次按钮
  assert.equal(await page.evaluate(() => document.activeElement?.closest?.('#hud button') ?? null), null);
  await page.locator('#jumpPick').click();
  await page.locator('#jumpPickerCourt [data-spot="top3"]').click();
  assert.equal(await page.locator('#jumpPicker').isVisible(), false);
  assert.equal(await page.evaluate(() => window.__shoot.app.game.jump.spotId), 'top3');
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(out, 'jump-2-play-phone.png') });
  await peek(page, 'jump-play');
  await page.locator('#jumpEndBtn').click();
  await page.waitForSelector('#jumpEnd.show', { timeout: 6000 });
  assert.match(await page.locator('#jumpEndPhase').innerText(), /自由跳投/);
  await page.screenshot({ path: path.join(out, 'jump-3-end-phone.png') });
  await peek(page, 'jump-end');

  // 60 秒挑战：直接把时钟拨到 0，看结算
  await page.click('#jumpEnd [data-action="jump-menu"]');
  await page.waitForSelector('#jump.show');
  await page.locator('#jumpModes [data-jm="clock"]').click();
  await page.click('#jump [data-action="jump-go"]');
  await page.waitForFunction(() => window.__shoot.app.game?.kind === 'jump' && window.__shoot.app.game.started && window.__shoot.app.game.jump.startedAt > 0, null, { timeout: 8000 });
  await page.evaluate(() => { window.__shoot.app.game.jump.clockEnd = performance.now() / 1000 - 0.01; });
  await page.waitForSelector('#jumpEnd.show', { timeout: 6000 });
  assert.match(await page.locator('#jumpEndPhase').innerText(), /60 秒挑战/);

  // 环游世界：10 站都投进就结束，用时进结算
  await page.click('#jumpEnd [data-action="jump-menu"]');
  await page.waitForSelector('#jump.show');
  await page.locator('#jumpModes [data-jm="world"]').click();
  assert.equal(await page.locator('#jumpCourt .spot').count(), 10);
  await page.screenshot({ path: path.join(out, 'jump-4-world-menu-phone.png') });
  await page.click('#jump [data-action="jump-go"]');
  await page.waitForFunction(() => window.__shoot.app.game?.kind === 'jump' && window.__shoot.app.game.started && window.__shoot.app.game.jump.startedAt > 0, null, { timeout: 8000 });
  assert.equal(await page.evaluate(() => window.__shoot.app.game.jump.spotId), 'rbase');
  await page.evaluate(() => {
    const { app, resolveShot } = window.__shoot;
    const g = app.game;
    for (let i = 0; i < 10; i++) {
      resolveShot(g, { shot: { jump: true, practice: true, type: 'regular', points: 0, spotId: g.jump.spotId }, phys: { made: true } });
    }
  });
  await page.waitForSelector('#jumpEnd.show', { timeout: 6000 });
  assert.match(await page.locator('#jumpEndUnit').innerText(), /秒/);
  assert.equal(await page.locator('#jumpEndCourt .spot').count(), 10);
  await context.close();
}

// 小屏上的规则页能滑到底；倒计时中退出不留尾巴；显卡上下文丢了能暂停再恢复；
// 模块下载失败时给重试按钮。
async function robustStory() {
  const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 320, height: 568 } });
  await veteran(context);
  const page = await context.newPage();
  watch(page, 'robust');
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const modules = [];
  page.on('request', (r) => { if (r.url().includes('/js/') || r.url().includes('/vendor/')) modules.push(r.url()); });
  await page.goto(base + '?dpr=.65');
  await page.waitForSelector('#home.show', { timeout: 20000 });
  const files = modules.map((u) => u.split('?')[0]);
  assert.equal(new Set(files).size, files.length, 'no module is downloaded twice');

  for (const size of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    await page.setViewportSize(size);
    await page.locator('#rulesBtn').click();
    await page.waitForSelector('#rules.show');
    await peek(page, `rules-${size.width}`);
    const reach = await page.evaluate(() => {
      const screen = document.getElementById('rules');
      const top = document.querySelector('#rules h2').getBoundingClientRect().top;
      screen.scrollTop = screen.scrollHeight;
      return { top, bottom: document.querySelector('#rules .btn').getBoundingClientRect().bottom, height: innerHeight };
    });
    assert.ok(reach.top >= 0 && reach.bottom <= reach.height, JSON.stringify(reach));
    await page.locator('#rules [data-action="back-home"]').click();
  }
  await page.setViewportSize({ width: 320, height: 568 });

  await page.click('#home [data-action="jump"]');
  await page.locator('.shooter-card[data-shooter="dirk"]').click();
  await page.locator('#jumpModes [data-jm="clock"]').click();
  await page.click('#jump [data-action="jump-go"]');
  await page.locator('#pauseBtn').click();
  await page.locator('#pause [data-action="quit"]').click();
  await page.waitForTimeout(2600);
  assert.deepEqual(await page.evaluate(() => [window.__shoot.app.game, document.getElementById('countdown').textContent]), [null, '']);
  await page.click('#home [data-action="practice"]');
  await page.locator('.shooter-card[data-shooter="dirk"]').click();
  await page.waitForFunction(() => window.__shoot.app.game?.kind === 'practice');
  await page.evaluate(() => {
    window.__lose = window.__shoot.world.renderer.getContext().getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.waitForSelector('#pause.show', { timeout: 5000 });
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForFunction(() => !window.__shoot.world.renderer.getContext().isContextLost());
  await page.locator('#pause [data-action="resume"]').click();
  await page.waitForTimeout(900);
  const lit = await page.evaluate(() => {
    const { world } = window.__shoot;
    world.render();
    const gl = world.renderer.getContext();
    const px = new Uint8Array(4 * 64);
    let sum = 0;
    for (let i = 1; i < 8; i += 1) {
      gl.readPixels(0, Math.floor(gl.drawingBufferHeight * i / 8), 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      sum += px.reduce((a, b, k) => a + (k % 4 === 3 ? 0 : b), 0);
    }
    return { sum, calls: world.renderer.info.render.calls };
  });
  assert.ok(lit.sum > 2000 && lit.calls > 20, `the arena comes back after a lost context ${JSON.stringify(lit)}`);
  await peek(page, 'restored');
  await context.close();

  const broken = await browser.newContext({ viewport: { width: 390, height: 780 } });
  const lost = await broken.newPage();
  await lost.route('**/js/arms.js', (route) => route.abort());
  await lost.goto(base);
  await lost.waitForSelector('#bootRetry:not([hidden])', { timeout: 10000 });
  assert.match(await lost.locator('#loading .loading-text').textContent(), /没加载成功/);
  // 老浏览器认不出新语法：说清楚要换浏览器
  const old = await broken.newPage();
  await old.route('**/js/arms.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'a ???= 1;' }));
  await old.goto(base);
  await old.waitForSelector('#bootRetry:not([hidden])', { timeout: 10000 });
  assert.match(await old.locator('#loading .loading-text').textContent(), /版本太旧/);
  await peek(lost, 'boot-failed');
  // 没有 WebGL：保留“换浏览器”的说明，不被通用提示盖掉
  const plain = await broken.newPage();
  await plain.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
    apply: (fn, self, args) => (/webgl/.test(args[0]) ? null : Reflect.apply(fn, self, args)) }); });
  await plain.goto(base);
  await plain.waitForFunction(() => /3D 画面/.test(document.querySelector('#loading .loading-text').textContent), null, { timeout: 10000 });
  await plain.waitForTimeout(300);
  assert.match(await plain.locator('#loading .loading-text').textContent(), /打不开 3D 画面/);
  await broken.close();
}

// 第一次玩：上场前先热身，按每一球给一句提示，投进两球自动上场；第二次不再出现
async function coachStory() {
  for (const [label, options] of [['phone', { ...devices['iPhone 13'], viewport: { width: 320, height: 568 } }], ['desktop', { viewport: { width: 1280, height: 760 } }]]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    watch(page, `coach-${label}`);
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await page.goto(base + '?dpr=.65');
    await page.waitForSelector('#home.show', { timeout: 20000 });
    await page.click('#home [data-action="contest"]');
    await page.locator('.shooter-card').first().click();
    await page.click('[data-action="money-go"]');
    await page.click('#boardStart');
    await page.waitForSelector('#coach:not([hidden])');
    const line = () => page.locator('#coachLine').textContent();
    assert.match(await line(), label === 'phone' ? /往上划/ : /鼠标或空格/);
    assert.equal(await page.locator('#practiceBar').isVisible(), false);
    await page.waitForTimeout(700);
    await peek(page, `coach-${label}`);
    const resolve = (made, entry) => page.evaluate(({ made, entry }) => {
      const { app, resolveShot } = window.__shoot;
      resolveShot(app.game, { shot: { practice: true, type: 'regular', points: 0 }, phys: { made }, entry });
    }, { made, entry });
    await resolve(false, { timing: -3, grade: 'veryEarly', fall: 0, centered: true, x: 0, y: 0 });
    assert.match(await line(), label === 'phone' ? /力道小了/ : /松早了/);
    await resolve(true, { timing: 0, grade: 'perfect', fall: 0, centered: true, x: 0, y: 0 });
    assert.match(await line(), /再进一球/);
    await resolve(true, { timing: 0, grade: 'perfect', fall: 0, centered: true, x: 0, y: 0 });
    assert.match(await line(), /学会了/);
    await page.waitForFunction(() => window.__shoot.app.game?.kind === 'qualifying', null, { timeout: 8000 });
    assert.equal(await page.locator('#coach').isVisible(), false);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('shoot.career')).made), 0, 'warm-up balls are not counted');
    if (label === 'phone') {
      // 横屏比赛画面，顺便看转屏后站姿高度跟着换
      await page.waitForFunction(() => window.__shoot.app.game.started, null, { timeout: 8000 });
      const upright = await page.evaluate(() => window.__shoot.app.game.camPos.y);
      await page.setViewportSize({ width: 667, height: 375 });
      await page.waitForFunction((y) => Math.abs(window.__shoot.app.game.camPos.y - y) > .005, upright, { timeout: 4000 });
      await page.waitForTimeout(500);
      const apart = await page.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        return [box('stamina').bottom <= box('hudDots').top, box('hudDots').bottom <= box('hudSpot').top];
      });
      assert.deepEqual(apart, [true, true], 'stamina, ball dots and the spot name do not overlap in landscape');
      await peek(page, 'landscape-contest');
      await page.setViewportSize({ width: 320, height: 568 });
    }
    await page.locator('#pauseBtn').click();
    await page.locator('#pause [data-action="quit"]').click();
    await page.click('#home [data-action="practice"]');
    await page.locator('.shooter-card').first().click();
    await page.waitForFunction(() => window.__shoot.app.game?.kind === 'practice');
    assert.equal(await page.locator('#coach').isVisible(), false, 'only once');
    if (label === 'phone') {
      await page.setViewportSize({ width: 667, height: 375 });
      await page.waitForTimeout(500);
      await peek(page, 'landscape-practice');
      await page.locator('#practiceEndBtn').click(); // 一球没投：直接回首页
      await page.waitForSelector('#home.show');
      await peek(page, 'landscape-home');
    }
    await context.close();
  }
}

// 每日挑战：四种玩法各固定一天，从首页走到结算；过关后首页和本周格子都亮
async function dailyStory() {
  const { dailySpec, dayNumber } = await import('../../public/js/daily.js');
  const { SHOOTERS } = await import('../../public/js/shooters.js');
  const ids = SHOOTERS.map((s) => s.id);
  const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 320, height: 568 } });
  await veteran(context);
  const page = await context.newPage();
  watch(page, 'daily');
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
  const today = dayNumber();
  for (const [i, mode] of ['contest', 'quick', 'clock', 'world'].entries()) {
    let day = today;
    while (dailySpec(day, ids).mode !== mode) day += 1;
    const spec = dailySpec(day, ids);
    // 昨天、前天都过了关：今天再过一次就是连续三天
    await page.addInitScript(({ at, last }) => {
      const real = Date.now;
      const shift = at - real();
      Date.now = () => real() + shift;
      if (last && !sessionStorage.getItem('seeded' + last)) {
        localStorage.setItem('shoot.daily', JSON.stringify({ days: {}, last, streak: 2, bestStreak: 2 }));
        sessionStorage.setItem('seeded' + last, '1');
      }
    }, { at: day * 86400000, last: day - 1 });
    await page.goto(base + '?dpr=.65');
    await page.waitForSelector('#home.show', { timeout: 20000 });
    assert.match(await page.locator('#dailyBtn').innerText(), /连续 2 天/);
    if (!i) await peek(page, 'daily-home');
    await page.locator('#dailyBtn').click();
    await page.waitForSelector('#daily.show');
    assert.equal(await page.locator('#dailyGoals li').count(), 3);
    assert.equal(await page.locator('#dailyWeek li').count(), 7);
    assert.ok(await page.locator('#daily').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await assertStartVisible(page, '#daily [data-action="daily-go"]');
    if (!i) await peek(page, 'daily-page', 'disabled');
    await page.click('#daily [data-action="daily-go"]');
    await page.waitForFunction(() => window.__shoot.app.game?.daily && window.__shoot.app.game.started, null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => window.__shoot.app.shooter.id), spec.shooter);
    assert.match(await page.locator('#hudTarget').innerText(), mode === 'world' ? /40 秒内 ★★★/ : /再得 \d+ 分 ★/);
    const overlap = await page.evaluate(() => {
      const box = (q) => document.querySelector(q).getBoundingClientRect();
      const [t, l, r] = [box('#hudTarget'), box('.hud-score'), box('.hud-time')];
      return document.getElementById('hud').classList.contains('no-dots') && (t.left < l.right || t.right > r.left);
    });
    assert.equal(overlap, false, `${mode}：顶上的目标提示压住了得分或时间框`);
    if (mode !== 'quick') await peek(page, `daily-${mode}`);
    const jump = mode === 'clock' || mode === 'world';
    await page.evaluate((mode) => {
      const { app, resolveShot } = window.__shoot;
      const g = app.game;
      const at = performance.now() / 1000;
      if (mode === 'clock') { g.jump.score = 50; g.jump.clockEnd = at - .01; return; }
      if (mode === 'world') {
        g.jump.startedAt = at - 30;
        for (let k = 0; k < 10; k += 1) resolveShot(g, { shot: { jump: true, practice: true, type: 'regular', points: 0, spotId: g.jump.spotId }, phys: { made: true } });
        return;
      }
      for (let k = 0; k < 20; k += 1) g.round.resolve(g.round.take(), true);
      g.round.timeLeft = 0;
      g.round.over = g.over = true;
      g.endAt = at - .01;
    }, mode);
    await page.waitForSelector(jump ? '#jumpEnd.show' : '#roundEnd.show', { timeout: 8000 });
    const result = page.locator(jump ? '#jumpEndDaily' : '#endDaily');
    assert.match(await result.innerText(), /★★[★☆][\s\S]*连续 3 天/);
    if (!i) assert.match(await page.locator('#endBadges').innerText(), /三天不断/);
    if (!i || mode === 'clock') await peek(page, `daily-end-${mode}`, 'disabled');
    await page.click(jump ? '#jumpEnd [data-action="jump-menu"]' : '#endDailyBack');
    await page.waitForSelector('#daily.show');
    assert.equal(await page.locator('#dailyWeek .today.on').count(), 1);
    await page.click('#daily [data-action="daily-go"]');
    await page.waitForFunction(() => window.__shoot.app.game?.daily);
    await page.locator('#pauseBtn').click();
    await page.locator('#pause [data-action="restart"]').click();
    assert.equal(await page.evaluate(() => window.__shoot.app.game.daily.day), day, 'restart keeps the challenge');
    await page.locator('#pauseBtn').click();
    await page.locator('#pause [data-action="quit"]').click();
    assert.match(await page.locator('#dailyBtn').innerText(), /★★[\s\S]*连续 3 天/);
    // 普通比赛不带挑战
    await page.click('#home [data-action="jump"]');
    await page.locator('.shooter-card').first().click();
    await page.click('#jump [data-action="jump-go"]');
    assert.equal(await page.evaluate(() => [window.__shoot.app.game.daily, document.getElementById('hudTarget').textContent].join()), ',');
  }
  await context.close();
}

try {
  if (process.env.SHOOT_RESULTS_ONLY !== '1') {
    await run({ ...devices['iPhone 13'], viewport: { width: 320, height: 568 } }, 'phone');
    await run({ viewport: { width: 1280, height: 760 } }, 'desktop');
  }
  await resultStory();
  await jumpStory();
  await robustStory();
  await coachStory();
  await dailyStory();
} finally {
  for (const [name, data] of shots) console.log(`SHOT ${name} ${data}`);
  await browser.close();
  server.close();
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('smoke ok');
