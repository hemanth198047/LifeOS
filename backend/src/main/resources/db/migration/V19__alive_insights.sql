-- ALIVE A8: optional productivity scales, tips and nudge preferences, rest-day exceptions
create table scale_prefs (
    user_id uuid primary key references users(id) on delete cascade,
    mode text not null default 'descriptive' check (mode in ('numeric','descriptive','off')),
    tips_frequency text not null default 'low' check (tips_frequency in ('off','low','normal')),
    tip_categories text[] not null default '{}',
    nudges_enabled boolean not null default true,
    updated_at timestamptz not null default now()
);
create table scale_exceptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    exc_date date not null,
    reason text not null default 'rest' check (reason in ('rest','illness','family','travel','other')),
    unique (user_id, exc_date)
);
