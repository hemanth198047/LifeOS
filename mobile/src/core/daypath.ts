/** The Day Path: today's things in time order, with "you are here" on the next one. Pure, so it can be tested. */
export type StopKind = 'task' | 'habit' | 'event' | 'study' | 'reflect';
export type Stop = { key: string; id: string; kind: StopKind; title: string; /** minutes after midnight; null when it has no time */ at: number | null; done: boolean; sub?: string };

export const minutesOf = (hhmm?: string | null): number | null => { if (!hhmm) return null; const [h, m] = String(hhmm).split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
export const clock = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

/** Timed stops in order. Things without a time sit at "now" if still to do, or at the start if done. */
export function orderStops(stops: Stop[], now: number): Stop[] {
  const pos = (s: Stop) => s.at ?? (s.done ? -1 : now);
  return [...stops].sort((a, b) => pos(a) - pos(b) || Number(b.done) - Number(a.done));
}

/** The next thing to do: the first unfinished stop from an hour ago onwards, else the oldest unfinished one. */
export function currentIndex(ordered: Stop[], now: number): number {
  const i = ordered.findIndex((s) => !s.done && (s.at ?? now) >= now - 60);
  return i >= 0 ? i : ordered.findIndex((s) => !s.done);
}

/** At most `room` stops around the current one, so the home page never needs to scroll. */
export function windowStops(stops: Stop[], now: number, room: number) {
  const all = orderStops(stops, now); const cur = currentIndex(all, now); const n = Math.max(1, room);
  const anchor = cur < 0 ? all.length - 1 : cur;
  const start = Math.max(0, Math.min(anchor - Math.min(2, n - 1), all.length - n));
  const shown = all.slice(start, start + n);
  return { shown, current: cur < 0 ? -1 : cur - start, before: start, after: all.length - start - shown.length, done: all.filter((s) => s.done).length, total: all.length };
}
