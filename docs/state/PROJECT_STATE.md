# Project State (single source for "where are we")

**Latest (2026-12-23): health third increment part A (ADR-048, V33), pushed with the Health tiles redesign (ADR-049). Part B (new APK) goes on a separate branch.**

**Latest (2026-12-23): health second increment (ADR-047, V32). Implemented, not Verified; spec not finished, see `docs/HEALTH_IMPLEMENTATION_STATUS.md` for what each remaining part needs.**

**Latest (2026-12-23): health module first increment (ADR-046, migration V31). Implemented, not Verified; most of the health spec is not built. See `docs/HEALTH_IMPLEMENTATION_STATUS.md`.**

**Latest (2026-12-23): personal finance module completed (ADR-045, migration V30). Implemented, not Verified on a phone. AI for finance is off unless the user opts in.**

**Latest (2026-12-23), owner's decision, ADR-044:** there are no parent, child or guardian accounts and no age groups or age restrictions. Do not add them back unless the owner asks. Safe mode is an optional switch.

**Latest (2026-12-22):** phone look D with light/dark choice and theme cards released (ADR-041, ADR-042). Not yet checked on a real phone in light mode.

Earlier the same day: phone usability fixes Implemented, not Verified on a device (ADR-037, KI-098). Next: build a new APK and check them on a phone. Older sections below may be out of date.

_Last updated: 2026-12-19 (session 1, batch B7 done)_

## Snapshot
- Repo: github.com/hemanth198047/LifeOS (the GitHub repo keeps its old name until you rename it in GitHub Settings), branch `main`. Everything is pushed to `main` at the end of each session.
- Phase: **P1 in progress.** Foundation + infra done; research and design docs next.
- Verified features: **0** (no test phase yet, by design). Implemented: auth/workspaces, inbox/tasks, calendar/planner/reminders, projects/goals/vision/habits/routines/focus/time, notes/journal/wellbeing/reviews/analytics/progress/search/templates, family/people/finance/learning/career/documents/travel (see tracker).
- Runnable: `./livoriyo up` brings up db + backend + web; CI runs the full smoke script against that stack on every push.

- Latest: **companion presence** (ADR-026): companion on every screen with page context, gated proactive lines, hands-free voice loop on web and phone. Implemented, not Verified. See `docs/ALIVE_COMPANION_PRESENCE.md`.

## Working mode
Coding first in batches (`docs/DEVELOPMENT_BATCHES.md`), testing only after the user declares coding complete (ADR-008). Batches B1-B9 and **B11 (mobile app, `mobile/`)** Implemented (all planned coding done). **B10 test phase in progress**: see docs/TESTING.md for what is verified and what is not; **next: B8** (offline/PWA, import/export, integrations), then B9 (admin, hardening, i18n/a11y). AI works with any free provider the user connects in Settings > AI; keys are optional. Research docs and architecture docs continue in parallel as time allows.

## Active initiatives
- **Core Livoriyo (B1-B11):** coding complete for web/backend/mobile; mobile parity done (B11b); device testing pending (KI-027, KI-032).
- **ALIVE enhancement (A0-A12):** spec stored in `docs/ALIVE_MASTER_PROMPT.md`; plan in `docs/ALIVE_IMPLEMENTATION_TRACKER.md`; **A0 done (8 docs: competitor research, feature inventory, OSS/licence registry, companion/adaptive/game/resource architectures, child safety). A1 done (V12: experience_prefs, learner_profiles, safety_settings; 10 themes, 5 modes, motion/focus controls, learner profile page, safe-mode AI filter). A2 done (V13: usage modes + budget + per-feature override, safety layer, companion profile/7 roles/greetings/chat, avatar placeholder). A3 done (V14: browser TTS/STT voice, avatar states and visemes). A4 done (V15: curricula, prerequisite graph, mastery model, adaptive diagnostic, next-step, /curriculum page). A5 done (V16: explain/re-teach, hints, teach-back, exact maths verifier, question generation, saved materials). A6 done (V17: study plans, items, versions; deterministic planner, re-planning). A7 done (V18: game sessions, prefs, custom games; 8 games, daily, limits). A8 done (V19: scale prefs, rest-day exceptions; 7 transparent scores, tips, nudges, resilience support, learning achievements, /insights). A9 done (V20: resource discovery and personal library, /library). A10 done (V21: study rooms, /rooms, /visuals). A11 done (V22: guardian links and limits, /guardian, retention job). A12 done (full mobile parity: Companion, Curriculum, StudyPlan, Games, Visuals, Appearance, LearnerProfile, Insights, Library, Rooms, Guardian screens, themes/age-mode on the phone, V23 calendar/time integration, docs/ALIVE_PERFORMANCE_AND_COST.md). **Coding is complete; next is the ALIVE test phase** per docs/ALIVE_TEST_COVERAGE_MATRIX.md. (old note: next batch was A12** (mobile parity, performance, integration, then declare coding complete).

- **Avatars (2026-12-20):** three avatar types in `web/public/avatars/manifest.json`: flat illustrations, 3D `.glb` (ADR-028, web only), and **video characters** with idle + talk clips (ADR-029, web + phone). No video clips ship; the user makes them with `docs/AVATAR_VIDEO_PROMPTS.md` + `tools/prepare-avatar-video.sh`. See KI-081, KI-082.
## Next actions (ordered)
1. (Done) CI green: compose stack verified on Linux. Add Windows/macOS CI jobs for the CLI later (KI-003).
2. P1 (in progress, batch 1 done: 8 products): continue competitor research with the queue in COMPETITOR_RESEARCH.md, ~8 products per batch; original item: competitor research → `docs/COMPETITOR_RESEARCH.md`, `docs/MASTER_FEATURE_INVENTORY.md` (use parallel research agents; cite sources; no proprietary copying).
3. P1: `PRODUCT_REQUIREMENTS.md`, `SYSTEM_ARCHITECTURE.md` (module boundaries, ERD, sync/offline design, time model UTC+IANA), `UX_DESIGN_SYSTEM.md` (tokens from spec §46), AI docs set (§4 list).
4. P2: auth (Spring Security, argon2/bcrypt, JWT w/ refresh rotation, passkeys later), workspace model with tenant isolation tests from day one.
5. Decide mobile approach details (Expo) before P3 so shared contracts are designed for both.

## Open questions for the user
- Brand: keep "Livoriyo" as working name; trademark/domain check needs a human (§2).
- Security: rotate/revoke the GitHub PAT pasted in chat (see KNOWN_ISSUES).
- Hosting target for later SaaS (self-host vs cloud) — not urgent until P10.


**Mobile (B11b, 2026-12-19):** feature parity screens for all web modules added (online-only except offline core). Next: device testing; polish KI-033.

**Own voice (2026-12-20):** companion can speak in the user's own recorded voice (adults only, ADR-027). Schema is now V26. Real voice engines untested (KI-079). Optional server: `docker compose --profile voice up -d voice` (voice/README.md).
