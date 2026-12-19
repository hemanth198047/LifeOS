# Adaptive Learning Architecture (ALIVE §13-20, 38-44, 54)

Date: 2026-12-19. Built on existing `learning_items`, `skills`, `cards` (SM-2) and `planner`.

## Model
- **LearnerProfile** (A1): age group, grade/level, board/curriculum, subjects, goals, availability windows, preferences (pace, modality). Minimal data; guardian consent flag for minors.
- **Curriculum graph** (A4): subject -> unit -> topic -> skill, with prerequisite edges and optional standards tags. Seeded with a small, hand-reviewed starter set; users and AI can extend, marked "unverified" until reviewed.
- **Mastery** per skill: estimate in [0,1] updated from graded attempts with a simple, explainable Bayesian-knowledge-tracing style update (or Elo-like) plus decay; confidence shown. Simple on purpose: the learner can see why.
- **Diagnostics** (A4): short adaptive quiz that places the learner on the graph; result is a suggestion the learner can edit.

## Explanation engine (A5)
Levels: simple, normal, deep, expert. Structure follows 5W1H+Link (ADR-020): who/what/when/where/why/how plus links to prerequisite and next topics. Modes: explain, Socratic ladder (hint 1..n, answer last), teach-back (learner explains, AI finds gaps), worked example, misconception check.
**Deterministic answers:** maths/units/dates checked by SymPy/math.js-class libraries, not by the LLM; if AI and checker disagree, the checker wins and the answer is flagged.
**Honesty rule:** AI-generated facts are labelled, show confidence, and link to a resource where possible (see RESOURCE_DISCOVERY_ARCHITECTURE.md).

## Planning (A6)
Syllabus + exam date + availability + mastery gaps -> generator emits ordinary tasks/calendar items through the existing planner, so one source of truth. Horizons: day, week, month, term. Dynamic re-plan on missed sessions with an undoable diff (the planner already has preview/apply/undo). Plans are versioned; scenarios ("what if I study 30 min less") are previews only.

## Review scheduling
Reuse SM-2 cards; topic mastery feeds card priority. No new scheduler.

## Privacy
Learner model is workspace-scoped, exportable, deletable, never used for ads; minors need guardian consent (see CHILD_SAFETY_AND_PRIVACY.md). Whether this profiling counts as "behavioural monitoring" for minors under DPDP is an open legal question.

## Tables (planned, V12+)
learner_profiles, curriculum_nodes, curriculum_edges, skill_mastery, attempts, diagnostics, explanation_prefs, study_plans, plan_versions.

## Implementation status (A4, 2026-12-19)
Implemented: curricula and node tree, prerequisite edges with cycle check, per-user mastery (EMA, gentle time fade, descriptive labels, user correction), practice and adaptive diagnostic (max 2 questions per topic, max 12, skip topics behind a weak prerequisite with a "Review X first" note), next-step suggestions. Not yet: upload/AI syllabus import, named-board templates, knowledge-map visual, question generation (A5), spaced review scheduling (later batch). See KI-043..045.
