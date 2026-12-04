import { photoPortraitAsset } from './photo-portraits.js';
import { peakProfile } from './peak-profile.js';
import { eyeDrawingFor } from './face-models.js';

// Same proportions across the set, but facial structure and styling are taken
// from each chosen season's individually documented reference, not from palette families.
const JAW = {
  oval: 'M20 33Q19 15 40 14Q60 13 61 32L59 45Q56 58 48 63Q40 69 31 63Q23 58 21 46Z',
  long: 'M22 30Q22 14 40 13Q57 12 58 29L57 46Q54 59 48 65L40 69L32 65Q24 58 23 46Z',
  round: 'M19 33Q18 14 40 13Q62 12 62 33L60 46Q57 60 48 63Q39 67 31 63Q21 57 20 44Z',
  square: 'M20 31Q20 14 39 13Q61 12 61 31L60 45Q59 54 52 61L46 65H34L27 61Q20 53 20 45Z',
  wide: 'M18 31Q18 14 39 12Q62 11 63 31L62 46Q59 57 52 62L45 66H35L27 62Q19 55 19 44Z',
  taper: 'M20 29Q21 12 40 12Q59 12 60 29L59 40Q56 53 50 59L44 65Q40 68 36 65L29 60Q23 54 22 43Z',
};
const HAIR = {
  buzz: 'M20 32Q18 15 27 12Q34 8 41 9Q52 9 57 15Q63 20 60 32L56 29L55 23Q53 20 48 19L31 20Q25 23 24 29Z',
  side: 'M19 33Q16 22 21 17Q20 10 32 9Q42 6 53 11Q62 16 61 31L57 33L53 24L48 21Q36 27 28 21Q22 26 23 33Z',
  crop: 'M20 33Q17 22 22 15Q28 10 37 10Q47 8 55 13Q62 18 61 31L57 32L54 24L49 21L31 22L27 26L24 33Z',
  curls: 'M20 34Q16 28 20 24Q16 18 23 15Q22 9 29 10Q31 4 37 8Q42 3 46 8Q52 5 55 11Q62 10 62 18Q67 22 61 31L57 32L54 25Q50 20 47 23Q42 24 39 21Q35 24 31 22Q26 25 24 33Z',
  flat: 'M20 34L18 23L21 10Q27 7 40 8Q53 8 58 12L62 24L60 33L56 30L53 23L29 23L25 28L24 33Z',
  part: 'M19 35Q16 21 20 16Q18 10 29 9Q39 3 47 9Q58 8 62 17Q64 24 60 35L56 33L53 24L48 20Q38 24 28 20Q23 24 24 34Z',
  wave: 'M19 35Q15 25 19 20Q15 13 23 12Q26 5 34 9Q38 4 46 8Q52 6 57 12Q65 15 63 23L60 35L56 32L52 23Q47 25 42 22Q37 25 32 21Q27 25 24 24L23 34Z',
  long: 'M19 35Q14 27 18 20Q15 11 25 12Q29 4 37 8Q44 4 51 9Q60 10 63 19Q67 26 60 38L56 34L52 24L46 21Q40 25 33 22Q25 26 24 37Z',
  braids: 'M20 34Q18 19 24 13Q28 10 34 11Q40 6 45 9Q55 8 60 18L61 32L57 32L54 24L46 20L34 20L26 25L24 33Z',
  twists: 'M19 34Q14 23 20 18Q18 12 24 12Q22 5 29 7Q32 3 36 7Q40 2 45 6Q50 3 54 10Q60 10 61 17Q65 20 61 32L57 32L54 24L49 20L44 21L31 22L26 27L24 34Z',
  fade: 'M20 32L19 23Q21 12 32 10Q39 8 48 11Q58 13 61 23L60 32L56 30Q55 25 51 22L29 22Q24 25 24 32Z',
};
const BEARD = {
  stubble: 'M25 48Q32 58 39 59Q48 59 56 49L53 59Q48 65 40 66Q31 64 27 59Z',
  goatee: 'M33 49Q40 45 47 49L46 51Q40 49 34 51ZM34 56Q40 59 47 55L47 61Q41 66 35 61Z',
  mustache: 'M29 49Q34 45 39 47L42 47Q47 45 52 50L50 52Q44 50 41 51Q36 50 31 52Z',
  short: 'M25 46Q30 54 35 54L37 57Q41 59 46 55L50 55Q53 53 57 46Q56 57 52 61L46 65Q39 68 33 65L28 60Q24 55 25 46ZM33 48Q40 45 47 49L46 51Q40 48 34 51Z',
  full: 'M22 44Q27 50 32 53L36 55Q41 59 47 53Q54 50 59 43Q59 53 56 60L52 67Q41 75 31 69Q22 63 22 44ZM30 48Q39 42 50 49L48 52Q40 47 32 51Z',
  chin: 'M29 56Q40 62 51 55L49 61Q46 67 41 68Q33 67 29 56Z',
};
const BROWS = {
  straight: 'M26.5 35l10-1m7.5 0 10 1',
  arched: 'M27 35q4-4 9.5-1m7.5 0q5.5-3 10 1',
  heavy: 'M26 34.5q5-2.5 11 .5m7 0q6-3 11-.5',
};
const NOSES = { small: 'M40 41l-1.3 4 2.3 1.2', medium: 'M40 40l-2.2 6q2.5 2.2 5 .3', wide: 'M40 40l-2 5q-4 3 1 3.6h2q4-.1 2-2.7', long: 'M40 39l-2.9 8 1.3 1.3 3.6 .3' };
const hex = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const svgPath = (value, fallback) => typeof value === 'string' && value.length <= 700 && /^[mlhvcsqtaz0-9 ,.+\-]+$/iu.test(value) ? value : fallback;
const asNumber = (value) => /^\d{1,2}$/u.test(String(value)) ? String(value) : '';
const choose = (table, key, fallback) => Object.hasOwn(table, key) ? table[key] : fallback;
const mix = (color, to, degree) => {
  const num = Number.parseInt(color.slice(1), 16);
  return '#' + [16, 8, 0].map((shift, i) => Math.round(((num >> shift) & 255) * (1 - degree) + to[i] * degree).toString(16).padStart(2, '0')).join('');
};
const shape = (d, color) => `<path d="${d}" fill="${color}"/>`;
const line = (d, color, width = 1.6) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const ink = '#2c2026';
const moods = new Set(['ready', 'made', 'miss', 'hot']);
const readyMouth = {
  curry: 'M33.5 51.5q5.4 4.5 13.5-.3', peja: 'M33.5 52.4q4.8-.4 8.3 .2l4.7-.5',
  hornacek: 'M34 53.3q4.5-2.2 11.8 .2', jordan: 'M33 52q5.7 .9 14-.4',
  kobe: 'M34 52q5.8 2 11.3-1.7', bird:'M32.5 52q4.3 3.5 13.6-.2',
  dirk:'M33 51.3q4.8 4 13.6 .1', lebron:'M33.8 52.4q6.7-1.1 12.2 .4',
  durant:'M34 52.2q5.8 1 12.2-.3', harden:'M33.4 50.8q6.4 3.2 13.1 0',
  miller:'M34.3 52.1q4.8 3.6 12.1-.5', nash:'M33.3 51.8q6.2 4.5 13.2-.4',
};

