import type { Role, Row } from './types';
import { Store, TABLE_OF_TYPE, col } from './store';

export type StoryItem = { type: string; id: string; title: string; note?: string; linkId?: string; date?: string | null };
export type Story = Record<Role, StoryItem[]>;
const reverse = (r: Role): Role => (r === 'why' ? 'what' : r === 'how' ? 'what' : r === 'what' ? 'why' : r);
export const ROLE_HELP: Record<Role, string> = { who: 'People involved', what: 'The work and things', when: 'Dates and timing', where: 'Places', why: 'Goals and purpose', how: 'Projects, routines and methods', related: 'Related' };
export const DEFAULT_ROLE: Record<string, Role> = { contact: 'who', place: 'where', goal: 'why', habit: 'how', task: 'related', note: 'related' };
const titleOf = (r: Row) => r.title ?? r.name ?? r.raw_text ?? '(untitled)';
const dateOf = (type: string, r: Row) => (type === 'task' ? r.due_date : type === 'goal' ? r.target_date : type === 'note' ? r.note_date : type === 'contact' ? r.birthday : null) ?? null;

/** Who/What/When/Where/Why/How of one record, built from the links stored on the phone (same model as the web app). */
export async function buildStory(store: Store, type: string, id: string): Promise<Story> {
  const s: Story = { who: [], what: [], when: [], where: [], why: [], how: [], related: [] };
  const links = await store.list('entity_links', { where: `(${col('from_type')} = ? and ${col('from_id')} = ?) or (${col('to_type')} = ? and ${col('to_id')} = ?)`, params: [type, id, type, id] });
  const seen = new Set<string>();
  for (const l of links) {
    const out = l.from_type === type && l.from_id === id; const ot = out ? l.to_type : l.from_type; const oid = out ? l.to_id : l.from_id; const role = out ? (l.role as Role) : reverse(l.role as Role);
    const tbl = TABLE_OF_TYPE[ot]; if (!tbl) continue; const rec = await store.get(tbl, oid); if (!rec) continue;
    const key = `${ot}:${oid}:${role}`; if (seen.has(key)) continue; seen.add(key);
    s[role].push({ type: ot, id: oid, title: titleOf(rec), note: l.note ?? undefined, linkId: l.id, date: dateOf(ot, rec) });
  }
  const self = await store.get(TABLE_OF_TYPE[type], id); const d = self ? dateOf(type, self) : null; if (d) s.when.unshift({ type: 'date', id: 'self', title: d, date: d });
  return s;
}
export function missing(s: Story): Role[] { return (['who', 'what', 'when', 'where', 'why', 'how'] as Role[]).filter((r) => s[r].length === 0); }
