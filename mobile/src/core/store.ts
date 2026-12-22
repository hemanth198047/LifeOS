import type { Db, Row, Table } from './types';
import { TABLES } from './types';
import { nowIso } from './util';

export type ChangeListener = () => void;
export const LOCAL = 'local';

/**
 * Local database. Works with no server at all (workspace "local"). Every edit is saved locally first and queued in the outbox;
 * the sync engine pushes the queue when there is a server. One pending operation per record (edits are merged).
 */
export class Store {
  private listeners = new Set<ChangeListener>(); private localListeners = new Set<ChangeListener>(); version = 0;
  constructor(public db: Db, private newId: () => string) {}

  subscribe(fn: ChangeListener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  /** Fires only for edits made on this phone (not for data arriving from the server): used to schedule an upload. */
  onLocalChange(fn: ChangeListener) { this.localListeners.add(fn); return () => { this.localListeners.delete(fn); }; }
  private local() { this.localListeners.forEach((l) => l()); }
  notify() { this.version++; this.listeners.forEach((l) => l()); }

  async kvGet(k: string): Promise<string | null> { const r = await this.db.all<{ v: string }>('select v from kv where k = ?', [k]); return r[0]?.v ?? null; }
  async kvSet(k: string, v: string) { await this.db.run('insert into kv(k, v) values (?, ?) on conflict(k) do update set v = excluded.v', [k, v]); }
  async kvDel(k: string) { await this.db.run('delete from kv where k = ?', [k]); }
  async workspaceId() { return (await this.kvGet('workspace_id')) ?? LOCAL; }

  private parse(r: { id: string; data: string; server_updated_at: string | null; dirty: number }): Row { const d = JSON.parse(r.data); return { ...d, id: r.id, _dirty: !!r.dirty, _version: r.server_updated_at }; }

  /** where/order are trusted code strings (use col()); values go through params. */
  async list(tbl: Table, opts: { where?: string; params?: any[]; order?: string; limit?: number } = {}): Promise<Row[]> {
    const ws = await this.workspaceId();
    const sql = `select id, data, server_updated_at, dirty from records where tbl = ? and workspace_id = ? and deleted = 0${opts.where ? ` and (${opts.where})` : ''}${opts.order ? ` order by ${opts.order}` : ''}${opts.limit ? ` limit ${Number(opts.limit)}` : ''}`;
    return (await this.db.all(sql, [tbl, ws, ...(opts.params ?? [])])).map((r) => this.parse(r));
  }
  async get(tbl: Table, id: string): Promise<Row | null> {
    const r = await this.db.all('select id, data, server_updated_at, dirty from records where tbl = ? and id = ? and deleted = 0', [tbl, id]); return r[0] ? this.parse(r[0]) : null;
  }
  async count(tbl: Table, where?: string, params: any[] = []) { const ws = await this.workspaceId(); return (await this.db.all<{ n: number }>(`select count(*) n from records where tbl = ? and workspace_id = ? and deleted = 0${where ? ` and (${where})` : ''}`, [tbl, ws, ...params]))[0].n; }

  async create(tbl: Table, data: Record<string, any>, id?: string): Promise<string> {
    const rid = id ?? this.newId(); const ws = await this.workspaceId(); const now = nowIso(); const clean = strip(data);
    await this.db.transaction(async () => {
      await this.db.run('insert into records(tbl, id, workspace_id, data, server_updated_at, deleted, dirty, local_updated_at) values (?,?,?,?,null,0,1,?)', [tbl, rid, ws, JSON.stringify(clean), now]);
      await this.queue(tbl, rid, 'upsert', null, clean);
    });
    this.notify(); this.local(); return rid;
  }
  async update(tbl: Table, id: string, patch: Record<string, any>) {
    const cur = await this.db.all<{ data: string; server_updated_at: string | null }>('select data, server_updated_at from records where tbl = ? and id = ?', [tbl, id]); if (!cur[0]) return;
    const clean = strip(patch); const merged = { ...JSON.parse(cur[0].data), ...clean };
    await this.db.transaction(async () => {
      await this.db.run('update records set data = ?, dirty = 1, local_updated_at = ? where tbl = ? and id = ?', [JSON.stringify(merged), nowIso(), tbl, id]);
      await this.queue(tbl, id, 'upsert', cur[0].server_updated_at, clean);
    });
    this.notify(); this.local();
  }
  async remove(tbl: Table, id: string) {
    const cur = await this.db.all<{ server_updated_at: string | null }>('select server_updated_at from records where tbl = ? and id = ?', [tbl, id]); if (!cur[0]) return;
    await this.db.transaction(async () => {
      const ob = await this.db.all<{ op: string; base_updated_at: string | null }>('select op, base_updated_at from outbox where tbl = ? and rid = ?', [tbl, id]);
      if (!cur[0].server_updated_at && (!ob[0] || ob[0].op === 'upsert')) { await this.db.run('delete from outbox where tbl = ? and rid = ?', [tbl, id]); await this.db.run('delete from records where tbl = ? and id = ?', [tbl, id]); }   // never reached the server
      else { await this.db.run('update records set deleted = 1, dirty = 1, local_updated_at = ? where tbl = ? and id = ?', [nowIso(), tbl, id]); await this.queue(tbl, id, 'delete', cur[0].server_updated_at, {}); }
    });
    if (tbl === 'tasks' || tbl === 'goals' || tbl === 'notes' || tbl === 'habits' || tbl === 'places' || tbl === 'contacts') await this.dropLinksTo(tbl, id);
    this.notify(); this.local();
  }
  private async dropLinksTo(tbl: Table, id: string) {
    const type = LINK_TYPE[tbl]; if (!type) return;
    for (const l of await this.list('entity_links', { where: `(json_extract(data,'$.from_type') = ? and json_extract(data,'$.from_id') = ?) or (json_extract(data,'$.to_type') = ? and json_extract(data,'$.to_id') = ?)`, params: [type, id, type, id] })) await this.remove('entity_links', l.id);
  }

  /** Coalesce into the single pending operation for this record. */
  private async queue(tbl: Table, rid: string, op: 'upsert' | 'delete', base: string | null, data: Record<string, any>) {
    const ex = await this.db.all<{ op: string; base_updated_at: string | null; data: string }>('select op, base_updated_at, data from outbox where tbl = ? and rid = ?', [tbl, rid]);
    if (!ex[0]) { await this.db.run('insert into outbox(tbl, rid, op, base_updated_at, data) values (?,?,?,?,?)', [tbl, rid, op, base, JSON.stringify(data)]); return; }
    if (op === 'delete') { await this.db.run("update outbox set op = 'delete', data = '{}' where tbl = ? and rid = ?", [tbl, rid]); return; }
    await this.db.run('update outbox set data = ? where tbl = ? and rid = ?', [JSON.stringify({ ...JSON.parse(ex[0].data), ...data }), tbl, rid]);
  }

  async pendingCount() { return (await this.db.all<{ n: number }>('select count(*) n from outbox'))[0].n; }
  async log(kind: string, message: string) { await this.db.run('insert into sync_log(at, kind, message) values (?,?,?)', [nowIso(), kind, message.slice(0, 300)]); await this.db.run('delete from sync_log where id <= (select max(id) - 200 from sync_log)'); }
  async recentLog(n = 20) { return this.db.all<{ at: string; kind: string; message: string }>('select at, kind, message from sync_log order by id desc limit ?', [n]); }

  /** Apply one change from the server. Deletions always win; edits waiting in the outbox are kept (they are reconciled on the next push). */
  async applyServer(tbl: string, id: string, deleted: boolean, updatedAt: string, data: Record<string, any>, hardDelete = false) {
    if (!(TABLES as string[]).includes(tbl)) return;
    const ws = await this.workspaceId(); const ex = await this.db.all<{ dirty: number }>('select dirty from records where tbl = ? and id = ?', [tbl, id]);
    if (deleted) {
      await this.db.run('delete from outbox where tbl = ? and rid = ?', [tbl, id]);
      if (hardDelete || !ex[0]) { await this.db.run('delete from records where tbl = ? and id = ?', [tbl, id]); }
      else await this.db.run('update records set deleted = 1, dirty = 0, server_updated_at = ? where tbl = ? and id = ?', [updatedAt, tbl, id]);
      return;
    }
    if (ex[0]?.dirty) return;
    const json = JSON.stringify(strip(data));
    if (ex[0]) await this.db.run('update records set data = ?, server_updated_at = ?, deleted = 0, dirty = 0 where tbl = ? and id = ?', [json, updatedAt, tbl, id]);
    else await this.db.run('insert into records(tbl, id, workspace_id, data, server_updated_at, deleted, dirty, local_updated_at) values (?,?,?,?,?,0,0,?)', [tbl, id, ws, json, updatedAt, nowIso()]);
  }

  /** First sign-in: everything made offline in the local workspace moves into the chosen server workspace and is queued for upload. */
  async adoptLocal(workspaceId: string) {
    await this.db.transaction(async () => {
      for (const t of TABLES) for (const r of await this.db.all<{ id: string; data: string; deleted: number }>("select id, data, deleted from records where tbl = ? and workspace_id = ? order by local_updated_at", [t, LOCAL])) {
        if (r.deleted) { await this.db.run('delete from records where tbl = ? and id = ?', [t, r.id]); await this.db.run('delete from outbox where tbl = ? and rid = ?', [t, r.id]); continue; }
        await this.db.run('update records set workspace_id = ?, dirty = 1 where tbl = ? and id = ?', [workspaceId, t, r.id]);
        await this.db.run('insert into outbox(tbl, rid, op, base_updated_at, data) values (?,?,?,?,?) on conflict(tbl, rid) do update set op = excluded.op, data = excluded.data', [t, r.id, 'upsert', null, r.data]);
      }
      await this.kvSet('workspace_id', workspaceId);
    });
    this.notify();
  }
  /** Sign-out keeps the data on the phone: it simply becomes local-only again (unsynced edits stay queued as local). */
  async detach() {
    await this.db.transaction(async () => {
      await this.db.run("update records set workspace_id = ?, server_updated_at = null, dirty = 0 where workspace_id <> ?", [LOCAL, LOCAL]);
      await this.db.run('delete from outbox'); await this.kvDel('workspace_id'); await this.kvDel('cursors');
    });
    this.notify();
  }
  /** Removes everything about the person from this phone, before someone else uses it. Only the server address stays. */
  async wipe() {
    await this.db.transaction(async () => {
      for (const t of ['records', 'outbox', 'sync_log']) await this.db.run(`delete from ${t}`);
      await this.db.run("delete from kv where k <> 'server_url'");
    });
    this.notify();
  }
}

/** Sync-private fields never stored as record data. */
function strip(d: Record<string, any>) { const o: Record<string, any> = {}; for (const [k, v] of Object.entries(d)) if (!k.startsWith('_') && k !== 'id') o[k] = v; return o; }
export const LINK_TYPE: Partial<Record<Table, string>> = { tasks: 'task', goals: 'goal', notes: 'note', habits: 'habit', places: 'place', contacts: 'contact' };
export const TABLE_OF_TYPE: Record<string, Table> = { task: 'tasks', goal: 'goals', note: 'notes', habit: 'habits', place: 'places', contact: 'contacts' };
export const col = (name: string) => `json_extract(data, '$.${name}')`;
