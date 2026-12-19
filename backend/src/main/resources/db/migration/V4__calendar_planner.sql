create table calendars (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    color        text not null default '#4F46E5',
    kind         text not null default 'personal' check (kind in ('personal','work','holiday','birthday','anniversary','imported')),
    visible      boolean not null default true,
    created_at   timestamptz not null default now()
);
create index calendars_ws_idx on calendars(workspace_id);

create table events (
    id               uuid primary key default gen_random_uuid(),
    workspace_id     uuid not null references workspaces(id) on delete cascade,
    calendar_id      uuid not null references calendars(id) on delete cascade,
    title            text not null,
    description      text,
    location         text,
    meeting_url      text,
    all_day          boolean not null default false,
    -- timed events: absolute instants + IANA zone (recurrence is expanded in that zone, so DST is handled)
    start_at         timestamptz,
    end_at           timestamptz,
    tz               text,
    -- all-day events: floating dates, end exclusive (iCalendar semantics)
    start_date       date,
    end_date         date,
    rrule            text,
    busy             boolean not null default true,
    locked           boolean not null default false,
    travel_minutes   int not null default 0 check (travel_minutes >= 0),
    ics_uid          text,
    import_batch     uuid,
    created_by       uuid references users(id),
    created_at       timestamptz not null default now(),
    updated_at       timestamptz not null default now(),
    deleted_at       timestamptz,
    check ((all_day and start_date is not null and end_date is not null) or (not all_day and start_at is not null and end_at is not null and tz is not null))
);
create index events_ws_time_idx on events(workspace_id, start_at) where deleted_at is null;
create index events_ws_date_idx on events(workspace_id, start_date) where deleted_at is null;
create unique index events_ics_uid_uq on events(workspace_id, ics_uid) where ics_uid is not null and deleted_at is null;

create table event_exceptions (
    event_id        uuid not null references events(id) on delete cascade,
    occurrence_date date not null,           -- local date (in event tz) of the cancelled occurrence
    primary key (event_id, occurrence_date)
);

create table event_reminders (
    event_id       uuid not null references events(id) on delete cascade,
    offset_minutes int not null check (offset_minutes >= 0),
    primary key (event_id, offset_minutes)
);

create table time_blocks (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id      uuid not null references users(id) on delete cascade,
    task_id      uuid references tasks(id) on delete cascade,
    title        text not null,
    start_at     timestamptz not null,
    end_at       timestamptz not null check (end_at > start_at),
    locked       boolean not null default false,
    source       text not null default 'manual' check (source in ('manual','auto')),
    plan_batch   uuid,
    reason       text,
    created_at   timestamptz not null default now()
);
create index time_blocks_ws_time_idx on time_blocks(workspace_id, user_id, start_at);

create table planning_prefs (
    user_id                  uuid primary key references users(id) on delete cascade,
    working_days             text not null default 'MO,TU,WE,TH,FR',
    work_start               time not null default '09:00',
    work_end                 time not null default '18:00',
    lunch_start              time not null default '13:00',
    lunch_minutes            int not null default 45,
    buffer_minutes           int not null default 10,       -- gap kept around events and between blocks
    max_focus_block_minutes  int not null default 90,
    max_consecutive_meetings int not null default 3,
    no_meetings_after        time,
    evening_start            time,                          -- when set, tasks are never auto-scheduled after this (protected family time)
    hard_tasks_morning       boolean not null default true,
    quiet_start              time,
    quiet_end                time,
    timezone                 text not null default 'UTC',
    country                  text,                          -- ISO code for regional holidays
    default_estimate_minutes int not null default 30
);

create table daily_notes (
    user_id      uuid not null references users(id) on delete cascade,
    workspace_id uuid not null references workspaces(id) on delete cascade,
    plan_date    date not null,
    intention    text,
    gratitude    text,
    accomplishments text,
    reflection   text,
    shutdown_at  timestamptz,
    primary key (user_id, workspace_id, plan_date)
);

create table notifications (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references users(id) on delete cascade,
    workspace_id  uuid references workspaces(id) on delete cascade,
    kind          text not null,
    title         text not null,
    body          text,
    ref_type      text,
    ref_id        uuid,
    fire_at       timestamptz not null,
    dedupe_key    text not null,
    snoozed_until timestamptz,
    read_at       timestamptz,
    created_at    timestamptz not null default now()
);
-- One notification per logical reminder, no matter how many app instances/devices run the job.
create unique index notifications_dedupe_uq on notifications(user_id, dedupe_key);
create index notifications_user_idx on notifications(user_id, read_at, fire_at desc);
