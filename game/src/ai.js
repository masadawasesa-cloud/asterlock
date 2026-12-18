import { DIFFICULTIES, SECTORS } from './config.js';
import { calculateInfluence, legalActions, resolveRound, resolveSuddenSignal } from './rules.js';
import { createRng } from './rng.js';

// Orin plays by the same rules and sees only public information: both open
// hands, the Forecast, and the history. The player's staged choice is
// deliberately absent from the view, so the read stays honest.
function actionPotential(action, forecast) {
  let value = 0;
  for (const sector of SECTORS) {
    const influence = calculateInfluence(action, sector.id, forecast);
    if (!influence) continue;
    const weight = sector.id === forecast.beacon ? 1.42 : 0.76;
    value += weight * (0.42 + influence * 0.115);
  }
  if (action.mode === 'focus' && action.target === forecast.beacon) {
    value += action.card.suit === forecast.resonance?.[forecast.beacon] ? 0.36 : 0.12;
  }
  return value;
}

function predictedPlayerMoves(view, actions, temperature) {
  const recent = view.history.filter((entry) => !entry.sudden).slice(-4);
  const modeCounts = { focus: 0, sweep: 0 };
  for (const entry of recent) modeCounts[entry.player.mode] = (modeCounts[entry.player.mode] ?? 0) + 1;
  const scored = actions.map((action) => {
    let score = actionPotential(action, view.forecast);
    if (recent.length) score += (modeCounts[action.mode] / recent.length) * 0.16;
    return { action, score };
  });
  const max = Math.max(...scored.map((entry) => entry.score));
  const weights = scored.map((entry) => Math.exp((entry.score - max) / Math.max(0.25, temperature)));
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  return scored.map((entry, index) => ({ action: entry.action, probability: weights[index] / total }));
}

function utilityForAI(aiAction, predictedMoves, view, reserveCost) {
  let expected = 0;
  for (const prediction of predictedMoves) {
    const result = view.sudden
      ? resolveSuddenSignal(prediction.action, aiAction, view.forecast)
      : resolveRound(prediction.action, aiAction, view.forecast);
    const scoreSwing = result.opponentPoints - result.playerPoints;
    const territorySwing = result.opponentTerritories - result.playerTerritories;
    expected += prediction.probability * (scoreSwing + territorySwing * 0.18);
  }
  // A small, transparent opportunity cost discourages spending every high rank immediately.
  expected -= aiAction.card.rank * reserveCost;
  if (aiAction.mode === 'focus' && aiAction.target === view.forecast.beacon
      && aiAction.card.suit === view.forecast.resonance?.[view.forecast.beacon]) {
    expected += 0.08;
  }
  return expected;
}

export function chooseAIAction(view) {
  const difficulty = DIFFICULTIES[view.difficulty] ?? DIFFICULTIES.standard;
  const aiActions = legalActions(view.opponentHand, view.forecast, { sudden: view.sudden });
  if (!aiActions.length) throw new Error('Orin has no legal card to play.');
  const playerActions = legalActions(view.playerHand, view.forecast, { sudden: view.sudden });
  const predictions = predictedPlayerMoves(view, playerActions, difficulty.temperature);
  const ranked = aiActions
    .map((action) => ({ action, value: utilityForAI(action, predictions, view, difficulty.reserve) }))
    .sort((a, b) => b.value - a.value);
  const poolSize = Math.max(1, Math.ceil(ranked.length * difficulty.topShare));
  const pool = ranked.slice(0, poolSize);
  const max = pool[0].value;
  const weights = pool.map((entry) => Math.exp((entry.value - max) / Math.max(0.32, difficulty.temperature)));
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const random = createRng(`${view.seed}:orin:${view.pickSerial}`);
  let roll = random() * total;
  for (let i = 0; i < pool.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return pool[i].action;
  }
  return pool[0].action;
}

export function makeAIView(state) {
  return {
    seed: state.seed,
    pickSerial: state.aiPickSerial,
    difficulty: state.difficulty,
    sudden: state.sudden,
    forecast: state.forecast,
    opponentHand: state.hands.opponent,
    playerHand: state.hands.player,
    history: state.history,
  };
}
