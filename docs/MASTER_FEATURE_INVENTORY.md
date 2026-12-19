# Master Feature Inventory

Discovered during competitor research. Statuses use the project scale; **nothing here is Implemented yet.** Source detail: `docs/COMPETITOR_RESEARCH.md`. Applicability = master prompt section(s) the feature maps to; most are already required by the spec, so this list mainly confirms coverage and refines design.

| ID | Feature | Source | Purpose | Spec § | Dependencies | Status | Test coverage |
|---|---|---|---|---|---|---|---|
| INV-001 | Natural-language quick add incl. recurrence | Todoist | Fast capture | §10, §11 | - | Discovered | none |
| INV-002 | Voice-to-task capture | Todoist, Obsidian roadmap | Hands-free capture | §10, §80 | speech-to-text | Discovered | none |
| INV-003 | AI-generated saved filters from plain language | Todoist | Lower barrier to saved filters | §11, §40 | saved filters, AI gateway | Discovered | none |
| INV-004 | Task duration plus separate deadline vs due date | Todoist | Realistic planning | §11, §13 | - | Discovered | none |
| INV-005 | Fixed vs floating time reminders | Todoist | Travel and time zones | §6, §36 | time model | Discovered | none |
| INV-006 | Capture via browser extension and mobile share sheet | Todoist | Capture anywhere | §10 | browser extension, mobile | Discovered | none |
| INV-007 | Split task into subtasks with AI | Todoist | Task decomposition | §33 | AI gateway | Discovered | none |
| INV-008 | Karma / daily and weekly goals (optional) | Todoist | Motivation without punishment | §39 | gamification flag | Discovered | none |
| INV-009 | Year/month/week/day/agenda/multi-day views | TickTick | Native calendar | §14 | - | Discovered | none |
| INV-010 | Tasks and events in one native calendar | TickTick | Unified time view | §14 | - | Discovered | none |
| INV-011 | Eisenhower matrix with editable quadrant rules | TickTick | Prioritisation | §12 | custom rules | Discovered | none |
| INV-012 | Kanban and timeline task views | TickTick | Alternative views | §11 | - | Discovered | none |
| INV-013 | Pomodoro linked to a task with stats | TickTick | Focus tracking | §21 | tasks | Discovered | none |
| INV-014 | Habit tracker with frequency goals and stats | TickTick | Habits | §19 | - | Discovered | none |
| INV-015 | Add task by email | TickTick | Capture | §10, §42 | inbound email | Discovered | none |
| INV-016 | Enable advanced views from settings (progressive disclosure) | TickTick | Avoid overwhelm | §46, §47 | module toggles | Discovered | none |
| INV-017 | Continuous auto-scheduling from priority/deadline/duration/dependencies | Motion | Deterministic scheduler | §15, §70 | constraint solver | Discovered | none |
| INV-018 | Lock/protect items against auto-move; explain placement | Motion review gap | Trust | §15 | - | Discovered | none |
| INV-019 | Gantt, dependencies and capacity planning | Motion | Projects | §16 | - | Discovered | none |
| INV-020 | Guided morning planning ritual (10-15 min) | Sunsama | Daily planner | §13 | time estimates | Discovered | none |
| INV-021 | Daily shutdown ritual and weekly objectives | Sunsama | Review loop | §13, §37 | - | Discovered | none |
| INV-022 | Timeboxing from task estimates | Sunsama | Schedule building | §13 | - | Discovered | none |
| INV-023 | Habits scheduled in flexible windows with defend strength | Reclaim.ai | Protect routines | §15, §19, §70 | calendar | Discovered | none |
| INV-024 | Focus-time weekly goal defended automatically | Reclaim.ai | Deep work | §21, §70 | - | Discovered | none |
| INV-025 | Buffers and travel time between events | Reclaim.ai | Realistic schedule | §13, §14 | - | Discovered | none |
| INV-026 | Calendar sync between calendars (busy blocks) | Reclaim.ai | Multi-calendar privacy | §9, §14, §42 | CalDAV/OAuth | Discovered | none |
| INV-027 | Scheduling links | Reclaim.ai | Meeting booking | §14 | public endpoint | Discovered | none |
| INV-028 | Wiki links, backlinks, unlinked mentions | Obsidian | PKM | §23 | - | Discovered | none |
| INV-029 | Graph view of notes | Obsidian | PKM | §23, §68 | graph model | Discovered | none |
| INV-030 | Canvas with open file format | Obsidian | Visual thinking | §18, §23 | - | Discovered | none |
| INV-031 | Daily notes | Obsidian | Journaling and notes | §23, §24 | - | Discovered | none |
| INV-032 | Local plain-Markdown export for all notes | Obsidian | Ownership | §43 | - | Discovered | none |
| INV-033 | RTL mirrored interface | Obsidian roadmap | Internationalisation | §6 | i18n | Discovered | none |
| INV-034 | Habits positive, negative or both | Habitica | Habit types | §19 | - | Discovered | none |
| INV-035 | Party / challenge accountability | Habitica | Social accountability | §19, §45 | sharing | Discovered | none |
| INV-036 | Overdue items gain reward value (no penalty variant) | Habitica | Gentle nudge | §39 | gamification flag | Discovered | none |
| INV-037 | Multiple journals with E2E encryption and lock | Day One | Private journaling | §24, §50 | key management | Discovered | none |
| INV-038 | On This Day memories | Day One | Reflection | §24 | - | Discovered | none |
| INV-039 | Daily prompts and templates | Day One | Reflection | §24, §85 | - | Discovered | none |
| INV-040 | Voice journal with transcription | Day One | Voice journal | §24, §80 | speech-to-text | Discovered | none |
| INV-041 | Entry by email/text | Day One | Capture | §10, §24 | inbound email | Discovered | none |
| INV-042 | Export PDF/text/JSON and importers | Day One | Portability | §43 | - | Discovered | none |

_Deduplication: overlapping items from different products are merged into one row with all sources. Rows are added as more products are researched._
