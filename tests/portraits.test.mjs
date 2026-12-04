import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOOTERS } from '../public/js/shooters.js';
import { peakProfile } from '../public/js/peak-profile.js';
import { portraitMarkup } from '../public/js/portraits.js';

const moods = ['ready', 'made', 'miss', 'hot'];

test('each playable star has a distinct portrait even with the same palette', () => {
  const palette = { look: { skin: '#926544' }, colors: { base: '#273159', accent: '#e6b251' } };
  const samePalette = SHOOTERS.map(({ id }) => portraitMarkup({ id, ...palette }));
  assert.equal(new Set(samePalette).size, SHOOTERS.length);
  for (const shooter of SHOOTERS) {
    const portrait = portraitMarkup(shooter);
    const version = peakProfile(shooter);
    assert.ok(portrait.includes(`fill="${version.face.skin.toLowerCase()}"`), shooter.id);
    assert.ok(portrait.includes(`fill="${version.colors[0].toLowerCase()}"`), shooter.id);
  }
});

test('portraits render four distinct accessible-decorative sticker reactions without external assets', () => {
  for (const shooter of SHOOTERS) {
    const svg = moods.map(mood => portraitMarkup(shooter, mood));
    assert.equal(new Set(svg.map(frame => frame.replace(/data-portrait-mood="\w+"/, ''))).size, moods.length);
    svg.forEach((frame, index) => {
      assert.match(frame, new RegExp(`^<svg[^>]+aria-hidden="true" focusable="false" data-portrait-mood="${moods[index]}">`));
      assert.match(frame, /<\/svg>$/);
      assert.doesNotMatch(frame, /<(?:script|style|image|foreignObject)\b|\b(?:href|src|on\w+)\s*=|url\(/i);
    });
  }
});

test('unknown data safely falls back, and palette strings cannot add markup', () => {
  const payload = '#1b1b1b" onload="alert(1)';
  const hostile = { id: '__proto__', colors: { base: payload, accent: payload }, look: { skin: payload } };
  assert.equal(portraitMarkup(hostile, '" onload="'), portraitMarkup(undefined));
  assert.equal(portraitMarkup(SHOOTERS[0], 'calm'), portraitMarkup(SHOOTERS[0], 'ready'));
});
