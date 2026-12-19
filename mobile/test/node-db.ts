import { DatabaseSync } from 'node:sqlite';
import type { Db } from '../src/core/types';

/** Same Db interface as the phone's expo-sqlite adapter, backed by Node's built-in SQLite (used only by tests). */
export function nodeDb(file = ':memory:'): Db {
  const db = new DatabaseSync(file); let depth = 0;
  return {
    async all(sql, params = []) { return db.prepare(sql).all(...params) as any[]; },
    async run(sql, params = []) { db.prepare(sql).run(...params); },
    async exec(sql) { db.exec(sql); },
    async transaction(fn) { if (depth++ === 0) db.exec('begin'); try { await fn(); if (--depth === 0) db.exec('commit'); } catch (e) { if (--depth === 0) db.exec('rollback'); throw e; } },
  };
}
