-- B11: mobile sync. Every synced row carries a server-assigned change time (microsecond, set by trigger); hard deletes leave a tombstone.
alter table habits       add column updated_at timestamptz not null default clock_timestamp();
alter table habit_logs   add column updated_at timestamptz not null default clock_timestamp();
alter table inbox_items  add column updated_at timestamptz not null default clock_timestamp();
alter table places       add column updated_at timestamptz not null default clock_timestamp();
alter table contacts     add column updated_at timestamptz not null default clock_timestamp();
alter table entity_links add column updated_at timestamptz not null default clock_timestamp();

create function sync_touch() returns trigger language plpgsql as $$ begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger tasks_sync_touch        before insert or update on tasks        for each row execute function sync_touch();
create trigger notes_sync_touch        before insert or update on notes        for each row execute function sync_touch();
create trigger goals_sync_touch        before insert or update on goals        for each row execute function sync_touch();
create trigger habits_sync_touch       before insert or update on habits       for each row execute function sync_touch();
create trigger habit_logs_sync_touch   before insert or update on habit_logs   for each row execute function sync_touch();
create trigger inbox_items_sync_touch  before insert or update on inbox_items  for each row execute function sync_touch();
create trigger places_sync_touch       before insert or update on places       for each row execute function sync_touch();
create trigger contacts_sync_touch     before insert or update on contacts     for each row execute function sync_touch();
create trigger entity_links_sync_touch before insert or update on entity_links for each row execute function sync_touch();

create table sync_tombstones (
    id           bigserial primary key,
    workspace_id uuid not null,
    tbl          text not null,
    record_id    text not null,
    deleted_at   timestamptz not null default clock_timestamp()
);
create index sync_tombstones_idx on sync_tombstones(workspace_id, deleted_at);

create function sync_tomb() returns trigger language plpgsql as $$
begin insert into sync_tombstones(workspace_id, tbl, record_id) values (old.workspace_id, tg_table_name, old.id::text); return old; end $$;
create function sync_tomb_habit_log() returns trigger language plpgsql as $$
declare ws uuid;
begin select workspace_id into ws from habits where id = old.habit_id;
  if ws is not null then insert into sync_tombstones(workspace_id, tbl, record_id) values (ws, 'habit_logs', old.habit_id::text || '|' || old.log_date::text); end if;
  return old; end $$;
create trigger tasks_tomb        after delete on tasks        for each row execute function sync_tomb();
create trigger notes_tomb        after delete on notes        for each row execute function sync_tomb();
create trigger goals_tomb        after delete on goals        for each row execute function sync_tomb();
create trigger habits_tomb       after delete on habits       for each row execute function sync_tomb();
create trigger inbox_items_tomb  after delete on inbox_items  for each row execute function sync_tomb();
create trigger places_tomb       after delete on places       for each row execute function sync_tomb();
create trigger contacts_tomb     after delete on contacts     for each row execute function sync_tomb();
create trigger entity_links_tomb after delete on entity_links for each row execute function sync_tomb();
create trigger habit_logs_tomb   after delete on habit_logs   for each row execute function sync_tomb_habit_log();
create index habits_sync_idx on habits(workspace_id, updated_at);
create index inbox_sync_idx on inbox_items(workspace_id, updated_at);
create index places_sync_idx on places(workspace_id, updated_at);
create index contacts_sync_idx on contacts(workspace_id, updated_at);
create index links_sync_idx on entity_links(workspace_id, updated_at);
create index tasks_sync_idx on tasks(workspace_id, updated_at);
create index notes_sync_idx on notes(workspace_id, updated_at);
create index goals_sync_idx on goals(workspace_id, updated_at);
