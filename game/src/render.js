import { DIFFICULTIES, NORMAL_ROUNDS, SECTORS, SUIT_BY_ID, TARGET_CHART } from './config.js';
import { glyphSvg, orbitSvg } from './art.js';
import { calculateInfluence } from './rules.js';
import { currentAction } from './choices.js';

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function focusKey(name) {
  return `data-focus-key="${escapeHTML(name)}"`;
}

function renderScore(name, score, side, territory) {
  const pips = Array.from({ length: TARGET_CHART }, (_, index) =>
    `<i class="score-pip ${index < score ? 'is-lit' : ''}" aria-hidden="true"></i>`).join('');
  return `<div class="scorecard scorecard--${side}">
    <div class="scorecard-name"><span class="score-dot" aria-hidden="true"></span><span>${name}</span><small>${territory} SECTORS</small></div>
    <div class="scorecard-value"><strong>${score}</strong><span>/${TARGET_CHART}</span></div>
    <div class="score-pips" aria-label="${score} of ${TARGET_CHART} Chart">${pips}</div>
  </div>`;
}

function renderCard(card, { selected = false, compact = false, disabled = false, owner = 'player' } = {}) {
  const suit = SUIT_BY_ID[card.suit];
  if (!suit) return '';
  const label = `${suit.name} card, value ${card.rank}`;
  const classes = ['signal-card', `signal-card--${suit.id}`, compact ? 'signal-card--compact' : '',
    selected ? 'is-selected' : '', owner === 'opponent' ? 'signal-card--public' : ''].filter(Boolean).join(' ');
  const contents = `<span class="card-corner card-corner--top"><b>${card.rank}</b><i>${glyphSvg(card.suit)}</i></span>
    <span class="card-art" aria-hidden="true"><i class="card-art-halo"></i><span class="card-art-glyph">${glyphSvg(card.suit)}</span><span class="card-art-ink"></span></span>
    <span class="card-corner card-corner--bottom"><b>${suit.name}</b><small>SIGNAL</small></span>`;
  if (owner === 'player') {
    return `<button class="${classes}" type="button" data-action="select-card" data-card-id="${escapeHTML(card.id)}" ${focusKey(`card-${card.id}`)} aria-label="${label}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>${contents}</button>`;
  }
  return `<div class="${classes}" role="listitem" aria-label="${label}">${contents}</div>`;
}

