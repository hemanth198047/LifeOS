# Known Issues & Risks

| ID | Severity | Issue | Action |
|---|---|---|---|
| KI-001 | **High (security)** | A GitHub PAT was pasted in chat in plain text. | User: revoke it at github.com/settings/tokens and create a new fine-grained token scoped to this repo only (Contents: read/write) for future sessions. |
| KI-002 | Resolved | Compose stack + `./lifeos up` + Flyway V1 against real Postgres now verified on Linux by CI (run 50452341446 green: app, API and schema v1 checked). | macOS/Windows paths still unverified (see KI-003). |
| KI-003 | Low | `lifeos.ps1` untested (no PowerShell in sandbox). | Verify on Windows or via CI windows runner (add later). |
| KI-004 | Info | "LifeOS" name may collide with existing trademarks. | Trademark/domain search before commercial launch (spec §2). |
| KI-005 | Medium | Web stores JWT access+refresh tokens in localStorage (XSS-exposed). | Before launch (B9): move refresh token to httpOnly SameSite cookie with CSRF handling, keep access token in memory; add CSP headers in nginx. |
| KI-006 | Low | No login rate limiting or email verification/password reset yet (spec §45, §50). | Planned B9 (rate limit) and with email service in B2/B3. |
| KI-007 | Low | Main web bundle is ~0.9 MB minified (278 kB gzip) after route-level lazy loading; vendor chunk splitting still to do. | B9 performance pass. |
| KI-008 | Medium | Reminders are in-app only (no push, email, SMS, escalation); engine scans reminder rows each 30 s. | B7/B9 notifications channels + index-driven scan. |
| KI-009 | Low | Single-occurrence edit of repeating events and ICS EXDATE/RECURRENCE-ID not supported. | B4+ calendar polish. |
| KI-010 | Low | `max_consecutive_meetings` / `no_meetings_after` preferences are stored but not enforced by the scheduler. | Scheduler v2. |
| KI-011 | Low | Vision letters are only hidden in the UI until their date; stored as plain text (not sealed/encrypted). | B9 security pass (E2E option). |
| KI-012 | Closed | Habit/routine reminders now delivered (B5-11). Not yet exercised by the automated smoke script (manually checked once). | Add to test phase. |
| KI-013 | Low | Focus/ambient audio is generated noise only; no OS notification silencing or app/website blocking (not possible in a web app). | Native apps (B8). |
| KI-014 | Low | Hidden journal entries and locked notes are access-controlled but stored unencrypted. | B9 security pass (optional E2E). |
| KI-015 | Low | Notes graph view and attachments are not in the UI yet (graph API exists; attachments need B6 file storage). | B6/B8. |
| KI-016 | Medium | Documents have no OCR or in-app preview; files are loaded fully in memory (25 MB cap) and encrypted with a key derived from JWT_SECRET unless LIFEOS_FILE_KEY is set. Rotating the key makes stored files unreadable. | B8/B9 (streaming, key rotation, OCR via AI gateway). |
| KI-017 | Low | Statement import (bank PDF/OFX), receipt capture, vCard import and family-calendar views beyond the shared calendar are not built. | B8 integrations. |
| KI-018 | Low | Smoke script does not yet cover reminder delivery for B6 date sources (only compiled and spot-checked). | Test phase. |

