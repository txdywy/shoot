import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOOTERS } from '../public/js/shooters.js';
import { portraitEyes, fallbackPortraitMarkup } from '../public/js/portraits.js';
import { eyeDrawingFor } from '../public/js/face-models.js';
import { withPeakLook } from '../public/js/peak-profile.js';

test('each of 43 illustrated players gets an individual open-eye drawing across moods', () => {
  const profiles = new Set();
  for (const player of SHOOTERS) {
    const brief = eyeDrawingFor(player.id);
    assert.ok(brief[2] >= 6 && brief[3] >= 3.9, player.id);
    profiles.add(brief.join('|'));
    for (const mood of ['ready', 'made', 'miss', 'hot']) {
      const svg = fallbackPortraitMarkup(player, mood);
      assert.equal((svg.match(/data-sclera/g) || []).length, 2, player.id + ' ' + mood);
      assert.equal((svg.match(/data-iris/g) || []).length, 2);
      assert.doesNotMatch(svg, /NaN|undefined/);
    }
  }
  assert.equal(profiles.size, SHOOTERS.length);
  assert.notEqual(portraitEyes('peja','ready','#111','#222'), portraitEyes('hornacek','ready','#111','#222'));
});

test('Peja and Hornacek are separately calibrated light complexions, not a reused skin or eye shape', () => {
  const [peja, jeff] = ['peja','hornacek'].map(id=>withPeakLook(SHOOTERS.find(p=>p.id===id)));
  assert.equal(peja.look.skin, '#efc1a7');
  assert.equal(jeff.look.skin, '#f1cbb3');
  assert.match(fallbackPortraitMarkup(peja), /data-complexion[^>]+fill="#efc1a7"/u);
  assert.match(fallbackPortraitMarkup(jeff), /data-complexion[^>]+fill="#f1cbb3"/u);
  const ring = /data-eye="left" transform="translate\(([^)]+)\) rotate\(([^)]+)\)/u;
  assert.notDeepEqual(ring.exec(fallbackPortraitMarkup(peja)).slice(1), ring.exec(fallbackPortraitMarkup(jeff)).slice(1));
});