function renderSector(state, sector, actionPreview) {
  const forecast = state.forecast;
  const resonance = forecast.resonance[sector.id];
  const suit = SUIT_BY_ID[resonance];
  const result = state.roundResult?.sectorResults?.find((entry) => entry.sector === sector.id);
  const isBeacon = forecast.beacon === sector.id;
  const isVeil = forecast.veil === sector.id;
  const canChoose = state.phase === 'planning' && !state.isRevealing && !state.sudden;
  const focusTarget = state.choice.mode === 'focus' && state.choice.focusSector === sector.id;
  const sweepTarget = state.choice.mode === 'sweep' && sector.id !== forecast.veil;
  const heavyTarget = state.choice.mode === 'sweep' && state.choice.heavySector === sector.id;
  const selectable = canChoose && (state.choice.mode === 'focus' || !isVeil);
  const preview = actionPreview ? calculateInfluence(actionPreview, sector.id, forecast) : 0;
  const playerInf = result ? result.playerInfluence : preview;
  const opponentInf = result ? result.opponentInfluence : null;
  const classes = [
    'sector-tile', `sector-tile--${sector.id}`,
    isBeacon ? 'is-beacon' : '', isVeil ? 'is-veiled' : '',
    focusTarget || heavyTarget ? 'is-targeted' : '', sweepTarget ? 'is-swept' : '',
    result?.winner === 'player' ? 'is-won-player' : '',
    result?.winner === 'opponent' ? 'is-won-opponent' : '',
  ].filter(Boolean).join(' ');
  const badges = `${isBeacon
    ? '<span class="sector-badge sector-badge--beacon"><b aria-hidden="true">✦</b> BEACON · 2</span>'
    : '<span class="sector-badge sector-badge--plain">CHART · 1</span>'}${isVeil
    ? '<span class="sector-badge sector-badge--veil">VEIL · NO SWEEP</span>' : ''}`;
  const chosenCard = state.hands.player.find((c) => c.id === state.choice.cardId);
  const caption = state.sudden ? 'TARGET'
    : state.choice.mode === 'focus' ? (focusTarget ? 'FOCUS POINT' : 'PICK TARGET')
    : isVeil ? 'VEILED'
    : heavyTarget && chosenCard?.rank % 2 ? 'HEAVY SHARE' : 'IN SWEEP RANGE';
  const influence = result
    ? `<div class="influence-row"><span class="influence-chip influence-chip--tavi">TAVI <b>${playerInf}</b></span><span class="influence-chip influence-chip--orin">ORIN <b>${opponentInf}</b></span></div>`
    : `<div class="influence-row"><span class="influence-chip influence-chip--tavi ${preview ? 'has-preview' : ''}">${preview ? `TAVI <b>${preview}</b>` : 'PICK A CARD'}</span><span class="influence-chip influence-chip--orin">ORIN <b>?</b></span></div>`;
  const body = `<span class="sector-head"><b>${sector.label}</b><span class="sector-compass">${sector.compass}</span></span>
    <span class="sector-badges">${badges}</span>
    <span class="sector-illustration" aria-hidden="true">${orbitSvg()}<span class="sector-glyph sector-glyph--${resonance}">${glyphSvg(resonance)}</span><span class="sector-star">✦</span></span>
    <span class="sector-resonance"><span class="resonance-chip resonance-chip--${resonance}">${glyphSvg(resonance)} <span>RESONANCE ${suit.short}</span></span></span>
    ${influence}
    <span class="sector-target-note">${caption}</span>`;
  if (selectable) {
    const action = state.choice.mode === 'sweep' ? 'choose-heavy' : 'choose-sector';
    return `<button class="${classes}" type="button" data-action="${action}" data-sector="${sector.id}" ${focusKey(`sector-${sector.id}`)} aria-label="${sector.label}, ${suit.name} resonance${isBeacon ? ', Beacon worth two' : ', one Chart'}${isVeil ? ', Veil, Sweep cannot reach it' : ''}${state.choice.mode === 'sweep' ? ', pick the sector for the heavy share on an odd rank' : ''}" aria-pressed="${focusTarget || heavyTarget}" ${state.isRevealing ? 'disabled' : ''}>${body}</button>`;
  }
  return `<div class="${classes}" role="group" aria-label="${sector.label}, ${suit.name} resonance${isBeacon ? ', Beacon' : ''}${isVeil ? ', Veil' : ''}">${body}</div>`;
}

function renderSfx(state) {
  if (state.isRevealing) {
    const lettering = state.pendingActions?.player?.mode === 'sweep' ? 'WUSSH!' : 'TZING!';
    return `<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">${lettering}</span>`;
  }
  if (state.phase === 'sudden-ready' || state.phase === 'sudden-resolved') {
    return '<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">TZING!</span>';
  }
  if (state.phase !== 'resolved' || !state.roundResult) return '';
  const p = state.roundResult.playerPoints;
  const o = state.roundResult.opponentPoints;
  if (p > o) return '<span class="sfx-stamp sfx-stamp--capture" aria-hidden="true">JRENG!</span>';
  if (o > p) return '<span class="sfx-stamp sfx-stamp--impact" aria-hidden="true">BRAK!</span>';
  return '<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">PAW!</span>';
}

