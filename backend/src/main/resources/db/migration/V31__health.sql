-- Health and wellness. Personal to one user: deliberately no workspace_id, so nothing here can be shared through a workspace or its export.
create table health_profiles (
    user_id uuid primary key references users(id) on delete cascade,
    consent_at timestamptz, consent_version int,
    birth_date date, height_cm numeric(5,1) check (height_cm between 30 and 260),
    activity_level text check (activity_level in ('low','moderate','high')), diet text, allergies text, conditions text, limitations text,
    blood_group text check (blood_group in ('A+','A-','B+','B-','AB+','AB-','O+','O-')), emergency_name text, emergency_phone text,
    goal_steps int check (goal_steps between 500 and 50000), goal_active_min int check (goal_active_min between 5 and 600),
    goal_sleep_hours numeric(3,1) check (goal_sleep_hours between 4 and 12), goal_water_ml int check (goal_water_ml between 500 and 4000),
    water_goal_on boolean not null default true
);
create table health_activities (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, kind text not null default 'walking' check (length(kind) between 1 and 60),
    minutes int check (minutes between 1 and 1440), distance_km numeric(7,2) check (distance_km between 0 and 1000), steps int check (steps between 0 and 200000),
    intensity text check (intensity in ('light','moderate','hard')), calories int check (calories between 0 and 20000), notes text,
    source text not null default 'manual', created_at timestamptz not null default now(),
    check (minutes is not null or steps is not null or distance_km is not null)
);
create table health_water (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, ml int not null check (ml between 1 and 2000), beverage text not null default 'water', created_at timestamptz not null default now()
);
create table health_sleep (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, bed_time time, wake_time time, minutes int not null check (minutes between 1 and 1440),
    quality int check (quality between 1 and 5), interruptions int check (interruptions between 0 and 50), nap boolean not null default false, notes text,
    created_at timestamptz not null default now()
);
create table health_meals (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, slot text not null default 'breakfast' check (slot in ('breakfast','lunch','dinner','snack')), name text not null check (length(name) between 1 and 200),
    kcal int check (kcal between 0 and 10000), protein_g numeric(6,1) check (protein_g between 0 and 1000), notes text, created_at timestamptz not null default now()
);
create table health_measurements (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, log_time time, kind text not null, value numeric(8,2) not null, value2 numeric(8,2), unit text not null,
    context text, notes text, source text not null default 'manual', created_at timestamptz not null default now()
);
create table health_symptoms (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    log_date date not null, name text not null check (length(name) between 1 and 100), severity int check (severity between 1 and 10),
    duration_min int check (duration_min between 0 and 100000), triggers text, notes text, created_at timestamptz not null default now()
);
create table health_medications (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    name text not null check (length(name) between 1 and 120), kind text not null default 'medicine' check (kind in ('medicine','supplement')), dose_text text,
    times text check (times ~ '^([01][0-9]|2[0-3]):[0-5][0-9](,([01][0-9]|2[0-3]):[0-5][0-9]){0,7}$'),
    start_date date, end_date date, stock numeric(8,2) check (stock >= 0), per_dose numeric(6,2) not null default 1 check (per_dose > 0),
    refill_at numeric(8,2), active boolean not null default true, notes text, created_at timestamptz not null default now()
);
create table health_doses (
    medication_id uuid not null references health_medications(id) on delete cascade,
    dose_date date not null, dose_time time not null, status text not null check (status in ('taken','skipped')),
    stock_used numeric(6,2) not null default 0, recorded_at timestamptz not null default now(),
    primary key (medication_id, dose_date, dose_time)
);
create table health_appointments (
    id uuid primary key default gen_random_uuid(), user_id uuid not null references users(id) on delete cascade,
    kind text not null default 'doctor' check (kind in ('doctor','checkup','dental','eye','vaccination','screening','followup','other')),
    title text not null check (length(title) between 1 and 160), on_date date not null, at_time time, provider text, notes text,
    done boolean not null default false, created_at timestamptz not null default now()
);
create index health_activities_idx on health_activities(user_id, log_date);
create index health_water_idx on health_water(user_id, log_date);
create index health_sleep_idx on health_sleep(user_id, log_date);
create index health_meals_idx on health_meals(user_id, log_date);
create index health_measurements_idx on health_measurements(user_id, kind, log_date);
create index health_symptoms_idx on health_symptoms(user_id, log_date);
create index health_medications_idx on health_medications(user_id);
create index health_appointments_idx on health_appointments(user_id, on_date);
