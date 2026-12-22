// 把入口模块的整张依赖图写成 <link rel="modulepreload">，浏览器一次把所有文件要齐，
// 不用等一层解析完才知道下一层要下载什么（原来要来回四五趟，跨境网络上每趟两三百毫秒）。
// 新增或删掉模块以后运行：npm run preload。tests/modules.test.mjs 会检查有没有漏。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const START = '  <!-- 模块预加载：npm run preload 自动生成 -->\n';
const END = '  <!-- /模块预加载 -->\n';

// 返回 [{ url, from }]：每一条 import 实际会请求的地址（带查询串的算不同地址）
export function moduleGraph(entry = 'js/main.js', dir = root) {
  const edges = [];
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.startsWith('vendor/')) continue;
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const [, spec] of source.matchAll(/^(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]/gm)) {
      const [bare, query] = spec.split('?');
      const target = path.posix.join(path.posix.dirname(file), bare);
      edges.push({ url: target + (query ? `?${query}` : ''), file: target, from: file });
      queue.push(target);
    }
  }
  return edges;
}

export function preloadBlock(dir = root) {
  const urls = [...new Set(moduleGraph('js/main.js', dir).map((e) => e.url))].sort((a, b) =>
    // three.js 最大，排第一个先下
    Number(b.startsWith('vendor/')) - Number(a.startsWith('vendor/')) || (a < b ? -1 : 1));
  return START + urls.map((u) => `  <link rel="modulepreload" href="${u}" />\n`).join('') + END;
}

export function withPreloads(html, dir = root) {
  const block = preloadBlock(dir);
  const from = html.indexOf(START);
  if (from >= 0) return html.slice(0, from) + block + html.slice(html.indexOf(END) + END.length);
  return html.replace('</head>', `${block}</head>`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const page = path.join(root, 'index.html');
  fs.writeFileSync(page, withPreloads(fs.readFileSync(page, 'utf8')));
}