function renderActionDock(state, preview) {
  if (state.phase === 'resolved') {
    const player = state.roundResult.playerPoints;
    const opponent = state.roundResult.opponentPoints;
    const headline = player > opponent ? 'Tavi wins this round’s reading.'
      : opponent > player ? 'Orin read the sectors sharper.' : 'No Chart changes hands.';
    return `<div class="result-dock"><div class="result-copy"><b>${headline}</b><span>+${player} Chart for Tavi · +${opponent} Chart for Orin</span></div><button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>NEXT ROUND <span aria-hidden="true">→</span></button></div>`;
  }
  if (state.phase === 'sudden-ready') {
    return `<div class="result-dock result-dock--sudden"><div class="result-copy"><b>Score and sectors are tied.</b><span>One last signal will settle the chart.</span></div><button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>OPEN SUDDEN SIGNAL <span aria-hidden="true">→</span></button></div>`;
  }
  if (state.phase === 'sudden-resolved') {
    return `<div class="result-dock result-dock--sudden"><div class="result-copy"><b>Signals matched.</b><span>Lock the next card; nobody holds the Beacon yet.</span></div><button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>NEXT SIGNAL <span aria-hidden="true">→</span></button></div>`;
  }

  const canCommit = Boolean(preview) && !state.isRevealing;
  let previewText = 'Pick one card from Tavi’s hand.';
  if (preview) {
    const card = preview.card;
    const suit = SUIT_BY_ID[card.suit];
    if (state.sudden) {
      const influence = calculateInfluence(preview, state.forecast.beacon, state.forecast);
      previewText = `${card.rank} ${suit.name} → Beacon ${influence} signal. Focus is forced; Sweep is off.`;
    } else if (preview.mode === 'focus') {
      const sector = SECTORS.find((entry) => entry.id === preview.target);
      const influence = calculateInfluence(preview, preview.target, state.forecast);
      previewText = `${card.rank} ${suit.name} → ${sector?.name ?? 'sector'}: ${influence} signal${influence > card.rank ? ' · Resonance match +1' : ''}.`;
    } else {
      const open = SECTORS.filter((entry) => entry.id !== state.forecast.veil);
      const high = Math.ceil(card.rank / 2);
      const low = Math.floor(card.rank / 2);
      const heavyName = state.choice.heavySector === open[0].id ? open[0].name : open[1].name;
      previewText = `Sweep ${suit.name}: ${high} to ${heavyName}, ${low} to the other open sector${card.rank % 2 ? ' · pick the side that takes the heavy share' : ''}.`;
    }
  }
  const modeDisabled = !state.choice.cardId || state.sudden || state.isRevealing;
  return `<div class="action-dock ${state.isRevealing ? 'is-revealing' : ''}">
    <div class="mode-switch" role="group" aria-label="Choose how to read the signal">
      <button class="mode-button ${state.choice.mode === 'focus' ? 'is-active' : ''}" type="button" data-action="choose-mode" data-mode="focus" ${focusKey('mode-focus')} aria-pressed="${state.choice.mode === 'focus'}" ${modeDisabled ? 'disabled' : ''}><span class="mode-icon mode-icon--focus" aria-hidden="true">⌁</span><span><b>FOCUS</b><small>1 sector · full value</small></span></button>
      <button class="mode-button ${state.choice.mode === 'sweep' ? 'is-active' : ''}" type="button" data-action="choose-mode" data-mode="sweep" ${focusKey('mode-sweep')} aria-pressed="${state.choice.mode === 'sweep'}" ${modeDisabled ? 'disabled' : ''}><span class="mode-icon mode-icon--sweep" aria-hidden="true">↗</span><span><b>SWEEP</b><small>2 sectors · value split</small></span></button>
    </div>
    <div class="action-preview" aria-live="polite"><span class="preview-pin" aria-hidden="true"></span><span>${state.isRevealing ? 'ORIN LOCKS HIS CHART…' : escapeHTML(previewText)}</span></div>
    <button class="action-button action-button--primary commit-button" type="button" data-action="commit" ${focusKey('commit')} ${canCommit ? '' : 'disabled'}>${state.isRevealing ? 'ORIN REVEALS…' : 'LOCK SIGNAL'} <span aria-hidden="true">↗</span></button>
  </div>`;
}

function renderPlayerHand(state) {
  const disabled = state.phase !== 'planning' || state.isRevealing;
  const cards = state.hands.player.map((card) => renderCard(card, {
    selected: card.id === state.choice.cardId, disabled, owner: 'player',
  })).join('');
  return `<section class="player-hand-row" aria-label="Tavi’s hand">
    <div class="player-identity"><span class="player-mark" aria-hidden="true">T</span><div><b>TAVI QUILL</b><small>FIELD CARTOGRAPHER</small></div><span class="hand-counter">${state.hands.player.length}<small> CARDS</small></span></div>
    <div class="player-hand" role="list" aria-label="Playable cards">${cards || '<p class="empty-hand">No signals left.</p>'}</div>
    <div class="keyboard-hint"><kbd>1–5</kbd> PICK <kbd>F</kbd> FOCUS <kbd>S</kbd> SWEEP</div>
  </section>`;
}

