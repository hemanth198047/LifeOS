create extension if not exists pg_trgm;

create table tags (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    color        text not null default '#64748B'
);
create unique index tags_ws_name_uq on tags(workspace_id, lower(name));

create table tasks (
    id                 uuid primary key default gen_random_uuid(),
    workspace_id       uuid not null references workspaces(id) on delete cascade,
    life_area_id       uuid references life_areas(id) on delete set null,
    parent_id          uuid references tasks(id) on delete cascade,
    title              text not null,
    description        text,
    status             text not null default 'todo' check (status in ('todo','in_progress','waiting','someday','done','cancelled')),
    priority           smallint not null default 0 check (priority between 0 and 4),
    importance         smallint check (importance between 1 and 5),
    urgency            smallint check (urgency between 1 and 5),
    energy             text check (energy in ('low','medium','high')),
    difficulty         smallint check (difficulty between 1 and 5),
    value              smallint check (value between 1 and 5),
    estimate_minutes   int check (estimate_minutes >= 0),
    actual_minutes     int not null default 0,
    start_date         date,
    -- Time model: floating local date/time + IANA zone; UTC instant derived by scheduler when needed.
    due_date           date,
    due_time           time,
    due_tz             text,
    deadline           date,
    recurrence_rrule   text,
    recurrence_mode    text not null default 'calendar' check (recurrence_mode in ('calendar','completion')),
    recurrence_anchor  date,
    recurrence_until   date,
    waiting_for        text,
    delegated_to       text,
    sort_order         bigint not null default 0,
    custom_fields      jsonb not null default '{}'::jsonb,
    completed_at       timestamptz,
    deleted_at         timestamptz,
    archived_at        timestamptz,
    created_by         uuid references users(id),
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now(),
    version            int not null default 1
);
create index tasks_ws_status_idx on tasks(workspace_id, status) where deleted_at is null;
create index tasks_ws_due_idx on tasks(workspace_id, due_date) where deleted_at is null;
create index tasks_parent_idx on tasks(parent_id);
create index tasks_title_trgm on tasks using gin (title gin_trgm_ops);

create table task_tags (
    task_id uuid not null references tasks(id) on delete cascade,
    tag_id  uuid not null references tags(id) on delete cascade,
    primary key (task_id, tag_id)
);

create table checklist_items (
    id         uuid primary key default gen_random_uuid(),
    task_id    uuid not null references tasks(id) on delete cascade,
    text       text not null,
    done       boolean not null default false,
    sort_order int not null default 0
);
create index checklist_task_idx on checklist_items(task_id);

create table task_reminders (
    id             uuid primary key default gen_random_uuid(),
    task_id        uuid not null references tasks(id) on delete cascade,
    offset_minutes int not null check (offset_minutes >= 0),   -- minutes before due
    unique (task_id, offset_minutes)
);

create table task_comments (
    id         uuid primary key default gen_random_uuid(),
    task_id    uuid not null references tasks(id) on delete cascade,
    user_id    uuid not null references users(id),
    body       text not null,
    created_at timestamptz not null default now()
);

create table task_activity (
    id         uuid primary key default gen_random_uuid(),
    task_id    uuid not null references tasks(id) on delete cascade,
    user_id    uuid references users(id),
    action     text not null,
    detail     text,
    created_at timestamptz not null default now()
);
create index task_activity_task_idx on task_activity(task_id, created_at desc);

create table task_completions (
    id         uuid primary key default gen_random_uuid(),
    task_id    uuid not null references tasks(id) on delete cascade,
    user_id    uuid references users(id),
    due_date   date,
    completed_at timestamptz not null default now()
);

create table task_dependencies (
    task_id            uuid not null references tasks(id) on delete cascade,
    blocked_by_task_id uuid not null references tasks(id) on delete cascade,
    primary key (task_id, blocked_by_task_id),
    check (task_id <> blocked_by_task_id)
);

create table task_templates (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    payload      text not null,              -- JSON of the task request
    created_at   timestamptz not null default now()
);

create table inbox_items (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind         text not null default 'task' check (kind in ('task','note','idea','reminder','link','question','shopping','expense','appointment','thought','plan')),
    raw_text     text not null,
    parsed       text,                       -- JSON interpretation shown to the user for correction
    status       text not null default 'pending' check (status in ('pending','processed','dismissed')),
    source       text not null default 'manual',
    created_by   uuid references users(id),
    created_at   timestamptz not null default now(),
    processed_at timestamptz
);
create index inbox_ws_idx on inbox_items(workspace_id, status);
