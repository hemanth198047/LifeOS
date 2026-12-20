# ALIVE companion presence (talking with the companion while you use the app)

Status: **Implemented** on server, web and phone. **Not Verified**: nobody has heard it on a real device, and no real AI provider or real speech recogniser has run.

## What the user gets
- The companion is on every screen (web: floating dock; phone: overlay above the navigator). Open it, type or talk, and it answers knowing which screen you are on and what is open there.
- Optional hands-free conversation: listen, think, speak, listen again. The microphone is visibly on while on, never listens while the companion speaks, and turns off after three silences.
- Proactive lines at natural breaks only (a game ends, a study session is ticked off, the same question is missed twice). Decided by the server.
- The companion always says it is an AI. It does not claim to be a person, never asks you to stay, come back or keep secrets, and never says it missed you in these lines.

## How context works (ADR-026)
The client sends only `context: {screen, entity_type, entity_id, recent_events[], mode}`. The server looks the entity up by id **for the signed-in user** (`CompanionContext.describe`) and writes a short "What the user is doing right now" block into the system prompt. Titles, scores and mastery words come from the database, never from client text. Entity types: `node`, `curriculum`, `plan`, `plan_item`, `game`, `library_item`, `room` (room membership required; room chat is never read). Unknown or foreign ids give no block. Minors: text scrubbed.
Setting `sees_context` (default on, disclosed in Companion settings on web and phone). Off means no block is built.
`mode: voice` adds spoken-style rules (1 to 3 short sentences, no markdown, ends with one question) and caps the reply at 160 tokens.

## Screen ids (same on web and phone)
today, tasks, habits, goals, notes, focus, calendar, planner, learning, curriculum, study_plan, games, game, visuals, insights, library, rooms, room, guardian, appearance, companion, assistant, explain, quiz, other.

## Event codes (same on web and phone)
`game_finished`, `plan_item_done`, `answer_wrong_twice`, `answer_correct`, `topic_opened`, `long_session`, `hint_used`. Emitted via `emitCompanionEvent()` (`web/src/companionBus.ts`, `mobile/src/alive/bus.ts`). Pages call `useCompanionContext({screen, entity_type, entity_id})`.
Wired today: game finished, plan item done, wrong twice / correct / hint (topic quiz). `topic_opened` is accepted by the server but no screen emits it yet (KI-074).

## Proactive gating (`POST /workspaces/{ws}/companion/event`, ADR-026)
In order: proactivity off, focus mode (except long_session), quiet hours, per-kind cool-down (2 to 40 min), hourly cap (gentle 3, active 8), gentle skips praise/hint/topic lines. Default text is a **templated line** (free, works with AI off, age-aware). AI is used only when proactivity is `active`, `sees_context` is on, the account is not a minor, the guardian allows AI, and fewer than 3 AI lines in the last hour. It goes through the normal gateway (free-first, ceilings). Only the event kind and time are stored (`companion_events`), never text.

## Voice engines
Output: browser SpeechSynthesis (web), expo-speech (phone): device voices, can sound robotic (KI-073). Input: browser SpeechRecognition (web; many browsers send audio to their vendor), `expo-speech-recognition` on phone **only in a development or store build**; in Expo Go it is absent, the dock says so, and the keyboard microphone key is the fallback (KI-072).
Browsers block speech before the first click, so on web proactive lines show as captions until you have clicked or typed.

## Tests
`scripts/test-companion-presence.sh` (API, with `scripts/fake_llm.py` "echo-system" mode to prove the context block reaches the model), `scripts/a13w.py` (dock on 8 pages, caption after a finished study session, axe, phone width), `scripts/a13b.py` (hands-free loop with stubbed speech), `mobile/test/alive-contract.test.ts` (presence calls), Metro export.

## Choosing who the companion looks like (V25)
Besides the four simple shapes, the user can pick **a person**: 16 starting looks spread across skin tones, hair textures, head coverings and presentations, then change anything. Options: 10 skin tones, 12 hair styles (including afro, braids, locs, curly), 9 hair colours, head covering (none, headscarf, turban, cap), facial hair, eye, nose, lip and face shapes, glasses, clothes colour, "Surprise me".
Every option is independent, so any combination is possible. A separate **label** (woman, man, non-binary, trans woman, trans man, genderqueer, agender, none) and **pronouns** (she, he, they, none) only describe the picture; the chosen pronouns are passed to the model, which still states it is an AI. The server whitelists every value (`CompanionController.LOOK`). The drawing code is one shared file (`web/src/components/personAvatar.tsx`, copied to `mobile/src/alive/personAvatar.tsx`), vector only, no assets or licences. It moves with the companion: mouth shapes while speaking, listening ring, thinking eyes, smile, resting eyes.
Limits (KI-075): a stylised flat illustration with a fixed set of options, not every face, hairstyle or cultural dress in the world; no age options; added looks need code changes. The images were checked by eye in a gallery render, not by a design review with people of the communities depicted. Please tell us what is missing.