function renderOpponentHand(state) {
  const cards = state.hands.opponent.map((card) => renderCard(card, { compact: true, owner: 'opponent' })).join('');
  const recentModes = state.history.filter((entry) => !entry.sudden).slice(-4).map((entry) => entry.opponent.mode);
  const focusCount = recentModes.filter((mode) => mode === 'focus').length;
  const tell = recentModes.length >= 2
    ? (focusCount >= Math.ceil(recentModes.length / 2)
      ? 'Orin often locks one sector.' : 'Orin often spreads two signals.')
    : 'He often locks the Beacon when his suit matches.';
  return `<section class="opponent-hand-row" aria-label="Orin’s open hand">
    <div class="opponent-identity"><span class="opponent-mark" aria-hidden="true">O</span><div><b>ORIN VALE</b><small>${escapeHTML(tell)}</small></div><span class="opponent-count">${state.hands.opponent.length}<small> VISIBLE</small></span></div>
    <div class="opponent-hand" role="list" aria-label="Orin’s visible cards">${cards || '<p class="empty-hand">No signals left.</p>'}</div>
    <div class="public-key"><span class="public-dot" aria-hidden="true"></span> OPEN HAND</div>
  </section>`;
}

function renderRoundLabel(state) {
  return state.sudden
    ? `SUDDEN SIGNAL <b>${String(state.suddenRound).padStart(2, '0')}</b>`
    : `ROUND <b>${String(state.round).padStart(2, '0')}</b><span> / ${NORMAL_ROUNDS}</span>`;
}

export function renderTitle(ui) {
  return `<section class="app-screen title-screen">
    <div class="title-art" aria-hidden="true"></div><div class="title-shade" aria-hidden="true"></div>
    <header class="title-topbar"><div class="mini-brand"><span class="brand-orbit" aria-hidden="true">✦</span><b>FIELD NOTES <small>NO. 01</small></b></div><div class="title-tools">
      <button class="icon-button" type="button" data-action="toggle-sound" ${focusKey('toggle-sound')} aria-label="${ui.soundEnabled ? 'Mute sound' : 'Enable sound'}" aria-pressed="${ui.soundEnabled}">${ui.soundEnabled ? '♫' : '♪'}<span class="button-label">SOUND</span></button>
      <button class="icon-button" type="button" data-action="show-settings" ${focusKey('show-settings')} aria-label="Settings">⚙<span class="button-label">SETTINGS</span></button>
      <button class="icon-button" type="button" data-action="show-rules" ${focusKey('show-rules')}>? <span class="button-label">RULES</span></button>
    </div></header>
    <div class="title-layout">
      <div class="title-copy">
        <p class="eyebrow"><span class="eyebrow-line"></span> A SKY-CARTOGRAPHER DUEL <span class="eyebrow-line"></span></p>
        <h1 class="game-logo">ASTER<span>LOCK</span><i aria-hidden="true">✦</i></h1>
        <p class="title-tagline">READ THE LIGHT. <em>GUARD THE GAP.</em></p>
        <p class="title-description">Sweep two sectors with a split signal — or Focus its full value into one, straight through the Veil.</p>
        <div class="title-mechanics"><span><i class="mechanic-ring" aria-hidden="true">↗</i> <b>REACH</b></span><b class="mechanic-vs">VS</b><span><i class="mechanic-ring mechanic-ring--amber" aria-hidden="true">⌁</i> <b>PRECISION</b></span></div>
        <div class="difficulty-picker" role="group" aria-label="Choose difficulty">
          ${Object.values(DIFFICULTIES).map((item) => `<button type="button" class="difficulty-button ${ui.difficulty === item.id ? 'is-active' : ''}" data-action="set-difficulty" data-difficulty="${item.id}" ${focusKey(`difficulty-${item.id}`)} aria-pressed="${ui.difficulty === item.id}" title="${item.subtitle}">${item.name}</button>`).join('')}
        </div>
        <div class="title-actions"><button class="action-button action-button--primary title-start" type="button" data-action="start" ${focusKey('start-game')}>START DUEL <span aria-hidden="true">→</span></button><button class="text-button" type="button" data-action="show-rules" ${focusKey('show-rules-secondary')}>HOW TO PLAY <span aria-hidden="true">↗</span></button></div>
        <p class="title-footnote">OFFLINE · NO CONNECTION · <span>± 3–6 MINUTES</span></p>
      </div>
    </div>
    <div class="title-wake-label" aria-hidden="true"><span>THE WAKE</span><i></i><small>BEACON SIGHTED</small></div>
    <div class="title-caption" aria-hidden="true"><span>THE OBSERVATORY ABOVE THE STAR CURRENT</span><span>THE SKY CHANGES EVERY ROUND</span></div>
    ${renderModal(ui.modal, ui)}
  </section>`;
}

