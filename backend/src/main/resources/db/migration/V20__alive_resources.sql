-- ALIVE A9: personal learning library (links and metadata only, never copies) and a search cache.
create table library_items (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references users(id) on delete cascade,
    title text not null check (char_length(title) between 1 and 300),
    creator text, source text not null default 'manual',
    resource_type text not null default 'article' check (resource_type in ('article','paper','book','video','course','interactive','notes','other')),
    url text not null check (char_length(url) <= 1000),
    description text, language text, published text,
    access text not null default 'unknown' check (access in ('free','open','free_read','free_registration','preview','paid','unknown')),
    license text, difficulty text check (difficulty in ('beginner','intermediate','advanced')),
    duration_min int check (duration_min is null or duration_min > 0),
    list_kind text not null default 'reading' check (list_kind in ('reading','watch','listen','course','reference')),
    status text not null default 'saved' check (status in ('saved','in_progress','done')),
    rating int check (rating between 1 and 5),
    notes text check (notes is null or char_length(notes) <= 4000),
    tags text[] not null default '{}', favourite boolean not null default false,
    node_id uuid references curriculum_nodes(id) on delete set null,
    review_on date,
    verification text not null default 'unverified' check (verification in ('unverified','ok','flagged')),
    verified_at timestamptz, verify_note text,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
    unique (user_id, url)
);
create index library_user_idx on library_items(user_id, list_kind, status);
create table resource_search_cache (
    cache_key text primary key, payload jsonb not null, fetched_at timestamptz not null default now()
);
