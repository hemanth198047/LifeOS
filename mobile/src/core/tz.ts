/** Wall-clock <-> instant conversion in any IANA zone using Intl only (no date library). */
const parts = (ms: number, tz: string) => {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o: Record<string, number> = {}; for (const p of f.formatToParts(new Date(ms))) if (p.type !== 'literal') o[p.type] = Number(p.value); return o;
};
const offset = (ms: number, tz: string) => { const p = parts(ms, tz); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000; };
export const browserTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export function toInstant(date: string, time: string, tz: string): string {
  const [y, m, d] = date.split('-').map(Number); const [H, M] = time.split(':').map(Number); const guess = Date.UTC(y, m - 1, d, H, M);
  let r = guess - offset(guess, tz); r = guess - offset(r, tz); return new Date(r).toISOString();
}
export function fromInstant(iso: string, tz: string): { date: string; time: string } {
  const p = parts(+new Date(iso), tz); const z = (n: number) => String(n).padStart(2, '0'); return { date: `${p.year}-${z(p.month)}-${z(p.day)}`, time: `${z(p.hour)}:${z(p.minute)}` };
}
export const REPEATS = [{ value: '', label: 'Does not repeat' }, { value: 'FREQ=DAILY', label: 'Every day' }, { value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', label: 'Every weekday' }, { value: 'FREQ=WEEKLY', label: 'Every week' }, { value: 'FREQ=MONTHLY', label: 'Every month' }, { value: 'FREQ=YEARLY', label: 'Every year' }];
export const REMINDER_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440].map((m) => ({ value: String(m), label: m === 0 ? 'At start' : m < 60 ? `${m} min before` : m < 1440 ? `${m / 60} h before` : '1 day before' }));