export function renderGame(state, ui) {
  if (!state) return renderTitle(ui);
  if (state.phase === 'finished') return renderGameOver(state, ui);
  const preview = currentAction(state);
  const forecastLabel = state.sudden ? 'DECIDING SIGNAL' : `FORECAST ${String(state.round).padStart(2, '0')}`;
  const sectorTiles = SECTORS.map((sector) => renderSector(state, sector, preview)).join('');
  const musicButton = `<button class="icon-button icon-button--small" type="button" data-action="toggle-sound" ${focusKey('toggle-sound')} aria-label="${ui.soundEnabled ? 'Mute sound' : 'Enable sound'}" aria-pressed="${ui.soundEnabled}">${ui.soundEnabled ? '♫' : '♪'}</button>`;
  const veilName = SECTORS.find((s) => s.id === state.forecast.veil)?.name ?? '—';
  return `<section class="app-screen duel-screen">
    <div class="duel-art" aria-hidden="true"></div><div class="duel-grain" aria-hidden="true"></div>
    <header class="duel-topbar">
      <button class="duel-brand" type="button" data-action="back-title" ${focusKey('back-title')} aria-label="Back to title"><span class="brand-orbit" aria-hidden="true">✦</span><span><b>ASTERLOCK</b><small>FIELD NOTES 01</small></span></button>
      <div class="top-scoreboard">${renderScore('TAVI', state.scores.player, 'tavi', state.territories.player)}<span class="score-divider" aria-hidden="true">—</span>${renderScore('ORIN', state.scores.opponent, 'orin', state.territories.opponent)}</div>
      <div class="top-controls"><span class="round-tag">${renderRoundLabel(state)}</span><button class="icon-button icon-button--small" type="button" data-action="show-settings" ${focusKey('show-settings')} aria-label="Settings">⚙</button><button class="icon-button icon-button--small" type="button" data-action="show-rules" ${focusKey('show-rules')}>? <span class="sr-only">Rules</span></button>${musicButton}</div>
    </header>
    ${renderOpponentHand(state)}
    <section class="arena-stage" aria-label="Three-sector signal board">
      <div class="arena-backdrop" aria-hidden="true"></div>
      <div class="arena-topline"><span class="forecast-stamp"><i aria-hidden="true">✦</i> ${forecastLabel}</span><span class="forecast-note">${state.sudden ? 'VEIL OPEN · FOCUS ONLY' : `BEACON x2 · VEIL COVERS ${escapeHTML(veilName)}`}</span><span class="turn-dots">${state.sudden ? '◆ SUDDEN' : '✦ BEACON'}</span></div>
      <div class="arena-table">
        <div class="character-panel character-panel--tavi" aria-label="Tavi Quill"><img src="./assets/tavi.webp" alt="" draggable="false"><span class="character-caption"><b>TAVI</b><small>THE FIELD CARTOGRAPHER</small></span><span class="portrait-ink" aria-hidden="true"></span></div>
        <div class="sector-board">${sectorTiles}<div class="board-sfx">${renderSfx(state)}</div></div>
        <div class="character-panel character-panel--orin" aria-label="Orin Vale"><img src="./assets/orin.webp" alt="" draggable="false"><span class="character-caption"><b>ORIN</b><small>THE ARCHIVIST</small></span><span class="portrait-ink" aria-hidden="true"></span></div>
      </div>
      ${state.isRevealing ? '<div class="reveal-ribbon" role="status"><span class="reveal-star" aria-hidden="true">✦</span> ORIN REVEALS HIS CHART… <span class="reveal-star" aria-hidden="true">✦</span></div>' : ''}
      ${renderActionDock(state, preview)}
    </section>
    ${renderPlayerHand(state)}
    ${renderModal(ui.modal, ui)}
  </section>`;
}

