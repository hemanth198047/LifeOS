-- B7: provider-independent AI gateway. AI is OFF until the user enables it (consent). Keys are encrypted at rest and never returned by the API.
create table ai_settings (
    user_id               uuid primary key references users(id) on delete cascade,
    enabled               boolean not null default false,
    consent_at            timestamptz,
    mode                  text not null default 'free_first' check (mode in ('free_first','paid_first')),
    paid_fallback         boolean not null default false,   -- use a paid key when every free provider is unavailable
    daily_request_limit   int not null default 200 check (daily_request_limit >= 0),
    monthly_token_limit   bigint not null default 1000000 check (monthly_token_limit >= 0),   -- 0 = unlimited
    ctx_notes             boolean not null default true,
    ctx_journal           boolean not null default false,
    ctx_finance           boolean not null default false,
    ctx_contacts          boolean not null default false,
    ctx_wellbeing         boolean not null default false,
    updated_at            timestamptz not null default now()
);

create table ai_providers (
    id              uuid primary key default gen_random_uuid(),
    user_id         uuid not null references users(id) on delete cascade,
    preset          text not null,                 -- catalogue id or 'custom'
    name            text not null,
    protocol        text not null default 'openai' check (protocol in ('openai','anthropic')),
    base_url        text not null,
    api_key_enc     text,                          -- AES-GCM, base64; null for keyless providers
    key_hint        text,                          -- last 4 characters only
    model           text,
    tier            text not null default 'free' check (tier in ('free','paid','local')),
    priority        int not null default 100,
    enabled         boolean not null default true,
    price_in_per_m  numeric(10,4) check (price_in_per_m >= 0),     -- optional, for cost estimates (per million tokens)
    price_out_per_m numeric(10,4) check (price_out_per_m >= 0),
    last_ok_at      timestamptz,
    last_error      text,
    cooldown_until  timestamptz,
    created_at      timestamptz not null default now()
);
create index ai_providers_user_idx on ai_providers(user_id, priority);

-- Activity log: what was asked (task type and how many records were used), by whom, how much. Never prompt or response text.
create table ai_usage (
    id                uuid primary key default gen_random_uuid(),
    user_id           uuid not null references users(id) on delete cascade,
    workspace_id      uuid references workspaces(id) on delete set null,
    provider_id       uuid references ai_providers(id) on delete set null,
    provider_name     text,
    model             text,
    task              text not null,
    detail            text,
    prompt_tokens     int not null default 0,
    completion_tokens int not null default 0,
    estimated         boolean not null default false,
    ok                boolean not null,
    error_kind        text,
    latency_ms        int,
    cost_estimate     numeric(12,6),
    created_at        timestamptz not null default now()
);
create index ai_usage_user_idx on ai_usage(user_id, created_at desc);

create table ai_cache (
    user_id    uuid not null references users(id) on delete cascade,
    cache_key  text not null,
    response   text not null,
    created_at timestamptz not null default now(),
    primary key (user_id, cache_key)
);

-- Anything the AI wants to create is a proposal first. Nothing is written until the user approves.
create table ai_proposals (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind         text not null check (kind in ('create_tasks')),
    title        text not null,
    payload      jsonb not null,
    status       text not null default 'pending' check (status in ('pending','approved','rejected')),
    created_at   timestamptz not null default now(),
    decided_at   timestamptz
);
create index ai_proposals_idx on ai_proposals(user_id, workspace_id, status);
