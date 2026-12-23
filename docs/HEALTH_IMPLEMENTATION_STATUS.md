# Health implementation status (2026-12-23)

This is a first increment: record keeping for one adult user. It is a small part of the specification.

| Status | Areas (of 38) |
|---|---|
| Fully implemented and verified | 0 |
| Implemented but not verified | 1 |
| Partially implemented | 18 |
| Blocked by external dependencies | 2 |
| Not implemented | 17 |

Requires clinical or regulatory review before any claim or extension: symptom red-flag wording (H15), lab interpretation (H13), AI health features (H23), reproductive data (H16), child data (H19).

## Owner decisions needed
- The spec asks for child profiles and parent permissions. ADR-044 removed guardian accounts and age rules. Nothing was re-added.
- Wearables, step counting and GPS need a new APK; some need vendor accounts. Paid services need approval.
- The app has no account deletion or subscription system.

## Suggested next
Medicine and visit reminders that stay current, water and bedtime reminders, Health Connect with a new APK, then consented AI summaries. Details: `HEALTH_FEATURE_MATRIX.md`.
