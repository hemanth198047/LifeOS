-- Health, second increment. Additive only; same rule as V31: personal to one user, no workspace_id.
alter table health_meals add column carbs_g numeric(6,1) check (carbs_g between 0 and 2000), add column fat_g numeric(6,1) check (fat_g between 0 and 1000), add column fibre_g numeric(6,1) check (fibre_g between 0 and 500), add column favourite boolean not null default false;
alter table health_profiles add column ai_opt_in boolean not null default false;
create table health_sets (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, log_date date not null,
    exercise text not null check (length(exercise) between 1 and 100), sets int not null default 1 check (sets between 1 and 100), reps int check (reps between 1 and 1000),
    weight_kg numeric(6,2) check (weight_kg between 0 and 1000), seconds int check (seconds between 1 and 36000), notes text, created_at timestamptz not null default now()
);
create table health_routines (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    name text not null check (length(name) between 1 and 100), items text, days text, notes text, created_at timestamptz not null default now()
);
create table health_meal_plan (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, plan_date date not null,
    slot text not null default 'breakfast' check (slot in ('breakfast','lunch','dinner','snack')), name text not null check (length(name) between 1 and 200),
    ingredients text, created_at timestamptz not null default now()
);
create table health_labs (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, log_date date not null,
    test text not null check (length(test) between 1 and 120), value numeric(12,3) not null, unit text, ref_low numeric(12,3), ref_high numeric(12,3), lab text, notes text,
    created_at timestamptz not null default now()
);
create table health_records (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, log_date date not null,
    category text not null default 'visit' check (category in ('visit','prescription','lab','diagnostic','vaccination','allergy','surgery','hospital','dental','vision','insurance','bill','certificate','family_history','other')),
    title text not null check (length(title) between 1 and 160), provider text, cost numeric(12,2) check (cost >= 0), expires_on date, notes text, created_at timestamptz not null default now()
);
create table health_cycles (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    start_date date not null, end_date date check (end_date >= start_date), flow text check (flow in ('light','medium','heavy')), notes text, created_at timestamptz not null default now(),
    unique (user_id, start_date)
);
create table health_sessions (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade, log_date date not null,
    kind text not null default 'breathing' check (kind in ('breathing','meditation','grounding','focus','stretch')), minutes int not null check (minutes between 1 and 600), notes text,
    created_at timestamptz not null default now()
);
create table health_reminders (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    kind text not null default 'water' check (kind in ('water','move','eyes','bedtime','checkin','exercise','meal')),
    times text not null check (times ~ '^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9]){0,7}$'), active boolean not null default true, created_at timestamptz not null default now()
);
-- Read-only sharing of chosen sections with another account, joined by a one-time code (never by email address).
create table health_shares (
    id uuid primary key default gen_random_uuid(), owner_id uuid not null references users(id) on delete cascade, viewer_id uuid references users(id) on delete cascade,
    label text, sections text not null, code_hash text unique, code_expires timestamptz, last_viewed_at timestamptz, created_at timestamptz not null default now()
);
create index health_sets_idx on health_sets(user_id, log_date);
create index health_labs_idx on health_labs(user_id, test, log_date);
create index health_records_idx on health_records(user_id, log_date);
create index health_sessions_idx on health_sessions(user_id, log_date);
create index health_meal_plan_idx on health_meal_plan(user_id, plan_date);
create index health_shares_viewer_idx on health_shares(viewer_id);
