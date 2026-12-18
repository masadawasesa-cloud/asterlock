// Asterlock table constants: suits, sectors, forecasts, difficulties.
export const TARGET_CHART = 8;
export const NORMAL_ROUNDS = 9;
export const START_HAND_SIZE = 5;

export const SUITS = [
  { id: 'arc', name: 'Arc', short: 'ARC', color: '#f17958', pale: '#ffe2d7', shadow: '#9d3f3e', glyph: 'arc', hint: 'a curving trail' },
  { id: 'knot', name: 'Knot', short: 'KNOT', color: '#49b9c1', pale: '#d8f3ee', shadow: '#236b7c', glyph: 'knot', hint: 'a crossing path' },
  { id: 'shard', name: 'Shard', short: 'SHARD', color: '#f0b84f', pale: '#ffefc8', shadow: '#99602f', glyph: 'shard', hint: 'a faceted crystal' },
  { id: 'ripple', name: 'Ripple', short: 'RIPPLE', color: '#a28add', pale: '#e8ddff', shadow: '#5c4a99', glyph: 'ripple', hint: 'a wave of light' },
];
export const SUIT_BY_ID = Object.fromEntries(SUITS.map((suit) => [suit.id, suit]));

export const SECTORS = [
  { id: 'east', name: 'EAST', label: 'East', compass: 'E', angle: -38 },
  { id: 'zenith', name: 'ZENITH', label: 'Zenith', compass: 'Z', angle: 0 },
  { id: 'west', name: 'WEST', label: 'West', compass: 'W', angle: 38 },
];
export const SECTOR_BY_ID = Object.fromEntries(SECTORS.map((sector) => [sector.id, sector]));

// First Forecast fixed so the opening decision reads easily; the other
// eight are seeded-shuffled per match. Each keeps three distinct Resonances.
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
  story: { id: 'story', name: 'STORY', subtitle: 'Easier to read', temperature: 2.25, reserve: 0.14, topShare: 0.48 },
  standard: { id: 'standard', name: 'STANDARD', subtitle: 'Read Orin’s pattern', temperature: 1.25, reserve: 0.10, topShare: 0.26 },
  sharp: { id: 'sharp', name: 'SHARP', subtitle: 'Orin reads closer', temperature: 0.82, reserve: 0.065, topShare: 0.12 },
};
