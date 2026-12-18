import { renderApp } from './render.js';
import { chooseAIAction, makeAIView } from './ai.js';
import { currentAction } from './choices.js';
import { makeSeed } from './rng.js';
import { advanceAfterResolution, applyResolvedRound, createGame, setChoice } from './state.js';
import { SoundRack } from './audio.js';
import { makeShotState } from './shots.js';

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

function focusElement(key) {
  if (!key) return false;
  const element = [...app.querySelectorAll('[data-focus-key]')]
    .find((item) => item.dataset.focusKey === key);
  if (!element || element.disabled) return false;
  element.focus({ preventScroll: true });
  return true;
}

function render({ restoreFocus = true } = {}) {
  const prior = app.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
  app.innerHTML = renderApp({ screen, game, ui });
  document.documentElement.classList.toggle('reduce-motion', ui.reducedMotion);
  if (ui.modal) {
    requestAnimationFrame(() => {
      const dialog = app.querySelector('[role="dialog"]');
      const first = dialog?.querySelector('button:not(:disabled)');
      (first || dialog)?.focus({ preventScroll: true });
    });
  } else if (restoreFocus) {
    requestAnimationFrame(() => focusElement(prior));
  }
  document.title = screen === 'title'
    ? 'Asterlock — Read the light. Guard the gap.'
    : 'Asterlock — Sky-Cartographer Duel';
}

function openModal(name) {
  if (ui.modal) return;
  focusAfterModal = document.activeElement?.dataset.focusKey ?? null;
  ui.modal = name;
  render({ restoreFocus: false });
}

function closeModal() {
  if (!ui.modal) return;
  ui.modal = null;
  render({ restoreFocus: false });
  requestAnimationFrame(() => {
    if (!focusElement(focusAfterModal)) focusElement(screen === 'title' ? 'start-game' : 'show-rules');
  });
}

