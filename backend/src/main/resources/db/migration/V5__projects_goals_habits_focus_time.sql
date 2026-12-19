-- ============ Projects ============
create table projects (
    id            uuid primary key default gen_random_uuid(),
    workspace_id  uuid not null references workspaces(id) on delete cascade,
    life_area_id  uuid references life_areas(id) on delete set null,
    name          text not null,
    description   text,
    objectives    text,
    status        text not null default 'active' check (status in ('planning','active','on_hold','completed','cancelled')),
    phase         text,
    start_date    date,
    target_date   date,
    budget        numeric(14,2),
    spent         numeric(14,2) not null default 0,
    estimate_minutes int,
    retrospective text,
    archived_at   timestamptz,
    created_by    uuid references users(id),
    created_at    timestamptz not null default now(),
    updated_at    timestamptz not null default now()
);
create index projects_ws_idx on projects(workspace_id) where archived_at is null;

create table project_tasks (
    project_id uuid not null references projects(id) on delete cascade,
    task_id    uuid not null references tasks(id) on delete cascade,
    primary key (project_id, task_id),
    unique (task_id)            -- a task belongs to at most one project
);

create table project_milestones (
    id          uuid primary key default gen_random_uuid(),
    project_id  uuid not null references projects(id) on delete cascade,
    title       text not null,
    phase       text,
    due_date    date,
    done_at     timestamptz,
    sort_order  int not null default 0
);
create index project_milestones_idx on project_milestones(project_id);

-- Risks, issues, decisions, meeting records, notes in one table keyed by kind.
create table project_entries (
    id          uuid primary key default gen_random_uuid(),
    project_id  uuid not null references projects(id) on delete cascade,
    kind        text not null check (kind in ('risk','issue','decision','meeting','note','deliverable')),
    title       text not null,
    body        text,
    status      text not null default 'open' check (status in ('open','mitigated','resolved','closed')),
    severity    smallint check (severity between 1 and 5),
    entry_date  date not null default current_date,
    created_at  timestamptz not null default now()
);
create index project_entries_idx on project_entries(project_id, kind);

create table project_dependencies (
    project_id            uuid not null references projects(id) on delete cascade,
    depends_on_project_id uuid not null references projects(id) on delete cascade,
    primary key (project_id, depends_on_project_id),
    check (project_id <> depends_on_project_id)
);

-- ============ Goals ============
create table goals (
    id             uuid primary key default gen_random_uuid(),
    workspace_id   uuid not null references workspaces(id) on delete cascade,
    life_area_id   uuid references life_areas(id) on delete set null,
    parent_id      uuid references goals(id) on delete set null,
    title          text not null,
    horizon        text not null default 'annual' check (horizon in ('lifetime','20y','10y','5y','3y','annual','quarterly','monthly','weekly','daily')),
    framework      text not null default 'smart' check (framework in ('smart','okr','simple')),
    purpose        text,
    obstacles      text,
    resources      text,
    completion_criteria text,
    start_value    numeric(16,4),
    target_value   numeric(16,4),
    current_value  numeric(16,4),
    unit           text,
    target_date    date,
    review_frequency text check (review_frequency in ('weekly','monthly','quarterly','yearly')),
    status         text not null default 'active' check (status in ('active','paused','achieved','abandoned')),
    created_at     timestamptz not null default now(),
    updated_at     timestamptz not null default now(),
    completed_at   timestamptz
);
create index goals_ws_idx on goals(workspace_id);

create table goal_links (
    goal_id  uuid not null references goals(id) on delete cascade,
    kind     text not null check (kind in ('task','project','habit')),
    ref_id   uuid not null,
    primary key (goal_id, kind, ref_id)
);
create table goal_milestones (
    id       uuid primary key default gen_random_uuid(),
    goal_id  uuid not null references goals(id) on delete cascade,
    title    text not null,
    due_date date,
    done_at  timestamptz
);
-- Progress journal + history (value changes are recorded here too).
create table goal_updates (
    id         uuid primary key default gen_random_uuid(),
    goal_id    uuid not null references goals(id) on delete cascade,
    note       text,
    value      numeric(16,4),
    created_by uuid references users(id),
    created_at timestamptz not null default now()
);
create index goal_updates_idx on goal_updates(goal_id, created_at desc);

-- ============ Vision ============
create table vision_items (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind         text not null check (kind in ('vision','mission','value','purpose','dream','bucket','quote','legacy','letter','skill','book','experience','travel','milestone')),
    title        text not null,
    body         text,
    image_url    text,
    life_area_id uuid references life_areas(id) on delete set null,
    deliver_on   date,                  -- future letters
    done_at      timestamptz,
    converted_to text,                  -- 'goal:<uuid>' etc., set when turned into something measurable
    sort_order   int not null default 0,
    created_at   timestamptz not null default now()
);
create index vision_ws_idx on vision_items(workspace_id, kind);

