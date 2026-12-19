export const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => ymd(new Date());
export function addDays(date: string, n: number) { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
export const nowIso = () => new Date().toISOString();

/** Tiny natural-language capture: "Call mum tomorrow p2" -> title, due date, priority. */
export function parseCapture(text: string, base = today()) {
  let title = text.trim(), due: string | null = null, priority = 0;
  const p = title.match(/\s+p([1-4])\b/i); if (p) { priority = Number(p[1]); title = title.replace(p[0], ''); }
  const rules: [RegExp, () => string][] = [
    [/\s+today\b/i, () => base], [/\s+tomorrow\b/i, () => addDays(base, 1)], [/\s+next week\b/i, () => addDays(base, 7)],
  ];
  for (const [re, f] of rules) { const m = title.match(re); if (m) { due = f(); title = title.replace(m[0], ''); break; } }
  const iso = title.match(/\s+(\d{4}-\d{2}-\d{2})\b/); if (iso) { due = iso[1]; title = title.replace(iso[0], ''); }
  return { title: title.trim() || text.trim(), due_date: due, priority };
}
export function plainPreview(s: string, n = 120) { return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); }
