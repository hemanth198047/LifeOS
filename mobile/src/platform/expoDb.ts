import * as SQLite from 'expo-sqlite';
import type { Db } from '../core/types';

export async function openDb(): Promise<Db> {
  const d = await SQLite.openDatabaseAsync('lifeos.db'); await d.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  let depth = 0; let chain: Promise<void> = Promise.resolve();
  return {
    all: (sql, params = []) => d.getAllAsync(sql, params as any) as Promise<any[]>,
    run: async (sql, params = []) => { await d.runAsync(sql, params as any); },
    exec: (sql) => d.execAsync(sql),
    // transactions are serialised so two screens saving at once cannot interleave
    transaction: async (fn) => {
      if (depth > 0) { await fn(); return; }
      const run = chain.then(async () => { depth++; await d.execAsync('BEGIN'); try { await fn(); await d.execAsync('COMMIT'); } catch (e) { await d.execAsync('ROLLBACK'); throw e; } finally { depth--; } });
      chain = run.catch(() => {}); await run;
    },
  };
}
