# Educational Game Architecture (ALIVE §24-32)

Date: 2026-12-19. Implemented in A7; multiplayer parts in A10.

## Approach
A **game registry**: each game is a small module with metadata (age band, skills trained, session length, offline yes/no, multiplayer yes/no), a pure rules/engine function, and a UI component. The platform supplies sessions, scoring, difficulty adaptation, mastery hooks and safety. Games feed mastery and XP through one `GameResult` event, so they are never a separate silo.

## Engine choice
- Start with **purpose-built SVG/DOM/React templates** (memory match, word builder, number bonds, sequence puzzles, quiz race, logic grids). They are small, accessible and need no engine licence.
- **Phaser/PixiJS** (MIT, U) only for games that really need a canvas loop; decide per game.
- **chess.js** (BSD-2, U) for rules; AI opponent = our own depth-limited minimax tuned to child levels. **Stockfish is GPL-3.0 and is not bundled.**
- **boardgame.io** (MIT, U) as the candidate for turn-based multiplayer state.
- Maths content generated and verified deterministically (no LLM in the loop for correctness).

## Adaptive difficulty
Per-skill target success rate about 70-85%; difficulty moves one step at a time from mastery and recent attempts; always reversible, learner can pick a level.

## Safety and wellbeing
No gambling mechanics, no loot boxes, no pay-to-win, no real-money items, no dark patterns, session-length nudges, no leaderboards for minors without guardian opt-in, no chat in games for under-13 modes. Rewards are cosmetic and earned.

## Data
game_defs (code-registered), game_sessions, game_results, game_state (resume), plus mastery events. Offline-capable games store results locally and sync via the existing sync API.

## Accessibility
Keyboard play, reduced motion, colour-blind safe palettes, text alternatives, no timing-only mechanics without an off switch.
