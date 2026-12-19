import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
dayjs.extend(utc); dayjs.extend(timezone);

export const browserTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Wall-clock date + time in an IANA zone → absolute ISO instant. */
export const toInstant = (date: string, time: string, tz: string) => dayjs.tz(`${date} ${time}`, tz).toISOString();
/** Absolute instant → wall-clock date/time in an IANA zone. */
export const fromInstant = (iso: string, tz: string) => { const d = dayjs(iso).tz(tz); return { date: d.format('YYYY-MM-DD'), time: d.format('HH:mm') }; };
export const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '');

export const REPEATS: { value: string; label: string }[] = [
  { value: '', label: 'Does not repeat' },
  { value: 'FREQ=DAILY', label: 'Every day' },
  { value: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', label: 'Every weekday' },
  { value: 'FREQ=WEEKLY', label: 'Every week' },
  { value: 'FREQ=MONTHLY', label: 'Every month' },
  { value: 'FREQ=YEARLY', label: 'Every year' },
];
export const REMINDER_OPTIONS = [0, 5, 10, 15, 30, 60, 120, 1440].map((m) => ({ value: String(m), label: m === 0 ? 'At start' : m < 60 ? `${m} min before` : m < 1440 ? `${m / 60} h before` : '1 day before' }));
