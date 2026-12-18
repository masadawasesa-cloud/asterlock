import { createGame, applyResolvedRound, advanceAfterResolution } from './state.js';
import { chooseAIAction, makeAIView } from './ai.js';
import { legalActions } from './rules.js';
import { createRng } from './rng.js';
import { SECTORS } from './config.js';

function mirroredView(state, tiedal, difficulty) {
  return {
    seed: `${state.seed}:tavi`,
    pickSerial: tiedal,
    difficulty,
    sudden: state.sudden,
    forecast: state.forecast,
    opponentHand: state.hands.player,
    playerHand: state.hands.opponent,
    history: state.history.map((entry) => ({
      ...entry,
      player: entry.opponent,
      opponent: entry.player,
    })),
  };
}

function playToState({ seed, difficulty, playerPolicy, stopAfterRounds = Infinity }) {
  const state = createGame({ seed, difficulty });
  const poorRng = createRng(`${seed}:bad`);
  let tiedal = 0;
  while (state.phase !== 'finished' && tiedal < 40 && state.round <= stopAfterRounds) {
    let playerAction;
    if (playerPolicy === 'poor') {
      const options = legalActions(state.hands.player, state.forecast, { sudden: state.sudden })
        .sort((a, b) => a.card.rank - b.card.rank);
      const lowOptions = options.slice(0, Math.max(1, Math.ceil(options.length * 0.25)));
      playerAction = lowOptions[Math.floor(poorRng() * lowOptions.length)];
    } else {
      const mode = playerPolicy === 'smart' ? 'sharp' : state.difficulty;
      playerAction = chooseAIAction(mirroredView(state, tiedal, mode));
    }
    const opponentAction = chooseAIAction(makeAIView(state));
    state.aiPickSerial += 1;
    applyResolvedRound(state, playerAction, opponentAction);
    if (state.phase !== 'finished') advanceAfterResolution(state);
    tiedal += 1;
  }
  return state;
}

/** Deterministic screenshot states. Win/loss scenes are reached through the real rules engine. */
export function makeShotState(scene) {
  if (scene === 'table') {
    const state = playToState({
      seed: 'ASTERLOCK-CAPTURE-table-8',
      difficulty: 'standard',
      playerPolicy: 'mirror',
      stopAfterRounds: 3,
    });
    const open = SECTORS.filter((sector) => sector.id !== state.forecast.veil);
    const veilSuit = state.forecast.resonance[state.forecast.veil];
    const card = [...state.hands.player]
      .filter((item) => item.suit === veilSuit)
      .sort((a, b) => b.rank - a.rank)[0]
      ?? [...state.hands.player].sort((a, b) => b.rank - a.rank)[0];
    state.choice = { cardId: card.id, mode: 'focus', focusSector: state.forecast.veil, heavySector: open[0].id };
    return state;
  }
  if (scene === 'win') {
    return playToState({
      seed: 'ASTERLOCK-CAPTURE-smart-1',
      difficulty: 'story',
      playerPolicy: 'smart',
    });
  }
  if (scene === 'loss') {
    return playToState({
      seed: 'ASTERLOCK-CAPTURE-bad-0',
      difficulty: 'sharp',
      playerPolicy: 'poor',
    });
  }
  return createGame({ seed: 'ASTERLOCK-CAPTURE-table-0', difficulty: 'standard' });
}
