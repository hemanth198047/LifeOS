import * as chrono from 'chrono-node';
import { RRule } from 'rrule';

/** Natural-language quick-add parser built on chrono-node (dates/times) and rrule (recurrence text). */
export type Parsed = {
  title: string; dueDate?: string; dueTime?: string; priority?: number; tags: string[];
  recurrenceRrule?: string; reminders: number[]; estimateMinutes?: number;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseQuickAdd(input: string, now = new Date()): Parsed {
  let text = ` ${input.trim()} `;
  const out: Parsed = { title: '', tags: [], reminders: [] };

  // #tags
  text = text.replace(/\s#([\p{L}\p{N}_-]+)/gu, (_, t) => { out.tags.push(t); return ' '; });
  // p1..p4 (p1 = highest)
  text = text.replace(/\sp([1-4])\b/gi, (_, n) => { out.priority = 5 - Number(n); return ' '; });
  // ~30m / ~1h / ~1h30m estimate
  text = text.replace(/\s~(?:(\d+)h)?(?:(\d+)m?)?\b/i, (m, h, mi) => { const t = (h ? Number(h) * 60 : 0) + (mi ? Number(mi) : 0); if (t) out.estimateMinutes = t; return t ? ' ' : m; });
  // "remind me 30 minutes before"
  text = text.replace(/\b(?:and\s+)?remind(?:\s+me)?\s+(\d+)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d)\s+before\b/gi, (_, n, u) => {
    const unit = String(u).toLowerCase()[0]; out.reminders.push(Number(n) * (unit === 'h' ? 60 : unit === 'd' ? 1440 : 1)); return ' ';
  });
  // recurrence: "every ..." up to a time/connector boundary
  const DAY = '(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*';
  const rec = text.match(new RegExp(`\\bevery\\s+(?:other\\s+)?(?:\\d+\\s+)?(?:(?:day|weekday|week|month|year)s?|${DAY}(?:\\s*(?:,|and)\\s*${DAY})*)`, 'i'));
  let rule: RRule | null = null;
  if (rec) {
    try { rule = RRule.fromText(rec[0].trim()); out.recurrenceRrule = rule.toString().replace(/^RRULE:/, ''); text = text.replace(rec[0], ' '); } catch { rule = null; }
  }
  // date / time
  const hit = chrono.parse(text, now, { forwardDate: true })[0];
  if (hit) {
    const s = hit.start;
    if (s.isCertain('day') || s.isCertain('weekday') || s.isCertain('month') || !rule) out.dueDate = ymd(s.date());
    if (s.isCertain('hour')) out.dueTime = `${pad(s.get('hour') ?? 0)}:${pad(s.get('minute') ?? 0)}`;
    text = text.replace(hit.text, ' ');
  }
  if (rule && !out.dueDate) { const first = rule.after(new Date(now.getTime() - 1), true); if (first) out.dueDate = ymd(new Date(first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate())); }
  out.title = text.replace(/\s+(and|on|at|by|for)\s*$/i, '').replace(/\s+/g, ' ').trim() || input.trim();
  return out;
}

export function describeRule(rrule?: string | null) { try { return rrule ? RRule.fromString(`RRULE:${rrule}`).toText() : ''; } catch { return rrule ?? ''; } }
export const RECURRENCE_PRESETS: { value: string; label: string }[] = [
  { value: '', label: 'Does not repeat' }, { value: 'FREQ=DAILY', label: 'Every day' },
  { value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', label: 'Every weekday' }, { value: 'FREQ=WEEKLY', label: 'Every week' },
  { value: 'FREQ=MONTHLY', label: 'Every month' }, { value: 'FREQ=YEARLY', label: 'Every year' },
];
