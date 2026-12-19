-- ALIVE A11: guardian links, ceilings the child cannot exceed, approved contacts, audit. Consent is self-declared, NOT verified (see KI-066).
create table guardian_invites (
    code text primary key, creator_id uuid not null references users(id) on delete cascade,
    creator_role text not null check (creator_role in ('guardian','child')), expires_at timestamptz not null, created_at timestamptz not null default now()
);
create table guardian_links (
    id uuid primary key default gen_random_uuid(),
    guardian_id uuid not null references users(id) on delete cascade,
    child_id uuid not null references users(id) on delete cascade,
    status text not null default 'active' check (status in ('active','revoked')),
    share_progress boolean not null default true, share_plan boolean not null default true, share_games boolean not null default true,
    disclosure_version text not null, acknowledged_at timestamptz not null default now(), revoked_at timestamptz, revoked_by uuid,
    created_at timestamptz not null default now(), check (guardian_id <> child_id)
);
create unique index guardian_links_active on guardian_links(guardian_id, child_id) where status = 'active';
create index guardian_links_child on guardian_links(child_id) where status = 'active';
create table guardian_settings (
    child_id uuid primary key references users(id) on delete cascade,
    ai_allowed boolean not null default true,
    ai_daily_requests int check (ai_daily_requests is null or ai_daily_requests between 1 and 200),
    games_allowed boolean not null default true,
    games_daily_minutes int check (games_daily_minutes is null or games_daily_minutes between 5 and 240),
    rooms_allowed boolean not null default true,
    contacts_only boolean not null default false,
    links_allowed boolean not null default true,
    resource_search_allowed boolean not null default true,
    weekly_summary boolean not null default true,
    updated_by uuid, updated_at timestamptz not null default now()
);
create table contact_codes (code text primary key, user_id uuid not null references users(id) on delete cascade, expires_at timestamptz not null);
create table approved_contacts (
    child_id uuid not null references users(id) on delete cascade, contact_id uuid not null references users(id) on delete cascade,
    added_by uuid not null references users(id) on delete cascade, created_at timestamptz not null default now(), primary key (child_id, contact_id)
);
create table guardian_audit (
    id bigserial primary key, child_id uuid not null references users(id) on delete cascade, actor_id uuid references users(id) on delete set null,
    action text not null, detail text, created_at timestamptz not null default now()
);
create index guardian_audit_child on guardian_audit(child_id, created_at desc);
