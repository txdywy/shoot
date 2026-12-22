// 把两次 bench 的 JSON 行结果排成对比表（Markdown），CI 里写进任务摘要。
// 用法：node tests/perf/compare.mjs before.jsonl after.jsonl
import fs from 'node:fs';

const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const [before, after] = process.argv.slice(2).map(read);
const keys = ['avgMs', 'p95Ms', 'maxMs', 'hitches', 'fps', 'calls', 'triangles', 'scriptMsPerFrame', 'layouts', 'styleRecalcs', 'heapMB', 'pixelRatio'];
const loadKeys = ['scriptsReadyMs', 'homeMs', 'scriptRequests', 'scriptKB'];
const lines = ['| 设备 | 指标 | 改动前 | 改动后 |', '| --- | --- | ---: | ---: |'];
for (const label of new Set([...before, ...after].map((r) => r.label))) {
  const b = before.find((r) => r.label === label) || {};
  const a = after.find((r) => r.label === label) || {};
  for (const k of label === 'load' ? loadKeys : keys) lines.push(`| ${label} | ${k} | ${b[k] ?? '–'} | ${a[k] ?? '–'} |`);
}
console.log(lines.join('\n'));
