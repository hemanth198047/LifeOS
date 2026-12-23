-- Age groups no longer restrict anything (owner's decision, ADR-044). Lift what the age group had forced on; safe mode stays as an opt-in switch.
update safety_settings set safe_mode = false, allow_external_links = true, allow_group_study = true, updated_at = now()
 where user_id in (select user_id from experience_prefs where age_group <> 'adult');
update experience_prefs set age_group = 'adult', updated_at = now() where age_group <> 'adult';