function reasonText(state) {
  if (state.finishReason === 'target') return `The ${TARGET_CHART} Chart target is reached.`;
  if (state.finishReason === 'chart-lead') return 'The chart with the most Chart wins after nine Forecasts.';
  if (state.finishReason === 'territory-lead') return 'Scores tied; sectors ever held break the tie.';
  if (state.finishReason === 'sudden-signal') return 'One Focus broke the deadlock and locked the Beacon.';
  if (state.finishReason === 'dead-heat') return 'No signal was left to separate the two cartographers.';
  return 'One chart finally reads more complete than the other.';
}

function renderGameOver(state, ui) {
  const playerWon = state.outcome === 'player';
  const drawn = state.outcome === 'draw';
  const sfx = drawn ? 'JRENG?' : playerWon ? 'JRENG!' : 'GUBRAK!';
  const title = drawn ? 'DEAD HEAT' : playerWon ? 'CHART UNLOCKED' : 'THE SKY SLIPS AWAY';
  const subtitle = drawn ? 'Two cartographers. One sky that has not chosen.'
    : playerWon ? 'Tavi catches the last trace of The Wake.'
    : 'Orin locks the Beacon first this time.';
  return `<section class="app-screen end-screen ${playerWon ? 'end-screen--win' : drawn ? 'end-screen--draw' : 'end-screen--loss'}">
    <div class="end-art" aria-hidden="true"></div><div class="end-shade" aria-hidden="true"></div>
    <header class="end-topbar"><button class="duel-brand" type="button" data-action="back-title" ${focusKey('back-title')}><span class="brand-orbit" aria-hidden="true">✦</span><span><b>ASTERLOCK</b><small>CHART CLOSED</small></span></button><span class="end-round-tag">${state.sudden ? 'SUDDEN SIGNAL' : `FINISHED · ROUND ${String(state.round).padStart(2, '0')}`}</span><button class="icon-button" type="button" data-action="show-rules" ${focusKey('show-rules')}>? <span class="button-label">RULES</span></button></header>
    <div class="end-composition"><div class="end-copy"><p class="eyebrow"><span class="eyebrow-line"></span> SKY NOTES <span class="eyebrow-line"></span></p><div class="end-sfx" aria-hidden="true">${sfx}</div><h1>${title}</h1><p class="end-subtitle">${subtitle}</p><p class="end-reason">${reasonText(state)}</p><div class="end-score"><span>TAVI</span><b>${state.scores.player} — ${state.scores.opponent}</b><span>ORIN</span></div><div class="end-progress"><i style="--fill:${Math.min(100, (state.scores.player / TARGET_CHART) * 100)}%"></i><i style="--fill:${Math.min(100, (state.scores.opponent / TARGET_CHART) * 100)}%"></i></div><div class="end-actions"><button class="action-button action-button--primary" type="button" data-action="restart" ${focusKey('restart')}>REMATCH <span aria-hidden="true">↻</span></button><button class="text-button" type="button" data-action="back-title" ${focusKey('back-title-secondary')}>BACK TO TITLE <span aria-hidden="true">↗</span></button></div></div>
      <div class="end-characters"><div class="end-character end-character--tavi"><img src="./assets/tavi.webp" alt=""><span>TAVI<br><small>THE FIELD CARTOGRAPHER</small></span></div><div class="end-beacon" aria-hidden="true">${orbitSvg()}<b>✦</b></div><div class="end-character end-character--orin"><img src="./assets/orin.webp" alt=""><span>ORIN<br><small>THE ARCHIVIST</small></span></div></div></div>
    <footer class="end-footer"><span>ASTERLOCK · READ THE LIGHT. GUARD THE GAP.</span><span>SEED ${escapeHTML(state.seed)}</span></footer>
    ${renderModal(ui.modal, ui)}
  </section>`;
}

