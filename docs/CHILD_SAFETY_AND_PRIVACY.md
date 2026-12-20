# Child Safety and Privacy (ALIVE)

Date: 2026-12-19. This is engineering guidance, **not legal advice and not a compliance claim**. Spec §58 requires legal review before commercial release. Findings below were checked on public sources in A0.

## Legal facts that change the design (V)
- **India DPDP Act 2023 / Rules 2025:** a child is anyone under **18**. Verifiable parental consent is required before processing a child's data (Rule 10). Section 9(3) prohibits tracking, behavioural monitoring and targeted advertising directed at children. A limited exemption exists for **educational institutions** acting for their educational activities or child safety; Livoriyo as a general app should not assume it applies. Most obligations commence around **mid-May 2027** (18 months after the Nov 2025 notification).
- **US COPPA (amended rule):** applies to under 13; compliance deadline was **22 April 2026**; operators need verifiable parental consent, data minimisation, a **written data retention policy** published in the privacy notice, and a written security programme; no indefinite retention.
- **GDPR child provisions:** not researched yet (Q); do not claim anything.

## Design consequences
1. **Adaptive learning is personalisation of a child's learning; whether it counts as "behavioural monitoring" under DPDP s9(3) is a legal question.** Mitigations built in from A1: learner model stays in the user's own workspace, never used for ads or analytics, not shared with third parties, deletable, shown to the learner, and gated behind parental consent for minors. Needs counsel before release.
2. **Age is a setting, not an assumption.** Store age group, not exact birth date, unless a feature truly needs it (data minimisation). Under 18 defaults: private everything, guardian link required for group study, resource restrictions, spending off.
3. **AI providers:** free tiers may train on prompts (Gemini free tier verified). In child-safe mode: local models or providers whose terms exclude training only; free public endpoints (Pollinations, LLM7, free-tier Gemini) are disabled. Safety policy runs in our gateway for every provider, never relying on provider moderation (spec §58).
4. **Companion rules (enforced in code and tests):** always says it is an AI; never asks for personal data it does not need; never encourages secrecy from trusted adults or emotional exclusivity; no manipulation to extend sessions; session-length nudges; crisis language triggers a fixed supportive response pointing to trusted adults and local helplines, not free-form AI text.
5. **Group study:** private approved groups only, no public matchmaking, block/report, moderation log, no profile visibility between members (spec §22).
6. **Data retention:** written retention schedule for minors' data in A11 (COPPA-style) and deletion on request.
7. **Microphone/camera:** explicit per-session permission, visible recording indicator, no always-on listening (spec §10).

## Open items (need a human)
Legal review in each target market; decision on guardian-consent mechanism (DPDP Rule 10 lists specific verification pathways); GDPR-K research; age-assurance approach.
