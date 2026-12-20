# ALIVE Test Coverage Matrix

Source: ALIVE spec §66 (35 mandatory end-to-end scenarios) and §65 (test types). Status values: Not started / Implemented / Tested / Verified. Nothing is Tested until the user declares coding complete (ADR-008) and the ALIVE test phase runs.

| # | Scenario | Batch | Status | Evidence |
|---|---|---|---|---|
| 1 | A child signs in and receives an age-appropriate animated greeting. | A1 | Not started | |
| 2 | A teenager selects a modern student theme. | A1 | Not started | |
| 3 | An adult retains the existing professional experience. | A1 | Not started | |
| 4 | The companion speaks an actual audible response. | A3 | Not started | |
| 5 | A student asks a question using voice. | A3 | Not started | |
| 6 | The AI explains a concept using grade-appropriate language. | A5 | Not started | |
| 7 | The student says they did not understand and receives a different explanation. | A5 | Not started | |
| 8 | The student explains a concept back to the AI. | A5 | Not started | |
| 9 | The AI identifies a misconception respectfully. | A5 | Not started | |
| 10 | The student receives specific praise for genuine improvement. | A5 | Not started | |
| 11 | The student explores a topic through the 5W1H plus Link framework. | A5 | Not started | |
| 12 | The system generates a personalized daily study timetable. | A6 | Not started | |
| 13 | The system generates weekly, monthly, quarterly, half-yearly and yearly plans. | A6 | Not started | |
| 14 | The timetable adapts after a missed study session. | A6 | Not started | |
| 15 | The timetable provides additional prerequisite practice when needed. | A6 | Not started | |
| 16 | A student plays an educational game individually. | A7 | Not started | |
| 17 | Two approved users participate in a cooperative educational game. | A7 | Not started | |
| 18 | A private group study room operates with an AI facilitator. | A10 | Not started | |
| 19 | A student's private learning assessment remains private. | A4 | Not started | |
| 20 | The AI generates a valid mathematics practice game. | A7 | Not started | |
| 21 | The AI provides legitimate free educational resource links. | A9 | Not started | |
| 22 | The resource discovery engine distinguishes free and paid materials. | A9 | Not started | |
| 23 | A broken resource link is identified. | A9 | Not started | |
| 24 | A user configures a local AI model. | A2 | Not started | |
| 25 | A user configures an authorized free-tier AI provider. | A2 | Not started | |
| 26 | A user configures a paid AI provider with a secure API key. | A2 | Not started | |
| 27 | Free-first mode does not silently incur charges. | A2 | Not started | |
| 28 | The user receives a productivity report with transparent calculations. | A8 | Not started | |
| 29 | The system avoids penalizing a user for necessary rest. | A8 | Not started | |
| 30 | Guardian restrictions prevent unauthorized purchases. | A11 | Not started | |
| 31 | Child safety restrictions prevent inappropriate external communication. | A11 | Not started | |
| 32 | The application remains usable when AI is disabled. | A1 | Not started | |
| 33 | Educational games remain usable offline where supported. | A12 | Not started | |
| 34 | Existing Livoriyo features continue to work. | A12 | Not started | |
| 35 | Existing user data survives all database migrations. | A12 | Not started | |

## Test types (§65)
Unit, integration, API, migration, regression, desktop e2e, mobile e2e, voice, animation, avatar-state, accessibility, game correctness, multiplayer sync, assessment, adaptive difficulty, timetable feasibility, AI accuracy, resource link verification, provider fallback, cost limit, privacy, child safety, guardian permission, prompt injection, workspace isolation, offline, performance. Reuse existing infrastructure (`scripts/smoke.sh`, backend tests, web e2e, `mobile/test`).
