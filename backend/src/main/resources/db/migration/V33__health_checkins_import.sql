-- Health, third increment. Additive only.
create table health_checkins (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, log_date date not null,
    energy int check (energy between 1 and 5), soreness int check (soreness between 1 and 5), stress int check (stress between 1 and 5), notes text,
    created_at timestamptz not null default now()
);
create index health_checkins_idx on health_checkins(user_id, log_date);
-- Where a row came from. Rows copied from the phone's Health Connect are replaced on the next copy; typed rows are never touched.
alter table health_sleep add column source text not null default 'manual';
