# Data retention (ALIVE A11)

Engineering schedule, **not a legal compliance claim**. Needs legal review before any commercial or public release (spec 58, KI-066).

| Data | Kept for | How |
|---|---|---|
| Resource search cache | 7 days (results are reused for 6 hours) | daily `RetentionJob` |
| Room chat messages | 180 days | daily `RetentionJob`; moderators can remove earlier |
| Expired guardian invites and contact codes | deleted after expiry (3 days) | daily `RetentionJob` |
| Reviewed room reports | 365 days | daily `RetentionJob`; open reports are kept |
| Guardian audit log | as long as the child's account | shown to the child and guardian |
| Everything else (tasks, notes, learning data) | until the user deletes it or the account | user-controlled; export exists (B8) |

Deleting a child's account removes their rows through foreign keys (cascade). A guardian cannot delete a child's data from here: that is an administrator or account-owner action.
Schedule can be changed with `LIFEOS_RETENTION_CRON`. Messages older than the limit are removed from rooms even if still open.
