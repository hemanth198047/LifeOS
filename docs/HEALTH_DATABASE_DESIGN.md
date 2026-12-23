# Health database (Flyway V31 and V32, additive only)
V31: `health_profiles`, `health_activities`, `health_water`, `health_sleep`, `health_meals`, `health_measurements`, `health_symptoms`, `health_medications`, `health_doses`, `health_appointments`.
V32: more columns on meals (carbs, fat, fibre, favourite) and profiles (`ai_opt_in`); `health_sets`, `health_routines`, `health_meal_plan`, `health_labs`, `health_records`, `health_cycles`, `health_sessions`, `health_reminders`, `health_shares` (code stored as SHA-256).
V33: `health_checkins`; `source` on `health_sleep` (imported rows are replaced on re-import, typed rows are never changed).
All user tables cascade on user delete.
