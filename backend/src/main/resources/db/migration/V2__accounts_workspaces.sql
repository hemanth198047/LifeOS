create table users (
    id             uuid primary key default gen_random_uuid(),
    email          text not null,
    password_hash  text not null,
    display_name   text not null,
    locale         text not null default 'en',
    timezone       text not null default 'UTC',   -- IANA id
    email_verified boolean not null default false,
    created_at     timestamptz not null default now()
);
create unique index users_email_lower_uq on users (lower(email));

create table refresh_tokens (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references users(id) on delete cascade,
    family_id  uuid not null,
    token_hash text not null unique,
    expires_at timestamptz not null,
    revoked_at timestamptz,
    created_at timestamptz not null default now()
);
create index refresh_tokens_user_idx on refresh_tokens(user_id);
create index refresh_tokens_family_idx on refresh_tokens(family_id);

create table workspaces (
    id         uuid primary key default gen_random_uuid(),
    name       text not null,
    kind       text not null check (kind in ('personal','work','business','family','shared')),
    color      text not null default '#4F46E5',
    icon       text not null default 'home',
    owner_id   uuid not null references users(id),
    created_at timestamptz not null default now()
);

create table workspace_members (
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    role         text not null check (role in ('owner','admin','member','viewer')),
    created_at   timestamptz not null default now(),
    primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on workspace_members(user_id);

create table life_areas (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    parent_id    uuid references life_areas(id) on delete set null,
    name         text not null,
    color        text not null default '#0D9488',
    icon         text not null default 'circle',
    description  text,
    sort_order   int not null default 0,
    archived     boolean not null default false,
    created_at   timestamptz not null default now()
);
create index life_areas_ws_idx on life_areas(workspace_id);
