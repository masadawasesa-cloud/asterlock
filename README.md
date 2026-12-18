# Asterlock

[![Competition](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![Rank](https://make.fun/badge/best-card-game-20261218-0000/masadawasesa-cloud/asterlock/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![Reward](https://make.fun/badge/best-card-game-20261218-0000/masadawasesa-cloud/asterlock/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**Read the light. Guard the gap.**

Asterlock is an offline card duel between two sky-cartographers, Tavi Quill
and Orin Vale, charting a moving signal called The Wake before the other
does. Every card can be played for breadth or precision — and whichever
you choose, the gap you leave can be exploited.

## How it plays

- A shared design of 24 signal cards: four glyph suits (Arc, Knot, Shard,
  Ripple) × values 1–6. Both hands stay face-up; only this round's locked
  choice is hidden.
- The board is three sectors — East, Zenith, West. Each round's Forecast
  marks a **Beacon** worth 2 Chart and a **Veil** sector, plus a Resonance
  suit per sector (matching suit = +1 signal).
- Each round both cartographers secretly lock one card and a mode:
  - **Sweep** splits the card's value across the two open sectors, but
    cannot touch the Veil.
  - **Focus** puts the full value into one sector — including through
    the Veil — and leaves the other two open.
- Higher influence holds the sector and its Chart. Standard/Sharp schedule
  **7 rounds**, Story **9**; 8 Chart no longer ends the duel by itself —
  only an uncatchable Chart lead clinches early. At the round limit the
  Chart leader wins, sector count breaks a tie, and a dead heat goes to a
  Sudden Signal on the Beacon worth 3 Chart.
- Orin plays by the same rules from public information only, with three
  difficulties (Story, Standard, Sharp) and a readable habit tell.
- The table argues the game at a glance: open hands, a rotating Beacon and
  Veil, per-sector influence projections before you lock, a round-history
  strip for reading Orin's habits, and a leader crown on the scoreboard.
  Reveal brings the signal clash to the board — Sweep beams rake two
  sectors, a Focus beam pierces one — with idle, cheering, and stung
  character reactions (all honoring reduced motion).

## Measured, not guessed

500 AI-vs-AI matches per difficulty: Sweep actions scored Chart 76.7% of the time vs Focus 62.4%, while Focus averaged 1.247 Chart per action vs Sweep 0.994. Standard averages 6.6 rounds,
Sharp 6.7, Story 8.4; Focus/Sweep usage lands near 52/48, and mirror
results stay close (Standard 256/244) — neither mode is the automatic
play, which is the whole design bet: breadth always leaves a gap,
precision always leaves two sectors open.

## Controls

- Click a card (or keys **1–5**), choose **Focus** (**F**) or **Sweep**
  (**S**), pick the sector, then **Lock Signal** (**Enter**).
- **H** rules, **M** mute, **Esc** closes dialogs, arrows move the target.

## Run it

Static files, no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
# or: cd game && python3 -m http.server 8080
```

## Structure

- `game/` — the playable static game (HTML/CSS/JS modules + local art).
- `game/src/` — one job per file: `config`, `cards`, `rng`, `rules`,
  `state`, `ai`, `render`, `main`, `audio`, `art`, `choices`, `shots`.
- `screenshots/` — real renders of the game (resolution, title, table, late round).
- `main.ts` + `vendor/makefun-game.ts` — make.fun hand-in and dossier.

Original characters, names, art, and glyph suits made for this game.
MIT licensed; see `LICENSE`.