function startGame(seed = makeSeed()) {
  revealToken += 1;
  game = createGame({ seed, difficulty: ui.difficulty });
  game.screenSeed = seed;
  screen = 'game';
  ui.modal = null;
  render({ restoreFocus: false });
  announce('Duel started. Orin’s hand is open. Pick one of Tavi’s cards, then Focus or Sweep.');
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

function setPlayerCard(cardId) {
  if (!game || game.phase !== 'planning' || game.isRevealing) return;
  const card = game.hands.player.find((item) => item.id === cardId);
  if (!card) return;
  setChoice(game, { cardId });
  sound.play('card');
  render();
  announce(`Card ${card.rank} ${card.suit} picked. Choose Focus or Sweep.`);
}

function commitAction() {
  if (!game || game.phase !== 'planning' || game.isRevealing) return;
  const playerAction = currentAction(game);
  if (!playerAction) {
    announce('Pick a card before locking the signal.');
    return;
  }
  let opponentAction;
  try {
    // makeAIView deliberately omits the player's current card/mode/target.
    opponentAction = chooseAIAction(makeAIView(game));
  } catch (error) {
    console.error('AI action failed:', error);
    announce('Orin could not lock a signal. Try again.');
    return;
  }
  game.aiPickSerial += 1;
  game.pendingActions = { player: playerAction, opponent: opponentAction };
  game.isRevealing = true;
  const token = ++revealToken;
  sound.play(playerAction.mode === 'sweep' ? 'sweep' : 'focus');
  render({ restoreFocus: false });
  announce('Tavi locks the signal. Orin reveals his chart.');
  window.setTimeout(() => {
    if (token !== revealToken || !game || !game.pendingActions) return;
    const pending = game.pendingActions;
    game.isRevealing = false;
    game.pendingActions = null;
    try {
      applyResolvedRound(game, pending.player, pending.opponent);
    } catch (error) {
      console.error('Round resolution failed:', error);
      announce('The round failed to resolve. Reload the duel to try again.');
      render({ restoreFocus: false });
      return;
    }
    const result = game.roundResult;
    if (game.phase === 'finished') {
      sound.play(game.outcome === 'player' ? 'win' : game.outcome === 'opponent' ? 'loss' : 'capture');
      announce(game.outcome === 'player' ? 'Tavi wins. The sky chart is locked.'
        : game.outcome === 'opponent' ? 'Orin wins this duel.' : 'The duel ends in a draw.');
    } else if (game.phase === 'sudden-ready') {
      sound.play('tap');
      announce('Score and sectors tied. Sudden Signal decides the winner.');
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
  }, ui.reducedMotion ? 80 : 660);
}

function advanceRound() {
  if (!game) return;
  const before = game.phase;
  advanceAfterResolution(game);
  render({ restoreFocus: false });
  if (game.phase === 'planning' && game.sudden && before === 'sudden-ready') {
    announce('Sudden Signal. Focus is forced onto the Beacon; highest share wins three Chart.');
  } else if (game.phase === 'planning' && game.sudden) {
    announce('Next signal begins. Pick a card for the Beacon.');
  } else if (game.phase === 'planning') {
    announce(`Round ${game.round}. A new Forecast opens. Pick a card and a way to read it.`);
  }
}

function handleAction(button) {
  if (!button || button.disabled) return;
  switch (button.dataset.action) {
    case 'start':
    case 'restart':
      sound.play('tap');
      startGame();
      break;
    case 'back-title':
      revealToken += 1;
      screen = 'title';
      game = null;
      ui.modal = null;
      render({ restoreFocus: false });
      announce('Back to the Asterlock title.');
      break;
    case 'show-rules': openModal('rules'); break;
    case 'show-settings': openModal('settings'); break;
    case 'close-modal': closeModal(); break;
    case 'toggle-sound': toggleSound(); break;
    case 'toggle-motion': toggleMotion(); break;
    case 'set-difficulty': changeDifficulty(button.dataset.difficulty); break;
    case 'select-card': setPlayerCard(button.dataset.cardId); break;
    case 'choose-mode':
      if (!game || !game.choice.cardId || game.sudden || game.phase !== 'planning') return;
      setChoice(game, { mode: button.dataset.mode });
      sound.play('tap');
      render();
      announce(button.dataset.mode === 'sweep'
        ? 'Sweep chosen. Pick the open sector for the heavy share on an odd rank.'
        : 'Focus chosen. Pick one sector; Focus can pierce the Veil.');
      break;
    case 'choose-sector':
      if (!game || game.choice.mode !== 'focus' || game.phase !== 'planning') return;
      setChoice(game, { focusSector: button.dataset.sector });
      sound.play('tap');
      render();
      break;
    case 'choose-heavy':
      if (!game || game.choice.mode !== 'sweep' || game.phase !== 'planning') return;
      setChoice(game, { heavySector: button.dataset.sector });
      sound.play('tap');
      render();
      break;
    case 'commit': commitAction(); break;
    case 'advance': advanceRound(); break;
    default: break;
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
  const all = ['east', 'zenith', 'west'];
  const sectors = game.choice.mode === 'sweep' && game.forecast.veil
    ? all.filter((id) => id !== game.forecast.veil)
    : all;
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
    } else if (game?.phase === 'planning' && game.choice.cardId && !game.isRevealing) {
      event.preventDefault();
      setChoice(game, { cardId: null });
      render({ restoreFocus: false });
      announce('Card pick cancelled.');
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
      event.preventDefault(); setChoice(game, { mode: 'focus' }); render(); return;
    }
    if (key === 's' && !game.sudden && game.choice.cardId) {
      event.preventDefault(); setChoice(game, { mode: 'sweep' }); render(); return;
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
  if (['resolved', 'sudden-ready', 'sudden-resolved'].includes(game.phase)
      && (event.key === 'Enter' || event.key === ' ')) {
    if (event.target === document.body || event.target === app) { event.preventDefault(); advanceRound(); }
  }
  if (game.phase === 'finished' && (key === 'r' || event.key === 'Enter')) {
    event.preventDefault(); startGame();
  }
}

document.addEventListener('keydown', onKeyDown);

// Deterministic screenshot scenes (?shot=table|title|win|loss), staged
// through the real rules engine; also a small hook for scripted checks.
window.__asterlock = {
  get game() { return game; },
  get screen() { return screen; },
  startGame,
};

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
