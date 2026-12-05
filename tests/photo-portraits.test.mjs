import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { SHOOTERS } from '../public/js/shooters.js';
import { portraitMarkup } from '../public/js/portraits.js';
import { photoPortraitAsset, photoPortraitReferences } from '../public/js/photo-portraits.js';

const revisions = new Map([['lebron', 'v6'], ['allen', 'v4'], ['lillard', 'v4'], ['richardson', 'v4']]);

test('43 athletes have real-photo provenance and distinct, local, small transparent game portraits', () => {
  assert.equal(Object.keys(photoPortraitReferences).length, SHOOTERS.length);
  const seen = new Set();
  let total = 0;
  for (const shooter of SHOOTERS) {
    assert.equal(new URL(photoPortraitReferences[shooter.id].url).protocol, 'https:');
    const url = photoPortraitAsset(shooter.id);
    assert.equal(url, `/portraits/${revisions.get(shooter.id) ?? 'v1'}/${shooter.id}.webp`);
    const data = readFileSync(new URL('../public' + url, import.meta.url));
    assert.match(data.subarray(0,16).toString('ascii'), /^RIFF....WEBPVP8X/s);
    assert.ok(data[20] & 0x10, shooter.id + ' alpha channel');
    assert.equal(data.readUIntLE(24,3)+1, 160);
    assert.equal(data.readUIntLE(27,3)+1, 160);
    assert.ok(data.length < 16000, shooter.id + ' file weight');
    total += data.length;
    seen.add(createHash('sha256').update(data).digest('hex'));
    const html = portraitMarkup(shooter);
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, / loading="lazy" decoding="async" alt=""/);
    assert.ok(html.includes(`src="${url}"`));
    assert.doesNotMatch(html, /https:|data-iris|data-sclera/);
  }
  assert.equal(seen.size, SHOOTERS.length);
  assert.ok(total < 450_000, 'roster transfer budget');
});

test('Curry has four photo-redrawn expressions, vivid game modes use no remote assets', () => {
  const curry = SHOOTERS.find(s => s.id === 'curry');
  const paths = ['ready', 'made', 'miss', 'hot'].map(mood => {
    const asset = photoPortraitAsset('curry', mood);
    const html = portraitMarkup(curry, mood, { eager: true });
    assert.ok(html.includes(`data-portrait-mood="${mood}"`));
    assert.ok(html.includes(`src="${asset}"`));
    assert.match(html, /loading="eager"/);
    return asset.split('/').pop();
  });
  assert.equal(new Set(paths).size, 4);
  const filenames = readdirSync(new URL('../public/portraits/v1/', import.meta.url));
  paths.forEach(p => assert.ok(filenames.includes(p)));
  assert.equal(photoPortraitAsset('__proto__'), '');
  assert.equal(photoPortraitAsset('../curry'), '');
  assert.equal(photoPortraitAsset('curry', '__proto__'), '/portraits/v1/curry.webp');
});

test('the four photo-based redraws have correct attribution and immutable URLs', () => {
  assert.equal(readdirSync(new URL('../public/portraits/v3/', import.meta.url)).length, 4);
  assert.deepEqual(readdirSync(new URL('../public/portraits/v4/', import.meta.url)).sort(), ['allen.webp', 'lillard.webp', 'richardson.webp']);
  assert.deepEqual(readdirSync(new URL('../public/portraits/v5/', import.meta.url)), ['lebron.webp']);
  assert.deepEqual(readdirSync(new URL('../public/portraits/v6/', import.meta.url)), ['lebron.webp']);
  for (const id of revisions.keys()) {
    const ref = photoPortraitReferences[id];
    assert.equal(new URL(ref.url).hostname, 'commons.wikimedia.org');
    assert.equal(new URL(ref.licenseUrl).hostname, 'creativecommons.org');
    assert.match(ref.licenseLabel, /^CC BY(?:-SA)? (?:2|4)\.0$/);
    assert.ok(ref.treatment, id);
    const before = readFileSync(new URL(`../public/portraits/v3/${id}.webp`, import.meta.url));
    const updated = readFileSync(new URL(`../public${photoPortraitAsset(id)}`, import.meta.url));
    assert.ok(!updated.equals(before), id);
    for (const mood of ['made', 'miss', 'hot']) assert.equal(photoPortraitAsset(id, mood), photoPortraitAsset(id));
  }
});
