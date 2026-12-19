-- ALIVE A2: AI usage modes + budget, and the companion profile.
alter table ai_settings
    add column usage_mode text not null default 'free_first' check (usage_mode in ('free_first','local_only','balanced','premium','manual','child_safe')),
    add column monthly_cost_limit_usd numeric(10,2) not null default 0 check (monthly_cost_limit_usd >= 0),   -- 0 = no cap configured; premium and balanced never use paid providers without a cap above 0
    add column manual_provider_id uuid references ai_providers(id) on delete set null,
    add column module_modes jsonb not null default '{}';   -- per-feature override, e.g. {"companion":"local_only"}

create table companion_profiles (
    user_id            uuid primary key references users(id) on delete cascade,
    name               text not null default 'Lumi',
    avatar             text not null default 'orb' check (avatar in ('orb','star','leaf','cloud')),
    personality        jsonb not null default '["kind","curious"]',
    role               text not null default 'teacher',
    proactivity        text not null default 'gentle' check (proactivity in ('off','gentle','active')),
    greeting_frequency text not null default 'daily' check (greeting_frequency in ('off','daily','every_visit')),
    spoken_greeting    boolean not null default false,
    quiet_start        time not null default '21:00',
    quiet_end          time not null default '07:00',
    last_seen_date     date,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now()
);
