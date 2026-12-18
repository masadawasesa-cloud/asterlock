import { SECTORS } from './config.js';

// The whole duel in one trade-off: Sweep covers breadth but cannot touch
// the Veil; Focus puts full strength into one sector, Veil included,
// and leaves the other two open for the rival to exploit.
export function openSectors(forecast) {
  return SECTORS.filter((sector) => sector.id !== forecast.veil).map((sector) => sector.id);
}

export function makeAction(card, mode, target, heavySector, forecast, { sudden = false } = {}) {
  if (!card || !Number.isInteger(card.rank) || card.rank < 1 || card.rank > 6) {
    throw new Error('That card cannot be played.');
  }
  if (mode !== 'focus' && mode !== 'sweep') throw new Error('Choose Focus or Sweep.');
  if (sudden && mode !== 'focus') throw new Error('Sudden Signal allows Focus only.');

  if (mode === 'focus') {
    const chosen = sudden ? forecast.beacon : target;
    if (!SECTORS.some((sector) => sector.id === chosen)) throw new Error('Pick a sector to Focus.');
    return { cardId: card.id, card: { ...card }, mode: 'focus', target: chosen, heavySector: null, sudden };
  }
  const open = openSectors(forecast);
  if (open.length !== 2) throw new Error('Sweep needs exactly two open sectors.');
  const heavy = open.includes(heavySector) ? heavySector : open[0];
  return { cardId: card.id, card: { ...card }, mode: 'sweep', target: null, heavySector: heavy, sudden: false };
}

export function legalActions(hand, forecast, { sudden = false } = {}) {
  const actions = [];
  for (const card of hand) {
    if (sudden) {
      actions.push(makeAction(card, 'focus', forecast.beacon, null, forecast, { sudden: true }));
      continue;
    }
    for (const sector of SECTORS) actions.push(makeAction(card, 'focus', sector.id, null, forecast));
    const open = openSectors(forecast);
    actions.push(makeAction(card, 'sweep', null, open[0], forecast));
    if (card.rank % 2 === 1) actions.push(makeAction(card, 'sweep', null, open[1], forecast));
  }
  return actions;
}

export function calculateInfluence(action, sectorId, forecast) {
  if (!action || !action.card || !SECTORS.some((sector) => sector.id === sectorId)) return 0;
  let amount = 0;
  if (action.mode === 'focus') {
    if (action.target !== sectorId) return 0;
    amount = action.card.rank;
  } else {
    if (sectorId === forecast.veil) return 0;
    const open = openSectors(forecast);
    if (!open.includes(sectorId)) return 0;
    amount = sectorId === action.heavySector
      ? Math.ceil(action.card.rank / 2)
      : Math.floor(action.card.rank / 2);
  }
  if (forecast.resonance?.[sectorId] === action.card.suit) amount += 1;
  return amount;
}

function sectorResult(sectorId, playerAction, opponentAction, forecast) {
  const playerInfluence = calculateInfluence(playerAction, sectorId, forecast);
  const opponentInfluence = calculateInfluence(opponentAction, sectorId, forecast);
  const winner = playerInfluence > opponentInfluence
    ? 'player'
    : opponentInfluence > playerInfluence ? 'opponent' : null;
  const points = sectorId === forecast.beacon ? 2 : 1;
  return {
    sector: sectorId,
    playerInfluence,
    opponentInfluence,
    winner,
    points: winner ? points : 0,
    isBeacon: sectorId === forecast.beacon,
    isVeil: sectorId === forecast.veil,
  };
}

function summarise(sectorResults) {
  const sum = (side, key) => sectorResults
    .filter((result) => result.winner === side)
    .reduce((total, result) => total + result[key], 0);
  return {
    sectorResults,
    playerPoints: sum('player', 'points'),
    opponentPoints: sum('opponent', 'points'),
    playerTerritories: sectorResults.filter((result) => result.winner === 'player').length,
    opponentTerritories: sectorResults.filter((result) => result.winner === 'opponent').length,
  };
}

export function resolveRound(playerAction, opponentAction, forecast) {
  return summarise(SECTORS.map((sector) => sectorResult(sector.id, playerAction, opponentAction, forecast)));
}

export function resolveSuddenSignal(playerAction, opponentAction, forecast) {
  const result = sectorResult(forecast.beacon, playerAction, opponentAction, forecast);
  result.points = result.winner ? 3 : 0;
  return summarise([result]);
}
