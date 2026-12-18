import { DIFFICULTIES, FORECASTS, MAX_CHARTS_PER_PLAYER_PER_ROUND, SECTORS, START_HAND_SIZE, roundLimitFor } from './config.js';
import { createDeck, drawCards, removeCard } from './cards.js';
import { createRng, shuffle } from './rng.js';
import { resolveRound, resolveSuddenSignal } from './rules.js';

function makeForecastDeck(seed) {
  const [first, ...rest] = FORECASTS;
  return [first, ...shuffle(rest, createRng(`${seed}:forecast`))];
}

function drawOne(state, side) {
  if (state.drawPiles[side].length > 0) {
    state.hands[side].push(state.drawPiles[side].shift());
  }
}

function drawIfPossible(state) {
  drawOne(state, 'player');
  drawOne(state, 'opponent');
}

function setFreshChoice(state) {
  const forecast = state.forecast;
  const firstOpen = SECTORS.find((sector) => sector.id !== forecast.veil)?.id ?? 'east';
  state.choice = {
    cardId: null,
    mode: 'focus',
    focusSector: forecast.beacon,
    heavySector: firstOpen,
  };
}

function finish(state, winner, reason) {
  state.phase = 'finished';
  state.outcome = winner;
  state.finishReason = reason;
}

function decideNormalEnd(state) {
  const playerLead = state.scores.player - state.scores.opponent;
  const remainingRounds = Math.max(0, state.roundLimit - state.round);

  // Only end early when the trailing side cannot catch up, even by winning
  // the maximum three Chart available to one player in every remaining round.
  if (remainingRounds > 0 && Math.abs(playerLead) > MAX_CHARTS_PER_PLAYER_PER_ROUND * remainingRounds) {
    finish(state, playerLead > 0 ? 'player' : 'opponent', 'score-clinch');
    return true;
  }

  if (state.round >= state.roundLimit) {
    if (playerLead !== 0) {
      finish(state, playerLead > 0 ? 'player' : 'opponent', 'round-limit');
      return true;
    }
    if (state.territories.player !== state.territories.opponent) {
      finish(state, state.territories.player > state.territories.opponent ? 'player' : 'opponent', 'territory-lead');
      return true;
    }
    state.phase = 'sudden-ready';
    state.finishReason = 'dead-heat';
    return true;
  }
  return false;
}

export function createGame({ seed = 'asterlock-demo', difficulty = 'standard' } = {}) {
  const randomPlayer = createRng(`${seed}:player-deck`);
  const randomOpponent = createRng(`${seed}:opponent-deck`);
  const playerDeck = createDeck(randomPlayer);
  const opponentDeck = createDeck(randomOpponent);
  const forecastDeck = makeForecastDeck(seed);
  const state = {
    seed: String(seed),
    difficulty: DIFFICULTIES[difficulty] ? difficulty : 'standard',
    roundLimit: roundLimitFor(difficulty),
    phase: 'planning',
    round: 1,
    sudden: false,
    suddenRound: 0,
    forecastDeck,
    forecastIndex: 0,
    forecast: forecastDeck[0],
    lastForecast: forecastDeck[0],
    hands: {
      player: drawCards(playerDeck, START_HAND_SIZE),
      opponent: drawCards(opponentDeck, START_HAND_SIZE),
    },
    drawPiles: { player: playerDeck, opponent: opponentDeck },
    scores: { player: 0, opponent: 0 },
    territories: { player: 0, opponent: 0 },
    choice: null,
    history: [],
    lastActions: null,
    roundResult: null,
    outcome: null,
    finishReason: null,
    aiPickSerial: 0,
    isRevealing: false,
    pendingActions: null,
  };
  setFreshChoice(state);
  return state;
}

export function setChoice(state, updates) {
  if (state.phase !== 'planning' || state.isRevealing) return state;
  state.choice = { ...state.choice, ...updates };
  return state;
}

export function applyResolvedRound(state, playerAction, opponentAction) {
  if (state.phase !== 'planning' || !playerAction || !opponentAction) {
    throw new Error('Round is not ready to resolve.');
  }
  const forecastAtCommit = state.forecast;
  const resolution = state.sudden
    ? resolveSuddenSignal(playerAction, opponentAction, forecastAtCommit)
    : resolveRound(playerAction, opponentAction, forecastAtCommit);

  removeCard(state.hands.player, playerAction.cardId);
  removeCard(state.hands.opponent, opponentAction.cardId);
  state.lastActions = { player: playerAction, opponent: opponentAction };
  state.roundResult = resolution;
  state.history.push({
    round: state.sudden ? `S${state.suddenRound}` : state.round,
    sudden: state.sudden,
    forecast: forecastAtCommit,
    player: { card: playerAction.card, mode: playerAction.mode, target: playerAction.target, heavySector: playerAction.heavySector },
    opponent: { card: opponentAction.card, mode: opponentAction.mode, target: opponentAction.target, heavySector: opponentAction.heavySector },
    sectorResults: resolution.sectorResults,
  });

  if (state.sudden) {
    if (resolution.playerPoints > 0) {
      state.scores.player += resolution.playerPoints;
      finish(state, 'player', 'sudden-signal');
    } else if (resolution.opponentPoints > 0) {
      state.scores.opponent += resolution.opponentPoints;
      finish(state, 'opponent', 'sudden-signal');
    } else if (state.hands.player.length === 0 && state.drawPiles.player.length === 0) {
      finish(state, 'draw', 'dead-heat');
    } else {
      state.phase = 'sudden-resolved';
    }
    return state;
  }

  state.scores.player += resolution.playerPoints;
  state.scores.opponent += resolution.opponentPoints;
  state.territories.player += resolution.playerTerritories;
  state.territories.opponent += resolution.opponentTerritories;

  if (!decideNormalEnd(state)) state.phase = 'resolved';
  return state;
}

export function advanceAfterResolution(state) {
  if (state.phase === 'resolved') {
    drawIfPossible(state);
    state.lastForecast = state.forecast;
    state.forecastIndex += 1;
    state.round += 1;
    state.forecast = state.forecastDeck[state.forecastIndex] ?? state.lastForecast;
    state.roundResult = null;
    state.lastActions = null;
    state.phase = 'planning';
    setFreshChoice(state);
    return state;
  }

  if (state.phase === 'sudden-ready') {
    state.sudden = true;
    state.suddenRound = 1;
    state.forecast = { ...state.lastForecast, beacon: 'zenith', veil: null, suddenSignal: true };
    state.roundResult = null;
    state.lastActions = null;
    state.phase = 'planning';
    setFreshChoice(state);
    return state;
  }

  if (state.phase === 'sudden-resolved') {
    drawIfPossible(state);
    if (state.hands.player.length === 0 || state.hands.opponent.length === 0) {
      finish(state, 'draw', 'dead-heat');
      return state;
    }
    state.suddenRound += 1;
    state.roundResult = null;
    state.lastActions = null;
    state.phase = 'planning';
    setFreshChoice(state);
  }
  return state;
}

