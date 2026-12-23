# Session Log (append newest at bottom; keep entries short)

## Session 1 — 2026-12-19
**Done:** cloned repo; stored master prompt (`docs/MASTER_PROMPT.md` + hash); `CLAUDE.md` with start/end protocols; state docs; section-level feature coverage matrix (100 sections); Spring Boot backend skeleton (Flyway V1 with pgvector/pgcrypto, `/api/v1/system/info`); React/Vite web shell; Docker Compose stack; cross-platform CLI (`lifeos`, `livoriyo.ps1`, `livoriyo.cmd`, Makefile); CI workflow; infra docs.
**Verified:** backend `mvn test` + `package` OK; web `npm run build` OK; `docker compose config` OK; bash script syntax + `doctor` failure path OK.
**Not verified:** compose runtime, Flyway against real Postgres, PowerShell script (no Docker daemon / pwsh in sandbox).
**Decisions:** see DECISIONS.md ADR-001..004.
**Security:** user pasted a GitHub PAT in chat; used only transiently via GIT_ASKPASS, not stored. Must be revoked.
**Next:** see PROJECT_STATE.md.

## Session 1 (cont.) — 2026-12-19
**Done:** start/stop wrapper scripts (`start.sh`, `stop.sh`, `start.cmd`, `stop.cmd`); CI verified green (fixed web healthcheck IPv6 bug, bumped actions); ADR-006 reuse component libraries; competitor research batch 1 (8 products) + 42-row feature inventory.
**Next:** research batch 2 (task managers/PKM: Things, OmniFocus, Notion, Akiflow, Tana, Capacities, Reflect, Heptabase), then AI tools, then PRD/architecture docs.

## Session 1 (cont. 2) — batch B1
**Done:** batch plan + ADR-007/008/009; Flyway V2 (users, refresh_tokens, workspaces, members, life_areas); Spring Security JWT auth; workspace + life-area APIs; Mantine web shell with auth, Today v0, Life Areas; CI smoke script (`scripts/smoke.sh`) covering register, default areas, cross-user isolation, 401, refresh reuse.
**State:** backend + web compile; runtime check pending CI.
**Next:** B2.

## Session 1 (cont. 3) — batch B2
**Done:** Flyway V3 (tags, tasks + related tables, templates, inbox_items, pg_trgm); TaskService/Controller, Inbox, ical4j recurrence; web quick capture, Inbox, Tasks (5 views), TaskDrawer, Today v1; smoke script extended (recurrence, dependencies/cycles, isolation, inbox, trash).
**Known gaps:** see DEVELOPMENT_BATCHES B2 row. Description is plain text (rich editor lands with notes in B5).
**Next:** B3.

## Session 1 (cont. 4) — batch B3
**Done:** Flyway V4; EventService (recurrence in event zone), IcsService, Scheduler/PlannerService, NotificationService (scheduled job), controllers; web Calendar (FullCalendar v6), Planner, notification bell, preferences; smoke script + CI schema check bumped to 4.
**Checks:** mvn package and npm build OK; scheduler sanity-run deterministic. CI green on 25a565c and da32a9e (backend, web, stack incl. extended smoke).
**Known gaps:** see IMPLEMENTATION_TRACKER B3 notes.
**Next:** B4.

## Session 1 (cont. 5) — batch B4
**Done:** Flyway V5; projects, goals, vision, habits (pure `HabitStats`), routines, focus, time tracking backends; `common/Crud` helper; web pages for all seven modules; smoke script extended; CI schema check -> 5.
**Verification:** a real PostgreSQL 16 was started in the sandbox (with a stub `vector` extension, sandbox only) and the full smoke script passed against the Spring Boot jar. It caught two SQL bugs (text-block trailing space, unquoted `day` alias), both fixed. This is a build/sanity check, not the test phase.
**Process fix:** the B3 doc update accidentally emptied `docs/state/PROJECT_STATE.md` (file opened for write before it was read). Restored from git history and updated in this batch. Doc edits now read first, then write.
**Known gaps:** see IMPLEMENTATION_TRACKER B4 notes.
**Next:** B5.

