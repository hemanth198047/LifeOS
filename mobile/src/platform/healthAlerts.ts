import type { Store } from '../core/store';
import { ensurePermission, rescheduleReminders } from './reminders';

type Requester = { request: <T = any>(method: string, path: string, body?: any) => Promise<T> };

/** Copies the server's health reminders onto the phone so they ring offline. Keeps what is there if the server can't be reached. */
export async function refreshHealthAlerts(store: Store, session: Requester, ask = false) {
  try {
    const list = await session.request<any[]>('GET', '/me/health/x/reminders'); const next = JSON.stringify(list);
    if (ask && list.length) await ensurePermission();
    if (next === (await store.kvGet('health_alerts')) && !ask) return;
    await store.kvSet('health_alerts', next); await rescheduleReminders(store);
  } catch { /* offline, signed out or older server */ }
}
