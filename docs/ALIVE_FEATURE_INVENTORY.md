# ALIVE Feature Inventory (audit of existing Livoriyo vs ALIVE spec)

Audit date: 2026-12-19. Existing facts come from the code; "Gap" means nothing exists yet. Build on the existing items; never duplicate them.

## What already exists (reuse)
| Area | Existing | Where |
|---|---|---|
| AI gateway | Provider presets (Groq, Cerebras, OpenRouter, Gemini, Mistral, GitHub Models, NVIDIA, SambaNova, Ollama, Pollinations, LLM7, OpenAI, Anthropic, custom), encrypted keys, free-first failover with cooldowns, paid-first/paid-fallback, daily/monthly limits, usage log, SSRF guard | `backend/.../ai/*`, V9 |
| Assistant | Chat with citations, plan-day/weekly-summary/decompose/extract-actions with approval-first proposals | `AssistantController` |
| Learning | Learning items, skills, study sessions, decks, cards with SM-2 style scheduling, report, make-plan | `learning/*`, V7 |
| Planning | Deterministic scheduler, planner preview/apply/undo, planning prefs, calendar with recurrence | `planner/*`, `calendar/*` |
| Gamification | XP and levels from tasks/habits/focus/routines/journal/goals | `progress/*` |
| Habits, goals, routines, focus, time | Full web + mobile (online) | existing |
| Story model | Who/What/When/Where/Why/How links across modules | `story/*` |
| Mobile | Expo app, offline core + online modules, sync | `mobile/` |
| Web UI | Mantine 9, one indigo theme, light/dark | `web/src/main.tsx` |

## Gaps against the ALIVE spec
| Spec § | Gap | Batch |
|---|---|---|
| 6, 7 | No age/experience mode, no themes beyond light/dark, no animation framework, no reduced-motion setting | A1 |
| 13 | No learner profile (grade, board, subjects, availability); no date of birth or age group on user | A1 |
| 8, 9, 12 | No companion, roles, greetings | A2 |
| 51-53 | Usage modes (local-only, balanced, premium, manual, child-safe), model routing by task, cost estimates and per-module settings missing; Ollama preset exists | A2 |
| 10, 11 | No speech in or out, no avatar | A3 |
| 14, 41, 42 | No curriculum, topic graph, prerequisites or mastery model | A4 |
| 15-20, 44, 54 | No explanation levels, 5W1H+Link learning mode, Socratic ladder, teach-back, deterministic maths checks, generated materials/export | A5 |
| 38-40, 43 | Planner is task-based; no timetables from syllabus, multi-horizon plans, scenarios, plan versions, exam prep | A6 |
| 24-32 | No games, registry or game sessions | A7 |
| 33-37, 59 | XP exists; no productivity scales, tips engine, resilience support, notification categories/quiet hours | A8 |
| 45-50 | No resource discovery, verification, or learning library | A9 |
| 21-23, 55, 56 | No study rooms, realtime, whiteboard, visuals framework | A10 |
| 57, 58 | No guardian role/consent, moderation, safe links, content-policy layer | A11 (foundations in A1/A2) |
| 60, 61, 64 | Mobile/offline for ALIVE, performance budgets | A12 |

## Overlaps to enhance, not rebuild
Learning module -> add curriculum/mastery on top of its skills and cards. Progress XP -> extend into optional gamification and productivity scales. AI gateway -> add usage modes and a safety wrapper. Planner -> add syllabus-driven generators that emit normal tasks and calendar events.
