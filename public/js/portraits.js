// Original, inline game sprites. No image, font or network dependency.
const line = (d, color = '#302121', width = 1.8) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, color) => `<path d="${d}" fill="${color}"/>`;
const dot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const defaultHead = 'M22 32Q21 13 40 12Q58 12 59 30L57 45Q56 55 48 61Q40 66 33 61Q24 56 23 46Z';
const hairBlack = '#252126';
const darkBeard = '#302327';
const fade = '#453030';
const features = {
  curry: {
    jaw: 'M22 31Q21 14 40 13Q58 13 59 31L57 45Q55 56 49 60Q39 66 32 60Q25 55 23 45Z',
    hair: shape('M21 32Q19 26 22 22Q20 16 26 16Q27 10 33 12Q38 6 43 10Q49 7 52 13Q59 11 60 19Q63 24 58 33L55 25Q54 20 50 20Q46 23 42 20Q37 22 32 20Q25 23 25 31Z', darkBeard) +
      line('M27 19q3-4 6-2m3-3q4-3 7 0m4 0q4-1 7 3', '#604538', 1.1),
    beard: shape('M24 46Q28 55 34 56L36 53Q39 56 44 54L46 56Q53 54 56 46Q56 57 49 61Q40 67 32 61Q26 58 24 46ZM33 49q7-5 14 0l-2 1q-5-2-10 0Z', darkBeard),
  },
  klay: {
    jaw: 'M21 33Q19 13 39 12Q60 11 60 31L59 46Q58 53 54 57L47 63Q39 67 32 62L25 56Q22 52 21 44Z',
    hair: shape('M21 34L20 26Q18 20 21 18Q21 12 27 13Q29 8 35 10Q39 6 44 10Q51 7 54 12Q62 13 61 25L59 33L56 26Q56 21 52 20L28 21Q24 24 25 30Z', hairBlack) +
      line('M25 17l6-3m5 0 7-2m5 2 6 2', '#554139', 1.2),
    beard: shape('M25 44Q26 50 32 53L34 56Q40 60 47 56L49 53Q55 51 58 44Q59 51 54 57L47 63Q41 67 33 63L26 57Q23 52 25 44ZM32 49q8-5 17 0l-2 2q-7-3-13 0Z', darkBeard),
  },
  allen: {
    jaw: 'M22 31Q22 13 36 11Q55 8 59 26L59 41Q57 53 50 59Q40 65 31 58Q23 52 22 42Z',
    hair: line('M27 24q6-10 16-10', '#fff4cf', 1.6).replace('/>', ' opacity=".30"/>'),
    detail: shape('M36 56Q40 58 44 56L43 59Q40 60 37 59Z', darkBeard),
    eyes: 0,
  },
  miller: {
    jaw: 'M25 31Q23 15 38 13Q55 11 57 28L56 44Q54 57 45 63Q40 67 35 63Q27 57 25 45Z',
    hair: shape('M24 33Q20 11 40 11Q57 10 58 31L55 30L54 25Q53 20 49 19L31 20Q26 23 26 32Z', fade) +
      line('M27 21q9-8 23-4', '#2d2426', 1.2),
    detail: shape('M25 50q4 6 9 7l-3 2q-4-3-6-9m31 0q-4 6-9 7l2 2q5-3 7-9', '#543622'),
    eyes: 1,
  },
  bird: {
    jaw: 'M21 31Q20 13 41 13Q60 15 59 33L56 48Q53 58 48 62Q41 66 33 61Q26 58 24 48Z',
    back: shape('M21 18Q13 27 18 43L17 51Q15 55 15 61L21 59L22 64L29 61L30 65L35 61L49 61L53 64L57 61L64 62L61 55L62 49L60 39Q66 27 60 20Z', '#b97b41'),
    hair: shape('M20 36Q16 30 18 24Q17 17 23 16Q25 10 31 13Q35 7 42 11Q48 7 52 13Q60 12 62 22Q64 27 59 35L57 28Q55 24 53 22Q47 29 43 24Q41 24 39 26L34 23Q29 28 26 25Q22 29 22 35Z', '#dfac60') +
      line('M23 22q4-6 10-5m3 0q4-4 8-1m2 0q5-3 10 3', '#f0cf8e', 1.5),
    detail: shape('M31 50Q35 46 39 48L42 48Q47 46 50 50L49 53Q44 53 41 51Q37 53 32 53Z', '#a76a35'),
    eyesColor: '#554637',
  },
  dirk: {
    jaw: 'M23 29Q23 13 39 12Q59 12 59 30L57 46Q53 57 47 62L39 64L32 61Q25 55 24 45Z',
    back: shape('M21 23Q18 18 22 14Q22 9 30 9Q35 3 41 8Q50 4 54 11Q62 11 61 18L65 24L61 34L63 38L57 42L23 44L17 37L21 33Z', '#98602f'),
    hair: shape('M22 34Q17 28 21 20Q23 9 35 9Q40 6 47 8L55 10L57 14Q62 17 61 24L58 32L55 24Q53 23 52 19Q48 23 44 23L45 19Q39 24 34 25L36 21Q30 25 27 24L25 32Z', '#d59748') +
      line('M24 21q8-4 12-7m4 1q6-5 12-2m-4 5 6-3', '#f1bf70', 1.5),
    beard: shape('M28 51L36 56L44 56L53 51Q50 60 45 62L39 64L34 61Z', '#bd8349'),
    eyesColor: '#3f4852',
    eyes: 0,
  },
  lillard: {
    jaw: 'M22 31Q22 12 41 11Q58 11 59 28L58 45Q56 56 48 61Q41 66 32 61Q24 55 23 45Z',
    hair: shape('M21 33L20 23Q21 11 33 10L47 10Q59 12 60 23L58 33L56 28L55 22L50 19L32 19L26 22L24 32Z', hairBlack) +
      line('M27 21l4-4 18 0 5 3', '#5b3b35', 1.2),
    beard: shape('M24 45L28 49L32 55L37 55Q41 58 45 55L49 55L57 45Q56 57 50 61Q39 68 29 59Q24 55 24 45ZM33 49Q40 45 47 49L46 51Q40 49 34 51Z', hairBlack),
  },
  jordan: {
    jaw: 'M21 33Q19 11 40 10Q60 10 60 31L59 44Q55 53 50 58Q41 65 32 60Q24 55 22 44Z',
    hair: line('M26 25q7-12 21-11', '#ffe0ad', 2).replace('/>', ' opacity=".28"/>'),
    detail: shape('M30 49Q35 46 39 47L42 47Q47 46 51 49L49 51Q45 49 41 50Q37 49 32 51Z', '#241a1b') +
      dot(60, 44, 2.2, '#e7ba62') + dot(60, 44, .9, '#fff0b7'),
  },
  kobe: {
    jaw: 'M23 31Q22 12 40 11Q57 10 58 29L57 44Q55 53 50 58Q40 65 32 59Q25 55 24 44Z',
    hair: shape('M22 30Q20 12 37 10Q58 7 59 28L56 29Q55 22 51 20L31 21Q26 24 25 30Z', '#4d3229') +
      line('M27 17q11-7 25-1', '#724735', 1.4),
    detail: shape('M36 55Q40 57 45 55L46 59Q42 63 37 59Z', darkBeard),
  },
  lebron: {
    jaw: 'M20 32Q20 12 40 12Q60 12 60 32L59 46Q57 57 51 62L46 66H34L28 62Q22 56 21 46Z',
    hair: shape('M20 30Q18 12 40 10Q62 10 60 31L56 29L55 25L48 21L32 22L25 26L24 30Z', hairBlack) +
      shape('M20 24Q38 19 60 24L60 30Q39 26 20 30Z', '#f2c35b') +
      line('M21 25q18-4 38 0', '#ffe2a1', .9),
    beard: shape('M21 43L27 49L32 53L35 56L39 57L45 56L50 52L58 43Q59 54 53 61L47 66H33L26 61Q21 56 21 43ZM31 49Q40 43 49 49L47 51Q41 48 33 51Z', '#211d24'),
  },
};

