import type { ApiError as _A, Secrets } from './types';
import { ApiError } from './types';
import { Store } from './store';

export interface Api { post<T = any>(path: string, body: any): Promise<T>; }
export type SyncResult = { pushed: number; pulled: number; conflicts: number; rejected: number; skipped?: string };

/**
 * Push local edits, then pull server changes. Safe to run any time, any number of times: changes are idempotent and the server
 * has the last word (a conflicting edit is replaced by the server version and noted in the log).
 */
export class Syncer {
  running = false;
  constructor(private store: Store, private api: Api) {}

  /** True while a sync is in progress. */
  get busy() { return this.running; }

  async run(): Promise<SyncResult> {
    const res: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, rejected: 0 };
    const ws = await this.store.workspaceId(); if (ws === 'local') return { ...res, skipped: 'not signed in' };
    if (this.running) return { ...res, skipped: 'already syncing' }; this.running = true;
    try { await this.push(ws, res); await this.pull(ws, res); await this.store.kvSet('last_sync', new Date().toISOString()); await this.store.kvDel('last_error'); }
    catch (e: any) { await this.store.kvSet('last_error', e?.message ?? 'Sync failed'); throw e; }
    finally { this.running = false; this.store.notify(); }
    return res;
  }

  private async push(ws: string, res: SyncResult) {
    for (let guard = 0; guard < 200; guard++) {
      const rows = await this.store.db.all<{ seq: number; tbl: string; rid: string; op: string; base_updated_at: string | null; data: string }>('select * from outbox order by seq limit 100');
      if (!rows.length) return;
      const out = await this.api.post<{ results: any[] }>(`/workspaces/${ws}/sync/push`, { changes: rows.map((r) => ({ table: r.tbl, id: r.rid, op: r.op, base_updated_at: r.base_updated_at, data: JSON.parse(r.data) })) });
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], x = out.results[i]; if (!x) continue;
        const cur = await this.store.db.all<{ op: string; data: string }>('select op, data from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]);
        const unchanged = cur[0] && cur[0].op === r.op && cur[0].data === r.data;
        if (x.status === 'applied') {
          res.pushed++;
          if (r.op === 'delete') { if (unchanged) { await this.store.db.run('delete from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]); await this.store.db.run('delete from records where tbl = ? and id = ?', [r.tbl, r.rid]); } }
          else if (unchanged) { await this.store.db.run('delete from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]); await this.store.db.run('update records set server_updated_at = ?, dirty = 0 where tbl = ? and id = ?', [x.updated_at ?? null, r.tbl, r.rid]); }
          else if (cur[0]) { await this.store.db.run('update outbox set base_updated_at = ? where tbl = ? and rid = ?', [x.updated_at ?? null, r.tbl, r.rid]); await this.store.db.run('update records set server_updated_at = ? where tbl = ? and id = ?', [x.updated_at ?? null, r.tbl, r.rid]); }
        } else if (x.status === 'conflict') {
          res.conflicts++; await this.store.db.run('delete from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]);
          const title = (() => { try { const d = JSON.parse(r.data); return d.title ?? d.name ?? ''; } catch { return ''; } })();
          await this.store.log('conflict', `${r.tbl} ${title}: changed elsewhere first, the newer server version was kept`);
          if (x.deleted || !x.server) await this.store.applyServer(r.tbl, r.rid, true, x.updated_at ?? '', {}, true);
          else { await this.store.db.run('update records set dirty = 0 where tbl = ? and id = ?', [r.tbl, r.rid]); await this.store.applyServer(r.tbl, r.rid, false, x.updated_at, x.server); }
        } else if (x.status === 'duplicate') {
          await this.store.db.run('delete from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]); await this.store.db.run('delete from records where tbl = ? and id = ?', [r.tbl, r.rid]);
        } else {
          res.rejected++; await this.store.db.run('delete from outbox where tbl = ? and rid = ?', [r.tbl, r.rid]); await this.store.db.run('update records set dirty = 0 where tbl = ? and id = ?', [r.tbl, r.rid]);
          await this.store.log('rejected', `${r.tbl}: ${x.error ?? 'not accepted by the server'}`);
        }
      }
      if (rows.length < 100) { const left = await this.store.pendingCount(); if (!left) return; }
    }
  }

  private async pull(ws: string, res: SyncResult) {
    let cursors: Record<string, any> = JSON.parse((await this.store.kvGet('cursors')) ?? '{}'); let first = true;
    for (let page = 0; page < 200; page++) {
      const out = await this.api.post<{ changes: any[]; cursors: Record<string, any>; hasMore: boolean }>(`/workspaces/${ws}/sync/pull`, { cursors, overlap: first }); first = false;
      await this.store.db.transaction(async () => {
        for (const c of out.changes) { await this.store.applyServer(c.table, c.id, !!c.deleted, c.updated_at, c.data ?? {}, c.deleted && !c.data?.id && Object.keys(c.data ?? {}).length === 0); res.pulled++; }
      });
      cursors = out.cursors; await this.store.kvSet('cursors', JSON.stringify(cursors));
      if (!out.hasMore) return;
    }
  }
}
export { ApiError };
export type { Secrets };
