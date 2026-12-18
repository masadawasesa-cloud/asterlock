import { DIFFICULTIES, FOCUS_PRECISION_BONUS, SECTORS, SUITS, SUIT_BY_ID } from './config.js';
import { glyphSvg, orbitSvg } from './art.js';
import { calculateInfluence, legalActions } from './rules.js';
import { currentAction } from './choices.js';

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function focusKey(name) {
  return `data-focus-key="${escapeHTML(name)}"`;
}

function modeWord(mode) {
  return mode === 'sweep' ? 'Sweep' : 'Focus';
}

function renderScore(name, score, side, territory, delta = 0) {
  return `<div class="scorecard scorecard--${side}">
    <div class="scorecard-name"><span class="score-dot" aria-hidden="true"></span><span>${name}</span><small>${territory} SECTORS</small></div>
    <div class="scorecard-value"><strong>${score}</strong><span>CHART</span>${delta > 0 ? `<em class="score-delta" aria-label="gained ${delta} Chart">+${delta}</em>` : ''}</div>
  </div>`;
}

function renderLeaderIndicator(state) {
  const lead = state.scores.player - state.scores.opponent;
  if (lead === 0) return '<span class="score-lead-indicator score-lead-indicator--tied" aria-label="Chart score tied; sectors break the tie"><i aria-hidden="true">◆</i><b>TIED SCORE</b><strong>SECTORS</strong></span>';
  const side = lead > 0 ? 'tavi' : 'orin';
  const amount = Math.abs(lead);
  const name = lead > 0 ? 'TAVI' : 'ORIN';
  return `<span class="score-lead-indicator score-lead-indicator--${side}" aria-label="${name} leads by ${amount} Chart"><i aria-hidden="true">◆</i><b>${name} LEADS</b><strong>+${amount}</strong></span>`;
}

function characterReactionClass(state, side) {
  const sectors = state.roundResult?.sectorResults ?? [];
  const wins = sectors.filter((entry) => entry.winner === side).length;
  const losses = sectors.filter((entry) => entry.winner && entry.winner !== side).length;
  if (wins > losses) return 'is-react-win';
  if (losses > wins) return 'is-react-loss';
  return '';
}

function renderCard(card, { selected = false, compact = false, disabled = false, owner = 'player', launching = false, pending = false } = {}) {
  const suit = SUIT_BY_ID[card.suit];
  if (!suit) return '';
  const label = `Card ${suit.name}, value ${card.rank}`;
  const classes = ['signal-card', `signal-card--${suit.id}`, compact ? 'signal-card--compact' : '', selected ? 'is-selected' : '', launching ? 'is-launching' : '', pending ? 'is-pending' : '', owner === 'opponent' ? 'signal-card--public' : ''].filter(Boolean).join(' ');
  const contents = `<span class="card-corner card-corner--top"><b>${card.rank}</b><i>${glyphSvg(card.suit)}</i></span>
    <span class="card-art" aria-hidden="true"><i class="card-art-halo"></i><span class="card-art-glyph">${glyphSvg(card.suit)}</span><span class="card-art-ink"></span></span>
    <span class="card-corner card-corner--bottom"><b>${suit.name}</b><small>SIGNAL</small></span>`;
  if (owner === 'player') {
    return `<button class="${classes}" type="button" data-action="select-card" data-card-id="${escapeHTML(card.id)}" ${focusKey(`card-${card.id}`)} aria-label="${label}" aria-pressed="${selected}" ${disabled ? 'disabled' : ''}>${contents}</button>`;
  }
  return `<div class="${classes}" data-card-id="${escapeHTML(card.id)}" role="listitem" aria-label="${label}">${contents}</div>`;
}

