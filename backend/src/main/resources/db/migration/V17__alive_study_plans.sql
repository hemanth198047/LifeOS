-- ALIVE A6: personalised study plans (deterministic engine), plan items and plan versions
create table study_plans (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    curriculum_id uuid not null references curricula(id) on delete cascade,
    title text not null,
    scenario text not null check (scenario in ('comfortable','balanced','intensive','exam','recovery','custom')),
    horizon text not null,
    start_date date not null,
    end_date date not null,
    exam_date date,
    weekday_minutes int not null check (weekday_minutes between 15 and 480),
    weekend_minutes int not null check (weekend_minutes between 0 and 480),
    rest_days int[] not null default '{}',
    blocked_dates date[] not null default '{}',
    factor real not null check (factor between 0.2 and 0.9),
    extra_revision boolean not null default false,
    version int not null default 1,
    status text not null default 'active' check (status in ('active','archived')),
    coverage real,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create index study_plans_user on study_plans(user_id, status);
create table study_plan_items (
    id uuid primary key default gen_random_uuid(),
    plan_id uuid not null references study_plans(id) on delete cascade,
    node_id uuid not null references curriculum_nodes(id) on delete cascade,
    item_date date not null,
    minutes int not null check (minutes between 5 and 240),
    kind text not null check (kind in ('learn','practice','revise','mock')),
    status text not null default 'planned' check (status in ('planned','done','skipped','missed')),
    created_at timestamptz not null default now()
);
create index study_plan_items_plan on study_plan_items(plan_id, item_date);
create table study_plan_versions (
    id uuid primary key default gen_random_uuid(),
    plan_id uuid not null references study_plans(id) on delete cascade,
    version int not null,
    reason text not null,
    summary text not null,
    created_at timestamptz not null default now()
);
