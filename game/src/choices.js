import { makeAction } from './rules.js';

export function currentAction(state) {
  if (!state || state.phase !== 'planning' || !state.choice?.cardId) return null;
  const card = state.hands.player.find((item) => item.id === state.choice.cardId);
  if (!card) return null;
  try {
    return makeAction(
      card,
      state.choice.mode,
      state.choice.focusSector,
      state.choice.heavySector,
      state.forecast,
      { sudden: state.sudden },
    );
  } catch {
    return null;
  }
}