function renderSector(state, sector, actionPreview, opponentCeiling, ui) {
  const forecast = state.forecast;
  const resonance = forecast.resonance[sector.id];
  const suit = SUIT_BY_ID[resonance];
  const result = state.roundResult?.sectorResults?.find((entry) => entry.sector === sector.id);
  const isBeacon = forecast.beacon === sector.id;
  const isVeil = forecast.veil === sector.id;
  const beaconArriving = ui.forecastTransition?.toBeacon === sector.id && ui.forecastTransition?.fromBeacon !== sector.id;
  const veilArriving = ui.forecastTransition?.toVeil === sector.id && ui.forecastTransition?.fromVeil !== sector.id;
  const canChoose = state.phase === 'planning' && !state.isRevealing && !state.sudden;
  const focusTarget = state.choice.mode === 'focus' && state.choice.focusSector === sector.id;
  const sweepTarget = state.choice.mode === 'sweep' && !isVeil;
  const heavyTarget = state.choice.mode === 'sweep' && state.choice.heavySector === sector.id;
  const veilBlocked = isVeil && state.choice.mode === 'sweep' && !result;
  const selectable = canChoose && (state.choice.mode === 'focus' || !isVeil);
  const preview = actionPreview ? calculateInfluence(actionPreview, sector.id, forecast) : 0;
  const playerInf = result ? result.playerInfluence : preview;
  const opponentInf = result ? result.opponentInfluence : null;
  const wonByPlayer = result?.winner === 'player';
  const wonByOpponent = result?.winner === 'opponent';
  const sectorLabel = sector.name === 'EAST' ? 'East' : sector.name === 'WEST' ? 'West' : 'Zenith';
  const chartValue = state.sudden ? 3 : isBeacon ? 2 : 1;
  const inResolution = Boolean(result);
  const classes = [
    'sector-tile', `sector-tile--${sector.id}`,
    isBeacon ? 'is-beacon' : '', isVeil ? 'is-veiled' : '',
    beaconArriving || veilArriving ? 'is-forecast-arriving' : '',
    focusTarget || heavyTarget ? 'is-targeted' : '', sweepTarget ? 'is-swept' : '',
    veilBlocked ? 'is-sweep-blocked' : '',
    wonByPlayer ? 'is-won-player' : '', wonByOpponent ? 'is-won-opponent' : '',
    result?.winner === null ? 'is-tied' : '',
  ].filter(Boolean).join(' ');
  const statusBadges = `${isBeacon ? '<span class="sector-badge sector-badge--beacon"><b aria-hidden="true">✦</b> BEACON <strong>2 CHART</strong></span>' : '<span class="sector-badge sector-badge--plain">CHART <strong>1</strong></span>'}${isVeil ? '<span class="sector-badge sector-badge--veil"><b aria-hidden="true">▧</b> VEIL</span>' : ''}`;
  let statusText;
  if (result) {
    statusText = result.winner === 'player' ? `TAVI +${result.points} CHART` : result.winner === 'opponent' ? `ORIN +${result.points} CHART` : 'TIED · NO CHART';
  } else if (state.isRevealing) {
    statusText = 'CARD LOCKED · REVEALING RESULT…';
  } else if (veilBlocked) {
    statusText = 'VEIL: NO SWEEP · FOCUS PIERCES';
  } else if (!actionPreview) {
    statusText = 'PICK A CARD TO PROJECT';
  } else if (preview === 0) {
    statusText = 'NOT TARGETED BY THIS ACTION';
  } else if (preview > opponentCeiling) {
    statusText = `SAFE · AT LEAST +${chartValue} CHART`;
  } else if (preview === opponentCeiling) {
    statusText = `TIE POSSIBLE · ORIN CAN REACH ${opponentCeiling}`;
  } else {
    statusText = `COUNTER POSSIBLE · ORIN CAN REACH ${opponentCeiling}`;
  }
  const influence = result
    ? `<div class="influence-readout" role="group" aria-label="Actual influence"><span class="influence-caption" aria-hidden="true">INFLUENCE</span><div class="influence-row"><span class="influence-chip influence-chip--tavi"><span>TAVI</span><b>${playerInf}</b></span><span class="influence-chip influence-chip--orin"><span>ORIN</span><b>${opponentInf}</b></span></div></div>`
    : `<div class="influence-readout" role="group" aria-label="Influence projection"><span class="influence-caption" aria-hidden="true">INFLUENCE</span><div class="influence-row"><span class="influence-chip influence-chip--tavi ${preview ? 'has-preview' : ''}"><span>TAVI</span><b>${preview || '—'}</b></span><span class="influence-chip influence-chip--orin"><span>ORIN MAKS.</span><b>${actionPreview && !state.isRevealing ? opponentCeiling : '?'}</b></span></div></div>`;
  const body = `<span class="sector-head"><b>${sectorLabel}</b><span class="sector-compass">${sector.compass}</span></span>
    <span class="sector-badges">${statusBadges}</span>
    <span class="sector-illustration sector-relief--${sector.id}" aria-hidden="true"><img class="sector-terrain" src="./assets/sector-${sector.id}-relief.webp" alt="" draggable="false"><span class="sector-capture-wave"></span>${orbitSvg()}<span class="sector-glyph sector-glyph--${resonance}">${glyphSvg(resonance)}</span><span class="sector-star">${isBeacon ? '✦' : '◆'}</span></span>
    <span class="sector-resonance"><span class="resonance-chip resonance-chip--${resonance}">${glyphSvg(resonance)} <span>RESONANCE ${suit.short} <b>+1</b></span></span></span>
    ${influence}
    <span class="sector-target-note ${result ? 'is-result' : ''}">${statusText}</span>`;
  const accessible = `${sectorLabel}. ${isBeacon ? 'Beacon, worth two Chart.' : 'Worth one Chart.'} Resonance ${suit.name}, a matching suit adds one influence.${isVeil ? ' Veil: Sweep cannot reach this sector, Focus can pierce it.' : ''}${result ? ` Result: Tavi ${playerInf}, Orin ${opponentInf}; ${statusText}.` : actionPreview ? ` Tavi projection ${preview}; Orin can reach at most ${opponentCeiling} with a legal action from the open hand.` : ''}`;
  if (selectable) {
    const action = state.choice.mode === 'sweep' ? 'choose-heavy' : 'choose-sector';
    const modeHint = state.choice.mode === 'sweep' ? ', pick the heavy-share side if the value is odd' : ', Focus gives plus one precision influence';
    return `<button class="${classes}" type="button" data-action="${action}" data-sector="${sector.id}" ${focusKey(`sector-${sector.id}`)} aria-label="${accessible}${modeHint}" aria-pressed="${focusTarget || heavyTarget}">${body}</button>`;
  }
  return `<div class="${classes}" role="group" aria-label="${accessible}">${body}</div>`;
}

function renderSfx(state) {
  if (state.isRevealing) {
    const mode = state.pendingActions?.player?.mode;
    const lettering = mode === 'sweep' ? 'WUSSH!' : 'TZING!';
    return `<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">${lettering}</span>`;
  }
  if (state.phase === 'sudden-ready' || state.phase === 'sudden-resolved') return '<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">TZING!</span>';
  if (state.phase !== 'resolved' || !state.roundResult) return '';
  const p = state.roundResult.playerPoints;
  const o = state.roundResult.opponentPoints;
  if (p > o) return '<span class="sfx-stamp sfx-stamp--capture" aria-hidden="true">JRENG!</span>';
  if (o > p) return '<span class="sfx-stamp sfx-stamp--impact" aria-hidden="true">BRAK!</span>';
  return '<span class="sfx-stamp sfx-stamp--small" aria-hidden="true">PAW!</span>';
}

function revealTargets(action, forecast) {
  if (!action) return [];
  if (action.mode === 'focus') return action.target ? [action.target] : [];
  return SECTORS.filter((sector) => sector.id !== forecast.veil).map((sector) => sector.id);
}

function renderRevealFX(state) {
  if (!state.isRevealing || !state.pendingActions) return '';
  const x = { east: 16.5, zenith: 50, west: 83.5 };
  const paths = [];
  const impacts = [];
  for (const side of ['player', 'opponent']) {
    const action = state.pendingActions[side];
    const targets = revealTargets(action, state.forecast);
    targets.forEach((target, index) => {
      const targetX = x[target];
      if (targetX === undefined) return;
      const startX = side === 'player' ? 0 : 100;
      const startY = side === 'player' ? 78 : 22;
      const curveY = side === 'player' ? 34 + index * 4 : 66 - index * 4;
      const delay = `${(side === 'opponent' ? .08 : 0) + index * .06}s`;
      const d = `M ${startX} ${startY} Q ${(startX + targetX) / 2} ${curveY} ${targetX} 50`;
      paths.push(`<path class="signal-trail signal-trail--${side} signal-trail--${action.mode}" data-target="${target}" d="${d}" pathLength="1" style="--trail-delay:${delay}"></path>`);
      impacts.push(`<circle class="signal-impact signal-impact--${side} ${target === state.forecast.veil ? 'signal-impact--veil' : ''}" data-target="${target}" cx="${targetX}" cy="50" r="2.2" style="--trail-delay:${delay}"></circle>`);
    });
  }
  const playerMode = state.pendingActions.player?.mode ?? 'focus';
  const opponentMode = state.pendingActions.opponent?.mode ?? 'focus';
  return `<div class="reveal-impact" aria-hidden="true" data-player-mode="${playerMode}" data-opponent-mode="${opponentMode}"><svg class="reveal-path-layer" viewBox="0 0 100 100" preserveAspectRatio="none"><defs><filter id="signal-glow"><feGaussianBlur stdDeviation="1.25" result="blur"></feGaussianBlur><feMerge><feMergeNode in="blur"></feMergeNode><feMergeNode in="SourceGraphic"></feMergeNode></feMerge></filter></defs>${paths.join('')}${impacts.join('')}</svg><span class="reveal-burst"><i></i><b>CLASH</b></span></div>`;
}

