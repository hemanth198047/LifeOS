import { aggregateGroupByPeriod, getSdkStatus, initialize, openHealthConnectSettings, readRecords, requestPermission, SdkAvailabilityStatus } from 'react-native-health-connect';

/** Reads the last 30 days from Android Health Connect. Read-only; nothing is written back. */
export type Day = { date: string; steps?: number; distanceKm?: number; sleepMinutes?: number; weightKg?: number; restingHeartRate?: number };
const TYPES = ['Steps', 'Distance', 'SleepSession', 'Weight', 'RestingHeartRate'] as const;
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export { openHealthConnectSettings };

export async function readHealthDays(): Promise<Day[]> {
  if ((await getSdkStatus()) !== SdkAvailabilityStatus.SDK_AVAILABLE || !(await initialize())) throw new Error('Health Connect is not available on this phone. Install or update it from the Play Store.');
  const granted = new Set((await requestPermission(TYPES.map((recordType) => ({ accessType: 'read' as const, recordType })))).map((p: any) => p.recordType));
  if (!TYPES.some((t) => granted.has(t))) throw new Error('No access was given. You can allow it in Health Connect settings.');
  const start = new Date(); start.setDate(start.getDate() - 29); start.setHours(0, 0, 0, 0);
  const timeRangeFilter = { operator: 'between' as const, startTime: start.toISOString(), endTime: new Date().toISOString() };
  const days = new Map<string, Day>();
  const at = (date: string) => { let d = days.get(date); if (!d) days.set(date, (d = { date })); return d; };
  const all = async (type: 'SleepSession' | 'Weight' | 'RestingHeartRate') => {
    const out: any[] = []; let pageToken: string | undefined;
    do { const r: any = await readRecords(type, { timeRangeFilter, pageToken }); out.push(...r.records); pageToken = r.pageToken || undefined; } while (pageToken && out.length < 5000);
    return out;
  };
  const slicer = { period: 'DAYS' as const, length: 1 };
  // Aggregates let Health Connect remove overlaps between apps that count the same walk.
  if (granted.has('Steps')) for (const g of await aggregateGroupByPeriod({ recordType: 'Steps', timeRangeFilter, timeRangeSlicer: slicer })) { const n = (g.result as any).COUNT_TOTAL; if (n > 0) at(g.startTime.slice(0, 10)).steps = n; }
  if (granted.has('Distance')) for (const g of await aggregateGroupByPeriod({ recordType: 'Distance', timeRangeFilter, timeRangeSlicer: slicer })) { const km = (g.result as any).DISTANCE?.inKilometers; if (km > 0) at(g.startTime.slice(0, 10)).distanceKm = Math.round(km * 100) / 100; }
  if (granted.has('SleepSession')) {
    // A night belongs to the day you woke up. Overlapping records (two apps) are counted once.
    let end = 0;
    for (const s of (await all('SleepSession')).map((r) => [Date.parse(r.startTime), Date.parse(r.endTime)]).sort((a, b) => a[0] - b[0])) {
      const minutes = Math.round((s[1] - Math.max(s[0], end)) / 60000); if (minutes <= 0) continue;
      end = s[1]; const d = at(day(new Date(s[1]))); d.sleepMinutes = Math.min(1440, (d.sleepMinutes ?? 0) + minutes);
    }
  }
  if (granted.has('Weight')) for (const r of (await all('Weight')).sort((a, b) => Date.parse(a.time) - Date.parse(b.time))) at(day(new Date(r.time))).weightKg = Math.round(r.weight.inKilograms * 10) / 10;
  if (granted.has('RestingHeartRate')) {
    const sum = new Map<string, number[]>();
    for (const r of await all('RestingHeartRate')) { const k = day(new Date(r.time)); sum.set(k, [...(sum.get(k) ?? []), r.beatsPerMinute]); }
    for (const [k, v] of sum) at(k).restingHeartRate = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-31);
}
