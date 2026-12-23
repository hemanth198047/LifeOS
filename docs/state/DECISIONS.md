# Architecture Decision Records

## ADR-001 Backend: Spring Boot 3.4 / Java 21 modular monolith (accepted)
Matches spec §48 baseline. Package root `app.lifeos`, one package per module. No microservices.

## ADR-002 One-command infra via Docker Compose + thin CLI wrappers (accepted)
Docker is the only cross-platform common denominator that bundles db + JVM + node. Wrappers (`livoriyo` bash, `livoriyo.ps1`/`.cmd`) add prerequisite checks, auto-generated `.env` secrets, health-gated start. Trade-off: users must install Docker.

## ADR-003 Postgres image `pgvector/pgvector:pg16` from day one (accepted)
Spec §69 prefers pgvector; avoids a later DB swap. Extensions created in Flyway V1.

## ADR-004 Secrets never in repo; `.env` generated locally (accepted)
`.env` gitignored; `.env.example` has placeholder only.

## ADR-005 Master prompt is read-only reference in repo (accepted)
`docs/MASTER_PROMPT.md` + sha256; consult by section on demand.

## ADR-006 Reuse existing component libraries; do not hand-build UI primitives (accepted, user rule)
Default candidates (confirm in `UX_DESIGN_SYSTEM.md` before first use, check license/maintenance): Radix UI primitives + shadcn/ui (Tailwind) for base components and accessibility; FullCalendar for calendar views; dnd-kit for drag-and-drop; TipTap for rich-text notes; Recharts (or visx) for charts; TanStack Query/Table/Virtual for data, tables, virtualized lists; react-hook-form + zod for forms/validation; cmdk for the command palette; i18next for localization; date-fns/Temporal polyfill for time. Backend likewise: prefer Spring ecosystem and proven libs (e.g. ical4j, Timefold/OR-Tools) over custom code. Write custom code only where no suitable library exists, and record why.

## ADR-007 UI library: Mantine (accepted)
One cohesive, accessible library covering core components, forms, dates, notifications, spotlight (command palette), charts (recharts-based), tiptap rich text and dropzone — least custom UI code (ADR-006). Add FullCalendar (calendar), dnd-kit (drag/drop), TanStack Query + react-router. Theming via Mantine theme tokens from spec §46 palette.

## ADR-008 Code first, test at the end (accepted, user directive 2026-12-19)
See `docs/DEVELOPMENT_BATCHES.md`. Features cap at Implemented until the test phase. Risk: late defect discovery; mitigated by CI build + stack smoke check each push and by the spec's tenant-isolation tests being written in the test phase's first week.

## ADR-009 Auth design (accepted)
Spring Security resource server; HS256 JWT access tokens (15 min) signed with `JWT_SECRET` from `.env`; opaque 256-bit refresh tokens stored as SHA-256 hashes, rotated on every use with reuse detection (family revocation); BCrypt passwords. Web keeps tokens in localStorage for now (see KNOWN_ISSUES KI-005). No custom crypto.

## ADR-010 FullCalendar pinned to v6 (accepted)
`npm i` pulls FullCalendar 7 by default, which is a different package layout needing theme CSS. v6 is stable, widely documented and works with the existing setup; pin `@fullcalendar/*@6`. Revisit in the hardening batch.

## ADR-011 Scheduler is deterministic, rule-based and explainable (accepted)
Planning is a pure function (`planner/Scheduler`): same inputs give the same plan and each placement carries a reason. AI features (Part B) may later suggest inputs (estimates, priorities) but never place blocks silently; users preview, apply and can undo every auto-plan.

## ADR-012 Event time model (accepted)
Timed events store absolute instants plus an IANA zone; recurrence expands in that zone so wall-clock time survives DST. All-day events store floating dates with an exclusive end (iCalendar semantics). Task due dates remain floating date/time + zone (ADR in B2).

## ADR-013 Sandbox Postgres for pre-push sanity (accepted)
The authoring sandbox has PostgreSQL 16 server binaries but no pgvector; a stub `vector` extension lets Flyway V1 run locally. Used only to catch SQL/runtime errors before pushing (run backend jar + `scripts/smoke.sh http://localhost:8080`). Never shipped; CI uses the real pgvector image.