function renderForecastShift(state, ui) {
  const shift = ui.forecastTransition;
  if (!shift || state.phase !== 'planning') return '';
  const x = { east: 16.5, zenith: 50, west: 83.5 };
  const markers = [];
  for (const marker of ['beacon', 'veil']) {
    const from = shift[`from${marker[0].toUpperCase()}${marker.slice(1)}`];
    const to = shift[`to${marker[0].toUpperCase()}${marker.slice(1)}`];
    if (from === to || (!from && !to)) continue;
    const start = x[from] ?? x[to] ?? 50;
    const end = x[to] ?? start;
    const label = marker === 'beacon' ? 'BEACON' : 'VEIL';
    const icon = marker === 'beacon' ? '✦' : '▧';
    const departing = !to ? 'is-departing' : '';
    markers.push(`<span class="forecast-shift forecast-shift--${marker} ${departing}" style="--from-x:${start}%;--to-x:${end}%"><b>${icon}</b><small>${label}</small></span>`);
  }
  return markers.length ? `<div class="forecast-shift-layer" aria-hidden="true">${markers.join('')}</div>` : '';
}

function resultSectorLine(result) {
  return result.sectorResults.map((entry) => {
    const name = SECTORS.find((sector) => sector.id === entry.sector)?.name ?? entry.sector;
    const winner = entry.winner === 'player' ? 'Tavi' : entry.winner === 'opponent' ? 'Orin' : 'tied';
    return `${name} ${winner}${entry.points ? ` +${entry.points}` : ''}`;
  }).join(' · ');
}

function forecastShort(forecast) {
  if (!forecast) return 'The next sky map is not available yet.';
  const beacon = SECTORS.find((sector) => sector.id === forecast.beacon)?.name ?? '—';
  const veil = SECTORS.find((sector) => sector.id === forecast.veil)?.name ?? 'open';
  const beaconSuit = SUIT_BY_ID[forecast.resonance?.[forecast.beacon]]?.short ?? '—';
  return `Beacon ${beacon} · Veil ${veil} · Resonance Beacon ${beaconSuit}`;
}

function historyActionSummary(action, forecast) {
  if (!action?.card) return 'Signal not recorded';
  const suit = SUIT_BY_ID[action.card.suit];
  const cardText = `${action.card.rank} ${suit?.short ?? action.card.suit}`;
  if (action.mode === 'focus') {
    const target = SECTORS.find((sector) => sector.id === action.target)?.name ?? 'sector';
    return `${cardText} · FOCUS → ${target}${action.target === forecast?.veil ? ' · VEIL' : ''}`;
  }
  const open = SECTORS.filter((sector) => sector.id !== forecast?.veil);
  const heavy = open.find((sector) => sector.id === action.heavySector) ?? open[0];
  const light = open.find((sector) => sector.id !== heavy?.id) ?? open[1];
  return `${cardText} · SWEEP → ${heavy?.name ?? '—'} + ${light?.name ?? '—'}`;
}

function historyScore(entry, side) {
  return (entry.sectorResults ?? []).reduce((sum, sector) => sum + (sector.winner === side ? sector.points : 0), 0);
}

function renderHistoryModal(state) {
  if (!state) return '';
  const entries = [...state.history].reverse();
  const rows = entries.map((entry) => {
    const playerPoints = historyScore(entry, 'player');
    const opponentPoints = historyScore(entry, 'opponent');
    const roundName = entry.sudden ? `S${String(entry.round).replace(/^S/, '')}` : `R${String(entry.round).padStart(2, '0')}`;
    return `<article class="history-row" role="listitem">
      <header class="history-row-head"><b>${roundName}</b><span>TAVI ${playerPoints} <i>—</i> ORIN ${opponentPoints} CHART</span></header>
      <div class="history-actions"><p class="history-action history-action--tavi"><b>TAVI</b><span>${escapeHTML(historyActionSummary(entry.player, entry.forecast))}</span></p><p class="history-action history-action--orin"><b>ORIN</b><span>${escapeHTML(historyActionSummary(entry.opponent, entry.forecast))}</span></p></div>
      <p class="history-forecast">${escapeHTML(forecastShort(entry.forecast))}</p>
      <p class="history-sector-result">${escapeHTML(resultSectorLine({ sectorResults: entry.sectorResults ?? [] }))}</p>
    </article>`;
  }).join('');
  return `<div class="modal-scrim history-scrim" data-action="close-modal" role="presentation"><section class="comic-modal history-modal" role="dialog" aria-modal="true" aria-labelledby="history-title" tabindex="-1" ${focusKey('modal')}>
    <button class="modal-close" type="button" data-action="close-modal" ${focusKey('close-modal')} aria-label="Close round history">×</button>
    <p class="eyebrow"><span class="eyebrow-line"></span> FIELD LOG · ${entries.length} ROUND <span class="eyebrow-line"></span></p><h2 id="history-title">RE-READ THE SIGNALS.</h2><p class="modal-lede">The cards, modes, Forecast, and Chart contested every round.</p>
    <div class="history-list" role="list">${rows || '<p class="history-empty">No round has finished yet. Your first choice will be recorded here.</p>'}</div>
    <div class="modal-bottom"><span>PRESS L TO OPEN HISTORY.</span><button class="action-button action-button--primary" type="button" data-action="close-modal" ${focusKey('close-modal-primary')}>DONE <span aria-hidden="true">→</span></button></div>
  </section></div>`;
}