// The eyes stay readable in a 32px scoreboard badge. Outer corners, sclera,
// iris outline, pupils and highlights are separate shapes, not enlarged dots.
export function portraitEyes(id, mood, ink, browInk) {
  const [space, y, width, aperture, tilt, iris, irisSize] = eyeDrawingFor(id);
  const soft = mood === 'made' ? 1.04 : mood === 'miss' ? .89 : 1;
  const h = +(aperture * soft).toFixed(3);
  const open = Math.min(irisSize * 1.07, h * .8);
  return [-1, 1].map(side => {
    const w = +(width * (side < 0 ? .985 : 1.015)).toFixed(3);
    const x = +(40 + side * space).toFixed(2);
    const look = -tilt * .045 + (mood === 'miss' ? .32 : 0);
    const angle = side * tilt;
    const specular = mood === 'hot' ? '#fff0b0' : '#fffaf4';
    const pupil = mood === 'hot' ? open * .61 : open * .66;
    const path = `M${-w},0 C${(-w*.78).toFixed(2)},${(-h*1.32).toFixed(2)} ${(w*.52).toFixed(2)},${(-h*1.68).toFixed(2)} ${w},-.25 C${(w*.53).toFixed(2)},${(h*1.02).toFixed(2)} ${(-w*.56).toFixed(2)},${(h*1.1).toFixed(2)} ${-w},0 Z`;
    const lid = `M${-w},0 C${(-w*.78).toFixed(2)},${(-h*1.32).toFixed(2)} ${(w*.52).toFixed(2)},${(-h*1.68).toFixed(2)} ${w},-.25`;
    return `<g data-eye="${side < 0 ? 'left' : 'right'}" transform="translate(${x} ${y}) rotate(${angle})">
      <path data-sclera d="${path}" fill="#fff6ed" stroke="${browInk}" stroke-opacity=".52" stroke-width=".68" stroke-linejoin="round"/>
      <circle data-iris cx="${look.toFixed(2)}" cy="-.5" r="${open.toFixed(2)}" fill="${iris}"/>
      ${dot(+look.toFixed(2), -.59, +pupil.toFixed(2), '#211e27')}
      ${dot(+(look-.88).toFixed(2), -1.52, .92, specular)}${dot(+(look+.85).toFixed(2), .48, .32, '#ffe0c1')}
      ${line(lid, browInk, 1.08)}
    </g>`;
  }).join('');
}

