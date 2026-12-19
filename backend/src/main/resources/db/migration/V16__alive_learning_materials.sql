-- ALIVE A5: saved explanations / generated study materials (private to the user)
create table learning_materials (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    node_id uuid references curriculum_nodes(id) on delete set null,
    kind text not null check (kind in ('explanation','teachback','questions','summary','cheatsheet')),
    title text not null,
    body text not null,
    level text,
    created_at timestamptz not null default now()
);
create index learning_materials_user on learning_materials(user_id, created_at desc);

-- questions can also come from the exact arithmetic generator
alter table questions drop constraint questions_source_check;
alter table questions add constraint questions_source_check check (source in ('starter','user','ai','generated'));
