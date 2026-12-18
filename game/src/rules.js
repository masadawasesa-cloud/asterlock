import { FOCUS_PRECISION_BONUS, SECTORS } from './config.js';

export function openSectors(forecast) {
  return SECTORS.filter((sector) => sector.id !== forecast.veil).map((sector) => sector.id);
}

export function makeAction(card, mode, target, heavySector, forecast, { sudden = false } = {}) {
  if (!card || !Number.isInteger(card.rank) || card.rank < 1 || card.rank > 6) {
    throw new Error('Illegal action card.');
  }
  if (mode !== 'focus' && mode !== 'sweep') throw new Error('Choose Focus or Sweep.');
  if (sudden && mode !== 'focus') throw new Error('Sudden Signal hanya mengizinkan Focus.');

  if (mode === 'focus') {
    const chosen = sudden ? forecast.beacon : target;
    if (!SECTORS.some((sector) => sector.id === chosen)) throw new Error('Choose a sector for Focus.');
    return {
      cardId: card.id,
      card: { ...card },
      mode: 'focus',
      target: chosen,
      heavySector: null,
      sudden,
    };
  }

  const open = openSectors(forecast);
  if (open.length !== 2) throw new Error('Sweep needs exactly two open sectors.');
  const heavy = open.includes(heavySector) ? heavySector : open[0];
  return {
    cardId: card.id,
    card: { ...card },
    mode: 'sweep',
    target: null,
    heavySector: heavy,
    sudden: false,
  };
}

export function legalActions(hand, forecast, { sudden = false } = {}) {
  const actions = [];
  for (const card of hand) {
    if (sudden) {
      actions.push(makeAction(card, 'focus', forecast.beacon, null, forecast, { sudden: true }));
      continue;
    }
    for (const sector of SECTORS) {
      actions.push(makeAction(card, 'focus', sector.id, null, forecast));
    }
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
    amount = action.card.rank + FOCUS_PRECISION_BONUS;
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

export function resolveRound(playerAction, opponentAction, forecast) {
  const sectorResults = SECTORS.map((sector) => {
    const playerInfluence = calculateInfluence(playerAction, sector.id, forecast);
    const opponentInfluence = calculateInfluence(opponentAction, sector.id, forecast);
    const winner = playerInfluence > opponentInfluence
      ? 'player'
      : opponentInfluence > playerInfluence
        ? 'opponent'
        : null;
    const points = sector.id === forecast.beacon ? 2 : 1;
    return {
      sector: sector.id,
      playerInfluence,
      opponentInfluence,
      winner,
      points: winner ? points : 0,
      isBeacon: sector.id === forecast.beacon,
      isVeil: sector.id === forecast.veil,
    };
  });
  return {
    sectorResults,
    playerPoints: sectorResults.filter((result) => result.winner === 'player').reduce((sum, result) => sum + result.points, 0),
    opponentPoints: sectorResults.filter((result) => result.winner === 'opponent').reduce((sum, result) => sum + result.points, 0),
    playerTerritories: sectorResults.filter((result) => result.winner === 'player').length,
    opponentTerritories: sectorResults.filter((result) => result.winner === 'opponent').length,
  };
}

export function resolveSuddenSignal(playerAction, opponentAction, forecast) {
  const sector = forecast.beacon;
  const playerInfluence = calculateInfluence(playerAction, sector, forecast);
  const opponentInfluence = calculateInfluence(opponentAction, sector, forecast);
  const winner = playerInfluence > opponentInfluence
    ? 'player'
    : opponentInfluence > playerInfluence
      ? 'opponent'
      : null;
  return {
    sectorResults: [{
      sector,
      playerInfluence,
      opponentInfluence,
      winner,
      points: winner ? 3 : 0,
      isBeacon: true,
      isVeil: false,
    }],
    playerPoints: winner === 'player' ? 3 : 0,
    opponentPoints: winner === 'opponent' ? 3 : 0,
    playerTerritories: winner === 'player' ? 1 : 0,
    opponentTerritories: winner === 'opponent' ? 1 : 0,
  };
}