function renderActionDock(state, preview) {
  if (state.phase === 'resolved') {
    const result = state.roundResult;
    const next = state.forecastDeck[state.forecastIndex + 1] ?? null;
    return `<div class="result-dock result-dock--report" role="status" aria-live="polite">
      <div class="result-report-main"><span class="result-kicker">ROUND RESULT ${String(state.round).padStart(2, '0')}</span><b>TAVI +${result.playerPoints} <small>·</small> ORIN +${result.opponentPoints} CHART</b><span class="round-forecast-log">FORECAST · ${escapeHTML(forecastShort(state.forecast))}</span><span class="round-sector-log">${escapeHTML(resultSectorLine(result))}</span></div>
      <div class="next-forecast"><span>NEXT FORECAST</span><b>${escapeHTML(forecastShort(next))}</b></div>
      <button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>ROUND ${String(state.round + 1).padStart(2, '0')} <span aria-hidden="true">→</span></button>
    </div>`;
  }
  if (state.phase === 'sudden-ready') {
    return `<div class="result-dock result-dock--sudden" role="status"><div class="result-copy"><b>Chart and sectors tied after ${state.roundLimit} round.</b><span>One deciding signal will contest the Beacon, worth three Chart.</span></div><button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>OPEN SUDDEN SIGNAL <span aria-hidden="true">→</span></button></div>`;
  }
  if (state.phase === 'sudden-resolved') {
    const result = state.roundResult;
    const tavi = result?.playerPoints ?? 0;
    const orin = result?.opponentPoints ?? 0;
    return `<div class="result-dock result-dock--sudden" role="status"><div class="result-copy"><b>${tavi || orin ? `Deciding signal: Tavi +${tavi}, Orin +${orin} Chart.` : 'Signals are evenly matched.'}</b><span>${tavi || orin ? 'Beacon claimed; the duel result is about to be set.' : 'Nobody holds the Beacon yet; the next card decides.'}</span></div><button class="action-button action-button--primary" type="button" data-action="advance" ${focusKey('advance-round')}>NEXT SIGNAL <span aria-hidden="true">→</span></button></div>`;
  }

  const card = state.choice.cardId ? state.hands.player.find((item) => item.id === state.choice.cardId) : null;
  const open = SECTORS.filter((entry) => entry.id !== state.forecast.veil);
  const heavy = open.find((entry) => entry.id === state.choice.heavySector) ?? open[0];
  const light = open.find((entry) => entry.id !== heavy?.id) ?? heavy;
  const focusSector = SECTORS.find((entry) => entry.id === state.choice.focusSector) ?? SECTORS[0];
  const focusAction = card ? { card, mode: 'focus', target: focusSector.id } : null;
  const sweepAction = card && heavy ? { card, mode: 'sweep', heavySector: heavy.id } : null;
  const focusValue = focusAction ? calculateInfluence(focusAction, focusSector.id, state.forecast) : 0;
  const sweepHeavyValue = sweepAction ? calculateInfluence(sweepAction, heavy.id, state.forecast) : 0;
  const sweepLightValue = sweepAction && light ? calculateInfluence(sweepAction, light.id, state.forecast) : 0;
  const focusModeLabel = card
    ? `${focusValue} → ${focusSector.name}${state.forecast.veil === focusSector.id ? ' · PIERCES VEIL' : ''}`
    : `+${FOCUS_PRECISION_BONUS} PRECISION · 1 SECTOR`;
  const sweepModeLabel = state.sudden
    ? 'DISABLED · SUDDEN SIGNAL'
    : card
      ? `${sweepHeavyValue} + ${sweepLightValue} → ${heavy.name} / ${light.name}`
      : 'VALUE SPLIT · 2 OPEN';

  const canCommit = Boolean(preview) && !state.isRevealing;
  let previewText = 'Pick a card to preview influence.';
  if (preview) {
    const suit = SUIT_BY_ID[preview.card.suit];
    if (state.sudden) {
      const influence = calculateInfluence(preview, state.forecast.beacon, state.forecast);
      previewText = `${preview.card.rank} ${suit.short} +1 PRECISION → Beacon ${influence}. Lock Orin tersembunyi.`;
    } else if (preview.mode === 'focus') {
      const influence = calculateInfluence(preview, preview.target, state.forecast);
      const sector = SECTORS.find((entry) => entry.id === preview.target);
      previewText = `${preview.card.rank} ${suit.short} +1 PRECISION${state.forecast.resonance?.[preview.target] === preview.card.suit ? ' +1 RESONANCE' : ''} → ${sector?.name ?? 'sector'} ${influence}. Orin max ≠ lock.`;
    } else {
      previewText = `SWEEP ${suit.short}: ${heavy.name} ${sweepHeavyValue} + ${light.name} ${sweepLightValue}. Veil is closed.`;
    }
  }
  const focusDisabled = !card || state.sudden || state.isRevealing;
  const sweepDisabled = !card || state.sudden || state.isRevealing;
  return `<div class="action-dock ${state.isRevealing ? 'is-revealing' : ''}">
    <div class="mode-switch" role="group" aria-label="Choose how to read the signal">
      <button class="mode-button mode-button--focus ${state.choice.mode === 'focus' ? 'is-active' : ''}" type="button" data-action="choose-mode" data-mode="focus" ${focusKey('mode-focus')} aria-pressed="${state.choice.mode === 'focus'}" aria-label="Focus: full card value plus one precision into one sector; can pierce the Veil." ${focusDisabled ? 'disabled' : ''}><span class="mode-icon mode-icon--focus" aria-hidden="true">⌁</span><span><b>FOCUS</b><small>${escapeHTML(focusModeLabel)}</small></span></button>
      <button class="mode-button mode-button--sweep ${state.choice.mode === 'sweep' ? 'is-active' : ''}" type="button" data-action="choose-mode" data-mode="sweep" ${focusKey('mode-sweep')} aria-pressed="${state.choice.mode === 'sweep'}" aria-label="Sweep: split card value across two open sectors; cannot reach the Veil." ${sweepDisabled ? 'disabled' : ''}><span class="mode-icon mode-icon--sweep" aria-hidden="true">↗</span><span><b>SWEEP</b><small>${escapeHTML(sweepModeLabel)}</small></span></button>
    </div>
    <div class="action-preview" aria-live="polite"><span class="preview-pin" aria-hidden="true"></span><span>${state.isRevealing ? 'SIGNAL LOCKED · ORIN’S CHOICE STILL HIDDEN…' : escapeHTML(previewText)}</span></div>
    <button class="action-button action-button--primary commit-button" type="button" data-action="commit" ${focusKey('commit')} aria-label="Lock the projected signal" ${canCommit ? '' : 'disabled'}>${state.isRevealing ? 'REVEALING SIGNALS…' : 'LOCK SIGNAL'} <span aria-hidden="true">↗</span></button>
  </div>`;
}
function renderPlayerHand(state) {
  const disabled = state.phase !== 'planning' || state.isRevealing;
  const cards = state.hands.player.map((card) => renderCard(card, {
    selected: card.id === state.choice.cardId,
    compact: false,
    disabled,
    launching: state.isRevealing && card.id === state.pendingActions?.player?.cardId,
    owner: 'player',
  })).join('');
  return `<section class="player-hand-row" aria-label="Tavi’s hand">
    <div class="player-identity"><span class="player-mark" aria-hidden="true">T</span><div><b>TAVI QUILL</b><small>FIELD CARTOGRAPHER</small></div><span class="hand-counter">${state.hands.player.length}<small> CARDS</small></span></div>
    <div class="player-hand" role="list" aria-label="Playable cards">${cards || '<p class="empty-hand">No signals remain.</p>'}</div>
    <div class="keyboard-hint"><kbd>1–5</kbd> PICK <kbd>F</kbd> FOCUS <kbd>S</kbd> SWEEP</div>
  </section>`;
}

