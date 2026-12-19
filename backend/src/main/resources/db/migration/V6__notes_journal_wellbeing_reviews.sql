-- Existing preference rows that still hold the old 'UTC' default take the zone captured at registration.
update planning_prefs p set timezone = u.timezone from users u where u.id = p.user_id and p.timezone = 'UTC' and u.timezone is not null and u.timezone <> 'UTC';

-- ============ Notes ============
create table note_folders (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    parent_id    uuid references note_folders(id) on delete cascade,
    name         text not null,
    created_at   timestamptz not null default now()
);
create index note_folders_ws_idx on note_folders(workspace_id);

create table notes (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    folder_id    uuid references note_folders(id) on delete set null,
    title        text not null,
    kind         text not null default 'note' check (kind in ('note','daily','meeting','research')),
    format       text not null default 'html' check (format in ('html','markdown','text')),
    body         text not null default '',       -- html is sanitised server-side before it is stored
    body_text    text not null default '',       -- plain text copy for search/backlinks
    pinned       boolean not null default false,
    locked       boolean not null default false, -- read-only guard (not encryption)
    note_date    date,                           -- daily notes
    archived_at  timestamptz,
    created_by   uuid references users(id),
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    search       tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(body_text,''))) stored
);
create index notes_ws_idx on notes(workspace_id, updated_at desc) where archived_at is null;
create index notes_search_idx on notes using gin (search);
create index notes_title_trgm on notes using gin (title gin_trgm_ops);
create unique index notes_daily_uq on notes(workspace_id, created_by, note_date) where kind = 'daily' and note_date is not null;

create table note_tags (
    note_id uuid not null references notes(id) on delete cascade,
    tag_id  uuid not null references tags(id) on delete cascade,
    primary key (note_id, tag_id)
);
create table note_links (            -- [[Title]] links between notes (rebuilt on every save)
    from_note uuid not null references notes(id) on delete cascade,
    to_note   uuid not null references notes(id) on delete cascade,
    primary key (from_note, to_note)
);
create table note_refs (             -- links from a note to tasks/goals/projects
    note_id uuid not null references notes(id) on delete cascade,
    kind    text not null check (kind in ('task','goal','project')),
    ref_id  uuid not null,
    primary key (note_id, kind, ref_id)
);
create table note_versions (
    id        uuid primary key default gen_random_uuid(),
    note_id   uuid not null references notes(id) on delete cascade,
    title     text not null,
    body      text not null,
    saved_at  timestamptz not null default now(),
    saved_by  uuid references users(id)
);
create index note_versions_idx on note_versions(note_id, saved_at desc);

-- ============ Journal (private to the user) ============
create table journal_entries (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    entry_date   date not null,
    kind         text not null default 'daily' check (kind in ('daily','morning','evening','gratitude','dream','travel','spiritual','achievement','learning','work','family','mood','milestone')),
    title        text,
    body         text not null default '',
    mood         smallint check (mood between 1 and 5),
    hidden       boolean not null default false,     -- "locked": hidden from lists until revealed (not encryption)
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now(),
    search       tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(body,''))) stored
);
create index journal_user_idx on journal_entries(user_id, workspace_id, entry_date desc);
create index journal_search_idx on journal_entries using gin (search);

-- ============ Well-being ============
create table wellness_metrics (
    id         uuid primary key default gen_random_uuid(),
    user_id    uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    code       text,                   -- built-in code (mood, energy...) or null for custom
    name       text not null,
    unit       text,
    min_value  numeric(8,2) not null default 1,
    max_value  numeric(8,2) not null default 5,
    archived_at timestamptz
);
create unique index wellness_metrics_uq on wellness_metrics(user_id, workspace_id, lower(name));
create table wellness_logs (
    metric_id uuid not null references wellness_metrics(id) on delete cascade,
    log_date  date not null,
    value     numeric(10,2) not null,
    primary key (metric_id, log_date)
);
create table wheel_snapshots (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    taken_on     date not null,
    scores       jsonb not null,
    note         text,
    unique (user_id, workspace_id, taken_on)
);

-- ============ Reviews ============
create table reviews (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    kind         text not null,
    period_start date not null,
    period_end   date not null,
    answers      jsonb not null default '{}'::jsonb,
    created_at   timestamptz not null default now(),
    completed_at timestamptz,
    search       tsvector generated always as (to_tsvector('simple', kind || ' ' || answers::text)) stored
);
create index reviews_user_idx on reviews(user_id, workspace_id, period_end desc);
create index reviews_search_idx on reviews using gin (search);

-- ============ Gamification (off by default) ============
create table user_settings (
    user_id      uuid primary key references users(id) on delete cascade,
    gamification boolean not null default false,
    updated_at   timestamptz not null default now()
);
create table rewards (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    cost         int not null check (cost > 0),
    archived_at  timestamptz,
    created_at   timestamptz not null default now()
);
create table reward_claims (
    id         uuid primary key default gen_random_uuid(),
    reward_id  uuid not null references rewards(id) on delete cascade,
    user_id    uuid not null references users(id) on delete cascade,
    cost       int not null,
    claimed_at timestamptz not null default now()
);

-- ============ Search, templates ============
create table saved_searches (
    id           uuid primary key default gen_random_uuid(),
    user_id      uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    query        text not null,
    created_at   timestamptz not null default now()
);
create table custom_templates (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind         text not null check (kind in ('note','project','routine','habit','goal','journal','review')),
    name         text not null,
    description  text,
    payload      jsonb not null,
    created_by   uuid references users(id),
    created_at   timestamptz not null default now()
);
create index custom_templates_idx on custom_templates(workspace_id, kind);