const hex = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
const tint = (color, target, amount) => {
  const value = Number.parseInt(color.slice(1), 16);
  const rgb = [16, 8, 0].map(shift => Math.round(((value >> shift) & 255) * (1 - amount) + target * amount));
  return '#' + rgb.map(part => part.toString(16).padStart(2, '0')).join('');
};
const highlight = '#fff5d9';
const skinInk = '#322021';

const reactions = {
  ready: { brows: 'M28 34q4-2 8 0m9 0q5-2 8 0', mouth: 'M35 52q5 3 11 0' },
  made: { brows: 'M28 33q4-3 9-1m7 0q5-2 9 1', squint: 'M28 39q4-5 8 0m9 0q4-5 8 0', smile: 'M32 49Q40 53 49 49Q48 58 41 58Q34 57 32 49Z' },
  miss: { brows: 'M28 36q4-1 8-5m9 0q4 4 8 5', mouth: 'M34 54q7-6 13-1' },
  hot: { brows: 'M27 32l10 4m7 0 10-4', gaze: 'M28 40q4-4 8-1m9 0q5-3 8 1', smile: 'M33 50Q39 53 49 48Q46 57 40 57Q35 56 33 50Z' },
};

/** Trusted self-contained markup from roster appearance and one of ready/made/miss/hot. */
export function portraitMarkup(shooter, mood = 'ready') {
  const model = Object.hasOwn(features, shooter?.id) ? features[shooter.id] : {};
  const kind = Object.hasOwn(reactions, mood) ? mood : 'ready';
  const face = reactions[kind];
  const skin = hex(shooter?.look?.skin, '#9a6243');
  const jersey = hex(shooter?.colors?.base, '#24476d');
  const accent = hex(shooter?.colors?.accent, '#efbb63');
  const shadow = tint(skin, 20, .27);
  const fleck = tint(skin, 250, .24);
  const facePath = model.jaw ?? defaultHead;
  const hot = kind === 'hot';
  const browInk = model.eyesColor ?? skinInk;
  const gazeInk = hot ? '#ffc15e' : browInk;
  const eyeY = model.eyes ?? 0;
  const reactionDeco = hot
    ? shape('M13 25l3-6 1 4 5-2-4 6-1-3Zm49 10 3-8 1 4 6-3-4 8-2-3Z', '#ffb35e') +
      shape('M12 47l-3-7 4 2 1-5 3 8-3-2Z', '#f9834e')
    : kind === 'made'
      ? shape('M13 27l2 4 4 1-4 1-2 4-1-4-4-1 4-1Zm56 11 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z', '#f5d57e')
      : '';
  const eyes = face.squint ? line(face.squint, browInk, 2)
    : dot(32.6, 39.2 + eyeY, 2.1, gazeInk) + dot(48.5, 39.2 + eyeY, 2.1, gazeInk) +
      (face.gaze ? line(face.gaze, browInk, 1) : dot(33.1, 38.6 + eyeY, .45, highlight) + dot(49, 38.6 + eyeY, .45, highlight));
  const lips = tint(skin, 230, .37);
  const mouth = face.smile ? shape(face.smile, '#311f24') +
    shape('M34 50Q41 53 47 50L46 53Q40 56 35 53Z', highlight) : line(face.mouth, lips, 1.65);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" aria-hidden="true" focusable="false" data-portrait-mood="${kind}">
    <rect x="2" y="3" width="76" height="73" rx="17" fill="${hot ? '#552735' : tint(jersey, 22, .67)}"/>
    <circle cx="40" cy="37" r="29" fill="none" stroke="${hot ? '#ff9b53' : tint(accent, 150, .25)}" opacity=".28" stroke-width="1.4"/>
    ${reactionDeco}${model.back ?? ''}
    ${shape('M15 78L17 71Q20 66 31 64L34 59H46L50 64Q60 66 64 72L66 78Z', jersey)}
    ${line('M18 74q4-6 13-8m18 0q9 2 13 8', accent, 2)}
    ${shape('M33 57H47L48 66Q40 74 32 66Z', shadow)}${line('M32 67q8 8 17 0', accent, 1.4)}
    <ellipse cx="22" cy="40" rx="4" ry="5.5" fill="${shadow}"/><ellipse cx="58" cy="40" rx="4" ry="5.5" fill="${shadow}"/>
    <path d="${facePath}" fill="${skin}" stroke="#382427" stroke-width="1.45"/>
    ${shape('M54 27Q61 39 53 53L46 60Q43 63 38 62Q50 55 51 46Z', shadow)}
    <path d="M26 43q3-4 7-1m14 0q4-2 7 1" fill="none" stroke="${fleck}" opacity=".72" stroke-width="1.15" stroke-linecap="round"/>
    ${model.hair ?? ''}${model.beard ?? ''}
    ${line(face.brows, browInk, 1.9)}${eyes}
    ${line('M40 40l-2 6 3 1.2', shadow, 1.55)}
    ${model.detail ?? ''}${mouth}
  </svg>`;
}
