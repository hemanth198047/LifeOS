# Health test report (2026-12-23, synthetic data only)
Passed locally: backend package with unit tests (sleep, score, BMI, doses, cycle estimate, urgent words, CSV quoting, workout filters); `scripts/smoke.sh` on a fresh PostgreSQL database (consent, records, validation, doses, dashboard, isolation, workout, food, labs, cycle, reminders, plan, badges, CSV, sharing including code reuse and revocation, coach refusal without opt-in, export, delete); mobile type check, four mobile test files, Android export; web build.

Looked at in a browser with sample data: phone and web screens for the main tabs.

Not done: any run on a phone, whether reminders arrive, a real AI provider, two real people sharing, accessibility, performance, security review, offline.

Third increment part A: backend unit tests and full smoke test (now with check-ins, symptom summary, gentle session, repeated import, bad lookup input); mobile type checks, four test files, Android export; web build; new phone and web screens viewed with sample data and a stand-in food service. Not tried: the real Open Food Facts service, a phone.

Branch `health-native`: type check, Android JavaScript export, autolinking of the four native packages, two changed screens viewed with native parts stubbed. The native code was not compiled or run.
