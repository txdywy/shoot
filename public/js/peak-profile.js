import { PEAK_PROFILES } from './peak-data.js';

export function peakProfile(shooter) {
  const id = typeof shooter === 'string' ? shooter : shooter?.id;
  return Object.hasOwn(PEAK_PROFILES, id) ? PEAK_PROFILES[id] : null;
}

export function eraFromSeason(season) {
  const year = Number.parseInt(season, 10);
  return year < 2000 ? 'classic' : year < 2010 ? '2000s' : year < 2020 ? '2010s' : '2020s';
}

// Visual equipment changes only; shot physics, timing, traits, saves and ids do not.
export function withPeakLook(shooter) {
  const p = peakProfile(shooter);
  if (!p) return shooter;
  const [base, accent, text] = p.colors;
  return {
    ...shooter,
    number: p.number,
    colors: { base, accent, text },
    look: { ...shooter.look, skin: p.face.skin },
    team: p.wordmark || (shooter.teamCode === p.teamCode ? shooter.team : p.teamCode),
    teamCode: p.teamCode, teamCn: p.team,
    teamYear: Number.parseInt(p.season, 10), era: eraFromSeason(p.season),
  };
}