-- ============ Habits ============
create table habits (
    id            uuid primary key default gen_random_uuid(),
    workspace_id  uuid not null references workspaces(id) on delete cascade,
    user_id       uuid not null references users(id) on delete cascade,
    life_area_id  uuid references life_areas(id) on delete set null,
    name          text not null,
    description   text,
    direction     text not null default 'build' check (direction in ('build','reduce')),
    measure       text not null default 'binary' check (measure in ('binary','count','duration')),
    unit          text,
    target        numeric(12,2) not null default 1,           -- per completion-period; for 'reduce' this is the maximum
    period        text not null default 'day' check (period in ('day','week','month')),
    times_per_period int not null default 1,                  -- e.g. 3 workouts per week
    schedule_days text,                                       -- 'MO,TU,..' for day-period habits; null = every day
    grp           text,
    stack_after_id uuid references habits(id) on delete set null,
    reminder_time time,
    difficulty    smallint not null default 3 check (difficulty between 1 and 5),
    notes         text,
    archived_at   timestamptz,
    created_at    timestamptz not null default now()
);
create index habits_user_idx on habits(workspace_id, user_id) where archived_at is null;

create table habit_logs (
    habit_id uuid not null references habits(id) on delete cascade,
    log_date date not null,
    value    numeric(12,2) not null default 1,
    note     text,
    primary key (habit_id, log_date)
);
-- Rest days / planned exceptions / vacation (habit_id null = applies to all of the user's habits).
create table habit_pauses (
    id        uuid primary key default gen_random_uuid(),
    user_id   uuid not null references users(id) on delete cascade,
    habit_id  uuid references habits(id) on delete cascade,
    from_date date not null,
    to_date   date not null check (to_date >= from_date),
    reason    text
);
create index habit_pauses_idx on habit_pauses(user_id, from_date, to_date);

-- ============ Routines ============
create table routines (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    name         text not null,
    kind         text not null default 'custom',
    description  text,
    reminder_time time,
    days         text,
    archived_at  timestamptz,
    created_at   timestamptz not null default now()
);
create table routine_steps (
    id           uuid primary key default gen_random_uuid(),
    routine_id   uuid not null references routines(id) on delete cascade,
    title        text not null,
    minutes      int,
    optional     boolean not null default false,
    condition_days text,                  -- conditional step: only on these weekdays ('SA,SU')
    habit_id     uuid references habits(id) on delete set null,   -- completing the step logs the habit
    checklist    text[] not null default '{}',
    sort_order   int not null default 0
);
create index routine_steps_idx on routine_steps(routine_id, sort_order);
create table routine_runs (
    id          uuid primary key default gen_random_uuid(),
    routine_id  uuid not null references routines(id) on delete cascade,
    user_id     uuid not null references users(id) on delete cascade,
    run_date    date not null,
    started_at  timestamptz not null default now(),
    finished_at timestamptz,
    steps_done  int not null default 0,
    steps_total int not null default 0,
    skipped     text[] not null default '{}'
);
create index routine_runs_idx on routine_runs(routine_id, run_date desc);

-- ============ Focus ============
create table focus_sessions (
    id             uuid primary key default gen_random_uuid(),
    workspace_id   uuid not null references workspaces(id) on delete cascade,
    user_id        uuid not null references users(id) on delete cascade,
    task_id        uuid references tasks(id) on delete set null,
    mode           text not null default 'pomodoro' check (mode in ('pomodoro','custom','stopwatch','countdown','deep')),
    planned_minutes int,
    started_at     timestamptz not null default now(),
    ended_at       timestamptz,
    status         text not null default 'running' check (status in ('running','completed','abandoned')),
    interruptions  int not null default 0,
    notes          text
);
create index focus_user_idx on focus_sessions(user_id, started_at desc);
create unique index focus_one_running on focus_sessions(user_id) where status = 'running';
create table focus_distractions (
    id         uuid primary key default gen_random_uuid(),
    session_id uuid not null references focus_sessions(id) on delete cascade,
    note       text not null,
    at         timestamptz not null default now()
);

-- ============ Time tracking ============
create table time_categories (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    color        text not null default '#64748B',
    productive   boolean,                       -- user-defined: true productive, false unproductive, null neutral
    billable_default boolean not null default false,
    weekly_budget_minutes int
);
create unique index time_categories_uq on time_categories(workspace_id, lower(name));

create table time_entries (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    task_id      uuid references tasks(id) on delete set null,
    project_id   uuid references projects(id) on delete set null,
    category_id  uuid references time_categories(id) on delete set null,
    note         text,
    billable     boolean not null default false,
    started_at   timestamptz not null,
    ended_at     timestamptz,                   -- null while the timer runs
    source       text not null default 'manual' check (source in ('manual','timer','focus')),
    created_at   timestamptz not null default now(),
    check (ended_at is null or ended_at > started_at)
);
create index time_entries_user_idx on time_entries(user_id, started_at desc);
create unique index time_one_running on time_entries(user_id) where ended_at is null;
