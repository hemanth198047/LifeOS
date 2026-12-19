-- B6S: story layer (ADR-020). Who / What / When / Where / Why / How, plus typed links between any two records.
create table places (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    name         text not null,
    kind         text not null default 'other' check (kind in ('home','work','school','shop','venue','travel','health','outdoors','other')),
    address      text,
    notes        text,
    created_at   timestamptz not null default now()
);
create index places_ws_idx on places(workspace_id);

-- role = what the TARGET is to the SOURCE in the story (who it involves, why it exists, how it is done, ...).
create table entity_links (
    id           uuid primary key default gen_random_uuid(),
    workspace_id uuid not null references workspaces(id) on delete cascade,
    created_by   uuid not null references users(id) on delete cascade,
    from_type    text not null,
    from_id      uuid not null,
    to_type      text not null,
    to_id        uuid not null,
    role         text not null default 'related' check (role in ('who','what','when','where','why','how','related')),
    note         text,
    private      boolean not null default false,       -- true when either end is personal data: only the creator ever sees the link
    created_at   timestamptz not null default now(),
    check (not (from_type = to_type and from_id = to_id)),
    unique (workspace_id, created_by, from_type, from_id, to_type, to_id, role)
);
create index entity_links_from_idx on entity_links(workspace_id, from_type, from_id);
create index entity_links_to_idx on entity_links(workspace_id, to_type, to_id);
