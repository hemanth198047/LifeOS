-- ALIVE A12: connect study plans to the calendar and time tracking.
alter table study_plan_items add column event_id uuid references events(id) on delete set null;
alter table study_plan_items add column time_entry_id uuid references time_entries(id) on delete set null;
