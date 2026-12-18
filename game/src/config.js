export const MAX_NORMAL_ROUNDS = 9;
export const START_HAND_SIZE = 5;
// A Sweep can win the Beacon (2 Chart) and one other open sector (1 Chart).
export const MAX_CHARTS_PER_PLAYER_PER_ROUND = 3;
// Experimental counterweight: Focus gains one Precision signal before Resonance.
export const FOCUS_PRECISION_BONUS = 1;

export const SUITS = [
  { id: 'arc', name: 'Arc', short: 'ARC', english: 'Arc', color: '#f17958', pale: '#ffe2d7', shadow: '#9d3f3e', glyph: 'arc', hint: 'curved trail' },
  { id: 'knot', name: 'Knot', short: 'KNOT', english: 'Knot', color: '#49b9c1', pale: '#d8f3ee', shadow: '#236b7c', glyph: 'knot', hint: 'crossing path' },
  { id: 'shard', name: 'Shard', short: 'SHARD', english: 'Shard', color: '#f0b84f', pale: '#ffefc8', shadow: '#99602f', glyph: 'shard', hint: 'faceted crystal' },
  { id: 'ripple', name: 'Ripple', short: 'RIPPLE', english: 'Ripple', color: '#a28add', pale: '#e8ddff', shadow: '#5c4a99', glyph: 'ripple', hint: 'light wave' },
];

export const SUIT_BY_ID = Object.fromEntries(SUITS.map((suit) => [suit.id, suit]));

export const SECTORS = [
  { id: 'east', name: 'EAST', compass: 'E', angle: -38 },
  { id: 'zenith', name: 'ZENITH', compass: 'Z', angle: 0 },
  { id: 'west', name: 'WEST', compass: 'W', angle: 38 },
];

export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((sector) => [sector.id, sector]));

// The first Forecast is fixed to make the first tutorial decision easy to read.
// The remaining eight are seeded and shuffled at runtime; each keeps three distinct Resonances.
export const FORECASTS = [
  { id: 'first-light', resonance: { east: 'arc', zenith: 'knot', west: 'ripple' }, beacon: 'zenith', veil: 'west' },
  { id: 'amber-fold', resonance: { east: 'shard', zenith: 'ripple', west: 'knot' }, beacon: 'east', veil: 'zenith' },
  { id: 'quiet-lens', resonance: { east: 'knot', zenith: 'arc', west: 'shard' }, beacon: 'west', veil: 'east' },
  { id: 'silver-drift', resonance: { east: 'ripple', zenith: 'shard', west: 'arc' }, beacon: 'zenith', veil: 'east' },
  { id: 'north-window', resonance: { east: 'arc', zenith: 'shard', west: 'knot' }, beacon: 'west', veil: 'zenith' },
  { id: 'glass-tide', resonance: { east: 'shard', zenith: 'knot', west: 'ripple' }, beacon: 'east', veil: 'west' },
  { id: 'far-echo', resonance: { east: 'knot', zenith: 'ripple', west: 'arc' }, beacon: 'zenith', veil: 'west' },
  { id: 'blue-meridian', resonance: { east: 'ripple', zenith: 'arc', west: 'shard' }, beacon: 'west', veil: 'east' },
  { id: 'last-chart', resonance: { east: 'shard', zenith: 'arc', west: 'knot' }, beacon: 'east', veil: 'zenith' },
];

export const DIFFICULTIES = {
  story: { id: 'story', name: 'STORY', subtitle: '9 rounds · Orin is gentler', rounds: MAX_NORMAL_ROUNDS, temperature: 2.25, reserve: 0.14, topShare: 0.48 },
  standard: { id: 'standard', name: 'STANDARD', subtitle: '7 rounds · read Orin’s patterns', rounds: 7, temperature: 1.25, reserve: 0.10, topShare: 0.26 },
  sharp: { id: 'sharp', name: 'SHARP', subtitle: '7 rounds · Orin is sharper', rounds: 7, temperature: 0.82, reserve: 0.065, topShare: 0.12 },
};

export function roundLimitFor(difficulty) {
  return DIFFICULTIES[difficulty]?.rounds ?? DIFFICULTIES.standard.rounds;
}