## ADR-014 Whitelist CRUD helper for plain resources (accepted)
`common/Crud` builds inserts/updates from declared `column:sqltype` lists and binds text with SQL casts, so Postgres validates dates/uuids/numerics and violations become 400/409 via `ApiExceptionHandler`. Used for B4 resources with simple fields; domain-heavy modules (tasks, calendar, planner) keep dedicated services.

## ADR-015 User time zone as the day boundary (accepted)
Anything keyed by "a day" for a person (habit logs, routine runs, journal date, reviews, analytics buckets, reminders) uses `common/UserZone`: planning prefs zone, else the user's zone, else UTC. Server time zone is never used.

## ADR-016 Journal privacy (accepted)
Journal entries are scoped by `user_id`, not just workspace, so workspace admins and members never see them. "Hidden" entries return an empty body unless explicitly revealed and are excluded from search. They are not encrypted at rest yet (KI-014). The AI gateway (B7) must not read journal content unless the user opts in per feature.

## ADR-017 Rich text storage and sanitising (accepted)
Notes store HTML from Tiptap plus a plain-text copy for search. All HTML is sanitised server-side with jsoup (relaxed safelist, images removed, forced `rel=noopener noreferrer nofollow`) on every write, regardless of what the client sends. Search uses Postgres tsvector + GIN with pg_trgm for title fuzziness; semantic search is B7.

## ADR-018 Gamification is derived and opt-in (accepted)
XP, level and achievements are computed from existing records (no separate ledger to cheat or lose); points spent are the only stored state (`reward_claims`). Off by default; no loss mechanics. Claims are serialised per user.

## ADR-019 Family members are records, not app users (accepted)
Household members (children, relatives) are plain records in a workspace. Adults who should share the household calendar/tasks join the workspace as normal members with a role. Personal modules (journal, finance, documents, contacts, learning, career) are scoped to their owner and are never readable through the family workspace.