function renderModal(modal, ui) {
  if (!modal) return '';
  if (modal === 'rules') {
    return `<div class="modal-scrim" data-action="close-modal" role="presentation"><section class="comic-modal rules-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1" ${focusKey('modal')}>
      <button class="modal-close" type="button" data-action="close-modal" ${focusKey('close-modal')} aria-label="Close rules">×</button>
      <p class="eyebrow"><span class="eyebrow-line"></span> FIELD GUIDE 01 <span class="eyebrow-line"></span></p><h2 id="modal-title">READ THE PATTERN.</h2><p class="modal-lede">Every round is one decision: reach wider, or lock one signal down.</p>
      <div class="rule-panels"><article class="rule-panel"><span class="rule-number">01</span><b>READ THE FORECAST</b><p>The Beacon is worth <strong>2 Chart</strong>. The Veil closes one sector to Sweep. A matching suit adds <strong>+1 signal</strong>.</p><div class="rule-mini">✦ BEACON <span>·</span> ◌ VEIL</div></article><article class="rule-panel"><span class="rule-number">02</span><b>PICK ONE CARD</b><p><strong>Focus:</strong> full value into one sector, Veil included. <strong>Sweep:</strong> split the value across the two open sectors.</p><div class="rule-mini">FOCUS <span>VS</span> SWEEP</div></article><article class="rule-panel"><span class="rule-number">03</span><b>READ YOUR RIVAL</b><p>Both hands stay visible; this round’s picks stay hidden until both lock. Highest influence holds the sector.</p><div class="rule-mini">8 CHART TO WIN</div></article></div>
      <div class="modal-bottom"><span>KEYBOARD: 1–5 CARD · F/S MODE · ENTER LOCK · H HELP</span><button class="action-button action-button--primary" type="button" data-action="close-modal" ${focusKey('close-modal-primary')}>GOT IT <span aria-hidden="true">→</span></button></div>
    </section></div>`;
  }
  if (modal === 'settings') {
    const difficulty = DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard;
    return `<div class="modal-scrim" data-action="close-modal" role="presentation"><section class="comic-modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1" ${focusKey('modal')}>
      <button class="modal-close" type="button" data-action="close-modal" ${focusKey('close-modal')} aria-label="Close settings">×</button><p class="eyebrow"><span class="eyebrow-line"></span> OBSERVATORY SETTINGS <span class="eyebrow-line"></span></p><h2 id="modal-title">SETTINGS</h2>
      <div class="settings-list"><button type="button" class="setting-row" data-action="toggle-sound" ${focusKey('toggle-sound-setting')} aria-pressed="${ui.soundEnabled}"><span><b>Signal sound</b><small>Optional synthesised effects.</small></span><strong>${ui.soundEnabled ? 'ON' : 'OFF'}</strong></button><button type="button" class="setting-row" data-action="toggle-motion" ${focusKey('toggle-motion')} aria-pressed="${ui.reducedMotion}"><span><b>Reduce motion</b><small>Turn off shake and long transitions.</small></span><strong>${ui.reducedMotion ? 'ON' : 'OFF'}</strong></button><div class="setting-row setting-row--static"><span><b>Difficulty</b><small>${escapeHTML(difficulty.subtitle)}</small></span><strong>${escapeHTML(difficulty.name)}</strong></div></div>
      <div class="modal-bottom"><span>ALL ASSETS LOAD FROM LOCAL FILES.</span><button class="action-button action-button--primary" type="button" data-action="close-modal" ${focusKey('close-modal-primary')}>DONE <span aria-hidden="true">→</span></button></div>
    </section></div>`;
  }
  return '';
}

export function renderApp({ screen, game, ui }) {
  if (screen === 'title') return renderTitle(ui);
  return renderGame(game, ui);
}
