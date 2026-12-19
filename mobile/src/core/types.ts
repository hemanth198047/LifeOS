/** Storage and network are injected so the sync core runs unchanged on a phone (expo-sqlite) and in Node tests (node:sqlite). */
export interface Db {
  all<T = any>(sql: string, params?: any[]): Promise<T[]>;
  run(sql: string, params?: any[]): Promise<void>;
  exec(sql: string): Promise<void>;
  transaction(fn: () => Promise<void>): Promise<void>;
}
export interface Secrets { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void>; del(key: string): Promise<void>; }
export type Row = { id: string; [k: string]: any };
export type Table = 'tasks' | 'notes' | 'goals' | 'habits' | 'habit_logs' | 'inbox_items' | 'places' | 'contacts' | 'entity_links';
export const TABLES: Table[] = ['places', 'contacts', 'goals', 'tasks', 'notes', 'habits', 'habit_logs', 'inbox_items', 'entity_links'];
export type Role = 'who' | 'what' | 'when' | 'where' | 'why' | 'how' | 'related';
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
