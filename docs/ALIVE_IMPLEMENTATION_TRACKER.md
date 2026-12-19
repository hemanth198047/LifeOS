# ALIVE Implementation Tracker

Source of truth for requirements: [`ALIVE_MASTER_PROMPT.md`](ALIVE_MASTER_PROMPT.md) (71 sections, hash in `ALIVE_MASTER_PROMPT.sha256`). It is an **additive enhancement** to LifeOS; all earlier requirements (`MASTER_PROMPT.md`) stay valid. Do not rebuild, remove or duplicate existing modules (spec §1, §69). Status vocabulary: Not started / In progress / Implemented / Tested / Verified. Test runs happen only after the user declares coding complete (ADR-008).

## Batch plan (spec §67 phases mapped to batches)
Order matters: **child-safety foundations ship with the first feature that needs them, not at the end** (spec §58, §69). Each batch ends with: tsc/build passes, state docs updated, pushed to `main`.

| Batch | Spec § | Scope | Reuses (existing) | Status |
|---|---|---|---|---|
| A0 | 4, 5, 63, 67-P1 | Audit existing app; competitor + open-source research; create the 10 ALIVE docs (research, feature inventory, OSS/licence registry, companion/adaptive/game/resource architectures, child safety & privacy); decide libraries (animation, TTS/STT, game, realtime) with licences | all | **Implemented (docs only, 2026-12-19); competitor queue (Q) rows still open; no code, no tests** |
| A1 | 6, 7, 13, 59 (defaults), 58 (foundation) | Age/experience modes (child, teen, young adult, professional, lifelong), themes, animation framework with reduced-motion/intensity/off, learner profile (grade, board, subjects, availability), age gates + safety defaults, V12 migration | profiles, settings, Mantine theme, ADR-020 story model | **Implemented (web + backend), 2026-12-19; mobile deferred to A12; see state log** |
| A2 | 8, 9, 12, 51-53, 58 | Companion profile (name, look, voice, personality), roles (co-student, teacher, mentor, coach, critic, assistant, accountability), contextual greetings, AI gateway upgrade: local AI (Ollama etc.), usage modes (free-first, local-only, balanced, premium, manual, child-safe), routing, cost limits, safety policy layer over every provider | AI gateway (B7), assistant | **Implemented (web + backend, 2026-12-19); voice/avatar lip-sync is A3; mobile A12** |
| A3 | 10, 11 | Voice: TTS + STT (push-to-talk, transcript, fallbacks, capability matrix), 2D avatar engine with states and viseme lip-sync, battery/low-power fallback | companion UI from A2 | **Implemented (web + backend, 2026-12-19) with browser voices; offline Kokoro/STT deferred (KI-042)** |
| A4 | 13, 14, 41, 42 | Curriculum/syllabus (manual, upload, templates for CBSE/ICSE/NEET/JEE/SAT/GRE...), topic graph + prerequisites, non-judgemental mastery model, private diagnostics | learning module (B6), goals, notes | **Implemented (web + backend, 2026-12-19): outline import, prerequisite graph, mastery, diagnostic, next-step; upload/AI syllabus import, templates for named boards, knowledge-map visual deferred (KI-043..045); mobile A12** |
| A5 | 15-20, 44, 54 | Explanation engine (levels, "I did not understand" re-teach), 5W1H + Link, Socratic hint ladder, teach-back, specific praise/critique, deterministic maths verification, generated materials + export | assistant, notes, story links | Not started |
| A6 | 38-40, 43 | Personalised timetables, multi-horizon plans (tomorrow to multi-year), scenarios, dynamic re-planning with plan versions, exam prep | deterministic scheduler/planner (B3), calendar, tasks | Not started |
| A7 | 24-32 | Game platform: registry, game templates (logic, memory, maths, science, language, creativity), deterministic scoring, AI-generated games from schemas only (no arbitrary code), solo + AI opponent, time limits | focus/time, mastery | Not started |
| A8 | 33-37, 59 | Gamification (optional, no loot boxes/punitive streaks), productivity scales with transparent formulas and "insufficient data", tips and mindful encouragement engine, resilience support with safety escalation, notification categories/quiet hours | gamification (B5), analytics, notifications | Not started |
| A9 | 45-50 | Resource discovery: provider registry (OpenAlex, Crossref, Open Library, Europe PMC, arXiv, YouTube Data API, RSS...), free/paid classification, link verification, ranking, personal learning library | documents, notes, search | Not started |
| A10 | 21-23, 55, 56 | Study rooms, multiplayer/group study with AI facilitator, collaborative notes/whiteboard, visuals framework, realtime transport (Yjs/WebSocket; LiveKit/Jitsi evaluated) | calendar, notes | Not started |
| A11 | 57, 58 | Guardian controls (consent, limits, paid-AI restrictions, approved contacts, disclosure), moderation/report/block, safe links, spending controls | workspaces/roles | Not started |
| A12 | 60, 61, 62, 64-66 | Mobile parity + offline for ALIVE features, performance budgets, integration pass, then declare coding complete -> ALIVE test phase (scenarios in `ALIVE_TEST_COVERAGE_MATRIX.md`) | mobile (B11) | Not started |

## Documents required by spec §4 (created in A0 unless noted)
`ALIVE_COMPETITOR_RESEARCH.md`, `ALIVE_FEATURE_INVENTORY.md`, `OPEN_SOURCE_RESOURCE_REGISTRY.md`, `AI_COMPANION_ARCHITECTURE.md`, `ADAPTIVE_LEARNING_ARCHITECTURE.md`, `EDUCATIONAL_GAME_ARCHITECTURE.md`, `CHILD_SAFETY_AND_PRIVACY.md`, `RESOURCE_DISCOVERY_ARCHITECTURE.md` — all Not started. `ALIVE_IMPLEMENTATION_TRACKER.md` (this file) and `ALIVE_TEST_COVERAGE_MATRIX.md` exist.

## Cross-cutting rules to apply in every batch (from spec §69)
No fake AI or silent "speaking" avatars; no fabricated resources/citations/links; no unverified link marked verified; no silent paid AI charges; no permanent intelligence labels; no shaming; no emotional dependence or engagement manipulation; AI companions always identify as AI; maths verified deterministically; AI-generated games use schemas, never executed code; accessibility (reduced motion, captions) never traded for animation; every feature integrates with existing modules and the Who/What/When/Where/Why/How story model; mark Implemented only when it works.

## Open questions for the user
1. Test timing: ADR-008 (code first, test at the end) is assumed to cover ALIVE too, with deterministic engines (scoring, maths checks, timetable feasibility) getting unit tests alongside the code since they are cheap. Say if you want the ALIVE test phase earlier.
2. Legal: spec §58 requires legal review (COPPA, GDPR-K, India DPDP) before any commercial release; we will document, not claim compliance.
3. Hosting of realtime/voice (spec §22): self-hosted is not free to operate; A10 will present options and costs before choosing.