export function fallbackPortraitMarkup(shooter, mood = 'ready') {
  const p = peakProfile(shooter);
  const face = p?.face || {};
  const kind = moods.has(mood) ? mood : 'ready';
  const skin = hex(face.skin, hex(shooter?.look?.skin, '#9a6243'));
  const hairInk = hex(face.hairColor, '#2c2530');
  const [j, a, t] = p?.colors || [];
  const jersey = hex(j, hex(shooter?.colors?.base, '#24476d'));
  const accent = hex(a, hex(shooter?.colors?.accent, '#efbb63'));
  const text = hex(t, hex(shooter?.colors?.text, '#fff5dd'));
  const shadow = mix(skin, [105, 68, 82], .18);
  const sun = mix(skin, [255, 231, 207], .46);
  const lip = mix(skin, [138, 62, 80], .32);
  const strand = mix(hairInk, [218, 147, 99], .28);
  const body = svgPath(face.jawPath, choose(JAW, face.head, JAW.oval));
  const cut = svgPath(face.hairPath, choose(HAIR, face.hair, ''));
  const peja = shooter?.id === 'peja';
  const hornacek = shooter?.id === 'hornacek';
  const detail = String(face.detail || '').toLowerCase();
  const hairTrace = !cut ? line('M26 25q8-11 19-10', sun, 1.5)
    : /braid|辫/u.test(face.hair || '') ? line('M25 24q3-10 9-11m-3 12q3-10 9-12m-2 12q3-10 9-11m-1 11q5-6 8-6', strand, 1.1)
      : /curls|twists|wave/u.test(face.hair || '') ? line('M23 19q3-4 6-3m1-3q4-3 7-1m3-2q4-2 7 1m2 0q5 1 7 4', strand, 1.35)
        : /side|part|long/u.test(face.hair || '') ? line('M23 21q7-10 16-8m-10 8q9-6 17-8m3 1q7 2 10 7', strand, 1.2)
          : line('M25 20q10-7 22-5m-17 5q10-5 21-2', strand, 1.15);
  const backHair = face.hair === 'long' || face.hair === 'braids'
    ? shape('M21 20Q16 22 16 35L15 52l-3 9 6 4 7-8 32-2 3 9 7 1-5-13 2-18Q63 23 57 19Z', hairInk) : '';
  const beard = svgPath(face.beardPath, choose(BEARD, face.beard, ''));
  const band = { white: '#fff5e9', black: '#302b34', team: accent }[face.band];
  const happy = kind === 'made';
  const hot = kind === 'hot';
  const sad = kind === 'miss';
  const eyebrow = sad ? 'M25 34q7-1 12-6m6 0q5 5 12 6' : hot ? 'M25 30l12 3m6 0 12-3'
    : hornacek ? 'M25 33q5-2 11 0m8 0q4-2 11 0'
      : peja ? 'M25 32q5-3 12-.3m6 0q6-3 12 .3' : choose(BROWS, face.brows, BROWS.arched);
  const eyes = portraitEyes(shooter?.id, kind, ink, mix(hairInk, [46, 37, 42], .58));
  const quietEyebrow = !sad && !hot && !peja && !hornacek;
  const gap = /gap|门牙|齿缝/u.test(detail);
  const mouth = happy || hot ? shape('M32 50Q39 53 49 49Q46 58 40 58Q34 58 32 50Z', ink) +
    shape('M34 51Q39 53 47 51L45 54Q40 56 36 54Z', '#fff2dd') +
    (gap ? line('M40 53v1.4', ink, .9) : '')
    : line(sad ? 'M34 55q5-5 12-1' : choose(readyMouth, shooter?.id, 'M34 52q5 3 12-.6'), lip, 1.55);
  const cheeks = /freckle|雀斑/u.test(detail)
    ? dot(28, 45, .6, lip) + dot(30, 46.8, .5, lip) + dot(50.5, 45, .55, lip) + dot(53, 46.6, .55, lip) : '';
  const ear = /earring|耳环|耳钉|耳饰/u.test(detail) ? dot(60.3, 44, 1.45, '#ffe6b3') : '';
  const crease = /cheek|颧骨|颊骨|锋利/u.test(detail) ? line('M25 46l4 2m22 0 4-2', shadow, 1.1) : '';
  const nose = hornacek ? 'M40 40l-2.75 6.4q-.4 2.05 2.1 2.4l2.2-.1'
    : peja ? 'M40 40l-2.0 5.8-1.1 1.35q2.6 1.9 5.1 .1' : choose(NOSES, face.nose, NOSES.medium);
  const bounceBlush = happy ? mix(skin, [223, 110, 125], .27) : mix(skin, [207, 127, 130], .15);
  const logoTone = mix(jersey, [11, 20, 47], .5);
  const ep = /80|19[89]/.test(p?.season || '') ? 2.5 : 1.25;
  const detailEffects = hot ? shape('M10 51l4-10 1 5 5-2-3 6 2 6-4-3-3 4zm54-15 3-8 2 4 4-2-3 6 2 5-5-3-3 4Z', '#ffb755')
    : happy ? shape('m13 29 2-5 2 5 5 2-5 2-2 5-2-5-5-2zm55 12 1.5-4 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5z', '#ffd984') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" aria-hidden="true" focusable="false" data-portrait-mood="${kind}">
    <rect x="1" y="1" width="78" height="78" rx="17" fill="${logoTone}"/>
    <path d="M3 50Q40 78 77 44V73Q76 78 70 78H10Q3 78 3 70Z" fill="${jersey}" opacity=".29"/>
    <path d="M10 49Q4 19 29 9Q55-3 71 20Q77 30 70 49" fill="none" stroke="${accent}" opacity=".37" stroke-width="1.05"/>
    ${dot(13, 19, 1.25, accent)}${dot(69, 23, .95, accent)}
    ${detailEffects}${backHair}
    <path d="M12 78l3-8q4-5 15-8l4-6h12l4 6q10 2 15 8l3 8z" fill="${jersey}" stroke="${accent}" stroke-width=".8"/>
    ${line('M15 76q5-10 16-12m18 0q10 2 16 12', accent, ep)}
    ${shape('M33 56h14l2 9q-9 9-18 0Z', shadow)}${line('M31 66q9 8 18 0', accent, 2)}
    <text x="41" y="76.5" dominant-baseline="auto" text-anchor="middle" fill="${text}" font-size="6.1" font-family="system-ui,sans-serif" font-weight="900">${asNumber(p?.number || shooter?.number)}</text>
    <ellipse cx="21" cy="41" rx="3.6" ry="5.8" fill="${shadow}"/><ellipse cx="59" cy="41" rx="3.6" ry="5.8" fill="${shadow}"/>
    <path data-complexion d="${body}" fill="${skin}" stroke="${ink}" stroke-width="1.55"/>
    ${shape('M55 29q5 9 2 18-2 13-13 17-5 2-7 0 12-4 14-18 2-11 0-16 1-2 4-1z', shadow)}
    ${line('M25 30q2-9 10-12', sun, 1.25)}
    <ellipse cx="29.4" cy="46.1" rx="3.9" ry="2.15" fill="${bounceBlush}"/><ellipse cx="50.9" cy="46.2" rx="3.7" ry="2.1" fill="${bounceBlush}"/>
    ${line('M26.8 45.3q2-1.4 4.7-.5m17.5 0q2.5-1 4.3 .4', sun, .9)}
    ${cut ? shape(cut, hairInk) : ''}${hairTrace}
    ${band ? shape('M20 24q20-5 40 0l-1 6q-18-4-38 0Z', band) + line('M22 26q18-4 36 0', '#f8dfc4', .7) : ''}
    ${beard ? ('<g opacity="' + (face.beard === 'stubble' ? '.4' : '.94') + '">' + shape(beard, hairInk) + '</g>') : ''}
    <g transform="translate(0 ${quietEyebrow ? -2 : 0})">${line(eyebrow, hairInk, face.brows === 'heavy' ? 1.9 : 1.55)}</g>${eyes}
    ${line(nose, mix(skin,[130,64,72],.35), 1.38)}${crease}${cheeks}${ear}${mouth}
  </svg>`;
}

// Illustrated face files are allocated at build time, never fetched from the reference sites.
export function portraitMarkup(shooter, mood = 'ready', { eager = false } = {}) {
  const kind = moods.has(mood) ? mood : 'ready';
  const asset = photoPortraitAsset(shooter?.id, kind);
  if (!asset) return fallbackPortraitMarkup(shooter, kind);
  const jersey = hex(peakProfile(shooter)?.colors?.[0], '#24476d');
  return `<span class="photo-portrait" role="presentation" aria-hidden="true" data-portrait-mood="${kind}" style="--portrait-team:${jersey}">
    <img src="${asset}" width="160" height="160" loading="${eager ? 'eager' : 'lazy'}" decoding="async" alt="" draggable="false" />
  </span>`;
}