## ADR-020 Story model: Who / What / When / Where / Why / How, and linked concepts (accepted, user directive 2026-12-19)
Every meaningful record should answer the six questions and be linkable to others so the app tells a story (for example: a goal is the WHY, a project is the HOW, tasks are the WHAT, people are the WHO, places are the WHERE, dates are the WHEN).
Implementation plan (batch B6S, right after B6 and before B7):
1. A universal `entity_links(from_type, from_id, to_type, to_id, relation, note)` table, workspace scoped, with owner checks so a link can never point to a record the user cannot read (personal records only link within the owner's own data).
2. A `places` table (Where) and `people` linking through contacts/family members (Who). Existing date fields supply When.
3. A "Story" API returning the linked graph around any record, grouped by the six questions, plus a Story panel in the UI on every detail view and a "Link to..." picker (reuse the search endpoint).
4. Capture and review flows ask the six questions where they apply (quick capture adds optional who/where/why; reviews and journal prompts reference linked records).
5. New modules built from now on expose the six facets where natural. AI (B7) uses the link graph as context for retrieval and explanations.

## ADR-021 AI gateway: free first, user-owned keys, consent, approval-first (accepted, user directive 2026-12-19)
- AI is off until the user turns it on (consent recorded). The app works fully without it.
- One OpenAI-compatible adapter plus a native Anthropic adapter cover all providers. Presets for free tiers (Groq, Cerebras, OpenRouter :free, Gemini, Mistral, GitHub Models, NVIDIA, SambaNova, Ollama, public keyless services) and paid ones (OpenAI, Anthropic, custom).
- Order: the user's free/local providers by priority, skipping any resting after a rate limit or outage; paid keys only for "full power" requests, paid-first mode, or opt-in fallback. If nothing answers, the API returns a plain non-AI digest.
- Keys: AES-GCM at rest, write-only API, never logged. Prompts/answers are not stored; only task, provider, token counts and result.
- URLs are checked against SSRF (https only, metadata/link-local blocked, private ranges only for local providers, no redirects).
- AI never writes data directly: it creates proposals the user approves. Retrieved records are wrapped as data, with a system rule to ignore instructions inside them.
- Journal, finance, contacts, wellbeing and document files are never sent as context.

## ADR-022 Automation, admin and portability (accepted)
- Automation is polling-based and idempotent (one run per rule and task), tasks created by rules are flagged and ignored by rules, webhooks use the same SSRF guard as AI URLs.
- First account is instance admin; admins manage accounts only and cannot read content. Registration can be closed by config.
- Portability: JSON export per workspace and CSV for tasks; PWA caches the shell only.

## ADR-023 Mobile app: independent, offline-first, syncs with the server (accepted)
- **Independent:** `mobile/` (Expo SDK 58, React Native, react-native-paper, React Navigation) keeps all data in a local SQLite database and works fully with no server and no account. Signing in is optional.
- **Layering:** `mobile/src/core` is platform-free (Store, Syncer, story, schema) and is tested in Node against the live backend (`mobile/test/sync.test.ts`); `src/platform` holds Expo adapters (SQLite, SecureStore, notifications); `src/screens` is UI.
- **Sync protocol** (`/api/v1/workspaces/{ws}/sync`, V11): per-table opaque cursors on a server-clock `updated_at` maintained by DB triggers; tombstones table for deletes; pull pages of 300 with a 5 s overlap on the first page; push of at most 100 changes with `base_updated_at`. Conflict rule: last-writer-wins on the server clock, **server wins** and the phone's rejected edit is logged. Phone outbox is coalesced per record (one pending change per record, changed fields only).
- **Scope:** tasks, notes, goals, habits, habit logs, inbox, places, contacts, entity links (the 5W1H story). Personal-only types (habits, contacts) are filtered server-side for other members. Modules not on the phone (finance, calendar, AI, etc.) stay web-only.
- **Security:** tokens in the OS keystore, never in SQLite; notification text is the title only; html notes are read-only on the phone and always sanitised server-side.
- **Sign-in adoption:** local data is moved into the chosen server workspace and uploaded (`adoptLocal`); sign-out keeps the data on the phone (`detach`).


### ADR-023 addendum (B11b): full web parity on mobile
Offline-first stays limited to tasks, notes, goals, habits, inbox, people, places. Every other web module is an online screen using the same REST endpoints as web (shared `online.tsx` layer + generic `ResourceList`), requiring sign-in. Rationale: porting each module's data model into local SQLite with sync would multiply sync risk; online screens give feature parity now with honest labelling.


### ADR-024 (2026-12-19): ALIVE enhancement is additive and batched A0-A12
Decision: store the ALIVE spec in `docs/ALIVE_MASTER_PROMPT.md`; implement as batches A0-A12 (tracker in `docs/ALIVE_IMPLEMENTATION_TRACKER.md`), research and documentation first (A0), then incremental features that reuse the AI gateway, planner, learning, gamification, notes and mobile app. Child-safety foundations (age gates, safe defaults, AI-identification, content policy layer) are built in A1-A2, not deferred to a final hardening batch. ADR-008 (code first, test last) continues to apply; ALIVE test scenarios live in `docs/ALIVE_TEST_COVERAGE_MATRIX.md`. Rationale: the spec forbids rebuilding, duplicating or deferring safety; the order keeps every batch shippable and honest.


### ADR-025 (2026-12-19): ALIVE library and licence policy
- Prefer MIT/Apache/BSD; nothing GPL/AGPL or custom-licensed is bundled (Stockfish, Piper fork, eSpeak, tldraw SDK, GeoGebra are excluded; PhET and GeoGebra are link-out only).
- Avatar: own SVG/CSS state machine first (zero cost); Rive optional (paid export). TTS: kokoro-js candidate, platform speech fallback; STT: browser API first, then Vosk/whisper.cpp/sherpa-onnx. Games: purpose-built SVG/DOM templates first; chess.js + own simple AI. Whiteboard: Excalidraw candidate (verify). Realtime: Yjs/Socket.IO candidates (verify).
- Entries marked U in `docs/OPEN_SOURCE_RESOURCE_REGISTRY.md` must be verified (licence file, maintenance, vulnerabilities) before adoption.
- Child-safe AI mode excludes providers that may train on prompts (see `docs/CHILD_SAFETY_AND_PRIVACY.md`).

## ADR-022: Study rooms use polling, not websockets (A10)
Rooms refresh chat every 3 s, board 5 s and notes on save, only while the tab is visible. Shared notes use a version number: a stale save gets 409 with the current text rather than silently overwriting. Reason: rooms are small (up to 12), it needs no extra service, it works behind any proxy and is easy to test. Yjs/WebSocket CRDT editing, LiveKit/Jitsi voice and a freehand canvas are deferred until polling is shown to be a problem (KI-063). Self-hosted realtime is not free to run, so that decision needs real usage numbers.

## ADR-023: Guardian controls are ceilings, not surveillance (A11)
A linked guardian can only make things stricter for a child (turn AI, games, rooms, link sharing or resource search off, lower daily AI or game limits, require approved contacts). They cannot unlock anything the app keeps off for children (paid AI, public matchmaking, unscrubbed contact details). The weekly summary is totals only and no endpoint reads messages, notes, journals, room chat or AI conversations. Teens control what they share and can remove the link; under-13 accounts cannot remove it alone. Both sides see the same disclosure text before linking (versioned) and the child sees a log of every change. Linking is by invite code and records mutual agreement only: it is not verified parental consent (KI-066).

## ADR-026 (2026-12-20): Companion presence: server-resolved context and server-gated proactive speech
- Context: users want to talk with the companion about what they are doing, not have text read aloud.
- Decision: clients send only screen ids, entity ids and event codes. The server resolves entities for the signed-in user and builds the prompt block; the `sees_context` switch (default on, disclosed) turns it off. Proactive lines are decided by `POST /companion/event` (proactivity, focus mode, quiet hours, cool-down, hourly cap, guardian AI ceilings), default to free templated lines, and use AI only on "active" for non-minors. Voice mode has its own style rules. The companion stays labelled AI and the section 58 rules apply (no exclusivity, no secrecy, no "come back" pulls).
- Consequences: no client-side content is trusted; works with AI off; one list of screens and events for both apps. Costs one lookup per chat. Hands-free is blocked for safe-mode accounts (like voice input).


## ADR-027 (2026-12-20): Companion can speak in the user's own recorded voice (adults only, own voice only)
**Context.** Browsers and phones cannot learn a new voice; this needs a voice-cloning engine. **Decision.** (1) Adults only: safe-mode and under-18 accounts get 403 on every endpoint, so a child's voice never exists here or at a paid provider (§58). (2) Own voice only: recorded live in the app (no file upload in the UI); the user ticks a consent statement and reads a random sentence (sealed token, expires in 10 min). The server cannot hear the audio, so consent is attested and recorded (phrase + time), not proven; this is a deterrent, not a verification, and is stated as such. (3) The recording is biometric data: AES-GCM encrypted in storage, used only for this feature, downloadable (`GET /me/companion/voice/sample`), deleted with `DELETE /me/companion/voice` which removes the file, engine copies (best effort), every cached clip and resets the voice to built-in. (4) Engines behind one interface, free first: self-hosted server (`LIFEOS_VOICE_URL`, optional compose profile `voice`, default model has a non-commercial licence which the operator must check), then the user's own ElevenLabs key, used only after an explicit "send my recording to that service" agreement. (5) Spoken clips are cached per text; 60 new clips per hour; any failure returns 204 and the client falls back to the built-in voice. (6) The companion is still labelled AI in the UI and its prompt; this changes only how it sounds. **Not decided/known:** nothing verifies that the voice belongs to the signed-in user; guardians have no view into adult accounts (by design: adults only).

## ADR-028 (2026-12-20): Realistic 3D avatars (three.js, GLB with ARKit face targets)
User wants realistic 3D-rendered people, not flat vector. **Decision.** A three.js player (`Avatar3D.tsx`, lazy chunk ~150 kB gz) loads GLB models from `web/public/avatars/` (listed in `manifest.json`; file = `<id>.glb`; look.model = id, backend accepts `[a-z0-9]{1,24}`). Moves: eyes via eyeLook* targets and follows the pointer, blink, head/neck turn, lip-sync from the existing speech visemes, smile/brow by state. Falls back to the flat avatar when WebGL or the model fails. First model "Mia": the CC0 MPFB/MakeHuman sample from github.com/met4citizen/TalkingHead, slimmed 37 MB to 3.8 MB with `tools/optimize-avatar.mjs`. The other samples in that repo are Ready Player Me (CC BY-NC) or unclear and were NOT included. More models: the user makes them (Avaturn / PlayerZero / Blender+MPFB / commissioned) and checks each licence. **Limits.** One model only (no skin-tone or gender variety yet); quality is game-style, below the reference picture. Phone: not implemented (needs expo-gl or a WebView).

## ADR-029: Video avatars (idle + talk clips) as a third avatar type (2026-12-20)
Context: the user wants soft, Pixar-like animated characters (reference: a looping clip of a girl) and flat or plain-3D avatars did not give that finish. Such a finish comes from image/video generators, which the app cannot run itself.
Decision: `manifest.json` entries may have `type: "video"` with `idle`, optional `talk`, `poster`. The companion's `look.model` holds the entry id (no backend change; id regex already `[a-z0-9]{1,24}`). Order: video, else 3D (glb), else flat illustration. Two stacked muted looping `<video>` elements, the talk clip faded in while speaking (never swap `src`). Reduced motion/resting: poster only. Clip failure: flat fallback. Clips are made by the user outside the app (docs/AVATAR_VIDEO_PROMPTS.md, tools/prepare-avatar-video.sh); none are shipped. The talk clip is a loop, not lip-sync. Rejected: `@interviewflowai/talking-avatar` (PolyForm Noncommercial licence, lip-sync only).

## ADR-030: Public-server deployment = Caddy front door via compose overlay (2026-12-20)
Decision: `docker-compose.prod.yml` adds a `caddy` service (ports 80/443, automatic Let's Encrypt for `$DOMAIN`, proxies to `web:80`); it is enabled by `COMPOSE_FILE` in `.env` so `./livoriyo up` needs no change. Base compose ports take `BIND_ADDR` (default 0.0.0.0, so local use and CI are unchanged); on a server `BIND_ADDR=127.0.0.1` keeps the API and web off the internet (Docker publishes bypass ufw). nginx trusts X-Forwarded-For from the Docker network so per-IP limits see the visitor, not Caddy. HTTPS is required because microphone/speech need a secure context. Mobile: EAS `preview` APK; iPhone via the PWA. Rejected: Traefik/nginx+certbot (more steps for a beginner).

## ADR-031 — Product renamed from LifeOS to Livoriyo (2026-12-20)
User: "LifeOS not recommended by many". Renamed everything a person sees or types: app title, PWA manifest, UI text (web + phone), logos/og-image (wordmark redrawn in Poppins Bold; the "Lo" mark is unchanged), CLI (`./livoriyo`, `livoriyo.ps1`, `livoriyo.cmd`), docs, state files, deployment guide (`Livoriyo_Deployment_Guide.docx`), Android/iOS package id `app.livoriyo.mobile`, default product name.
**Deliberately kept (renaming would lose user data or break migrations):** Java package `app.lifeos`, env vars `LIFEOS_*`, database/user/volume/container names `lifeos*`, localStorage keys `lifeos.*`, Flyway migrations (checksums), `docs/MASTER_PROMPT.md` and `ALIVE_MASTER_PROMPT.md` (hash-protected specs; they still say LifeOS and are historical). The GitHub repo is still `hemanth198047/LifeOS`: rename it in GitHub Settings → General (old links redirect); the deploy guide clones it into a folder called Livoriyo so it works before and after.
**Open:** trademark/name-availability check for "Livoriyo" not done; the "Lo" mark may want a "Li" redesign.

## ADR-032 — AI providers pick the best available model automatically; deploy on green main (2026-12-20)
**Models:** `ai_providers.auto_model` (V27, default on). At call time the gateway lists the provider's models (cached 10 min), ranks them (plain chat models first, llama-3.3-70b preferred, "thinking" models such as gpt-oss/qwen3/r1/o-series last, embed/whisper/tts/guard dropped), and tries up to 4 in order. A model that is gone, rate limited (limits are per model on Groq), or returns empty text moves to the next; a bad key or dead network stops at once. The model that worked is saved and tried first next time. Choosing a model by hand turns auto off for that provider. `POST /me/ai/providers/{id}/auto-select` ("Find now" / "Best model") probes the best six and keeps the first that answers.
**Deploy:** `.github/workflows/deploy.yml` runs after `ci` succeeds on a push to main and SSHes to the server to run `deploy/deploy.sh` (ff-only pull, one-at-a-time build, up -d, health wait). Needs repo secrets (docs/AUTO_DEPLOY.md); skips with a notice until then. Recommended key is restricted with `command=`/`restrict`. No rollback: fix forward; migrations are forward-only.

## ADR-033 — Self-updating apps (2026-12-21)
Web: each build writes `/version.json` and embeds the same id; `UpdatePrompt` polls it (5 min and on tab focus), shows "A new version is ready: Later / Update", never reloads by itself. nginx serves `version.json` uncached and the service worker skips it. Phone: `expo-updates` (EAS Update), runtime version follows `app.json` version, channel `production`; `UpdateBar` + Settings "Check for updates"; workflow `mobile-update.yml` publishes on green main when `EXPO_TOKEN` exists. Native changes still need a new APK. Server stays on workflow `deploy`; no in-app "update the server" button (it would give the app control of Docker).

## ADR-034 — Landing page redesign from the "Lo Today" spec (2026-12-21)
The phone Today screen follows the user's design brief (lavender/peach/mint pastel, gradient "Lo" mark, purple companion hero with typing-effect chips, ring progress widget, 3x3 pastel feature grid, sleepy-mascot due card, tip banner, "+ Capture" pill). Built with the existing stack (react-native-paper, expo-linear-gradient, RN Animated springs) instead of Tailwind/Framer Motion. Code: `mobile/src/alive/Landing.tsx`. Weather was left out (no weather source in the app). Child mode keeps 6 big tiles. Not yet seen on a real phone.

## ADR-035 — App-wide look: soft pastel theme, shared kit, hub for companion settings (2026-12-21)
After user feedback with a reference design: new `mobile/src/ui/kit.tsx` (`useTokens` colours derived from the chosen theme and dark mode, `ScreenHeader`, `PageHeader` replacing every Appbar.Header, `Panel`, `EmptyState`, `PillFab`, `Soft`). Card3D, backdrop and tab bar restyled. Tasks (counts in tabs, card rows, priority dot, quick-add), Habits (week strip, streak, morning/afternoon/evening groups, starter habits), More (profile card, companion card, 2-column group cards, group screen) and Appearance (style cards, colour swatches) rebuilt. New screen `CompanionStudio` ("AI Companion & Appearance": avatar row, name, link to voice, theme, AI providers) reachable from More, Settings and the companion card. Today: dock hidden (the Capture pill carries the tappable avatar), empty sections hidden, duplicate tip removed, weather in the date pill. Checked in a browser with react-native-web and mock data (Today, Tasks, Habits, More, Appearance, Companion studio, empty states); not yet seen on a phone.

## ADR-036 — Whole-app restyle through drop-in components (2026-12-21)
Instead of hand-editing ~45 screens, `mobile/src/ui/paper.tsx` re-exports react-native-paper with restyled `List.Item` (card rows, icon tiles), `Chip`, `Button` and `TextInput` (outlined, rounded); every file imports from it. `OnlineScreen` and the new `ScreenTop` show a coloured icon tile, title and one-line purpose (dictionary in `ui/kit.tsx`). `Empty` became an illustrated empty state with optional action; plain "No X yet" lines became empty states; Settings grouped in panels; Focus got a timer ring. Goals, Notes, Inbox, People, Places, Settings got the same header and pill buttons.

## ADR-037: Phone layout, typing and model switching fixes (2026-12-22)
- The app pads for the status bar and keyboard once, at the root (`ui/keyboard.tsx`); headers do not add their own status-bar height.
- Text inputs keep what was typed locally (`core/echo.ts`), so a late re-render cannot repeat characters.
- The home page is built to fit one screen. The inline due list, habit checklist, study and nudge cards moved off it (nudges now show on the notifications screen).
- Task reminders are on unless switched off; new Android channel `task-reminders` (high importance).
- A hand-picked model on a free or local provider that hits its limit borrows up to three other models of that provider for that request. Paid providers never switch. The saved choice is not changed.

## ADR-038: Phone look "C" and the Day Path home (2026-12-22)
- The default theme is now warm ivory with teal and saffron, Fraunces headings. Child mode is sky blue, violet and coral with Baloo 2. Colours per look live in `lookFor()` (`experience.tsx`); a theme picked by hand keeps its own main colour.
- Home is the Day Path (`alive/DayPath.tsx`, ordering in `core/daypath.ts`): tasks, habits, events, planned blocks, study items and the journal in time order, with only the stops around "now" so it fits one screen. The companion greeting card, quick tiles and today line left the home page.
- Bottom bar: Today, Tasks, +, Spaces, Companion (children: Today, Games, +, Places, Buddy). Notes, Habits and the old More screen ("All tools") are stack pages.
- New "Needs attention" page (`core/attention.ts`) uses existing endpoints; no server change.
- Fonts: `@expo-google-fonts/fraunces` and `baloo-2` (OFL), loaded with `expo-font`.
- Phone only. The web app is unchanged.

## ADR-039: Stage 1 phone look withdrawn (2026-12-22)
The owner saw ADR-038 on the phone and asked for the previous design. The phone code is back to commit 2ecf3bd plus the KI-101 crash fixes; ADR-038 and KI-100 no longer apply. Do not restyle the phone app again without the owner approving it on a device preview.

## ADR-040: Who can change a child account to adult (2026-12-22)
A linked parent/guardian or the server admin confirms by entering their own email and password on the child's screen (`POST /api/v1/me/age-group/confirm`). The child cannot change it directly. Each confirmation is written to `guardian_audit`; guardian links end at the same time, since they are only for child and teen accounts. The admin may confirm their own account (they control the server, and would otherwise be locked out). Owner asked for both admin and parent confirmation.

## ADR-041: Phone look D, "Vibrant Bloom" (2026-12-22)
Owner picked design D from Canva concepts and asked for the AI companion to stay on the home screen. Plus Jakarta Sans, one colour per feature (`mobile/src/ui/colors.ts`), coloured tab bar, new Home, Tasks and More. Other screens pick up the font, colours and card shapes through the shared kit. Built on branch `claude/look-d`; web unchanged.

## ADR-042: Light or dark is chosen in the app (2026-12-22)
Phone only: Light (default, matching the approved look D), Dark, Match phone or By time, kept on the device. The ten existing colour themes now tint the page, companion card and tab bar, and are picked from preview cards under Appearance.

## ADR-043: parent and child accounts are opt-in (2026-12-22)
The user found the guardian screens confusing. For adult accounts "Guardians and safety" is hidden until "Parent and child accounts" is switched on in Appearance and experience (`experience_prefs.family_controls`, V28). It is always shown to under-18 accounts and to any account with an active link, so it cannot be used to hide a safety relationship. Server rules and limits are unchanged; this is visibility only.

## ADR-044: remove parent/guardian accounts and age restrictions (2026-12-23, supersedes ADR-040 and ADR-043)
Owner's decision: remove the parent/child/guardian concept and age-based protections for now; they may be added later. Removed: guardian screens, API and limits, age-group choice, age confirmation, automatic safe mode. V29 sets every account to adult and lifts what an age group had forced. Old tables and columns are kept unused so nothing is destroyed. Kept: crisis replies, report/block and room moderation, safe mode as an opt-in switch. Consequence: any child using the app now gets the same access as an adult. This departs from spec §58 (child safety), which would need to be restored before offering the app to children.

## ADR-045: complete the personal finance module (2026-12-23)
Owner chose: easier daily use, insights and planning, receipts and documents, statement import; AI allowed only if the user opts in; build without a design round.
- All money figures come from deterministic code (`FinanceMath`, `StatementParser`). No currency conversion.
- Account balance = the figure last typed, plus entries added afterwards and dated from that day on (view `fin_account_balances`). Older entries, such as an imported history, do not move it. Cards now count as money owed in net worth.
- Receipts reuse the encrypted Documents store (category `receipt`); no new native module, so the change can reach phones over the air.
- AI: off by default (`fin_settings.ai_enabled`). Only monthly totals by category and budgets are sent, when the user asks for a summary. This narrows the earlier "finance is never sent to AI" rule.
- Statement import is CSV/tab/semicolon text only. PDF and Excel statements are not read.

## ADR-046: health module, first increment (2026-12-23)
Spec in `docs/HEALTH_MASTER_PROMPT.md`. Built as user-owned records (not workspace data) behind explicit consent, inside the existing monolith, with no new dependency. No AI access, no calorie or weight targets, no interaction data, no child or guardian features (ADR-044 stands). Status: `docs/HEALTH_IMPLEMENTATION_STATUS.md`.

## ADR-047: health second increment (2026-12-23)
V32. Sharing is between adult accounts by one-time code, not by email (addresses are not verified). The server computes reminders; the phone only schedules them. AI is one opt-in coach with averages only. Child features, billing, native sensors and integrations were left for the owner to decide.

## ADR-048: health third increment (2026-12-23)
Owner: a new APK is fine, adults only, food data may be looked up when the user searches. Split in two so the installed app keeps getting updates: part A needs no new native code and follows the normal route; part B (Health Connect, barcode, screen lock, PDF) is built on a separate branch with app version 1.1.0 and is not merged until the APK has been tried. V33. Food lookup goes through the server (one User-Agent, rate caps, cache).

## ADR-049: Health home is tiles, sections have one switch (2026-12-23)
The owner found three rows of tab pills cluttered and chose a mix of the tiles and switch concepts. Phone only: a score card and six tiles, then one swipeable switch per section (Trends and Plan keep a range switch). Back returns to the tiles. Canva had no AI credits, so the concepts were drawn as a design canvas.