## Session 1 (cont. 6) — batch B5
**Done:** time-zone fix (UserZone) and habit streak-start fix; Flyway V6; notes, journal, wellbeing, reviews, analytics, progress/rewards, search, templates backends; habit/routine reminder delivery; web pages (Notes with Tiptap, Journal, Wellbeing with charts, Reviews, Analytics, Progress, Templates, Ctrl/Cmd+K spotlight); route-level lazy loading; smoke script extended; CI schema check bumped to 6.
**Verification:** real PostgreSQL 16 sandbox: V6 applied on top of V5 data; full smoke (B1-B5) passed after fixing a reward-claim lock query; habit reminder checked manually. Web build OK.
**Known gaps:** see IMPLEMENTATION_TRACKER B5 notes, KI-014, KI-015.
**Next:** B6 (needs file-upload infrastructure: volume, multipart limits, nginx body size).

## Session 1 (cont. 7) — batch B6
**Done:** Flyway V7; generic `Res`/`ResourceController`; family, people, finance, learning, career, documents (encrypted uploads), travel backends; extended reminder engine; upload infra (volume, nginx, multipart); web pages (generic ResourceTable editor + specialised views); smoke extended; CI schema check bumped to 7. User added the Who/What/When/Where/Why/How story directive (ADR-020), scheduled as batch B6S.
**Verification:** real PostgreSQL 16 sandbox: V7 applied on V6 data; full smoke (B1-B6) passed after fixing a reserved-alias SQL error; file on disk confirmed not to contain the plaintext. Web build OK.
**Next:** B6S, then B7 (needs the user's AI provider choice and key).

## Session 1 (cont. 8) — batches B6S and B7
**Done:** B6S story layer (V8, StoryController, Story panel, Places). B7 AI (V9, `ai` package: catalogue, gateway with failover/cooldown, encrypted keys, SSRF guard, limits, activity, assistant chat/run/proposals; web AI settings + Assistant pages; fake provider in smoke).
**Verification:** local real-Postgres smoke passed through B7 (failover from 429/401 providers to a working one, key never in responses, proposals need approval). Web tsc and build OK. CI for the B7 push to be confirmed.
**Next:** confirm CI; then B8 (offline/PWA, import/export, integrations), B9 (admin, hardening, i18n/a11y), B7b if time; user to revoke the pasted GitHub token.

## Session 1 (cont. 9) — batches B7b, B8, B9
**Done:** V10 (automation, admin flags); automation engine/controller; admin controller; workspace export and tasks CSV; sign-in throttle, disabled accounts, closed registration; PWA; nginx security headers/CSP; web pages Automations and Data & admin; DEPLOYMENT.md; smoke extended.
**Verification:** local real-Postgres smoke passed; web tsc/build OK. CI to confirm.
**Next:** user declares coding complete, then B10 test phase (manual platform checks, a11y, load, real AI provider, livoriyo.ps1). Revoke the pasted GitHub token.

## Session 1 (cont. 10) — B10 test phase and 5W1H audit
**Done:** audited Who/What/When/Where/Why/How coverage and closed gaps (Story on events, habits, routines, vision, savings goals; quick capture who/where/why; Today why-nudge; review and journal prompts; AI context uses links). Added browser e2e and axe scripts. Fixed five defects (see docs/TESTING.md).
**Verification:** smoke, e2e (all pages, 0 console errors) and axe (0 serious/critical) passed locally.
**Next:** CI confirmation; Windows/macOS checks and a real AI provider run need the user's machine and key; load/backup drills.

## Session 1 (cont. 11) — B11 mobile app
**Done:** V11 sync API (triggers, tombstones, pull/push); `mobile/` Expo app: platform-free core (store, sync, story), Expo adapters (SQLite, SecureStore, notifications), screens (Today, Tasks, Notes, Habits, Goals, Inbox, People, Places, Settings/sync, Story section), app.json/eas.json, README, CI job for mobile type-check. ADR-023, KI-027..031.
**Verification:** backend smoke OK; mobile `tsc` clean; `expo export` bundles for Android; Node sync test 27/27 against live backend. NOT run on device.
**Next:** user tests the phone app (`cd mobile && npm install && npx expo start`); confirm CI (schemaVersion 11).

## 2026-12-19 B11b mobile web-parity
Built online layer, generic forms, and screens for all remaining web modules (Plan, Work, Life, Insight, AI & system groups) and wired them in App.tsx + More menu. Checks: tsc clean; expo android export OK; sync tests pass; ~110 mobile endpoint paths probed against live backend (no unexpected 404). Not device-tested (KI-027, KI-032).

## 2026-12-19 ALIVE spec intake
Stored the ALIVE master prompt (2,976 lines) and hash in docs/; created `ALIVE_IMPLEMENTATION_TRACKER.md` (batches A0-A12 mapped to spec phases, reuse targets, rules) and `ALIVE_TEST_COVERAGE_MATRIX.md` (35 scenarios mapped to batches); updated CLAUDE.md (active enhancement section, session-start protocol), DEVELOPMENT_BATCHES, ADR-024, PROJECT_STATE. No ALIVE code written; no tests run. Next: A0.

## 2026-12-19 ALIVE A0 (docs/research)
Audited existing app against ALIVE (ALIVE_FEATURE_INVENTORY). Researched licences/terms on live sources and wrote 8 docs: competitor research (round 1 only; rest queued), OSS registry, companion/adaptive/game/resource architectures, child safety and privacy. Key findings: tldraw, GeoGebra, Stockfish, Piper(fork), eSpeak are not usable/bundlable freely; PhET terms ambiguous; Kokoro/kokoro-js (Apache-2.0) chosen as offline TTS candidate; Rive export is paid; India DPDP treats under-18 as children and restricts behavioural monitoring. Many licences marked U (unverified) and must be checked in the batch that adopts them. No code, no tests. Next: A1.

## 2026-12-19 Branding + ALIVE A1
**Branding:** user-supplied logos moved to `branding/` (sources); generated web assets (header logo with dark-mode white wordmark, favicons, apple-touch, PWA icons incl. maskable, OG image) and mobile assets (icon, splash, android adaptive fg/bg/monochrome, favicon). A small corner sparkle watermark in the source PNGs was cleared. Header/sign-in use `components/Logo.tsx`.
**A1:** V12 (experience_prefs, learner_profiles, safety_settings); `experience/ExperienceController` (`/me/experience`, `/me/learner-profile`, `/me/safety`); AI gateway excludes public/training-risk providers (pollinations, llm7, gemini, openrouter) in safe mode. Web: `experience.tsx` (mode, 10 themes, motion, focus, day/night, text size; optimistic save, localStorage cache), CSS motion framework (`html[data-motion]`), Reveal page transitions, Appearance and Learner profile pages, per-mode menu (child = 11 items, teen hides finance/career/etc). WCAG: replaced low-contrast orange/green/teal/cyan ladders.
**Verified:** backend compiles; live API checks (defaults, validation 400, minor locked, minor cannot self-promote 403, safe-mode provider filter); browser test (13 checks) and axe (wcag2a/aa) on /, appearance, profile across all 10 themes: 0 violations. Backend smoke OK.
**Not done / not verified:** mobile theming/age modes (A12); real guardian accounts and verification (A11); dark-mode contrast per theme not axe-checked; screen-reader pass; Windows. Age is self-declared. Minors cannot change age group to adult until guardian accounts exist (by design, KI-037).

## 2026-12-19 ALIVE A2 (AI modes, safety layer, companion)
**Done:** V13 (ai_settings usage_mode/monthly_cost_limit_usd/manual_provider_id/module_modes; companion_profiles); gateway chain per mode (paid only with a budget above 0 in balanced/premium, paused when estimated spend reaches it; child_safe never paid; manual; local_only); `ai/SafetyPolicy`; `companion/CompanionController` (profile, roles, greeting, chat); web: Companion page (chat, roles, settings), greeting card on Today, SVG avatar with idle/thinking/speaking/happy states, "How AI is used" controls in AI settings. LlmClient/Msg made public.
**Verified:** live API test with local fake LLM (modes, budget rule 400, manual, per-feature override, crisis built-in reply with no provider call, role filtering for teen, name validation); browser test (10 checks); axe wcag2a/aa clean on /companion, /settings/ai, / across 4 themes; backend smoke OK.
**Not verified:** real AI providers/models and reply quality (test used a fake LLM); cost estimation needs provider prices; helpline numbers (KI-039); crisis detection is keyword-based and will miss many phrasings (KI-040).

## 2026-12-19 ALIVE A3 (voice + avatar)
V14 (tts/stt prefs). Web: `voice.ts` (cleanForSpeech, chunk, visemeFor, useSpeaker, useListener, useVoices), avatar states listening/resting/celebrating and viseme mouths, voice settings, Talk button, Listen on greeting, safe-mode accounts refused mic (403). Verified: unit tests (8) and browser test with simulated speech APIs (spoken replies, mouth shape changes, push-to-talk, teen lock). NOT verified on real devices/voices (KI-042).

## 2026-12-19 ALIVE A4 (curriculum, mastery, diagnostics)
V15 (curricula, nodes, edges, skill_mastery, questions, diagnostics, attempts; built-in starter read-only). `curriculum/Mastery.java` (EMA update, time fade, descriptive labels, outline parser), `CurriculumController` (CRUD, copy, outline import, prerequisites with cycle check, mastery correction, practice, answer, adaptive diagnostic, next). Web `/curriculum` page (tree, mastery bars, practice/diagnostic quiz modal with "I'm not sure yet", what-next, correction dialog), child nav allowlist updated.
**Verified:** JUnit MasteryTest 9/9; live API (starter listing, read-only 403, outline import, copy, prerequisite and cycle 400, practice without answer leak, diagnostic with skip-on-weak-prerequisite and 12-question cap, next, correction, validation, cross-user 404); browser test (tree, practice, full diagnostic, correction, copy, outline import, mobile no overflow, no page errors); axe wcag2a/aa clean.
**Not verified:** content quality and teaching value; real learners; mobile (A12). Limits: KI-043..045.

## 2026-12-20 ALIVE A5 (explanation engine)
V16 (learning_materials; questions.source allows 'generated'). `learning/MathEval` (exact rational arithmetic), `ExplainController`: explain (levels, re-teach reasons, AI-off fallback outline, crisis check, math_checks of the model's reply), hint ladder (3 rungs, deterministic), teach-back (word-coverage + AI feedback), `/me/math/check`, question generation (exact arithmetic / AI), saved materials. Web: ExplainModal (Explain it to me / I'll explain it), hint button in quiz, add-questions menu, saved materials list, toast close buttons labelled.
**Verified:** JUnit MathEvalTest 6/6 (+MasteryTest); live API with fake LLM (math check, AI-off outline, wrong AI sum flagged, level drop on too_hard, crisis built-in, 3 hints, hints count in mastery, teach-back, generation 403 on built-in, exact answers recomputed, AI generation filters a bad item, isolation 404s); browser + axe clean on explain/hint dialogs.
**Not verified:** real model output; limits KI-046..048.

## 2026-12-20 ALIVE A6 (study plans and re-planning)
V17 (study_plans, study_plan_items, study_plan_versions). `studyplan/StudyPlanner` (pure, deterministic: capacity factor max 0.9, learning fills at most 80% of a day, prerequisite order, spaced revision, exam stop-learning window, weak-first revision and mocks, honest coverage), `StudyPlanController` (create, list, detail with 14-day window plus weekly roadmap, today, item edit, re-plan preview/apply with explanation and versions, history). Safe mode: max 240 min/day, factor capped at 0.8, at least one rest day. Web: `/study-plan` page, Today card.
**Verified:** JUnit StudyPlannerTest 10/10 (capacity, prerequisites, rest/blocked days, exam, honesty, determinism, no tiny sessions); live API (validation 400s, month plan within caps, no Sunday items, exam plan: no learning in the last week and no items on or after the exam, preview changes nothing, apply records a version, blocked days empty, done items kept, isolation 404s); browser + axe clean.
**Not verified:** real-student usefulness; limits KI-049..051.

## 2026-12-20 ALIVE A7 (educational games)
V18 (game_prefs, custom_games, game_sessions). `games/GameEngine` (pure: seeded puzzle generation and verification for 8 games; Nim AI with 3 strengths; Mastermind and Nim played move by move with state replayed from the seed), `GameController` (registry, prefs/time limit, daily puzzles, sessions start/submit/move, history, custom schema-only games with strict validation, AI draft). Web `/games` page with all 8 games, custom game maker, daily card and limit control.
**Verified:** JUnit GameEngineTest 9/9 (determinism, no answer leaks, unique-solution Sudoku, exact maths, Hanoi/memory replay, perfect Nim AI, Mastermind feedback); live API (all games, daily identical for two users, time limit blocks at limit, custom validation 400s, isolation 404s, AI draft rejects bad output); browser + axe clean on every game screen; played Hanoi optimally, solved memory, custom quiz.
**Not verified:** real children's engagement; limits KI-052..055.

## 2026-12-20 - ALIVE A8 (insights)
V19, `Scales`/`Tips`/`InsightsController`, `/insights` page, Today nudge card. ScalesTest 10/10; live API checks (empty account gives insufficient data not 0, minors 403 on numeric, exceptions, tips filters, quiet hours, resilience crisis path, isolation) pass; browser + axe pass. Found and fixed during testing: empty account scored 0/100 (now insufficient data). CI schemaVersion bumped to 19.

## 2026-12-20 - ALIVE A9 (resource discovery)
V20, `ResourceSources`/`DiscoveryController` (note: `ResourceController` already existed in `common`; do not reuse the name), `/library` page, fake source server. ResourceSourcesTest 9/9; live API against the fake sources (dedupe by DOI, free filter, type filter, caching, validation, library CRUD, link check ok/flagged/unverified, AI order/compare with fake LLM, child curated-only, isolation) pass; browser + axe pass after fixing a badge contrast failure. Fixed: text[] column serialised as a JDBC array (500). CI schemaVersion 20. A8 push fbe568f CI: check `gh run list`.

## 2026-12-20 - ALIVE A10 (study rooms)
V21, `rooms/RoomController`, `/rooms`, `/rooms/:id`, `/visuals`. Live API checks (membership isolation, child approval rules, scrub and crisis support, note conflicts, mute/promote/permissions, report/block, silent rooms, rate limit, AI with and without model, private AI idea) pass. Two-browser test (owner and member, polling sync, mute, report, block) + axe pass. Found: ApiException cannot carry a body, so the 409 notes reply uses ResponseEntity. CI schemaVersion 21. A9 CI: check `gh run list`.

## 2026-12-20 - ALIVE A11 (guardian controls)
V22, `Guardian` limits helper wired into AiGateway, games, rooms, resource search; `GuardianController`, `RetentionJob`, `/guardian`, docs/DATA_RETENTION.md. Live API checks (invite/accept rules, role checks, ceilings enforced for AI/games/rooms/links/search, contacts-only joins and approvals, summary respects sharing, under-13 cannot unlink/change sharing, teen can, audit log, revoke removes limits, adults unaffected, retention job deletes old cache) pass; two-user browser + axe pass. CI schemaVersion 22. A10 CI: check `gh run list`.

## 2026-12-20 - ALIVE A12 (mobile, integration, performance) - coding complete
V23, `StudyIntegrationController` (plan to calendar, item to time entry, room to calendar), web buttons, mobile `Alive.tsx` online-only screens, docs/ALIVE_PERFORMANCE_AND_COST.md, CI schemaVersion 23. Checks: mobile tsc and sync test, web tsc/build, integration API test, plan UI test. All ALIVE batches now Implemented; nothing is Tested or Verified yet.

## 2026-12-20 - ALIVE mobile parity
User asked for every ALIVE web feature on mobile. Added `mobile/src/experience.tsx` (age mode, themes, child nav filter), `src/alive/{parts,voice,Explain}.tsx`, screens `AliveSettings/Companion/Curriculum/StudyPlan/Games/Insights/Library/Rooms/Guardian.tsx`, Today greeting/study/nudge cards, More menu, packages expo-speech, react-native-svg, slider. Checks: tsc clean, Metro bundle ok, sync test pass, `test/alive-contract.test.ts` 100+ server-call checks pass. Parity table in docs/ALIVE_MOBILE_PARITY.md. Not run on a device.

## 2026-12-20 - ALIVE companion presence
User wanted a real conversation partner aware of what they do in the app, on web and phone. V24 (`sees_context`, `conversation_mode`, `companion_events`), `CompanionContext.java`, `/companion/chat` context + voice style, `POST /companion/event`; web `CompanionDock`, `companionBus.ts`; phone `alive/{Dock,bus,listen}`; `expo-speech-recognition` guarded. Tests: `scripts/test-companion-presence.sh`, `a13w.py`, `a13b.py`, mobile contract + Metro export. CI schemaVersion 24. KI-072..074, ADR-026.

## 2026-12-20 - Person avatars
User asked for companion avatars of all skin tones, men, women and trans people. V25 (`look`, avatar `person`), server whitelist, shared `personAvatar.tsx` (web + phone), `AvatarPicker` on both, pronouns in the prompt, tests (API, `a13c.py`, mobile contract), CI schemaVersion 25, KI-075.

## 2026-12-20 - Bright 3D UI + nav scroll fix
Nav now scrolls (ScrollArea section); dock padding. Central web theme (gradients, raised cards, 3D buttons, colourful nav icons, frosted gradient header), styles.css import fix, dark-mode contrast, prefs refetch fix. Phone: Card3D, Backdrop, tinted elevation/tab bar, expo-linear-gradient. Tests `scripts/nav.py`, `scripts/a14w.py`. KI-076.

## 2026-12-20 - Mic permission + voice matches the look
Web mic now calls getUserMedia first (shows the browser prompt), clear help for blocked/insecure/no-device, listener errors shown in the dock. Voice follows the avatar (`voiceGender.ts`, look.voice setting, pitch fallback), web and phone. Tests `scripts/a15w.py`, a13b updated. KI-077.

## Voice smoothness fix
`web/src/voice.ts` rewritten: sentences() grouping, offline voice = one-piece speech, online voice = sentence-by-sentence + keep-alive, utterance refs held, watchdog, delay after cancel. `pickVoice` prefers local voices (also for neutral). Test: scripts/a16w.py.

## Own recorded voice (ADR-027)
V26 (`voice_samples`, `voice_clips`, `companion_profiles.voice_source`), `VoiceCloneController` (consent, save, status, sample download, paid key, delete, speak with cache/failover/rate cap), `voice/` optional self-hosted server + compose profile `voice`, `scripts/fake_tts.py`. Web: `OwnVoice.tsx`, cloned playback path in `voice.ts` (falls back to built-in). Phone: `OwnVoice.tsx`, `ownVoice.ts`, `expo-audio`. Tests: `test-own-voice.sh` 25/25, `a17w.py` 9/9 (incl. axe), mobile tsc/export/sync/contract pass. CI schemaVersion 26. Found: vite preview caches its file list at start (restart it after a rebuild).

## Grouped navigation
Web `Shell.tsx`: 4 top items + 6 collapsible groups (Plan & do, Learn, Life & reflect, People & money, Companion & AI, Settings); group containing the current page opens by itself, open/closed state remembered. Test `scripts/nav.py` 12/12 incl. axe. Phone More screen: accordions (one open at a time), "Everyday" first. Phone not run on a device.

## Softer look (replaces the heavy 3D look)
User found the 3D look harsh. Web: removed coloured card top edges, chunky gradient buttons, gradient header/stripe, white-on-gradient active nav; now white cards with thin border and soft shadow, solid primary buttons, translucent header, tinted active nav item with accent bar. Phone: Card3D is a thin-border card, Backdrop is a faint tint. axe across themes and nav test still pass. Phone not seen on a device.

## Illustrated, moving avatars
User wanted a softer illustrated look (shaded skin, glossy eyes, blush, hair highlights, two-bun hair) with eyes that look left/right. `personAvatar.tsx` (web + phone copies) redrawn with gradients (uid-scoped ids); new `useIdleGaze` hook (idle looks, blinks, optional follow target; still when motion is off/reduced); head turns slightly with gaze; new hair style `buns` (backend whitelist) and preset Lila (17 presets). Sign-in page (web `LoginCast`, phone `alive/LoginCast`) shows four animated people; on web they follow the pointer. Original artwork: not copied from any reference picture. Tests: scripts/a18w.py 7/7, a13c, a14w, mobile contract pass. Phone: tsc + bundle only, not seen on a device.

## 2026-12-20 (evening) - Video avatars (web)
User asked for avatars with the look of a short looping animated clip (reference page used a 5 s mp4 of a cartoon-3D girl). Evaluated interviewflowai/talking-avatar (noncommercial licence, lip-sync only): not adopted. Built video avatar support on web: `avatarManifest.ts` (cached loader), `VideoAvatar.tsx`, `CompanionAvatar` order video > 3D > flat, picker section "Animated characters", sign-in page uses the first video entry. `tools/prepare-avatar-video.sh`, `docs/AVATAR_VIDEO_PROMPTS.md` (12-character prompt pack), ADR-029, KI-082. Test `scripts/a20w.py` 11/11 (fixtures served by route interception). Phone player added (expo-video 58.0.14, `mobile/src/alive/{avatarManifest.ts,VideoAvatar.tsx}`, picker + sign-in); tsc, Metro export, sync and contract tests pass; not run on a device.
Same session: user reported "Permissions policy violation: microphone is not allowed" with no prompt. Cause: nginx Permissions-Policy header `microphone=()`. Fixed to `microphone=(self)` (KI-083).
Same session: companion name. The name was already editable (Companion > Settings) but hidden, and the default "Lumi" showed everywhere. Added a "Give your companion a name" card (input, 8 name ideas, Save name / Keep Lumi) on the web companion page and dock and on the phone companion screen, shown while the name is still the default and not dismissed (web: localStorage `lifeos.namePrompt`; phone: kv `name_prompt`). Name rules unchanged (1-24 letters/digits/space/'_-). Web test 6/6 incl. axe; phone tsc, Metro export, contract tests pass; phone card not run on a device.
Same session: voice round 4 (KI-085): shared-engine owner + polite greetings/proactive lines (web + phone), keep-alive removed, voice picker marks on-device vs online. Tests: a16w pass (pauses 0), a20w, a17w pass; phone tsc.
Same session: deployment. Added `docker-compose.prod.yml` + `deploy/Caddyfile` (HTTPS), `BIND_ADDR` on published ports, nginx real-IP, `lifeos up` prints the public URL, `.env.example` public-server block, ADR-030, KI-086, and the beginner guide `docs/DEPLOY_HOSTINGER.md` + `.docx` (Hostinger VPS, domain/sslip.io, firewall, swap, backups, EAS APK, PWA for iPhone, troubleshooting). Validated with `docker compose config` only.

## 2026-12-20 — User-supplied video avatars wired in
- User pushed 15 mp4s. 10 were character clips; 5 were tiny 100-150px UI icon animations (face/people icons) and were removed, not used as avatars.
- Converted to 512x512 H.264, no audio, ~0.25-0.5 MB each (raw set was 85 MB): bao (baby), anika, mateo, leo, rosie. Rosie's six source clips were on a green screen; chroma-keyed to white, girl1 = idle, girl3 = talk. girl2/4/5/6 not used (angry/pouty poses suit idle badly).
- Registered in web/public/avatars/manifest.json (first in list), so they appear in the picker, sign-in page, companion (web + phone via manifest).
- KI-082 addendum: licence of these clips is "supplied by owner; rights to be confirmed" — repo is public. Anika/Mateo are close-up crops (hair is cut at the top); not verified on a phone or in Safari.

## 2026-12-20 — Rename to Livoriyo
See ADR-031. Text rename across web/mobile/docs/scripts, logos regenerated, CLI renamed, guide re-issued. Internal identifiers intentionally unchanged.

## 2026-12-20 (evening) — Hostinger deploy support, AI model auto-pick, auto-deploy
Deployed on the user's VPS behind its existing system nginx (another app, abhixo, owns 80/443): Livoriyo bound to 127.0.0.1:18088/18080, nginx site + certbot for abhibox.com. Fixed Groq "empty answer" (KI-087). Added auto model selection (ADR-032, V27, rank tests, fake_llm /mix/ mode), "Find now" button on web and "Best model" on phone, and the auto-deploy workflow + docs/AUTO_DEPLOY.md.

## 2026-12-21 — Phone UI fixes
Persona chip layout, floating companion button (tap opens full chat, still picture when small), avatar save feedback, new Today screen (mobile/src/alive/Home.tsx: HeroShell, QuickTiles, DayProgress), remaining LifeOS strings in backend renamed (not the SQL migrations). Checks: tsc, Metro export, sync + contract tests pass against a local backend. Not run on a device.

## 2026-12-22: phone usability fixes
Fixed from the user's list: welcome praise screen, typing bar above keyboard, repeated characters, Capture sheet, page transitions, header under status bar, home page without scrolling, real logo, Daily Planner layout, task reminders, free-model switching. Checks run: TypeScript, Android bundle export, echo unit test, `mvn test`, full smoke test on a local server (includes the new model-switch case). Not run on a phone.

## 2026-12-22: Stage 1 new phone look (branch claude/look-c-stage1)
Look C, Day Path home, new bottom bar, Spaces, Needs attention, child home and places (ADR-038). Checks run: TypeScript, Android bundle export, echo/day-path/attention unit tests, screenshots in a browser harness. Not run on a phone (KI-100).

## 2026-12-22: startup crash after the phone update
Cause from the phone's crash log, reproduced, fixed (KI-101). The bad update was rolled back to the embedded build by the owner.

## 2026-12-22: Stage 1 look reverted at the owner's request
See ADR-039.

## 2026-12-22: age-group confirmation (branch claude/age-confirm, not merged)
- Backend endpoint + web and phone forms (ADR-040). Smoke script now covers it; those checks passed against a local backend. Web and mobile type checks clean. Screens not tried in a browser or on a phone.
- UI redesign: three style directions generated in Canva; no app code changed until the owner approves one.

## 2026-12-22: age confirmation released, phone look D built
- `claude/age-confirm` merged (7702434); CI, deploy and phone update succeeded.
- Look D (ADR-041) released to main (80d8ea3) on the owner's approval; CI, deploy and phone update succeeded. Type check, Android export, mobile tests and a browser run of 63 routes passed. Not seen on a real phone.

## 2026-12-22: tab bar overlap and Sign out
Fixed KI-103; added Sign out / Sign in on More (also still in Settings). Type check, Android export and browser run of 63 routes passed.

## 2026-12-22: "Remove data" on sign-out
Added the choice (KI-104), with a warning when changes have not reached the server. Type check, Android export, wipe test, sync test and browser run passed. The dialog itself has not been tried on a phone.

## 2026-12-22: light/dark choice and theme cards (released to main)
ADR-042. Type check, Android export and browser run of 63 routes passed; light, dark and four themes looked at in screenshots. Not tried on a phone.

## 2026-12-22: AI provider cards and model updates
KI-105. Tabs with four short labels stay on one line. ModelRankTest and backend package, mobile type check, Android export, echo test and browser run of 63 routes passed; Providers tab and model list looked at in screenshots. Model refresh not exercised against a real provider. Not tried on a phone.

## 2026-12-22: parent and child accounts made optional
ADR-043. Backend package, the age-group and opt-in part of smoke.sh, mobile type check, web build and browser run of 63 routes passed; the mobile switch looked at in a screenshot. Web switch not looked at. Not tried on a phone.

## 2026-12-22: show who is signed in
KI-106. Mobile type check, Android export, web build and browser run of 63 routes passed; Home and More looked at in screenshots. Web menu not looked at. Not tried on a phone.

## 2026-12-23: guardian concept and age restrictions removed
ADR-044. Backend package, full smoke.sh on a fresh database, mobile contract test, mobile type check, web build and browser run of 62 routes passed; V29 applied to a local database holding under-18 rows. Not tried on a phone. Web pages not looked at.

## 2026-12-23: personal finance module
ADR-045, V30. Backend package with unit tests, full smoke.sh on a fresh database, mobile type check, four mobile test files, Android export and web build passed. Phone screens and web page looked at in a browser with sample data. Not tried on a phone; AI summary not run against a real provider.

## 2026-12-23: health module, first increment
ADR-046, V31. Server, web page and phone screens for consent, profile, activity, water, sleep, meals, readings, symptoms, medicines, visits, dashboard, trends, doctor summary, export and delete. Checks: `docs/HEALTH_TEST_REPORT.md`. Implemented, not Verified; most of the spec is not built.

## 2026-12-23: health module, second increment
ADR-047, V32: workouts, food planning, mindfulness, lab and cycle tracking, records, reminders, insights, plan, badges, CSV, sharing, opt-in coach; web and phone. Checks in `docs/HEALTH_TEST_REPORT.md`. Implemented, not Verified.

## 2026-12-23: health third increment, part A
ADR-048, V33. Food search, symptom summary, recovery check-in, gentle session, check-up topics, everyday guides, measurement trend, import API for the coming APK. Implemented, not Verified.

## 2026-12-23: health navigation redesign
ADR-049. Phone Health screen: tiles home and section switches. Viewed in the browser harness, not on a phone.

## 2026-12-23: health third increment, part B (branch health-native)
App 1.1.0: Health Connect copy, barcode scan, Health screen lock, PDF summary. Not built or run. Do not merge before the owner has tried the APK.

## 2026-12-23: health native features merged
Owner asked to merge `health-native` into main before building. Android project generation (prebuild) succeeds; native code still not compiled.
