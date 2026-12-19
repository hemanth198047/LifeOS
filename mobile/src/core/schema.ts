import type { Db } from './types';

export async function migrate(db: Db) {
  await db.exec(`
    create table if not exists records (
      tbl text not null, id text not null, workspace_id text not null, data text not null,
      server_updated_at text, deleted integer not null default 0, dirty integer not null default 0, local_updated_at text not null,
      primary key (tbl, id));
    create index if not exists records_tbl_idx on records (tbl, workspace_id, deleted);
    create table if not exists outbox (
      seq integer primary key autoincrement, tbl text not null, rid text not null, op text not null,
      base_updated_at text, data text not null default '{}', unique (tbl, rid));
    create table if not exists kv (k text primary key, v text);
    create table if not exists sync_log (id integer primary key autoincrement, at text not null, kind text not null, message text not null);
  `);
}