function getOrinTell(state) {
  const beaconSuitId = state.forecast.resonance?.[state.forecast.beacon];
  const matching = state.hands.opponent
    .filter((card) => card.suit === beaconSuitId)
    .sort((a, b) => b.rank - a.rank)[0];
  if (matching) {
    const suit = SUIT_BY_ID[matching.suit];
    const beacon = SECTORS.find((sector) => sector.id === state.forecast.beacon)?.name ?? 'Beacon';
    return { active: true, text: `Orin holds ${suit.name} ${matching.rank}; matches Resonance ${beacon} (+1). A public threat, not the lock.` };
  }
  const recent = state.history.filter((entry) => !entry.sudden).slice(-3).map((entry) => entry.opponent);
  const focusCount = recent.filter((action) => action.mode === 'focus').length;
  const sweepCount = recent.filter((action) => action.mode === 'sweep').length;
  if (recent.length >= 2 && focusCount >= 2) return { active: true, text: `Orin chose Focus ${focusCount} of ${recent.length} recent rounds.` };
  if (recent.length >= 2 && sweepCount >= 2) return { active: true, text: `Orin chose Sweep ${sweepCount} of ${recent.length} recent rounds.` };
  return { active: false, text: 'Orin’s hand is open; this round’s lock stays secret.' };
}

function renderOpponentHand(state) {
  const cards = state.hands.opponent.map((card) => renderCard(card, {
    compact: true,
    owner: 'opponent',
    pending: state.isRevealing && state.pendingActions?.opponent?.cardId === card.id,
  })).join('');
  const tell = getOrinTell(state);
  return `<section class="opponent-hand-row" aria-label="Orin’s open hand">
    <div class="opponent-identity"><span class="opponent-mark" aria-hidden="true">O</span><div><b>ORIN VALE</b><small>${tell.active ? 'PUBLIC TELL · ACTION NOT LOCKED' : 'OPEN HANDS · HIDDEN LOCK'}</small></div><span class="opponent-count">${state.hands.opponent.length}<small> VISIBLE</small></span></div>
    <div class="opponent-hand" role="list" aria-label="Orin’s visible cards">${cards || '<p class="empty-hand">No signals remain.</p>'}</div>
    <aside class="opponent-aside">${tell.active ? `<div class="orin-tell" role="note"><span class="tell-mark" aria-hidden="true">!</span><span><b>PUBLIC TELL</b><strong>${escapeHTML(tell.text)}</strong></span></div>` : '<div class="public-key"><span class="public-dot" aria-hidden="true"></span> OPEN HAND</div>'}</aside>
  </section>`;
}

function renderRoundLabel(state) {
  return state.sudden
    ? `SUDDEN SIGNAL <b>${String(state.suddenRound).padStart(2, '0')}</b>`
    : `ROUND <b>${String(state.round).padStart(2, '0')}</b><span> / ${state.roundLimit}</span>`;
}

export function renderTitle(ui) {
  const difficulty = DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard;
  return `<section class="app-screen title-screen">
    <div class="title-art" aria-hidden="true"></div><div class="title-shade" aria-hidden="true"></div>
    <header class="title-topbar"><div class="mini-brand"><span class="brand-orbit" aria-hidden="true">✦</span><b>FIELD NOTES <small>NO. 01</small></b></div><div class="title-tools">
      <button class="icon-button" type="button" data-action="toggle-sound" ${focusKey('toggle-sound')} aria-label="${ui.soundEnabled ? 'Mute sound' : 'Unmute sound'}" aria-pressed="${ui.soundEnabled}">${ui.soundEnabled ? '♫' : '♪'}<span class="button-label">SOUND</span></button>
      <button class="icon-button" type="button" data-action="show-settings" ${focusKey('show-settings')} aria-label="Settings">⚙<span class="button-label">SETTINGS</span></button>
      <button class="icon-button" type="button" data-action="show-rules" ${focusKey('show-rules')}>? <span class="button-label">RULES</span></button>
    </div></header>
    <div class="title-layout">
      <div class="title-copy">
        <p class="eyebrow"><span class="eyebrow-line"></span> SKY-CARTOGRAPHER DUEL <span class="eyebrow-line"></span></p>
        <h1 class="game-logo">ASTER<span>LOCK</span><i aria-hidden="true">✦</i></h1>
        <p class="title-tagline">READ THE LIGHT. <em>GUARD THE GAP.</em></p>
        <p class="title-description">Sweep splits your signal across two sectors. Focus sends the full value +1 Precision into one sector—even through the Veil.</p>
        <div class="title-mechanics"><span><i class="mechanic-ring" aria-hidden="true">↗</i> <b>REACH · 2 SECTORS</b></span><b class="mechanic-vs">VS</b><span><i class="mechanic-ring mechanic-ring--amber" aria-hidden="true">⌁</i> <b>PRECISION +1</b></span></div>
        <div class="difficulty-picker" role="group" aria-label="Choose difficulty">
          ${Object.values(DIFFICULTIES).map((item) => {
            const cue = { story: 'LEBIH RAMAH', standard: 'BACA POLA', sharp: 'LEBIH CERMAT' }[item.id];
            return `<button type="button" class="difficulty-button ${ui.difficulty === item.id ? 'is-active' : ''}" data-action="set-difficulty" data-difficulty="${item.id}" ${focusKey(`difficulty-${item.id}`)} aria-pressed="${ui.difficulty === item.id}" aria-label="${item.name}, ${item.rounds} round. ${item.subtitle}." title="${item.subtitle}">${item.name}<small>${item.rounds} ROUND</small><em>${cue}</em></button>`;
          }).join('')}
        </div>
        <p class="difficulty-note" aria-live="polite">${escapeHTML(difficulty.subtitle.split('·').at(-1).trim())}</p>
        <div class="title-actions"><button class="action-button action-button--primary title-start" type="button" data-action="start" ${focusKey('start-game')}>START DUEL <span aria-hidden="true">→</span></button><button class="text-button" type="button" data-action="show-rules" ${focusKey('show-rules-secondary')}>HOW TO PLAY <span aria-hidden="true">↗</span></button></div>
        <p class="title-footnote">OFFLINE · NO CONNECTION · <span>${difficulty.rounds} SCHEDULED ROUNDS</span></p>
      </div>
    </div>
    <div class="title-wake-label" aria-hidden="true"><span>THE WAKE</span><i></i><small>BEACON SIGHTED</small></div>
    <div class="title-caption" aria-hidden="true"><span>OBSERVATORY ABOVE THE STAR CURRENT</span><span>THE SKY CHANGES EVERY ROUND</span></div>
    ${renderModal(ui.modal, ui)}
  </section>`;
}

