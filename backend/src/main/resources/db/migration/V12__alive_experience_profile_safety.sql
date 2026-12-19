-- ALIVE A1: age-adaptive experience, learner profile, safety defaults (all per user, additive).
create table experience_prefs (
    user_id         uuid primary key references users(id) on delete cascade,
    age_group       text not null default 'adult' check (age_group in ('under13','teen','adult')),   -- self-declared, NOT verified
    experience_mode text not null default 'professional' check (experience_mode in ('child','teen','young_adult','professional','lifelong')),
    theme           text not null default 'professional' check (theme in ('sunrise','ocean','forest','space','adventure','creative','scholar','calm','professional','minimalist')),
    motion          text not null default 'auto' check (motion in ('auto','full','reduced','off')),   -- auto follows the device setting
    intensity       smallint not null default 2 check (intensity between 1 and 3),
    focus_mode      boolean not null default false,       -- distraction-free: no decorative animation or celebrations
    text_scale      smallint not null default 100 check (text_scale between 80 and 150),
    day_night       boolean not null default false,
    updated_at      timestamptz not null default now()
);

create table learner_profiles (
    user_id              uuid primary key references users(id) on delete cascade,
    grade                text,
    standard             text,
    class_name           text,
    board                text,                               -- free text: CBSE, ICSE, IB, GCSE, state board, ...
    country              text,
    curriculum           text,
    academic_year        text,
    subjects             jsonb not null default '[]',
    languages            jsonb not null default '[]',
    explanation_language text,
    exams                jsonb not null default '[]',        -- [{name,date}]
    goals                text,
    weekly_study_minutes integer check (weekly_study_minutes is null or weekly_study_minutes between 0 and 10080),
    preferred_activities jsonb not null default '[]',
    accessibility        jsonb not null default '[]',
    notes                text,
    updated_at           timestamptz not null default now()
);

create table safety_settings (
    user_id               uuid primary key references users(id) on delete cascade,
    safe_mode             boolean not null default false,    -- forced on while age_group is under13 or teen
    guardian_consent      boolean not null default false,    -- self-reported until A11 adds real guardian accounts
    allow_external_links  boolean not null default true,
    allow_group_study     boolean not null default true,
    session_nudge_minutes integer not null default 0 check (session_nudge_minutes between 0 and 240),
    updated_at            timestamptz not null default now()
);
