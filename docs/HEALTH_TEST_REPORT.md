# Health test report (2026-12-23, synthetic data only)
Passed locally: backend package with unit tests (`HealthMathTest`, 4); `scripts/smoke.sh` on a fresh PostgreSQL database (consent gate, records, validation, dose stock, summary, trends, report, cross-user isolation, workspace export exclusion, withdraw, export, delete); mobile type check, four mobile test files, Android export; web build.

Looked at in a browser: phone screens (Today, Log, Medicines, Trends, Me) in a harness; web Today, Readings, Trends, and edit-and-save on tabs with data.

Not done: any run on a phone, notification delivery, accessibility, performance, security testing, offline.
