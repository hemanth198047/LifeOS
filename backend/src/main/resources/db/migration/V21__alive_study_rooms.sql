-- ALIVE A10: study rooms, group study, shared notes and board, moderation. Polling transport (no websockets yet).
create table study_rooms (
    id uuid primary key default gen_random_uuid(),
    owner_id uuid not null references users(id) on delete cascade,
    name text not null check (char_length(name) between 1 and 80),
    kind text not null default 'group' check (kind in ('individual','ai_costudent','ai_teacher','revision','exam','group','focus','discussion','problem')),
    topic text check (topic is null or char_length(topic) <= 200),
    objective text check (objective is null or char_length(objective) <= 500),
    node_id uuid references curriculum_nodes(id) on delete set null,
    join_code text not null unique,
    silent boolean not null default false,
    ai_enabled boolean not null default true,
    max_members int not null default 8 check (max_members between 1 and 12),
    starts_at timestamptz,
    status text not null default 'open' check (status in ('open','closed')),
    timer_started_at timestamptz, timer_minutes int check (timer_minutes is null or timer_minutes between 1 and 180), timer_kind text check (timer_kind in ('focus','break')),
    turn_order uuid[] , turn_index int not null default 0, turns_on boolean not null default false,
    created_at timestamptz not null default now(), closed_at timestamptz
);
create table room_members (
    room_id uuid not null references study_rooms(id) on delete cascade,
    user_id uuid not null references users(id) on delete cascade,
    role text not null default 'member' check (role in ('owner','moderator','member')),
    status text not null default 'active' check (status in ('active','pending','muted','removed','left')),
    joined_at timestamptz not null default now(),
    primary key (room_id, user_id)
);
create index room_members_user_idx on room_members(user_id, status);
create table room_messages (
    id uuid primary key default gen_random_uuid(),
    room_id uuid not null references study_rooms(id) on delete cascade,
    user_id uuid references users(id) on delete set null,
    kind text not null default 'user' check (kind in ('user','question','ai','system')),
    body text not null check (char_length(body) between 1 and 3000),
    deleted boolean not null default false,
    created_at timestamptz not null default now()
);
create index room_messages_idx on room_messages(room_id, created_at);
create table room_notes (room_id uuid primary key references study_rooms(id) on delete cascade, body text not null default '' check (char_length(body) <= 20000), version int not null default 0, updated_by uuid references users(id) on delete set null, updated_at timestamptz not null default now());
create table room_cards (
    id uuid primary key default gen_random_uuid(), room_id uuid not null references study_rooms(id) on delete cascade, user_id uuid references users(id) on delete set null,
    text text not null check (char_length(text) between 1 and 280), color text not null default 'yellow' check (color in ('yellow','blue','green','pink')), created_at timestamptz not null default now()
);
create table room_goals (id uuid primary key default gen_random_uuid(), room_id uuid not null references study_rooms(id) on delete cascade, text text not null check (char_length(text) between 1 and 200), done boolean not null default false, created_at timestamptz not null default now());
create table room_resources (id uuid primary key default gen_random_uuid(), room_id uuid not null references study_rooms(id) on delete cascade, user_id uuid references users(id) on delete set null, title text not null check (char_length(title) <= 200), url text not null check (char_length(url) <= 1000), created_at timestamptz not null default now(), unique (room_id, url));
create table user_blocks (blocker_id uuid not null references users(id) on delete cascade, blocked_id uuid not null references users(id) on delete cascade, created_at timestamptz not null default now(), primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id));
create table room_reports (id uuid primary key default gen_random_uuid(), room_id uuid not null references study_rooms(id) on delete cascade, reporter_id uuid not null references users(id) on delete cascade, target_user_id uuid references users(id) on delete set null, message_id uuid, reason text not null check (reason in ('bullying','unsafe','personal_info','spam','inappropriate','other')), detail text check (detail is null or char_length(detail) <= 500), status text not null default 'open' check (status in ('open','reviewed')), created_at timestamptz not null default now());
