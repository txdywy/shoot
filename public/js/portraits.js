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
  peja: {
    jaw: 'M22 29Q21 13 40 12Q59 14 57 33L55 47Q53 56 47 63Q40 67 33 61Q25 55 24 46Z',
    hair: shape('M22 33L21 22Q20 17 25 15L25 12L31 15L35 9L40 13L45 9L48 13L54 13Q60 16 58 28L55 33L53 23L48 20L31 21L26 25L25 32Z', '#382631') +
      line('M26 18l8-4m3 2 7-3m2 3 7 2', '#624335', 1.35),
    detail: line('M29 51l3 4m15 2 4-6M38 58h4', '#8e604a', 1.15),
    nose: 'M41 38l-4 8 4 1.5',
  },
  hornacek: {
    jaw: 'M21 34Q22 16 39 15Q56 14 59 32L57 46Q56 55 49 60Q40 65 32 60Q24 55 22 46Z',
    hair: shape('M22 34L20 28Q18 20 24 16Q26 11 34 13Q40 8 50 12Q60 12 61 24L57 33L55 26L51 21L45 22L40 20L35 22L32 20L26 25L25 33Z', '#755743') +
      line('M24 23q5-8 14-9m2 3q9-4 16 0m-6 3 4 2', '#c09363', 1.5),
    detail: line('M26 43l3 2m22-1 3-2', '#ad7758', 1.15),
    eyesColor: '#4f655c',
    eyes: 1.1,
    nose: 'M40 40q-4 5-1 7l3-.5',
  },
  scott: {
    jaw: 'M21 33Q19 12 39 11Q59 11 61 29L59 47Q56 55 48 61L41 64L32 61Q24 57 22 46Z',
    hair: shape('M21 33 19 25Q19 13 28 13L46 10Q61 10 61 25L58 33L55 25L51 22L30 22L25 26L24 33Z', '#2c2127'),
    detail: shape('M30 49q10-7 21 0l-2 2q-9-4-17 0z', '#35262a'),
  },
  horry: {
    jaw: 'M24 31Q22 11 38 11Q55 9 57 28L56 46Q54 55 47 63Q41 69 34 64Q25 59 24 46Z',
    hair: shape('M23 35 21 24Q20 14 29 12L48 12Q59 15 58 27L56 34 53 25 47 21 32 21 26 26 25 34Z', '#30232a') +
      line('M25 19q12-4 25-2', '#503633', 1.4),
    beard: shape('M32 49q8-4 16 0l-2 2q-6-2-12 0zm4 8q5 2 10-1l-1 5q-6 4-10 0z', '#30232a'),
    nose: 'M40 40l-1 7 4 1',
  },
  terry: {
    jaw: 'M22 32Q22 13 40 12Q58 12 59 29L58 44Q57 52 49 58Q41 65 32 60Q24 54 22 44Z',
    hair: shape('M22 28Q23 13 40 12Q56 12 59 28L55 27Q50 17 40 17Q28 19 25 28Z', '#4b3030') +
      shape('M21 25Q40 21 59 25L60 32Q40 27 21 32Z', '#f3eedd') +
      line('M22 30q17-4 36 0', '#6b9bc1', 1),
    beard: shape('M33 48q8-3 16 0l-2 2q-6-2-12 1zm3 7q3 3 9 0l-1 5q-5 3-9-1z', '#39282b'),
    eyes: -.7,
  },
  durant: {
    jaw: 'M25 30Q24 11 38 10Q54 9 57 26L56 45Q52 59 46 64Q40 67 35 63Q27 55 25 45Z',
    hair: shape('M24 30Q20 13 35 11Q52 7 56 20L57 29L53 24Q51 16 40 17Q27 18 27 30Z', '#32272c') +
      line('M28 18q6-5 15-5', '#5f3c33', 1.3),
    detail: shape('M33 50q6-5 16-1l-2 2q-7-2-12 0zm4 8q4 2 8 0l-1 5q-4 2-6 0z', '#32272c'),
    nose: 'M40 38l-2 9 3 1',
  },
  harden: {
    jaw: 'M19 30Q20 12 39 11Q60 10 61 28L59 46Q56 59 46 65Q39 68 32 64Q22 59 21 45Z',
    hair: shape('M20 33Q17 25 21 21Q17 14 24 12Q26 6 33 9Q38 4 43 8Q49 4 53 10Q64 11 62 22L60 32L56 26L51 22L30 23L25 27L24 33Z', '#262125'),
    beard: shape('M20 41q5 8 10 9 5-6 10-4 6-2 11 4 4-2 8-9 2 8-1 16l-3 3-1 5-5 2-2 5-6-3-5 3-3-5-6-2-1-4q-6-6-6-20z', '#232025') +
      line('M28 55l3 7m5-8 2 8m7-8-2 11m9-13-2 8', '#4d3330', 1.25),
    eyes: -.3,
  },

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
// Art direction for the wider roster: silhouette, hair treatment, hair tint, facial
// hair, and optional brows/eye tint. Signature characters above keep bespoke paths.
const profiles = {
  ellis: [0, 1, '#302329', 4], hodges: [2, 1, '#292227', 1],
  price: [1, 2, '#5b4034', 0], rice: [3, 0, '#302328', 1],
  legler: [2, 3, '#51382e', 0, '#4b594a'], kerr: [1, 4, '#926343', 0, '#416778'],
  lenard: [3, 1, '#282024', 3], richardson: [3, 5, '#2b2024', 2],
  kapono: [0, 2, '#503528', 1], cook: [2, 5, '#292025', 4],
  pierce: [3, 1, '#292025', 2], jones: [0, 0, '#2d2328', 3],
  love: [3, 3, '#52372f', 4], kyrie: [1, 5, '#2c2428', 4],
  belinelli: [2, 6, '#51352d', 4], gordon: [3, 5, '#251f24', 3],
  booker: [1, 5, '#34262a', 2], harris: [2, 6, '#57391f', 4, '#435d68'],
  hield: [3, 7, '#2b2325', 3], towns: [3, 7, '#271f23', 4],
  herro: [0, 4, '#694638', 1, '#495d69'], mullin: [0, 8, '#9a643a', 0],
  petrovic: [2, 3, '#4d352e', 0], nash: [1, 9, '#825a3a', 0],
  korver: [1, 6, '#63412e', 0, '#56756a'], redick: [2, 8, '#593c2d', 2],
};
const jaws = [
  'M22 31Q22 12 40 11Q57 10 58 29L56 46Q53 59 46 64Q41 67 35 63Q26 57 23 46Z',
  'M24 30Q24 10 40 11Q56 11 57 29L55 46Q54 55 47 59L41 63L34 61Q25 56 24 45Z',
  'M21 31Q21 13 40 13Q59 12 60 31L59 47Q55 54 49 57L46 63H34L30 59Q24 55 22 46Z',
  'M20 31Q20 12 40 12Q60 12 60 31L59 46Q56 58 50 62Q39 67 30 62Q23 58 21 46Z',
];
const crops = [
  '', // shaved silhouette
  'M22 32Q19 17 27 13Q42 8 53 14Q61 17 58 32L55 30 53 23 46 19 32 20 26 24 25 31Z',
  'M22 33Q17 24 23 18L25 13 30 14Q35 7 43 11Q55 9 59 17Q62 23 57 33L54 25 48 20 39 22 34 20 27 24 25 32Z',
  'M22 34 19 24Q17 15 27 12Q33 7 40 11Q50 6 56 13Q64 18 58 33L54 28Q45 31 43 24Q38 27 33 23L25 28 25 34Z',
  'M21 34 19 24Q17 19 23 14L26 14 27 9 34 12 42 7 48 9 53 8 61 15 60 25 57 32 54 27 52 19 45 20 36 18 30 22 26 23 24 34Z',
  'M21 33Q17 27 22 22Q18 15 24 14Q23 7 31 10Q36 5 41 9Q46 6 50 11Q59 8 58 17Q65 22 58 33L54 24 49 21 43 23 37 20 32 22 27 23 24 32Z',
  'M22 35 19 27Q15 20 22 16L24 12 33 13Q38 5 47 10L52 9Q63 13 61 22L58 34 54 25 52 22 44 25 39 21 34 22 30 20 26 25 24 33Z',
  'M21 36 22 28 18 22 20 16 23 15 22 9 29 7 32 12 35 5 41 8 44 5 49 9 55 7 58 11 56 16 61 19 58 27 59 34 55 31 50 22 31 21 28 24 26 33Z',
  'M21 36 19 25 21 14 25 12 28 7 47 6 55 10 60 15 60 25 57 34 54 25 51 19 29 18 26 23 25 33Z',
  'M20 41Q15 32 17 23Q16 14 26 11Q39 4 56 12Q66 15 62 32L63 42 58 48 55 28 46 19Q40 23 35 24L30 23 26 32 24 47Z',
];
const whiskers = [
  '', 'M33 50q7-5 15 0l-2 1q-6-2-11 0z',
  'M31 49q8-5 18 0l-2 2q-8-3-14 0zm5 7q5 3 10 0l-2 4-5 1z',
  'M27 48q5 6 9 7l4 2 5-2q6-2 10-8l-3 9q-13 13-23 0z',
  'M24 43q5 8 12 11l5 2 7-3q7-3 9-10l-1 11-5 6-8 5-8-2-8-6z',
];
function assembleProfile(id, skin) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(id) || !/[a-z0-9]/.test(id)) return {};
  let seed = 2166136261;
  for (const c of id) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const hash = seed >>> 0;
  const [jaw, crop, hairColor, beard, eyesColor] = Object.hasOwn(profiles, id)
    ? profiles[id]
    : [hash % jaws.length, (hash >>> 6) % crops.length,
      ['#2b2328', '#4e332f', '#73503d'][(hash >>> 14) % 3], (hash >>> 19) % whiskers.length];
  const eyeline = ((hash >>> 25) % 5 - 2) * .35;
  const tilt = (hash >>> 23) % 3 - 1;
  return {
    jaw: jaws[jaw],
    hair: crop ? shape(crops[crop], hairColor) +
      line('M25 18q8-4 16-4m4 0 8 3', tint(hairColor, 180, .29), 1.1)
      : line('M26 25q7-12 21-11', tint(skin, 245, .23), 1.4),
    beard: beard ? shape(whiskers[beard], hairColor) : '',
    eyesColor,
    eyes: eyeline,
    nose: `M40 40l${-2 + tilt} 6 3 1.2`,
    detail: line(`M28 ${45 + eyeline}l3 1m18-.5 3-1`, tint(skin, 230, .20), 1.0),
  };
}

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
  const kind = Object.hasOwn(reactions, mood) ? mood : 'ready';
  const face = reactions[kind];
  const skin = hex(shooter?.look?.skin, '#9a6243');
  const model = Object.hasOwn(features, shooter?.id) ? features[shooter.id] : assembleProfile(shooter?.id, skin);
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
    ${line(model.nose ?? 'M40 40l-2 6 3 1.2', shadow, 1.55)}
    ${model.detail ?? ''}${mouth}
  </svg>`;
}