function forecastTooltip(state) {
  const beacon = SECTORS.find((sector) => sector.id === state.forecast.beacon)?.name ?? '—';
  const veil = SECTORS.find((sector) => sector.id === state.forecast.veil)?.name ?? 'open';
  const points = state.sudden ? 3 : 2;
  const veilCopy = state.sudden
    ? 'Sudden Signal opens the Veil. Focus on the Beacon is mandatory; +1 Precision and Resonance still apply. Highest influence wins 3 Chart.'
    : `Sweep cannot reach the Veil. Focus can pierce it; the Veil sector is still worth 1 Chart.`;
  return `<div class="forecast-tooltip" id="forecast-help" role="note">
    <p><b>✦ BEACON · ${beacon}</b><span>This sector gives ${points} Chart when won${state.sudden ? ' in Sudden Signal' : '; other sectors give 1'}.</span></p>
    <p><b>${glyphSvg(state.forecast.resonance[state.forecast.beacon])} RESONANCE</b><span>A suit matching the sector glyph gives +1 influence. Every sector has its own suit.</span></p>
    <p><b>▧ VEIL · ${veil}</b><span>${veilCopy}</span></p>
    <div class="forecast-suit-legend" role="group" aria-label="Suit legend; matching suit adds one influence">${SUITS.map((suit) => `<span class="suit-key suit-key--${suit.id}">${glyphSvg(suit.id)}<b>${suit.short}</b></span>`).join('')}<small>MATCH · +1</small></div>
  </div>`;
}

export function renderGame(state, ui) {
  if (!state) return renderTitle(ui);
  if (state.phase === 'finished') return renderGameOver(state, ui);
  const preview = currentAction(state);
  const forecastLabel = state.sudden ? 'DECIDING SIGNAL' : `FORECAST ${String(state.round).padStart(2, '0')}`;
  const visibleActions = state.phase === 'planning'
    ? legalActions(state.hands.opponent, state.forecast, { sudden: state.sudden })
    : [];
  const opponentCeilings = Object.fromEntries(SECTORS.map((sector) => [
    sector.id,
    Math.max(0, ...visibleActions.map((action) => calculateInfluence(action, sector.id, state.forecast))),
  ]));
  const sectorTiles = SECTORS.map((sector) => renderSector(state, sector, preview, opponentCeilings[sector.id], ui)).join('');
  const taviDelta = state.roundResult?.playerPoints ?? 0;
  const orinDelta = state.roundResult?.opponentPoints ?? 0;
  const beaconName = SECTORS.find((sector) => sector.id === state.forecast.beacon)?.name ?? '—';
  const veilName = SECTORS.find((sector) => sector.id === state.forecast.veil)?.name ?? 'OPEN';
  const beaconSuit = SUIT_BY_ID[state.forecast.resonance?.[state.forecast.beacon]]?.short ?? '—';
  const compactForecast = state.sudden
    ? 'VEIL OPEN · FOCUS ONLY · BEACON +3 CHART'
    : `✦ BEACON ${beaconName} ×2 · ${beaconSuit} +1 · ▧ VEIL ${veilName} — NO SWEEP`;
  const musicButton = `<button class="icon-button icon-button--small" type="button" data-action="toggle-sound" ${focusKey('toggle-sound')} title="${ui.soundEnabled ? 'Mute sound' : 'Unmute sound'}" aria-label="${ui.soundEnabled ? 'Mute sound' : 'Unmute sound'}" aria-pressed="${ui.soundEnabled}">${ui.soundEnabled ? '♫' : '♪'}</button>`;
  return `<section class="app-screen duel-screen">
    <div class="duel-art" aria-hidden="true"></div><div class="duel-grain" aria-hidden="true"></div>
    <header class="duel-topbar">
      <button class="duel-brand" type="button" data-action="back-title" ${focusKey('back-title')} aria-label="Back to title"><span class="brand-orbit" aria-hidden="true">✦</span><span><b>ASTERLOCK</b><small>FIELD NOTES 01</small></span></button>
      <div class="top-scoreboard">${renderScore('TAVI', state.scores.player, 'tavi', state.territories.player, taviDelta)}<span class="score-divider" aria-hidden="true">—</span>${renderScore('ORIN', state.scores.opponent, 'orin', state.territories.opponent, orinDelta)}${renderLeaderIndicator(state)}</div>
      <div class="top-controls"><span class="round-tag">${renderRoundLabel(state)}</span><button class="icon-button icon-button--small" type="button" data-action="show-settings" ${focusKey('show-settings')} title="Settings" aria-label="Settings">⚙</button><button class="icon-button icon-button--small" type="button" data-action="show-rules" ${focusKey('show-rules')} title="Rules and help" aria-label="Rules and help">? <span class="sr-only">Rules</span></button>${musicButton}</div>
    </header>
    ${renderOpponentHand(state)}
    <section class="arena-stage" aria-label="Three-sector signal board">
      <div class="arena-backdrop" aria-hidden="true"></div>
      <div class="arena-topline"><span class="forecast-stamp"><i aria-hidden="true">✦</i> ${forecastLabel}</span><span class="forecast-note">${escapeHTML(compactForecast)}</span><button class="forecast-help-trigger" type="button" data-action="toggle-forecast-help" ${focusKey('forecast-help')} aria-expanded="${ui.forecastHelp}" aria-controls="forecast-help" aria-label="${ui.forecastHelp ? 'Close' : 'Open'} Forecast guide">i</button><button class="turn-dots history-trigger" type="button" data-action="show-history" ${focusKey('round-history')} title="Open round history (L)" aria-label="Open round history ${state.sudden ? `Sudden Signal ${state.suddenRound}` : `${state.round} of ${state.roundLimit}`}">${state.sudden ? '◆ SUDDEN' : `✦ ${state.round}/${state.roundLimit}`}<span aria-hidden="true">↶</span></button></div>
      ${ui.forecastHelp ? forecastTooltip(state) : ''}
      <div class="arena-table">
        <div class="character-panel character-panel--tavi ${characterReactionClass(state, 'player')}" aria-label="Tavi Quill"><img src="./assets/tavi.webp" alt="" draggable="false"><span class="character-caption"><b>TAVI</b><small>THE FIELD CARTOGRAPHER</small></span><span class="portrait-ink" aria-hidden="true"></span></div>
        <div class="sector-board">${sectorTiles}<div class="board-sfx">${renderRevealFX(state)}${renderForecastShift(state, ui)}${renderSfx(state)}</div></div>
        <div class="character-panel character-panel--orin ${characterReactionClass(state, 'opponent')}" aria-label="Orin Vale"><img src="./assets/orin.webp" alt="" draggable="false"><span class="character-caption"><b>ORIN</b><small>THE ARCHIVIST</small></span><span class="portrait-ink" aria-hidden="true"></span></div>
      </div>
      ${state.isRevealing ? '<div class="reveal-ribbon" role="status"><span class="reveal-star" aria-hidden="true">✦</span> TAVI AND ORIN LOCK THEIR SIGNALS… <span class="reveal-star" aria-hidden="true">✦</span></div>' : ''}
      ${renderActionDock(state, preview)}
    </section>
    ${renderPlayerHand(state)}
    ${renderModal(ui.modal, ui, state)}
  </section>`;
}

