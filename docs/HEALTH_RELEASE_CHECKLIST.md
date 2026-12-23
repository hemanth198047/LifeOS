# Health release checklist
- [x] Migration additive; smoke test on a fresh database
- [x] Mobile type check, Android export, web build
- [ ] Owner approves push of the second increment to `main` (deploys server and sends phone update)
- [ ] Try on a phone: consent, logging, medicine reminder arrives, emergency call buttons
- [ ] Clinical review of symptom warning text
- [ ] Privacy/legal review and Play health declaration before public release
- [ ] Rollback if needed: `npx eas-cli update:roll-back-to-embedded --branch production --runtime-version 1.0.0` (phone); revert the commit (server; V31 and V32 tables stay)
