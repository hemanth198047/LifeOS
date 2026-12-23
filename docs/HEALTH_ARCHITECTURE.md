# Health architecture
Part of the existing monolith; no new service, library or paid dependency.

- `backend/.../health/`: `HealthController` (API, validation, consent gate) and `HealthMath` (sleep length, score, BMI, doses due).
- `web/src/pages/HealthPage.tsx` (route `/health`); `mobile/src/screens/modules/Health.tsx`.
- Phone medicine reminders: distinct times are kept on the phone (`med_times`) and scheduled by `platform/reminders.ts`; cleared on sign-out.
- Reused: Wellbeing mood and sleep check-ins feed the dashboard; Documents holds files.

Data belongs to the user, not to a workspace, so workspace members and workspace export never see it.