## Notes
- Git auth: in Claude sessions, pushes go through the session git proxy once the repo is attached via `add_repo` (access=push); the pasted PAT is **not needed** and was not used for the successful push. Revoke it (KI-001).
| KI-019 | Medium | Agents and long-term memory not built (automation rules are done). | After core batches. |
| KI-020 | Low | Assistant retrieval is keyword full-text; no embeddings/pgvector yet. | B7b. |
| KI-021 | Low | Settings columns for journal/finance/contacts/wellbeing context exist but are intentionally unused (those are never sent). | Remove or implement with explicit per-item opt-in later. |
| KI-022 | Low | Free-tier terms and the keyless public endpoints (Pollinations, LLM7) are unverified and change often; verify with Test. Gemini free tier may use prompts for training. | Revisit before release. |
| KI-023 | Medium | Offline mode caches only the app shell; no offline data or write queue. | Post-test enhancement. |
| KI-024 | Medium | No in-app full restore/import of a JSON export; no personal API tokens; no native mobile apps, no third-party integrations (calendar sync, email). | Post-test enhancement. |
| KI-025 | Low | i18n framework and full accessibility audit (axe, keyboard pass) not done; English only. | Test phase. |
| KI-026 | Low | Sign-in throttle is in memory (resets on restart, per instance). | Acceptable for self-hosting. |
| KI-027 | High | Mobile app (B11) is type-checked and bundles with Metro/Hermes, and its core sync is tested in Node, but it has NOT been run on a device or emulator (UI, expo-sqlite adapter, SecureStore, notifications, pickers untested). | Test phase: run `cd mobile && npx expo start`. |
| KI-028 | Medium | Mobile sync runs only while the app is open (foreground, after edits, every 5 min); no background sync or push. | Post-test. |
| KI-029 | Medium | Completing a recurring task on the phone completes that one task only; the next occurrence is not created (done by the server only through the web/API flow). Rich-text (html) notes are read-only on the phone. | Post-test. |
| KI-030 | Low | Superseded by B11b: every web module now has a mobile screen. Only tasks, notes, goals, habits (daily), inbox, people and places work offline; ALL OTHER modules are online-only (need a sign-in and connection). | By design (ADR-023 addendum). |
| KI-032 | Medium | Mobile online modules (calendar, planner, finance, family, learning, career, travel, documents, routines, focus, time, journal, wellbeing, analytics, progress, templates, reviews, projects, vision, tasks-all-views, notes folders/graph, full habits/goals, assistant, AI settings, automations, data/admin, notifications, search, life areas, story) are type-checked and bundled, endpoints probed against the live backend, but NOT run on device. | Test phase. |
| KI-033 | Low | Mobile differences from web: no generated ambient noise in Focus, charts are bars/text not graphical, no drag-and-drop (board/calendar move via edit), html notes edited as text on phone, pickers are native not Mantine. | Post-test polish. |
| KI-031 | Low | Sync tombstones are never purged; a phone offline for a very long time is fine, but table grows. Cleartext http is enabled for LAN development; use https in production. | Post-test. |

- **KI-034 (ALIVE legal):** legal review needed before any release to minors. India DPDP (under-18 = child, verifiable parental consent, ban on behavioural monitoring of children; commencement about May 2027), COPPA retention policy, GDPR-K not researched. Adaptive learner profiling for minors is an open question. See CHILD_SAFETY_AND_PRIVACY.md.
- **KI-035 (ALIVE licences):** many registry entries are unverified (U); competitor research covers only round 1 (Khanmigo, Duolingo, Finch, Habitica); Classcraft, Crossref, Open Library, arXiv, Europe PMC not verified.
- **KI-036 (ALIVE terms drift):** free AI tier quotas/training terms, YouTube and OpenAlex quotas change; do not hardcode, re-check at adoption.

- **KI-037 (A1 safety):** age group is self-declared and unverified. A minor account cannot move itself to adult or loosen safety (deliberate lock) and there is no guardian flow yet, so a wrongly-set age needs a DB edit until A11. Safe-mode provider exclusion is a deny-list of presets (pollinations, llm7, gemini, openrouter); custom endpoints are not classified.
- **KI-038 (A1 gaps):** themes/modes apply to web only; mobile still uses the old theme. Dark mode per theme not contrast-audited. Animations are CSS-only (no character/avatar yet, A3).

- **KI-039 (A2 safety text):** the fixed crisis reply names Tele-MANAS 14416, Childline 1098 and US 988 from general knowledge, not re-verified this session. Verify numbers per target market before release; replace with locale-based lists.
- **KI-040 (A2 safety limits):** crisis/abuse detection is a small regex list (English only); it will miss paraphrases and other languages, and there is no output-side filter. It is a first line only, never a guarantee. A classifier or provider-independent moderation step plus multilingual lists are needed before any release to minors.
- **KI-041 (A2 AI):** premium/balanced budget relies on `cost_estimate`, which is null when a provider has no prices set, so spend may be under-counted; set prices on paid providers. Per-workspace provider settings and conversation memory are not built.

- **KI-042 (A3 voice):** voice uses browser speech APIs and was verified only against a simulated engine. Real voices, boundary-event support, autoplay rules and recognition quality vary by browser/OS and are untested. Chrome/Edge speech recognition sends audio to the vendor (disclosed). Offline Kokoro/Vosk voices, voice activity detection, continuous conversation, device selection and real phoneme lip-sync are not built. See VOICE_CAPABILITY_MATRIX.md.

