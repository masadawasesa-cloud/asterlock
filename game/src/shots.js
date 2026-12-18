import { createGame, applyResolvedRound, advanceAfterResolution } from './state.js';
import { chooseAIAction, makeAIView } from './ai.js';
import { legalActions } from './rules.js';
import { createRng } from './rng.js';
import { SECTORS } from './config.js';

function mirroredView(state, serial, difficulty) {
  return {
    seed: `${state.seed}:tavi`,
    pickSerial: serial,
    difficulty,
    sudden: state.sudden,
    forecast: state.forecast,
    opponentHand: state.hands.player,
    playerHand: state.hands.opponent,
    history: state.history.map((entry) => ({ ...entry, player: entry.opponent, opponent: entry.player })),
  };
}

function playToState({ seed, difficulty, playerPolicy, stopAfterRounds = Infinity }) {
  const state = createGame({ seed, difficulty });
  const poorRng = createRng(`${seed}:bad`);
  let serial = 0;
  while (state.phase !== 'finished' && serial < 40 && state.round <= stopAfterRounds) {
    let playerAction;
    if (playerPolicy === 'poor') {
      const options = legalActions(state.hands.player, state.forecast, { sudden: state.sudden })
        .sort((a, b) => a.card.rank - b.card.rank);
      const lowOptions = options.slice(0, Math.max(1, Math.ceil(options.length * 0.25)));
      playerAction = lowOptions[Math.floor(poorRng() * lowOptions.length)];
    } else {
      const mode = playerPolicy === 'smart' ? 'sharp' : state.difficulty;
      playerAction = chooseAIAction(mirroredView(state, serial, mode));
    }
    const opponentAction = chooseAIAction(makeAIView(state));
    state.aiPickSerial += 1;
    applyResolvedRound(state, playerAction, opponentAction);
    if (state.phase !== 'finished') advanceAfterResolution(state);
    serial += 1;
  }
  return state;
}

/** Deterministic screenshot states; win/loss reached through the real rules. */
export function makeShotState(scene) {
  if (scene === 'table') {
    const state = playToState({
      seed: 'ASTERLOCK-CAPTURE-table-0',
      difficulty: 'standard',
      playerPolicy: 'mirror',
      stopAfterRounds: 3,
    });
    const card = [...state.hands.player].sort((a, b) => b.rank - a.rank)[0];
    const open = SECTORS.filter((sector) => sector.id !== state.forecast.veil);
    state.choice = { cardId: card.id, mode: 'sweep', focusSector: state.forecast.beacon, heavySector: open[0].id };
    return state;
  }
  if (scene === 'win') {
    return playToState({ seed: 'ASTERLOCK-CAPTURE-smart-0', difficulty: 'story', playerPolicy: 'smart' });
  }
  if (scene === 'loss') {
    return playToState({ seed: 'ASTERLOCK-CAPTURE-bad-0', difficulty: 'sharp', playerPolicy: 'poor' });
  }
  return createGame({ seed: 'ASTERLOCK-CAPTURE-table-0', difficulty: 'standard' });
}
