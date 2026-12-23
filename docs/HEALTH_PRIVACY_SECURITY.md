# Health privacy and security
In place: consent gate; per-user queries (cross-user test in `scripts/smoke.sh`); excluded from workspace export; input validation; export; delete; consent withdrawal (records kept but hidden until deleted or re-allowed); no advertising or analytics; reminder text names no medicine; HTTPS in the production compose file (Caddy).

Not in place: field-level or application encryption at rest (the server operator can read the database), health audit trail, health-specific rate limits, biometric lock, retention schedule, account deletion, legal assessment (DPDP, GDPR, store health policies). No compliance or certification is claimed. Server backups may keep deleted data until they expire.
