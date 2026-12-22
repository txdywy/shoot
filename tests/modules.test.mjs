import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { moduleGraph, withPreloads } from '../scripts/preload.mjs';

const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');

test('every module is requested under one address, so nothing downloads or runs twice', () => {
  const addresses = new Map();
  for (const { url, file, from } of moduleGraph()) {
    if (!addresses.has(file)) addresses.set(file, { url, from });
    assert.equal(url, addresses.get(file).url, `${file} is imported differently by ${from} and ${addresses.get(file).from}`);
  }
  assert.ok(addresses.size > 25);
});

test('index.html preloads the whole module graph (npm run preload keeps it fresh)', () => {
  assert.equal(withPreloads(html), html);
});

test('every file under public/js is reachable from the entry', () => {
  const used = new Set(moduleGraph().map((e) => e.file));
  for (const name of fs.readdirSync(new URL('../public/js/', import.meta.url))) {
    if (name !== 'main.js') assert.ok(used.has(`js/${name}`), `${name} is never imported`);
  }
});

test('every button on the page does something', () => {
  const main = fs.readFileSync(new URL('../public/js/main.js', import.meta.url), 'utf8');
  for (const [tag] of html.matchAll(/<button\b[^>]*>/g)) {
    const action = tag.match(/data-action="([^"]+)"/)?.[1];
    const id = tag.match(/ id="([^"]+)"/)?.[1];
    // 成组的按钮（难度、年代、玩法）由外层统一处理
    if (/data-(diff|era|jm)=|onclick=/.test(tag)) continue;
    assert.ok(action ? main.includes(`a === '${action}'`) : id && main.includes(`'${id}'`), `nothing handles ${tag}`);
  }
});
