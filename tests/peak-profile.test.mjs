import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOOTERS } from '../public/js/shooters.js';
import { PEAK_PROFILES } from '../public/js/peak-data.js';
import { peakProfile, withPeakLook } from '../public/js/peak-profile.js';
import { portraitMarkup, fallbackPortraitMarkup } from '../public/js/portraits.js';
import { popularRoster, rosterMatches } from '../public/js/selection.js';

test('all 43 identities have edition-specific head, equipment, jersey and public provenance', () => {
  assert.equal(Object.keys(PEAK_PROFILES).length, SHOOTERS.length);
  for (const s of SHOOTERS) {
    const p = peakProfile(s);
    assert.ok(p, s.id);
    assert.match(p.season, /^(19|20)\d{2}[–-]\d{2}$/u, s.id);
    assert.match(p.number, /^\d{1,2}$/u, s.id);
    assert.match(p.teamCode, /^[A-Z]{3}$/u, s.id);
    assert.ok(['home','road','alternate'].includes(p.jersey), s.id + ' ' + p.jersey);
    assert.ok(p.team && p.uniform && p.face.detail, s.id);
    assert.ok(p.face.hair && p.face.brows && p.face.nose && p.face.head && p.face.band && p.face.beard, s.id);
    assert.equal(p.colors.length, 3);
    for (const color of [...p.colors, p.face.skin, p.face.hairColor]) assert.match(color, /^#[a-f0-9]{6}$/i, s.id);
    assert.ok(p.refs?.length && p.refs.every(r => /^https:\/\//u.test(r.url) && r.label), s.id);
    const shown = withPeakLook(s);
    for (const key of ['id','fill','target','zoneMs','arc','ai','release','motion','form','trait','sweetPower']) assert.equal(shown[key], s[key], s.id+':'+key);
    assert.equal(shown.look.skin, p.face.skin);
    assert.equal(shown.number, p.number);
  }
  assert.equal(new Set(SHOOTERS.map(s => portraitMarkup(s))).size, 43);
});
test('documented era details override the legacy palette and survive mood changes', () => {
  const check = (id, season, team, number) => {
    const p = peakProfile(id);
    assert.deepEqual([p.season, p.teamCode, p.number], [season, team, number]);
    return p;
  };
  const curry = check('curry','2015–16','GSW','30');
  assert.equal(curry.face.hair, 'curls');
  assert.equal(curry.face.beard, 'short');
  assert.equal(curry.face.band, 'none');
  assert.ok(Number.parseInt(curry.face.skin.slice(1,3),16) >= 193);
  assert.equal(check('lebron','2012–13','MIA','6').face.band, 'white');
  assert.equal(check('kobe','2005–06','LAL','8').jersey, 'alternate');
  check('peja','2003–04','SAC','16');
  check('hornacek','1997–98','UTA','14');
  check('lenard','2003–04','DEN','1');
  for (const mood of ['ready','made','miss','hot']) assert.ok(fallbackPortraitMarkup({id:'curry'},mood).includes(curry.face.skin));
});
test('the editorial shelf leads with popular icons but search still spans the full catalogue', () => {
  const catalog = popularRoster(SHOOTERS.map(s=>({...withPeakLook(s),peakSeason:peakProfile(s).season})));
  assert.deepEqual(catalog.slice(0,4).map(s=>s.id),['curry','jordan','kobe','lebron']);
  assert.deepEqual(rosterMatches(catalog,{query:'斯杜加科维奇 2003–04'}).map(s=>s.id),['peja']);
  assert.deepEqual(rosterMatches(catalog,{query:'2015–16 金州勇士'}).map(s=>s.id),['curry']);
  assert.ok(rosterMatches(catalog,{style:'left'}).every(s=>s.shootHand==='left'));
});
