import { SUIT_BY_ID } from './config.js';

// Suit glyphs are inline SVG drawn by the project: shape first, colour second,
// so a card reads at thumbnail size and in grayscale.
export function glyphSvg(suitId, extraClass = '') {
  const suit = SUIT_BY_ID[suitId] ?? SUIT_BY_ID.arc;
  const shapes = {
    arc: '<path d="M7 25a11 11 0 0 1 22 0"/><path d="M23 20h6v6"/><circle cx="18" cy="25" r="2" class="glyph-dot"/>',
    knot: '<path d="M7 18c0-8 11-10 15-3s-1 14-8 14S4 20 9 13s15-6 20 1"/><path d="M9 12l18 13" class="glyph-cross"/>',
    shard: '<path d="M18 3 30 14 25 31 11 32 5 17Z"/><path d="m18 3-1 15 13-4M17 18l-6 14m6-14 8 13"/>',
    ripple: '<circle cx="18" cy="18" r="13"/><circle cx="18" cy="18" r="8"/><circle cx="18" cy="18" r="3"/>',
  }[suit.id];
  return `<svg class="glyph glyph--${suit.id} ${extraClass}" viewBox="0 0 36 36" aria-hidden="true" focusable="false">${shapes}</svg>`;
}

export function orbitSvg() {
  return '<svg class="orbit-svg" viewBox="0 0 240 180" aria-hidden="true" focusable="false"><ellipse cx="120" cy="91" rx="100" ry="38"/><ellipse cx="120" cy="91" rx="74" ry="58" transform="rotate(-32 120 91)"/><circle cx="120" cy="91" r="42"/><path d="M120 18v146M44 91h152M72 39l96 104M168 39 72 143"/><circle class="orbit-beacon" cx="179" cy="52" r="7"/></svg>';
}
