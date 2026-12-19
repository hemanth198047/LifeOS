-- ALIVE A7: educational game platform (sessions, time limits, custom schema-based games)
create table game_prefs (
    user_id uuid primary key references users(id) on delete cascade,
    daily_limit_minutes int not null default 30 check (daily_limit_minutes between 5 and 240),
    enabled boolean not null default true,
    updated_at timestamptz not null default now()
);
create table custom_games (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references users(id) on delete cascade,
    type text not null check (type in ('quiz','pairs','order')),
    title text not null,
    data jsonb not null,
    source text not null default 'user' check (source in ('user','ai')),
    created_at timestamptz not null default now()
);
create table game_sessions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    game text not null,
    level int not null check (level between 1 and 3),
    seed bigint not null,
    mode text not null default 'free' check (mode in ('free','daily')),
    custom_id uuid references custom_games(id) on delete set null,
    state jsonb not null default '[]',
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    seconds int,
    score real,
    stars int,
    daily_date date
);
create index game_sessions_user on game_sessions(user_id, started_at desc);
