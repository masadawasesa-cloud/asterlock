import { SUITS } from './config.js';
import { shuffle } from './rng.js';

// One shared design, two copies: 4 glyph suits x ranks 1-6 = 24 cards each.
export function createDeck(random) {
  const cards = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 6; rank += 1) {
      cards.push({ id: `${suit.id}-${rank}`, suit: suit.id, rank });
    }
  }
  return shuffle(cards, random);
}

export function drawCards(deck, count) {
  return deck.splice(0, count);
}

export function removeCard(hand, cardId) {
  const index = hand.findIndex((card) => card.id === cardId);
  if (index < 0) return null;
  return hand.splice(index, 1)[0];
}
