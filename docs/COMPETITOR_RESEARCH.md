# Competitor Research

**Status: in progress.** Batch 1 covers 8 of the products required by `MASTER_PROMPT.md` §4. The remaining products are queued below and are *not* yet researched; no coverage claim is made for them. Findings are paraphrased from the cited public pages (retrieved 2026-12-19). Pricing and plan limits change often and were not treated as authoritative.

## Batch 1

### Todoist — Task manager
- **Sources:** https://www.todoist.com/help ; https://apps.apple.com/sg/app/id572688855 ; https://www.todoist.com/inspiration/hidden-features-todoist
- **Notable features:** Natural-language quick add (dates, labels, recurrence like 'every last Friday'); voice capture; AI Filter Assist turns plain-language descriptions into filters; Karma and daily/weekly goals; task duration; deadlines separate from due dates; fixed vs floating times; browser extension and share extension capture; AI assistant that splits tasks into subtasks.
- **Lessons / gaps for Livoriyo:** Capture speed is the benchmark (spec §10). Reporting is personal-only and basic; several useful features (AI, calendar layouts, durations, deadlines) are paywalled.

### TickTick — Task manager + habits + focus
- **Sources:** https://ticktick.com/features ; https://apps.apple.com/app/ticktick-todo-task-list/id626144601
- **Notable features:** Year/month/week/day/agenda/multi-day calendar views; native calendar showing tasks beside events; drag to reschedule; Kanban, timeline, Eisenhower matrix with editable quadrant rules; Pomodoro linked to tasks with stats; habit tracker with streaks and frequency goals; countdowns; add-task-by-email; external calendar sync; constant reminders until done.
- **Lessons / gaps for Livoriyo:** Proves one app can merge tasks, calendar, habits and focus. Weakness: busier UI, no workload views or cross-project reporting. Several views are hidden until enabled in settings (progressive disclosure precedent).

### Motion — AI scheduler
- **Sources:** https://usemotion.com/help/time-management/auto-scheduling/concept-auto-scheduling ; https://www.morgen.so/blog-posts/motion-review
- **Notable features:** Continuous auto-scheduling from priority, deadline, duration and dependencies; re-optimises when meetings change; AI chat over workspace data; projects with Gantt and capacity planning; meeting notetaker; workflow builder. No free plan; priced per seat.
- **Lessons / gaps for Livoriyo:** A user review reports no way to keep personal tasks off the calendar around an out-of-office block, which supports Livoriyo requirements for locks, protected time and explainable placement (spec §15).

### Sunsama — Daily planner
- **Sources:** https://www.sunsama.com/llms.txt ; https://help.sunsama.com/docs/usage-guides/timeboxing/timeboxing-concepts-and-principles
- **Notable features:** Guided 10-15 minute morning planning ritual; end-of-day shutdown ritual; weekly objectives and review; timeboxing; pulls tasks and email from other tools; focus mode; deliberately human-controlled with AI assistance.
- **Lessons / gaps for Livoriyo:** Closest model for Livoriyo daily planner (spec §13). It plans a day but does not replace a task backlog, and has no free plan.

### Reclaim.ai — AI calendar
- **Sources:** https://reclaim.ai/habits ; https://pipeline.zoominfo.com/sales/reclaim-ai-features ; https://www.g2.com/products/reclaim-ai
- **Notable features:** Habits auto-scheduled in flexible windows with a setting for how strongly to defend them; focus-time goals; task scheduling before deadlines; buffers and travel time; smart meetings; scheduling links; calendar sync between calendars; time tracking; sync from external task tools.
- **Lessons / gaps for Livoriyo:** Reviewers note calendar-sync problems and limited task dependencies. Defend-aggressiveness is a good pattern for protected time (spec §13, §15).

### Obsidian — Notes / PKM
- **Sources:** https://obsidian.md/help/obsidian ; https://obsidian.md/roadmap ; https://www.mintlify.com/obsidianmd/obsidian-help/plugins/overview
- **Notable features:** Local plain-Markdown vaults; wiki-style links and backlinks including unlinked mentions; graph view; canvas with an open file format; daily notes; plugin ecosystem; multiple vaults; paid sync and publish; roadmap includes RTL mirroring, voice capture and mobile PDF export.
- **Lessons / gaps for Livoriyo:** Data ownership and portability are the draw. Heavy plugin tailoring is required, which Livoriyo should avoid by shipping sensible defaults.

### Habitica — Gamified habits
- **Sources:** https://en.wikipedia.org/wiki/Habitica ; https://www.techradar.com/reviews/habitica
- **Notable features:** Habits (positive, negative or both), Dailies, To-Dos; RPG levels and gear; parties and quests; challenges; overdue to-dos gain reward value; no limits on free tier.
- **Lessons / gaps for Livoriyo:** Missed Dailies cost health points, which conflicts with the Livoriyo rule to never shame users or punish broken streaks (spec §13, §19, §39). Borrow social accountability and optional rewards, not punishment.

### Day One — Journal
- **Sources:** https://apps.apple.com/mg/app/day-one/id1055511498 ; https://apps.apple.com/sl/app/day-one/id1055511498
- **Notable features:** Multiple journals; end-to-end encryption; passcode and biometric lock; On This Day memories; daily prompts and templates; voice recording with transcription; photos, drawings; entries by text or email; Health mindfulness integration; export to PDF, text and JSON; importers.
- **Lessons / gaps for Livoriyo:** Reviews complain about paid sync and media, so Livoriyo should keep sync and export in the free core (spec §24, §43). E2E encryption trades off against server search and AI (spec §50).

## Queue (not yet researched)

Productivity/life apps: Things 3, OmniFocus, Notion, Akiflow, Amazing Marvin, Structured, Routine, Lunatask, Microsoft To Do, Google Tasks, Google Calendar, Fantastical, Any.do, Trello, ClickUp, Asana, Monday.com, Evernote, OneNote, Bear, Journey, Daylio, LifeUp, Fabulous, Finch, Forest, RescueTime, Toggl Track, Clockify, TimeTune, Streaks, Habitify, Loop Habit Tracker, Strides, GoalsOnTrack, Coach.me, Cozi, FamilyWall, Tody, Sweepy, YNAB, Wallet, Readwise, Anki, MindNode, Monica, Capacities, Reflect, Tana, Heptabase, Superlist, Twos, Morgen, BeforeSunset AI, Ellie Planner, MyLifeOrganized, Remember The Milk, Workflowy.

AI assistants and agent platforms: ChatGPT, Claude, Gemini, Microsoft Copilot, Perplexity, Notion AI, ClickUp Brain, Mem, Taskade, Lindy, Zapier AI, n8n, Otter.ai, Fireflies.ai, Fathom, Granola, Read AI, NotebookLM, Goblin Tools, Personal AI, Open WebUI.

Also to discover (spec §4): open-source and discontinued apps with valuable functionality (e.g. Super Productivity, Vikunja, Logseq, Joplin are candidates to verify).

## Cross-cutting insights so far
1. Capture speed and natural-language parsing are table stakes (Todoist).
2. Users value one app that merges tasks, calendar, habits and focus (TickTick), but dislike clutter, so progressive disclosure matters.
3. Auto-scheduling needs locks, protected time and explanations; trust breaks when it moves things unexpectedly (Motion, Reclaim reviews).
4. A guided, human-controlled daily ritual is a differentiator (Sunsama).
5. Punitive gamification conflicts with Livoriyo principles (Habitica).
6. Paywalled sync/export upsets users; Livoriyo keeps ownership and export free (Day One, Obsidian).
