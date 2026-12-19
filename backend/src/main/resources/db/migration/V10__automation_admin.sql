-- B7b/B8/B9: automation rules, webhooks, instance admin, account disable.
alter table users add column is_admin boolean not null default false;
alter table users add column disabled_at timestamptz;
update users set is_admin = true where id = (select id from users order by created_at limit 1);

create table automation_rules (
    id              uuid primary key default gen_random_uuid(),
    workspace_id    uuid not null references workspaces(id) on delete cascade,
    name            text not null,
    trigger         text not null check (trigger in ('task_created','task_completed','task_overdue')),
    conditions      jsonb not null default '{}'::jsonb,       -- {"priorityMin": 0-4, "lifeAreaId": uuid}
    action          text not null check (action in ('create_task','notify','webhook')),
    params          jsonb not null default '{}'::jsonb,       -- create_task {title}, notify {message}, webhook {url}
    enabled         boolean not null default true,
    last_checked_at timestamptz not null default now(),
    created_by      uuid references users(id),
    created_at      timestamptz not null default now()
);
create index automation_rules_ws_idx on automation_rules(workspace_id);

-- One row per (rule, record): guarantees each rule fires at most once per task and gives a visible history.
create table automation_runs (
    id         uuid primary key default gen_random_uuid(),
    rule_id    uuid not null references automation_rules(id) on delete cascade,
    subject_id uuid not null,
    ok         boolean not null,
    message    text,
    created_at timestamptz not null default now(),
    unique (rule_id, subject_id)
);