- **KI-043 (A4 content):** the built-in "Starter: Fractions" curriculum and its 15 questions were written by the authors and have not been reviewed by a teacher (`verified=false`). No named-board templates (CBSE/ICSE/NEET/JEE/SAT/GRE) yet.
- **KI-044 (A4 import):** syllabus import accepts indented outline text only. No PDF/Word/spreadsheet upload and no AI-assisted syllabus parsing yet. Exam weightages are not modelled.
- **KI-045 (A4 learning model):** mastery is a simple moving average over a tiny question bank (3 per topic) and is an estimate, not an assessment; the diagnostic asks at most 2 questions per topic. There is no visual knowledge map yet (spec section 42); the tree is a list. Question generation arrives in A5.
- **KI-046 (A5 AI quality):** explanation and feedback quality were verified only with a fake LLM. The "5W1H+Link" structure is a prompt instruction, so a real model may skip headings. The exact-maths check only catches simple "a op b = c" statements; algebra, units and word problems are not verified.
- **KI-047 (A5 questions):** AI-generated questions are stored unverified (`verified=false`); only structure (answer is one of the choices, at least 3 choices) and simple arithmetic are checked. The exact generator only produces fraction addition/subtraction/multiplication/division.
- **KI-048 (A5 export):** materials export as Markdown only. No PDF/slide/flashcard export, no spaced-review scheduling of saved materials, no mobile UI.
- **KI-049 (A6 plan churn):** re-planning regenerates all future sessions from today, so a small change (one blocked day) can move many sessions. Done sessions are kept. A minimal-change re-planner is a future improvement.
- **KI-050 (A6 inputs):** plans use only what the learner enters (minutes per day, rest days, blocked days, exam date) plus topic estimates and mastery. School timetables, tuition, homework load, family commitments and energy patterns are not read automatically, and plans are not written to the calendar or tasks.
- **KI-051 (A6 estimates):** topic time estimates default to 30 minutes unless set; the spaced-revision gaps (1, 3, 7, 14, 30 days) are a standard heuristic, not personalised. Only one curriculum per plan. No guardian approval flow yet (A11).
- **KI-052 (A7 coverage):** only 8 of the spec's game families exist (spec sections 25-30). Not built: science virtual experiments (PhET/GeoGebra are link-out only), language/word games, chess/checkers/connect-four/reversi, KenKen/Kakuro/nonograms, creativity and critical-thinking games, co-op, multiplayer and team games (need A10 realtime).
- **KI-053 (A7 integrity):** games are practice, not assessment. Memory and Hanoi results are checked by replaying submitted moves, but the layout is visible to the browser, so a determined user can cheat; the daily puzzle is identical for everyone by design. Game time is measured server-side from start to finish (max 20 minutes per game) and counts only finished games.
- **KI-054 (A7 limits):** the daily game limit is self-set (minors capped at 90 minutes); a guardian-controlled limit arrives in A11. Game-on/off exists in the API but has no settings UI.
- **KI-055 (A7 custom games):** AI-drafted custom games are validated for structure only, not for factual accuracy. Mobile has no games UI (A12).
- **KI-056 (A8 scores):** scores come only from activity recorded in LifeOS (tasks, focus, habits, plans). Missing records look like inactivity, so "insufficient data" appears below small thresholds. The formulas (documented in-app) are heuristics, not validated measures. Balance uses 180/360 focus-minute caps as a rule of thumb.
- **KI-057 (A8 nudges):** nudges and tips are pulled when the Today page loads. There is no push, email or SMS delivery. Quiet hours reuse the companion profile.
- **KI-058 (A8 scope gaps):** not built: cooperative challenges, skill-tree visuals, quotes. Resilience frames are fixed templates, not therapy; crisis detection is English regex (see KI-040). Mobile has no Insights UI (A12).
- **KI-059 (A9 sources unverified live):** the Crossref, Open Library, Europe PMC, arXiv and OpenAlex adapters were written from their documented response shapes and tested only against `scripts/fake_sources.py`. Real responses, rate limits and terms have not been exercised from the sandbox. Set `LIFEOS_RESOURCES_*` env vars to point at other hosts. OpenAlex needs `LIFEOS_RESOURCES_OPENALEX_KEY`.
- **KI-060 (A9 coverage):** not built: YouTube, Semantic Scholar, OAI-PMH, RSS, SearXNG, multilingual query expansion, duration/grade filters on live results. The curated catalogue is 12 well-known sites linked at their front pages, with licences stated from memory (not rechecked), and is English-leaning with an India (NCERT) entry. Children see the curated list only.
- **KI-061 (A9 ranking and checks):** ranking is a transparent heuristic (word match 50%, access 20%, source 15%, language/recency/level 15%), not a quality review. Access for Crossref results is mostly "unknown". Link checks use HEAD then GET, flag only 404/410, and cannot tell paywalls or bot blocks from working pages. Search results are cached 6 hours in the database.
- **KI-062 (A9 library):** no import of files or text, no reading-progress percentage, no revision reminders delivery (review_on is stored only), no mobile UI (A12). AI help sees titles and short descriptions only and says so.
