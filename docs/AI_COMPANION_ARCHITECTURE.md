# AI Companion Architecture (ALIVE §8-12, 51-53, 58)

Date: 2026-12-19. Design only; implemented in A2 (profile, roles, gateway) and A3 (voice, avatar).

## Principle
The companion is a thin layer over the **existing AI gateway** (`ai/AiGateway`, free-first failover, usage log). It never calls providers directly. Everything it says passes through a safety policy layer we own.

## Components
1. **CompanionProfile** (table, per user and workspace): name, species/avatar id, voice id, personality traits, language, roles enabled, proactivity level, quiet hours link. Defaults depend on age mode.
2. **Roles** (study buddy, tutor, planner, coach, game host, facilitator, ...): each is a versioned system-prompt template plus allowed tools and a safety tier. Roles are data, not code.
3. **Context builder**: assembles only what the task needs from the story/learning/planner modules (minimum data to the model; never raw journals unless the user opts in).
4. **Safety layer (gateway wrapper)**: input check, output check, topic and age policy, crisis routing to fixed text, PII scrub for outbound prompts when provider is not local. Provider-independent.
5. **Usage modes** (A2): local-only, free-first (current default), balanced, premium, manual, child-safe. A mode is a routing policy: allowed providers, per-task model tier, daily cost cap. Child-safe = local or no-training providers only (see CHILD_SAFETY_AND_PRIVACY.md).
6. **Task router**: maps task type (chat, explain, quiz-gen, plan, grade, translate) to model tier; deterministic tasks (maths, scheduling, SM-2) never use an LLM.
7. **Greetings/proactivity**: rule-based triggers (time, streak, due items) pick a template; the LLM only personalises wording when allowed. Rate-limited, quiet hours respected, no guilt messaging.
8. **Voice (A3)**: TTS via Kokoro (kokoro-js, Apache-2.0) in browser; platform speech as fallback on mobile; STT via browser speech API first, then Vosk or whisper.cpp or sherpa-onnx if offline is required. Push-to-talk only.
9. **Avatar (A3)**: own SVG/CSS (web) and react-native-svg (mobile) state machine: idle, listening, thinking, speaking, happy, concerned. Lip-sync from viseme timing (Kokoro timestamped output or amplitude fallback). Reduced-motion and a "static avatar" setting are mandatory. Rive is optional later (paid export).

## Data flow
UI -> CompanionService -> ContextBuilder -> SafetyLayer.in -> AiGateway (mode routing) -> SafetyLayer.out -> UI (text, then TTS). Every call logs to `ai_usage` with task type and mode; no message content is stored unless the user turns history on.

## Interfaces (planned)
`GET/PUT /api/v1/workspaces/{ws}/companion`, `POST .../companion/chat`, `GET .../companion/roles`, `GET/PUT .../ai/mode`.

## Risks
Free providers change quotas and training terms (verify per adoption, do not hardcode). Browser TTS models are tens of MB: lazy-load, opt-in. Avatar cost must stay near zero.

## Implementation status (A2, 2026-12-19)
Built: `companion_profiles`, 7 roles (critical reviewer and executive assistant hidden for minors), rule-based greetings (exam, overdue, due, calm, welcome-back; quiet hours; no AI cost), chat via the gateway with `SafetyPolicy` (fixed crisis reply, no model call, nothing stored; email/phone scrub for minors), usage modes (free_first, local_only, balanced, premium, manual, child_safe) with monthly budget and per-feature override, SVG avatar placeholder. Not built: voice, lip-sync (A3), conversation memory/summarisation, per-workspace provider settings, task-based model tiers and prompt compression (later A-batches), output-side content filtering.
