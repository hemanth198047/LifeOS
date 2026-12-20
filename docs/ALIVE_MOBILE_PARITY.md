# ALIVE mobile parity (web page vs phone screen)

Status words: **Implemented** = code written, type-checked, bundled with Metro, and the server calls it makes pass `mobile/test/alive-contract.test.ts` against a live backend. **Not run on a device or emulator** (KI-069). Nothing here is Tested or Verified in the ALIVE sense.

All ALIVE screens need a connection to the Livoriyo server (they use `src/online.tsx`). The offline core (tasks, notes, goals, habits, inbox, people, places) is unchanged.

| Web page / component | Phone screen (file) | What is the same | Known differences |
|---|---|---|---|
| Appearance (`AppearancePage`) | `Appearance` (`AliveSettings.tsx`) | Style, age group, 10 themes, light/dark/day-night, text size, motion, intensity, focus mode, safety switches, break reminder | Text size scales Paper text styles, not every hard-coded size. Themes are mapped to Paper colours, not Mantine shades |
| `experience.tsx`, theme, `CHILD_NAV`/`TEEN_HIDE` | `src/experience.tsx` + `More.tsx` | Same allow-lists; More menu hides what web hides for children and teens; cached on device | Hidden screens stay reachable from nowhere on the phone (web: by URL) |
| `CompanionGreeting`, `CompanionAvatar` | `src/alive/parts.tsx` on Today | Greeting once a day, spoken greeting if enabled, avatar with four looks and mouth shapes | Mouth movement is timer-based (web uses word boundaries when the browser gives them) |
| `NudgeCard` | `NudgeCard` on Today | Nudges and one tip, hidden when empty | |
| `StudyToday` component | `StudyTodayCard` on Today, `StudyToday` screen | Tick off today's sessions | |
| `CompanionPage` | `Companion` (`AliveCompanion.tsx`) | Chat with roles, name, look, personality, default role, voice (on/off, voice, speed, pitch, test), greeting settings, quiet hours, AI label, crisis reply | **Push-to-talk microphone is not built in** (Expo Go has no speech recogniser): use the keyboard's microphone key. Voice names are phone voice ids, so a voice chosen on web will not match a phone voice |
| `ExplainModal` | `ExplainDialog` (`alive/Explain.tsx`) | Four levels, "I didn't understand" reasons, maths re-check, outline fallback, teach-back, save | "Download" is "Share" on the phone |
| `CurriculumPage` | `Curriculum` (`AliveCurriculum.tsx`) | Pick, create from outline, copy, delete, tree with mastery bars and prerequisites, what-next, practice, diagnostic, hint ladder, self-corrected mastery, add questions, saved materials | |
| `LearnerProfilePage` | `LearnerProfile` (`AliveSettings.tsx`) | All fields, exams, delete | Tag lists are comma-separated text boxes |
| `StudyPlanPage` | `StudyPlan` (`AliveStudyPlan.tsx`) | Create (all horizons, paces, rest days, exam date), tick/skip, replan with preview and apply, roadmap, versions, add to calendar, remove from calendar, log time, delete | |
| `GamesPage` | `Games` (`AliveGames.tsx`) | All 8 games, daily puzzles, levels, daily time limit, best scores, your own quiz/pairs/order games, AI draft | **Online only.** Puzzles are generated and checked on the server, so games do not work offline on web or phone |
| `VisualsPage` | `Visuals` (`AliveInsights.tsx`) | Fraction bars, number line, multiplication array, same checks, drawn with react-native-svg | |
| `InsightsPage` | `Insights` (`AliveInsights.tsx`) | Scores with "how this is worked out", learning achievements, resilience help, score/tip/nudge settings, rest days | |
| `LibraryPage` | `LibraryM` (`AliveLibrary.tsx`) | Search (free-only switch, source status, best matches, all results), save, list/progress filters, add link, favourite, rating, notes, tags, link check, AI helpers on up to 10 selected | Links open in the phone browser |
| `RoomsPage` | `Rooms` (`AliveRooms.tsx`) | Join by code, create (type, topic, objective, silent), list | Invite links (`?code=`) are not handled; type the code |
| `RoomPage` | `Room` (`AliveRooms.tsx`) | Chat with questions, report, remove; notes with conflict; board; goals; shared links; timer; turn-taking; silent mode; close/reopen; new code; people (approve, mute, promote, remove, report, block); reports; AI helper and private idea; add to calendar; leave | Polls every 3 to 10 s while the screen is open and the app is in front |
| `GuardianPage` | `GuardianM` (`AliveGuardian.tsx`) | Link by code, my children, limits, weekly summary, approved people, teen sharing, audit log, disclosure | |

## Not on the phone
- Push-to-talk speech input (see above).
- Page-change animation (web `Reveal`); the phone uses the default screen transitions.
- Offline games, offline AI.

| `CompanionDock` (on every page) | `CompanionDock` (`src/alive/Dock.tsx`, overlay in `App.tsx`) | Same: context from the server, events, hands-free loop, AI label, focus-mode hiding. Difference: speech input needs a development/store build (KI-072); in Expo Go use the keyboard microphone key. |
| `AvatarPicker` (Companion settings) | `AvatarPicker` (`src/alive/AvatarPicker.tsx`) | Same 16 presets and options; chips and swatches instead of dropdowns. |

- Own recorded voice (ADR-027): web `components/OwnVoice.tsx` ↔ phone `alive/OwnVoice.tsx` (+ `alive/ownVoice.ts` fetches the clip). Same endpoints, same rules. Phone: not run on a device (KI-079).
