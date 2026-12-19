-- B6: life-administration modules. Every table carries workspace_id; personal-data tables also carry user_id and are only ever read by their owner
-- (relationships, finance, learning, career, documents). Family and travel are workspace-shared by design.

-- ============ Family (members are plain records, not app users: ADR-019) ============
create table family_members (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name text not null, relation text, birthday date, color text, phone text, notes text,
    emergency boolean not null default false,
    created_at timestamptz not null default now()
);
create table chores (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    title text not null,
    assignee_id uuid references family_members(id) on delete set null,
    rotation uuid[] not null default '{}',                -- member ids, rotated on completion
    every_days int check (every_days > 0),                -- null = one-off
    next_due date, last_done date, notes text,
    archived_at timestamptz,
    created_at timestamptz not null default now()
);
create table chore_logs (
    id uuid primary key default gen_random_uuid(),
    chore_id uuid not null references chores(id) on delete cascade,
    done_on date not null, done_by uuid references family_members(id) on delete set null
);
create table shopping_lists (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name text not null, kind text not null default 'shopping' check (kind in ('shopping','grocery')),
    archived_at timestamptz, created_at timestamptz not null default now()
);
create table shopping_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    list_id uuid not null references shopping_lists(id) on delete cascade,
    name text not null, quantity text, category text, checked boolean not null default false,
    created_at timestamptz not null default now()
);
create table recipes (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    title text not null, servings int, ingredients text, steps text, source_url text, tags text[] not null default '{}',
    created_at timestamptz not null default now()
);
create table meal_plan (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    meal_date date not null, slot text not null default 'dinner' check (slot in ('breakfast','lunch','dinner','snack')),
    title text not null, recipe_id uuid references recipes(id) on delete set null
);
create index meal_plan_idx on meal_plan(workspace_id, meal_date);
-- Household / vehicle / appliance maintenance, warranties and service reminders.
create table maintenance_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind text not null default 'household' check (kind in ('household','vehicle','appliance')),
    name text not null, every_days int check (every_days > 0), last_done date, next_due date, warranty_until date,
    vendor text, notes text, archived_at timestamptz, created_at timestamptz not null default now()
);
create table family_notes (   -- meeting notes, school schedules, activities, appointments (free-form, dated)
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind text not null default 'meeting' check (kind in ('meeting','school','activity','appointment','vacation','document')),
    title text not null, note_date date, member_id uuid references family_members(id) on delete set null, body text,
    created_at timestamptz not null default now()
);

-- ============ Relationships (private to the owner) ============
create table contacts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null, category text not null default 'friend', organization text, email text, phone text,
    birthday date, anniversary date, tags text[] not null default '{}', notes text, gift_ideas text,
    reconnect_every_days int check (reconnect_every_days > 0), last_contacted date,
    archived_at timestamptz, created_at timestamptz not null default now()
);
create index contacts_user_idx on contacts(user_id, workspace_id) where archived_at is null;
create index contacts_trgm on contacts using gin (name gin_trgm_ops);
create table contact_dates (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    contact_id uuid not null references contacts(id) on delete cascade,
    label text not null, on_date date not null, yearly boolean not null default true
);
create table interactions (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    contact_id uuid not null references contacts(id) on delete cascade,
    on_date date not null, kind text not null default 'chat', note text,
    follow_up text, follow_up_due date, follow_up_done boolean not null default false
);
create index interactions_idx on interactions(user_id, contact_id, on_date desc);

-- ============ Finance (private to the owner; numeric money with a currency code; no bank credentials ever) ============
create table fin_accounts (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null, kind text not null default 'bank' check (kind in ('bank','cash','card','investment','property','other_asset','loan','other_liability')),
    currency char(3) not null default 'INR', balance numeric(16,2) not null default 0,   -- loans/liabilities are stored as positive amounts owed
    archived_at timestamptz, created_at timestamptz not null default now()
);
create table fin_transactions (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    account_id uuid references fin_accounts(id) on delete set null,
    txn_date date not null, type text not null check (type in ('income','expense')), amount numeric(16,2) not null check (amount > 0),
    currency char(3) not null default 'INR', category text not null default 'Uncategorised', note text,
    created_at timestamptz not null default now()
);
create index fin_txn_idx on fin_transactions(user_id, workspace_id, txn_date desc);
create table fin_budgets (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    period text not null check (period in ('monthly','annual')), category text not null, amount numeric(16,2) not null check (amount >= 0), currency char(3) not null default 'INR',
    unique (user_id, workspace_id, period, category, currency)
);
-- Bills, EMIs, subscriptions, insurance renewals and tax deadlines share one reminder-capable shape.
create table fin_recurring (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null default 'bill' check (kind in ('bill','emi','subscription','insurance','tax','other')),
    name text not null, amount numeric(16,2) check (amount >= 0), currency char(3) not null default 'INR', category text,
    cycle text not null default 'monthly' check (cycle in ('once','weekly','monthly','quarterly','yearly')),
    next_due date, remind_days_before int not null default 3 check (remind_days_before between 0 and 60),
    active boolean not null default true, notes text, created_at timestamptz not null default now()
);
create table fin_goals (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null default 'savings' check (kind in ('savings','emergency','debt','purchase','wishlist')),
    name text not null, target numeric(16,2) not null check (target >= 0), saved numeric(16,2) not null default 0, currency char(3) not null default 'INR',
    target_date date, notes text, done boolean not null default false, created_at timestamptz not null default now()
);
create table fin_loans (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null, principal numeric(16,2) not null check (principal > 0), annual_rate numeric(6,3) not null default 0 check (annual_rate >= 0),
    tenure_months int not null check (tenure_months > 0), start_date date not null, currency char(3) not null default 'INR', paid_months int not null default 0 check (paid_months >= 0),
    created_at timestamptz not null default now()
);

