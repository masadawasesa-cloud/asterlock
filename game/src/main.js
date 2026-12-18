import { renderApp } from './render.js';
import { chooseAIAction, makeAIView } from './ai.js';
import { currentAction } from './choices.js';
import { makeSeed } from './rng.js';
import { advanceAfterResolution, applyResolvedRound, createGame, setChoice } from './state.js';
import { SoundRack } from './audio.js';
import { makeShotState } from './shots.js';
import { SECTORS, SUIT_BY_ID } from './config.js';

const app = document.querySelector('#app');
const announcement = document.querySelector('#announcement');
const sound = new SoundRack();

function readSetting(key, fallback) {
  try {
    const value = localStorage.getItem(`asterlock:${key}`);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function saveSetting(key, value) {
  try { localStorage.setItem(`asterlock:${key}`, JSON.stringify(value)); } catch { /* private mode is fine */ }
}

const ui = {
  difficulty: readSetting('difficulty', 'standard'),
  soundEnabled: readSetting('sound', false),
  reducedMotion: readSetting('reducedMotion', false),
  onboardingSeen: readSetting('onboardingSeen', false),
  forecastHelp: false,
  forecastTransition: null,
  modal: null,
};
sound.setEnabled(ui.soundEnabled);

let screen = 'title';
let game = null;
let revealToken = 0;
let focusAfterModal = null;

function announce(text) {
  if (announcement) announcement.textContent = text;
}

function reducedMotionActive() {
  return ui.reducedMotion || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function focusElement(key) {
  if (!key) return false;
  const element = [...app.querySelectorAll('[data-focus-key]')].find((item) => item.dataset.focusKey === key);
  if (!element || element.disabled) return false;
  element.focus({ preventScroll: true });
  return true;
}

function render({ restoreFocus = true } = {}) {
  const prior = app.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
  app.innerHTML = renderApp({ screen, game, ui });
  document.documentElement.classList.toggle('reduce-motion', ui.reducedMotion);
  document.body.classList.toggle('modal-open', Boolean(ui.modal));
  if (ui.modal) {
    requestAnimationFrame(() => {
      const dialog = app.querySelector('[role="dialog"]');
      const first = dialog?.querySelector('button:not(:disabled)');
      (first || dialog)?.focus({ preventScroll: true });
    });
  } else if (restoreFocus) {
    requestAnimationFrame(() => focusElement(prior));
  }
  document.title = screen === 'title' ? 'Asterlock — Read the Light. Guard the Gap.' : 'Asterlock — Sky-Cartographer Duel';
}

function openModal(name) {
  if (ui.modal) return;
  focusAfterModal = document.activeElement?.dataset.focusKey ?? null;
  ui.modal = name;
  render({ restoreFocus: false });
}

function closeModal() {
  if (!ui.modal) return;
  const wasOnboarding = ui.modal === 'onboarding';
  if (wasOnboarding) {
    ui.onboardingSeen = true;
    saveSetting('onboardingSeen', true);
  }
  ui.modal = null;
  render({ restoreFocus: false });
  requestAnimationFrame(() => {
    const firstCard = wasOnboarding ? `card-${game?.hands.player[0]?.id ?? ''}` : null;
    if (!focusElement(firstCard) && !focusElement(focusAfterModal)) focusElement(screen === 'title' ? 'start-game' : 'show-rules');
  });
  if (wasOnboarding && game) announce(`${describeForecast(game.forecast, game.round)} Pick a card to begin.`);
}

function finishOnboarding() {
  if (ui.modal !== 'onboarding') return;
  ui.onboardingSeen = true;
  saveSetting('onboardingSeen', true);
  ui.modal = null;
  render({ restoreFocus: false });
  requestAnimationFrame(() => focusElement('card-' + (game?.hands.player[0]?.id ?? '')));
  announce(`${describeForecast(game?.forecast, game?.round)} Pick Tavi’s card for the first decision.`);
}

function describeForecast(forecast, round) {
  if (!forecast) return `Round ${round}. Pick a card and plan your signal.`;
  const beacon = SECTORS.find((sector) => sector.id === forecast.beacon)?.name ?? 'none';
  const veil = SECTORS.find((sector) => sector.id === forecast.veil)?.name ?? 'open';
  const resonances = SECTORS.map((sector) => `${sector.name} ${SUIT_BY_ID[forecast.resonance[sector.id]]?.name ?? 'no suit'}`).join(', ');
  return `Round ${round}. Beacon ${beacon} is worth 2 Chart. Veil ${veil} cannot be reached by Sweep; Focus pierces it. Resonance: ${resonances}; a matching suit gives plus one influence.`;
}

function startGame(seed = makeSeed()) {
  revealToken += 1;
  game = createGame({ seed, difficulty: ui.difficulty });
  game.screenSeed = seed;
  screen = 'game';
  ui.modal = ui.onboardingSeen ? null : 'onboarding';
  ui.forecastHelp = false;
  ui.forecastTransition = null;
  render({ restoreFocus: false });
  announce(ui.modal === 'onboarding'
    ? 'Three-step guide. Pick a card, compare Focus with Sweep, then outscore your rival by the round limit.'
    : `Duel started. Orin’s hand is open. ${describeForecast(game.forecast, game.round)}`);
}

function changeDifficulty(id) {
  if (!['story', 'standard', 'sharp'].includes(id)) return;
  ui.difficulty = id;
  saveSetting('difficulty', id);
  if (game && screen === 'game') game.difficulty = id;
  sound.play('tap');
  render();
  announce(`Difficulty ${id} chosen.`);
}

function toggleSound() {
  ui.soundEnabled = !ui.soundEnabled;
  sound.setEnabled(ui.soundEnabled);
  saveSetting('sound', ui.soundEnabled);
  render();
  if (ui.soundEnabled) sound.play('tap');
  announce(ui.soundEnabled ? 'Sound on.' : 'Sound off.');
}

function toggleMotion() {
  ui.reducedMotion = !ui.reducedMotion;
  saveSetting('reducedMotion', ui.reducedMotion);
  render();
  announce(ui.reducedMotion ? 'Motion reduced.' : 'Full motion on.');
}

function toggleForecastHelp() {
  ui.forecastHelp = !ui.forecastHelp;
  render();
  announce(ui.forecastHelp
    ? 'Forecast guide open: the Beacon is worth two Chart, a matching Resonance suit adds one influence, and the Veil closes its sector to Sweep.'
    : 'Forecast guide closed.');
}

function setPlayerCard(cardId) {
  if (!game || game.phase !== 'planning' || game.isRevealing) return;
  const card = game.hands.player.find((item) => item.id === cardId);
  if (!card) return;
  setChoice(game, { cardId });
  sound.play('card');
  render();
  announce(`Card ${card.rank} ${card.suit} chosen. Focus adds one precision influence and puts all value in one sector; Sweep splits value across two open sectors. Check the projection before locking.`);
}

function commitAction() {
  if (!game || game.phase !== 'planning' || game.isRevealing) return;
  const playerAction = currentAction(game);
  if (!playerAction) {
    sound.play('deny');
    announce('Pick a card before locking your signal.');
    return;
  }
  let opponentAction;
  try {
    // makeAIView deliberately omits the player's current card/mode/target selection.
    opponentAction = chooseAIAction(makeAIView(game));
  } catch (error) {
    console.error('AI action failed:', error);
    sound.play('deny');
    announce('Orin cannot lock a signal yet. Try again.');
    return;
  }
  game.aiPickSerial += 1;
  game.pendingActions = { player: playerAction, opponent: opponentAction };
  game.isRevealing = true;
  const token = ++revealToken;
  sound.play('lock');
  render({ restoreFocus: false });
  announce('Tavi locks a signal. Orin reveals his map.');
  window.setTimeout(() => {
    if (token !== revealToken || !game || !game.pendingActions) return;
    const pending = game.pendingActions;
    game.isRevealing = false;
    game.pendingActions = null;
    try {
      applyResolvedRound(game, pending.player, pending.opponent);
    } catch (error) {
      console.error('Round resolution failed:', error);
      announce('Round failed to resolve. Reload the duel to try again.');
      render({ restoreFocus: false });
      return;
    }
    const result = game.roundResult;
    if (game.phase === 'finished') {
      sound.play(game.outcome === 'player' ? 'win' : game.outcome === 'opponent' ? 'loss' : 'capture');
      announce(game.outcome === 'player' ? 'Tavi wins. The sky map is locked.' : game.outcome === 'opponent' ? 'Orin wins this duel.' : 'The duel ends in a draw.');
    } else if (game.phase === 'sudden-ready') {
      sound.play('tap');
      announce('Score and sector count tied. Sudden Signal will decide the winner.');
    } else if (result.playerPoints > result.opponentPoints) {
      sound.play('capture');
      announce(`Tavi gains ${result.playerPoints} Chart this round. Orin gains ${result.opponentPoints}.`);
    } else if (result.opponentPoints > result.playerPoints) {
      sound.play('impact');
      announce(`Orin gains ${result.opponentPoints} Chart this round. Tavi gains ${result.playerPoints}.`);
    } else {
      sound.play('tap');
      announce('Round tied; no Chart changes hands.');
    }
    render({ restoreFocus: false });
    requestAnimationFrame(() => {
      const next = app.querySelector('[data-focus-key="advance-round"]');
      (next || app.querySelector('[data-focus-key="restart"]'))?.focus({ preventScroll: true });
    });
  }, reducedMotionActive() ? 80 : 880);
}

function advanceRound() {
  if (!game) return;
  const before = game.phase;
  const previousForecast = game.forecast;
  advanceAfterResolution(game);
  const beaconMoved = previousForecast?.beacon !== game.forecast?.beacon;
  const veilMoved = previousForecast?.veil !== game.forecast?.veil;
  if (game.phase === 'planning' && (beaconMoved || veilMoved)) {
    const transition = {
      fromBeacon: previousForecast?.beacon ?? null,
      toBeacon: game.forecast?.beacon ?? null,
      fromVeil: previousForecast?.veil ?? null,
      toVeil: game.forecast?.veil ?? null,
    };
    ui.forecastTransition = transition;
    window.setTimeout(() => {
      if (ui.forecastTransition === transition) ui.forecastTransition = null;
    }, reducedMotionActive() ? 80 : 940);
  } else {
    ui.forecastTransition = null;
  }
  render({ restoreFocus: false });
  if (game.phase === 'planning' && game.sudden && before === 'sudden-ready') {
    announce('Sudden Signal. Focus on the Beacon is mandatory; card value, one Precision, and Resonance set influence. Highest influence wins three Chart.');
  } else if (game.phase === 'planning' && game.sudden) {
    announce('The next signal begins. Focus your card on the Beacon; Precision and Resonance count.');
  } else if (game.phase === 'planning') {
    announce(describeForecast(game.forecast, game.round));
  }
}

function handleAction(button) {
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  switch (action) {
    case 'start':
      sound.play('tap');
      startGame();
      break;
    case 'restart':
      sound.play('tap');
      startGame();
      break;
    case 'back-title':
      revealToken += 1;
      screen = 'title';
      game = null;
      ui.modal = null;
      ui.forecastTransition = null;
      ui.forecastHelp = false;
      render({ restoreFocus: false });
      announce('Back to title Asterlock.');
      break;
    case 'show-rules':
      openModal('rules');
      break;
    case 'show-history':
      openModal('history');
      break;
    case 'show-onboarding':
      ui.modal = null;
      openModal('onboarding');
      break;
    case 'toggle-forecast-help':
      toggleForecastHelp();
      break;
    case 'finish-onboarding':
      finishOnboarding();
      break;
    case 'skip-onboarding':
      closeModal();
      break;
    case 'show-settings':
      openModal('settings');
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'toggle-sound':
      toggleSound();
      break;
    case 'toggle-motion':
      toggleMotion();
      break;
    case 'set-difficulty':
      changeDifficulty(button.dataset.difficulty);
      break;
    case 'select-card':
      setPlayerCard(button.dataset.cardId);
      break;
    case 'choose-mode':
      if (!game || !game.choice.cardId || game.sudden || game.phase !== 'planning') return;
      setChoice(game, { mode: button.dataset.mode });
      sound.play(button.dataset.mode === 'sweep' ? 'sweep' : 'focus');
      render();
      announce(button.dataset.mode === 'sweep'
        ? 'Sweep chosen. Card value splits across two open sectors; an odd value gives one extra influence to the heavy-share sector. Sweep cannot reach the Veil.'
        : 'Focus chosen. Full card value plus one precision influence into one sector; a matching Resonance suit adds one more. Focus pierces the Veil.');
      break;
    case 'choose-sector':
      if (!game || game.choice.mode !== 'focus' || game.phase !== 'planning') return;
      setChoice(game, { focusSector: button.dataset.sector });
      sound.play(button.dataset.sector === game.forecast.veil ? 'veil' : 'tap');
      render();
      break;
    case 'choose-heavy':
      if (!game || game.choice.mode !== 'sweep' || game.phase !== 'planning') return;
      setChoice(game, { heavySector: button.dataset.sector });
      sound.play('tap');
      render();
      break;
    case 'commit':
      commitAction();
      break;
    case 'advance':
      advanceRound();
      break;
    default:
      break;
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.classList.contains('modal-scrim') && event.target !== button) return;
  handleAction(button);
});

function cycleSector(direction) {
  if (!game || game.phase !== 'planning') return;
  const sectors = game.choice.mode === 'sweep'
    ? game.forecast.veil ? ['east', 'zenith', 'west'].filter((id) => id !== game.forecast.veil) : ['east', 'zenith', 'west']
    : ['east', 'zenith', 'west'];
  const current = game.choice.mode === 'sweep' ? game.choice.heavySector : game.choice.focusSector;
  const index = sectors.indexOf(current);
  const next = sectors[(index + direction + sectors.length) % sectors.length];
  if (game.choice.mode === 'sweep') setChoice(game, { heavySector: next });
  else setChoice(game, { focusSector: next });
  render();
}

function onKeyDown(event) {
  if (event.key === 'Escape') {
    if (ui.modal) {
      event.preventDefault();
      closeModal();
    } else if (ui.forecastHelp) {
      event.preventDefault();
      toggleForecastHelp();
    } else if (game?.phase === 'planning' && game.choice.cardId && !game.isRevealing) {
      event.preventDefault();
      setChoice(game, { cardId: null });
      render({ restoreFocus: false });
      announce('Card choice cancelled.');
    }
    return;
  }

  if (ui.modal) {
    if (event.key === 'Tab') {
      const dialog = app.querySelector('[role="dialog"]');
      const focusable = [...(dialog?.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])') ?? [])];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    return;
  }

  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (key === 'm') { event.preventDefault(); toggleSound(); return; }
  if (key === 'h') { event.preventDefault(); openModal('rules'); return; }
  if (key === 'l' && screen === 'game' && game) { event.preventDefault(); openModal('history'); return; }

  if (screen === 'title') {
    if (event.key === 'Enter' && (event.target === document.body || event.target === app)) {
      event.preventDefault();
      startGame();
    }
    return;
  }

  if (!game) return;
  if (game.phase === 'planning' && !game.isRevealing) {
    if (/^[1-5]$/.test(event.key)) {
      event.preventDefault();
      const card = game.hands.player[Number(event.key) - 1];
      if (card) setPlayerCard(card.id);
      return;
    }
    if (key === 'f' && !game.sudden && game.choice.cardId) {
      event.preventDefault(); setChoice(game, { mode: 'focus' }); sound.play('focus'); render(); announce('Focus chosen: card value plus one Precision into one sector; the Veil can be pierced.'); return;
    }
    if (key === 's' && !game.sudden && game.choice.cardId) {
      event.preventDefault(); setChoice(game, { mode: 'sweep' }); sound.play('sweep'); render(); announce('Sweep chosen: card value splits across two open sectors; the Veil stays closed.'); return;
    }
    if (event.key === 'ArrowLeft') { event.preventDefault(); cycleSector(-1); return; }
    if (event.key === 'ArrowRight') { event.preventDefault(); cycleSector(1); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      if (event.target === document.body || event.target === app || event.target.getAttribute?.('role') === 'status') {
        event.preventDefault(); commitAction();
      }
      return;
    }
  }
  if (['resolved', 'sudden-ready', 'sudden-resolved'].includes(game.phase) && (event.key === 'Enter' || event.key === ' ')) {
    if (event.target === document.body || event.target === app) { event.preventDefault(); advanceRound(); }
  }
  if (game.phase === 'finished' && (key === 'r' || event.key === 'Enter')) {
    event.preventDefault(); startGame();
  }
}

document.addEventListener('keydown', onKeyDown);

const query = new URLSearchParams(location.search);
const shot = query.get('shot');
if (shot && ['title', 'table', 'win', 'loss'].includes(shot)) {
  if (shot === 'title') screen = 'title';
  else {
    game = makeShotState(shot);
    screen = 'game';
  }
} else {
  screen = 'title';
}
render({ restoreFocus: false });
