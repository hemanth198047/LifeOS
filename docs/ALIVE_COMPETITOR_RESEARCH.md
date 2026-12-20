# ALIVE Competitor Research

Research date: 2026-12-19 (A0, round 1). Legend: **V** = checked on a live source during A0; **Q** = queued, not yet researched (do not rely on it). Proprietary designs, characters, code and content are never copied; we take ideas only.

## Round 1: verified findings
| Product | Finding (V) | Opportunity / lesson for Livoriyo |
|---|---|---|
| Khanmigo (Khan Academy) | Socratic AI tutor that guides rather than gives answers; free for teachers (US and some partner countries), about $4/month or $44/year for learners and parents; learner accounts reported US-only; tied to Khan content | Hint ladder (spec §18) is proven pedagogy; we cannot match a curated content library, so link to open resources (spec §45) and keep AI optional |
| Duolingo Max | AI Roleplay and Video Call with an animated AI character (Lily) are the paid differentiators; Explain My Answer became free for all in Jan 2026; characters send notifications and call the learner | Explain-my-answer on every wrong answer is table stakes (put it in the free tier); animated voiced character is the "alive" benchmark. Avoid the pushy notification pattern (spec §59) |
| Finch | Proprietary freemium self-care pet; mood/goal tracking, breathing, "adventures"; friendly, low-pressure social ("good vibes") | A pet/companion that grows with gentle habits fits children and teens; no competition or guilt |
| Habitica | Open source (GPL-3.0 code, CC-BY-SA art), habit RPG; user reviews mention monetised cosmetics and community decline | Do not copy code/art (GPL, share-alike). Lesson: avoid pay-to-win cosmetics; keep rewards intrinsic |
| Classcraft | Could not confirm current status in A0 | Q: verify before citing |

## Round 1 reading across all findings
1. The strongest engagement pattern is a **voiced, animated character** (Duolingo) plus a **Socratic tutor** (Khanmigo). ALIVE combines both and adds adaptive planning, which neither offers.
2. Competitors monetise AI; our differentiator is **free-first and bring-your-own-key** (already built, ADR-021).
3. Streak pressure and guilt notifications are a known anti-pattern; spec §33 and §59 forbid them.

## Queue (Q) for later A0 rounds
AI tutors: ChatGPT Study Mode, Gemini guided learning, NotebookLM, Copilot, Google Read Along, ELSA Speak, Quizlet, Brainly, Photomath. Gamification: LifeUp, Forest, Fabulous, Habitify, ClassDojo. Brain games: Lumosity, Peak, Elevate, NeuroNation, Brilliant, Chess.com, Lichess, Mathigon, Prodigy, DragonBox. Learning: Khan Academy, Coursera, edX, MIT OCW, OpenStax, Anki, RemNote, StudySmarter, CK-12, PhET, GeoGebra, SWAYAM, DIKSHA, NPTEL. Voice/avatar tech is in OPEN_SOURCE_RESOURCE_REGISTRY.md. Each Q item gets a row (features, pricing, licence, lesson) when researched; no claims before then.