-- ============ Learning (private) ============
create table learning_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null default 'book' check (kind in ('book','article','video','podcast','course','other')),
    title text not null, author text, url text, status text not null default 'planned' check (status in ('planned','in_progress','done','dropped')),
    progress int not null default 0 check (progress between 0 and 100), highlights text, notes text, exam_date date,
    created_at timestamptz not null default now()
);
create table skills (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null, level smallint not null default 1 check (level between 1 and 5), target_level smallint check (target_level between 1 and 5), roadmap text,
    unique (user_id, workspace_id, name)
);
create table study_sessions (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    item_id uuid references learning_items(id) on delete set null, skill_id uuid references skills(id) on delete set null,
    on_date date not null, minutes int not null check (minutes between 1 and 1440), note text
);
create index study_idx on study_sessions(user_id, on_date);
create table decks (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    name text not null, created_at timestamptz not null default now()
);
create table cards (   -- SM-2 style scheduling
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    deck_id uuid not null references decks(id) on delete cascade,
    front text not null, back text not null,
    due_on date not null default current_date, interval_days int not null default 0, ease numeric(4,2) not null default 2.5, reps int not null default 0, lapses int not null default 0,
    created_at timestamptz not null default now()
);
create index cards_due_idx on cards(user_id, due_on);

-- ============ Career (private; one generic record shape for roadmap, achievements, applications, interview prep, networking, portfolio, certifications) ============
create table career_records (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    kind text not null check (kind in ('roadmap','goal','achievement','application','interview','networking','portfolio','certification','review_prep','resume','reflection','development')),
    title text not null, organization text, status text, on_date date, due_date date, expires_on date, url text, body text,
    created_at timestamptz not null default now()
);
create index career_idx on career_records(user_id, workspace_id, kind);

-- ============ Documents (private; files are encrypted at rest and stored under server-generated names) ============
create table documents (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    title text not null, category text not null default 'other', expires_on date, remind_days_before int not null default 30 check (remind_days_before between 0 and 365),
    tags text[] not null default '{}', notes text, archived_at timestamptz,
    created_at timestamptz not null default now(),
    search tsvector generated always as (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(category,'') || ' ' || coalesce(notes,''))) stored
);
create index documents_search_idx on documents using gin(search);
create table document_files (
    id uuid primary key default gen_random_uuid(),
    document_id uuid not null references documents(id) on delete cascade,
    version int not null, original_name text not null, content_type text not null, size_bytes bigint not null, stored_name uuid not null unique, sha256 text not null,
    uploaded_at timestamptz not null default now(), unique (document_id, version)
);

-- ============ Travel and events (workspace-shared) ============
create table trips (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    kind text not null default 'trip' check (kind in ('trip','event')),
    name text not null, destination text, start_date date, end_date date, timezone text not null default 'UTC',
    budget numeric(16,2) check (budget >= 0), currency char(3) not null default 'INR', status text not null default 'planning' check (status in ('planning','booked','ongoing','done','cancelled')), notes text,
    created_by uuid references users(id) on delete set null, created_at timestamptz not null default now(), check (end_date is null or start_date is null or end_date >= start_date)
);
create table trip_items (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    trip_id uuid not null references trips(id) on delete cascade,
    kind text not null default 'other' check (kind in ('flight','hotel','train','transport','place','booking','schedule','journal','other')),
    title text not null, starts_at timestamptz, ends_at timestamptz, tz text, reference text, details text, cost numeric(16,2) check (cost >= 0),
    remind_minutes int check (remind_minutes between 0 and 20160), sort_order int not null default 0
);
create table trip_checklist (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    trip_id uuid not null references trips(id) on delete cascade,
    kind text not null default 'packing' check (kind in ('packing','checklist','task','prep')),
    text text not null, category text, done boolean not null default false
);
create table trip_expenses (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    trip_id uuid not null references trips(id) on delete cascade,
    spent_on date, category text not null default 'other', amount numeric(16,2) not null check (amount > 0), currency char(3) not null default 'INR', note text
);
create table trip_guests (
    id uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    trip_id uuid not null references trips(id) on delete cascade,
    name text not null, rsvp text not null default 'invited' check (rsvp in ('invited','yes','no','maybe')), notes text
);