function renderRoundScoreStrip(state) {
  if (!state.history.length) return '';
  const chips = state.history.map((entry) => {
    const playerPoints = historyScore(entry, 'player');
    const opponentPoints = historyScore(entry, 'opponent');
    const round = entry.sudden ? `S${String(entry.round).replace(/^S/, '')}` : `R${String(entry.round).padStart(2, '0')}`;
    const winner = playerPoints > opponentPoints ? 'TAVI' : opponentPoints > playerPoints ? 'ORIN' : 'SERI';
    return `<span class="round-score-chip ${winner === 'TAVI' ? 'round-score-chip--tavi' : winner === 'ORIN' ? 'round-score-chip--orin' : 'round-score-chip--tied'}"><b>${round}</b><span>${playerPoints}–${opponentPoints}</span></span>`;
  }).join('');
  return `<div class="round-score-strip" role="group" aria-label="Chart score per round, Tavi then Orin">${chips}</div>`;
}

function renderBestMoment(state) {
  const entries = state.history ?? [];
  if (!entries.length) return '';
  let best = null;
  for (const entry of entries) {
    const beacon = (entry.sectorResults ?? []).find((sector) => sector.sector === entry.forecast?.beacon && sector.winner);
    if (beacon && (!best || beacon.points > best.points)) best = { entry, sector: beacon, isBeacon: true };
  }
  if (!best) {
    for (const entry of entries) {
      const sector = (entry.sectorResults ?? []).filter((result) => result.winner).sort((a, b) => b.points - a.points)[0];
      if (sector && (!best || sector.points > best.points)) best = { entry, sector, isBeacon: false };
    }
  }
  if (!best) return '<p class="best-moment"><b>BEST MOMENT</b><span>Every sector stays open until the final signal.</span></p>';
  const side = best.sector.winner;
  const name = side === 'player' ? 'TAVI' : 'ORIN';
  const action = best.entry[side === 'player' ? 'player' : 'opponent'];
  const mode = action?.mode === 'sweep' ? 'SWEEP' : 'FOCUS';
  const sector = SECTORS.find((item) => item.id === best.sector.sector)?.name ?? best.sector.sector;
  const round = best.entry.sudden ? `S${String(best.entry.round).replace(/^S/, '')}` : `R${String(best.entry.round).padStart(2, '0')}`;
  return `<p class="best-moment"><b>BEST MOMENT · ${round}</b><span>${name} menguasai ${best.isBeacon ? 'BEACON' : sector} via ${mode} · +${best.sector.points} CHART</span></p>`;
}

function reasonText(state) {
  if (state.finishReason === 'score-clinch') return 'The Chart lead can no longer be caught in the remaining rounds.';
  if (state.finishReason === 'round-limit') return `Most Chart after ${state.roundLimit} round decides the winner.`;
  if (state.finishReason === 'territory-lead') return `Chart tied; Tavi and Orin are separated by sector count after ${state.roundLimit} round.`;
  if (state.finishReason === 'sudden-signal') return 'One Focus breaks the deadlock and locks the Beacon.';
  if (state.finishReason === 'dead-heat') return 'No signals remain to separate the two cartographers.';
  return 'One map ends up more complete than the other.';
}

function renderGameOver(state, ui) {
  const playerWon = state.outcome === 'player';
  const drawn = state.outcome === 'draw';
  const sfx = drawn ? 'JRENG?' : playerWon ? 'JRENG!' : 'GUBRAK!';
  const title = drawn ? 'DEAD HEAT' : playerWon ? 'CHART UNLOCKED' : 'THE SKY SLIPS AWAY';
  const subtitle = drawn ? 'Two cartographers. One sky that has not chosen.' : playerWon ? 'Tavi catches the last trace of The Wake.' : 'Orin locks the Beacon first this time.';
  const scoreLead = `${state.scores.player} — ${state.scores.opponent}`;
  const totalScore = state.scores.player + state.scores.opponent;
  const taviFill = totalScore ? Math.round((state.scores.player / totalScore) * 100) : 50;
  const orinFill = 100 - taviFill;
  const finalRoundSummary = state.roundResult
    ? `<div class="final-round-summary"><b>FINAL ROUND · TAVI +${state.roundResult.playerPoints} / ORIN +${state.roundResult.opponentPoints} CHART</b><span class="final-round-forecast">FORECAST · ${escapeHTML(forecastShort(state.forecast))}</span><span>${escapeHTML(resultSectorLine(state.roundResult))}</span></div>`
    : '';
  return `<section class="app-screen end-screen ${playerWon ? 'end-screen--win' : drawn ? 'end-screen--draw' : 'end-screen--loss'}">
    <div class="end-art" aria-hidden="true"></div><div class="end-shade" aria-hidden="true"></div>
    <header class="end-topbar"><button class="duel-brand" type="button" data-action="back-title" ${focusKey('back-title')}><span class="brand-orbit" aria-hidden="true">✦</span><span><b>ASTERLOCK</b><small>CHART CLOSED</small></span></button><span class="end-round-tag">${state.sudden ? 'SUDDEN SIGNAL' : `DONE · ROUND ${String(state.round).padStart(2, '0')} / ${state.roundLimit}`}</span><button class="icon-button" type="button" data-action="show-rules" ${focusKey('show-rules')}>? <span class="button-label">RULES</span></button></header>
    <div class="end-composition"><div class="end-copy"><p class="eyebrow"><span class="eyebrow-line"></span> SKY LOG <span class="eyebrow-line"></span></p><div class="end-sfx" aria-hidden="true">${sfx}</div><h1>${title}</h1><p class="end-subtitle">${subtitle}</p><p class="end-reason">${reasonText(state)}</p><div class="end-score"><span>TAVI</span><b>${scoreLead}</b><span>ORIN</span></div><div class="end-progress" aria-label="Chart share: Tavi ${taviFill} percent, Orin ${orinFill} percent"><i style="--fill:${taviFill}%"></i><i style="--fill:${orinFill}%"></i></div>${finalRoundSummary}${renderRoundScoreStrip(state)}${renderBestMoment(state)}<div class="end-actions"><button class="action-button action-button--primary" type="button" data-action="restart" ${focusKey('restart')}>REMATCH <span aria-hidden="true">↻</span></button><button class="text-button end-history-link" type="button" data-action="show-history" ${focusKey('round-history')}>HISTORY <span aria-hidden="true">↶</span></button><button class="text-button" type="button" data-action="back-title" ${focusKey('back-title-secondary')}>BACK TO TITLE <span aria-hidden="true">↗</span></button></div></div>
      <div class="end-characters"><div class="end-character end-character--tavi"><img src="./assets/tavi.webp" alt=""><span>TAVI<br><small>THE FIELD CARTOGRAPHER</small></span></div><div class="end-beacon" aria-hidden="true">${orbitSvg()}<b>✦</b></div><div class="end-character end-character--orin"><img src="./assets/orin.webp" alt=""><span>ORIN<br><small>THE ARCHIVIST</small></span></div></div></div>
    <footer class="end-footer"><span>ASTERLOCK · READ THE LIGHT. GUARD THE GAP.</span><span>SEED ${escapeHTML(state.seed)}</span></footer>
    ${renderModal(ui.modal, ui, state)}
  </section>`;
}

