/** "Needs attention": one list made from tasks, bills, documents and family dates. Pure, so it can be tested. */
import { addDays } from './util';
export type Item = { key: string; id: string; kind: 'task' | 'bill' | 'document' | 'birthday' | 'chore' | 'upkeep' | 'inbox'; tag: string; title: string; meta: string; on: string };
export type Sources = { tasks?: any[]; bills?: any[]; documents?: any[]; birthdays?: any[]; chores?: any[]; maintenance?: any[]; inbox?: number };

const days = (from: string, to: string) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
export const when = (today: string, on: string) => { const d = days(today, on); return d < -1 ? `${-d} days late` : d === -1 ? '1 day late' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days`; };
/** The next time a birthday comes round, today included. */
export const nextBirthday = (today: string, birthday: string) => { const md = birthday.slice(4) === '-02-29' ? '-02-28' : birthday.slice(4, 10); const y = Number(today.slice(0, 4)); const on = `${y}${md}`; return on >= today ? on : `${y + 1}${md}`; };

export function buildAttention(src: Sources, today: string): { now: Item[]; soon: Item[] } {
  const all: Item[] = [];
  const add = (kind: Item['kind'], id: string, tag: string, title: string, on: string, meta = when(today, on)) => all.push({ key: `${kind}:${id}`, id, kind, tag, title, on, meta });
  for (const t of src.tasks ?? []) if (t.due_date && t.due_date <= today) add('task', t.id, 'TASK', t.title, t.due_date);
  for (const b of src.bills ?? []) if (b.nextDue && b.nextDue <= addDays(today, 14)) add('bill', b.id, 'BILL', b.amount != null ? `${b.name} · ${b.currency ?? ''} ${Number(b.amount).toLocaleString('en-IN')}`.trim() : b.name, b.nextDue);
  for (const d of src.documents ?? []) if (d.expiresOn && d.expiresOn <= addDays(today, d.remindDaysBefore ?? 30)) add('document', d.id, 'DOCUMENT', d.title, d.expiresOn, d.expiresOn < today ? `Expired ${-days(today, d.expiresOn)} days ago` : d.expiresOn === today ? 'Expires today' : `Expires in ${days(today, d.expiresOn)} days`);
  for (const p of src.birthdays ?? []) if (p.birthday) { const on = nextBirthday(today, p.birthday); if (on <= addDays(today, 7)) add('birthday', p.id, 'FAMILY', `${p.name}’s birthday`, on); }
  for (const c of src.chores ?? []) if (c.nextDue && c.nextDue <= addDays(today, 7)) add('chore', c.id, 'CHORE', c.title, c.nextDue);
  for (const m of src.maintenance ?? []) if (m.nextDue && m.nextDue <= addDays(today, 7)) add('upkeep', m.id, 'UPKEEP', m.name, m.nextDue);
  if (src.inbox) add('inbox', 'inbox', 'INBOX', `${src.inbox} captured item${src.inbox > 1 ? 's' : ''} to sort`, today, 'Waiting for you');
  all.sort((a, b) => a.on.localeCompare(b.on) || a.title.localeCompare(b.title));
  return { now: all.filter((i) => i.on <= today), soon: all.filter((i) => i.on > today) };
}
