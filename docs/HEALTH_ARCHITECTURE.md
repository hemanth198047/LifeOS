# Health architecture
Part of the existing monolith; no new service, library or paid dependency.

- `backend/.../health/`: `HealthController` (records, consent, dashboard), `HealthPlusController` (library, insights, plan, reminders, badges, CSV, sharing, coach), `HealthMath`, `HealthGuides`, `ExerciseLibrary`.
- Web: `pages/HealthPage.tsx`, `pages/HealthMore.tsx`. Phone: `screens/modules/Health.tsx`, `HealthMore.tsx`.
- Phone reminders: the server builds the list (`/x/reminders`); `platform/healthAlerts.ts` copies it at app start, on return and on the Care and Medicines tabs; `platform/reminders.ts` schedules it. Cleared on sign-out.
- AI goes through the existing `AiGateway`, with the existing `SafetyPolicy` first.
- Reused: Wellbeing check-ins, Documents, tasks (read-only counts).

Records belong to the user, not a workspace; the only way another account sees any is a share the owner creates.