function renderModal(modal, ui, state = null) {
  if (!modal) return '';
  if (modal === 'history') return renderHistoryModal(state);
  if (modal === 'onboarding') {
    const rounds = (DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard).rounds;
    return `<div class="modal-scrim onboarding-scrim" data-action="close-modal" role="presentation"><section class="comic-modal onboarding-modal" role="dialog" aria-modal="true" aria-labelledby="onboarding-title" tabindex="-1" ${focusKey('modal')}>
      <button class="modal-close" type="button" data-action="skip-onboarding" ${focusKey('close-modal')} aria-label="Skip guide">×</button>
      <p class="eyebrow"><span class="eyebrow-line"></span> FIRST FLIGHT · 30 SECONDS <span class="eyebrow-line"></span></p><h2 id="onboarding-title">THREE STEPS TO READ THE SKY.</h2><p class="modal-lede">Your first round decisions, without long memorisation.</p>
      <div class="onboarding-steps">
        <article class="onboarding-step"><span class="onboarding-number">01</span><span class="onboarding-icon onboarding-icon--card" aria-hidden="true">5</span><b>PICK ONE CARD</b><p>Values 1–6 are <strong>influence</strong>, , not Chart. Orin’s hand is open; the card he locks stays secret until signals are revealed.</p></article>
        <article class="onboarding-step onboarding-step--modes"><span class="onboarding-number">02</span><span class="onboarding-icon onboarding-icon--modes" aria-hidden="true">⌁ ↗</span><b>FOCUS OR SWEEP</b><p><strong>Focus:</strong> full value <em>+1 Precision</em> into one sector, can pierce the Veil. <strong>Sweep:</strong> value splits across two open sectors; the Veil stays closed.</p><div class="onboarding-formula"><span>WITHOUT RESONANCE</span><span>5 FOCUS → 6</span><span>5 SWEEP → 3 + 2</span></div></article>
        <article class="onboarding-step"><span class="onboarding-number">03</span><span class="onboarding-icon onboarding-icon--chart" aria-hidden="true">✦</span><b>READ THE FORECAST · WIN</b><p>A matching Resonance suit gives <strong>+1 influence</strong>. The Beacon gives <strong>2 Chart</strong>. Lead in Chart to win; an uncatchable lead ends the duel early. After the <strong>${rounds} round</strong>, tied Chart is broken by sector count, then Sudden Signal.</p></article>
      </div>
      <div class="modal-bottom"><button class="text-button onboarding-skip" type="button" data-action="skip-onboarding" ${focusKey('skip-onboarding')} aria-label="Skip onboarding guide">SKIP</button><button class="action-button action-button--primary" type="button" data-action="finish-onboarding" ${focusKey('finish-onboarding')}>READY · PICK A CARD <span aria-hidden="true">→</span></button></div>
    </section></div>`;
  }
  if (modal === 'rules') {
    return `<div class="modal-scrim" data-action="close-modal" role="presentation"><section class="comic-modal rules-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1" ${focusKey('modal')}>
      <button class="modal-close" type="button" data-action="close-modal" ${focusKey('close-modal')} aria-label="Close rules">×</button>
      <p class="eyebrow"><span class="eyebrow-line"></span> FIELD GUIDE 01 <span class="eyebrow-line"></span></p><h2 id="modal-title">READ THE PATTERN.</h2><p class="modal-lede">Every round is one decision: reach wider, or lock one signal.</p>
      <div class="rule-panels"><article class="rule-panel"><span class="rule-number">01</span><b>READ THE FORECAST</b><p>The Beacon is worth <strong>2 Chart</strong>. The Veil closes one sector to Sweep. A matching Resonance suit gives <strong>+1 influence</strong> in that sector.</p><div class="rule-mini">✦ BEACON ×2 <span>·</span> ▧ VEIL</div></article><article class="rule-panel"><span class="rule-number">02</span><b>PICK A MODE</b><p><strong>Focus:</strong> card value <strong>+1 Precision</strong> into one sector, including the Veil. <strong>Sweep:</strong> split the value across two open sectors.</p><div class="rule-mini">FOCUS +1 <span>VS</span> SWEEP 2</div></article><article class="rule-panel"><span class="rule-number">03</span><b>CLAIM THE MAP</b><p>Orin’s hand is visible, this round’s lock is hidden. Lead in Chart to win; an uncatchable lead ends it early. After the <strong>${(DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard).rounds} round</strong>, tied Chart is broken by sector count, then Sudden Signal.</p><div class="rule-mini">MOST CHART WINS</div></article></div>
      <div class="modal-bottom"><button class="text-button" type="button" data-action="show-onboarding" ${focusKey('replay-onboarding')}>REPLAY GUIDE</button><span>KEYBOARD: 1–5 CARD · F/S MODE · ENTER LOCK · H HELP</span><button class="action-button action-button--primary" type="button" data-action="close-modal" ${focusKey('close-modal-primary')}>GOT IT <span aria-hidden="true">→</span></button></div>
    </section></div>`;
  }
  if (modal === 'settings') {
    return `<div class="modal-scrim" data-action="close-modal" role="presentation"><section class="comic-modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1" ${focusKey('modal')}>
      <button class="modal-close" type="button" data-action="close-modal" ${focusKey('close-modal')} aria-label="Close settings">×</button><p class="eyebrow"><span class="eyebrow-line"></span> OBSERVATORY SETTINGS <span class="eyebrow-line"></span></p><h2 id="modal-title">SETTINGS</h2>
      <div class="settings-list"><button type="button" class="setting-row" data-action="toggle-sound" ${focusKey('toggle-sound-setting')} aria-pressed="${ui.soundEnabled}"><span><b>Signal sound</b><small>Synthesised audio effects, optional.</small></span><strong>${ui.soundEnabled ? 'ON' : 'OFF'}</strong></button><button type="button" class="setting-row" data-action="toggle-motion" ${focusKey('toggle-motion')} aria-pressed="${ui.reducedMotion}"><span><b>Reduce motion</b><small>Turn off shake and long transitions.</small></span><strong>${ui.reducedMotion ? 'ON' : 'OFF'}</strong></button><div class="setting-row setting-row--static"><span><b>Difficulty</b><small>${escapeHTML((DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard).subtitle)}</small></span><strong>${escapeHTML((DIFFICULTIES[ui.difficulty] ?? DIFFICULTIES.standard).name)}</strong></div></div>
      <div class="modal-bottom"><span>ALL ASSETS LOADED FROM LOCAL FILES.</span><button class="action-button action-button--primary" type="button" data-action="close-modal" ${focusKey('close-modal-primary')}>DONE <span aria-hidden="true">→</span></button></div>
    </section></div>`;
  }
  return '';
}

export function renderApp({ screen, game, ui }) {
  if (screen === 'title') return renderTitle(ui);
  return renderGame(game, ui);
}
