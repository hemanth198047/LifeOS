import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Store } from '../core/store';
import { col } from '../core/store';
import { today } from '../core/util';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

const CHANNEL = 'task-reminders';   // a new id: Android does not let an app raise the importance of an existing channel
async function ensureChannel() { if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Task and habit reminders', importance: Notifications.AndroidImportance.HIGH, sound: 'default' }); }
export async function ensurePermission(): Promise<boolean> {
  await ensureChannel();   // Android 13+ only shows the permission question once a channel exists
  const cur = await Notifications.getPermissionsAsync(); if (cur.granted) return true;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Local reminders: they work with no server. Titles only (nothing else is put in a notification). Rebuilt whenever data changes. */
export async function rescheduleReminders(store: Store) {
  // On unless the person switched it off in Settings.
  const choice = await store.kvGet('reminders');
  if (choice === '0') { await Notifications.cancelAllScheduledNotificationsAsync(); return; }
  let granted = (await Notifications.getPermissionsAsync()).granted;
  if (!granted && (await store.kvGet('reminder_asked')) !== '1' && (await store.count('tasks', `${col('due_date')} >= '${today()}'`)) > 0) { await store.kvSet('reminder_asked', '1'); granted = await ensurePermission(); }
  if (!granted) return;
  await ensureChannel();
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = Date.now(); const tasks = await store.list('tasks', { where: `${col('status')} in ('todo','in_progress','waiting') and ${col('due_date')} is not null and ${col('due_date')} >= ?`, params: [today()], order: `${col('due_date')}, ${col('due_time')}`, limit: 50 });
  for (const t of tasks) {
    const [h, m] = String(t.due_time ?? '09:00').split(':').map(Number); const at = new Date(`${t.due_date}T00:00:00`); at.setHours(h || 0, m || 0, 0, 0);
    // Timed tasks also get a heads-up 15 minutes before.
    for (const [when, body] of t.due_time ? [[at.getTime() - 15 * 60_000, 'Due in 15 minutes'], [at.getTime(), 'Due now']] as const : [[at.getTime(), 'Due today']] as const) {
      if (when <= now) continue;
      await Notifications.scheduleNotificationAsync({ content: { title: String(t.title).slice(0, 80), body }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(when), channelId: CHANNEL } as any });
    }
  }
  // Health reminders prepared by the server. Their text never names a medicine or a condition.
  let alerts: { title: string; body: string; time: string; date: string | null }[] = []; try { alerts = JSON.parse((await store.kvGet('health_alerts')) || '[]'); } catch { /* ignore */ }
  for (const x of alerts.slice(0, 40)) {
    const [hh, mm] = x.time.split(':').map(Number); const content = { title: x.title, body: x.body };
    if (!x.date) await Notifications.scheduleNotificationAsync({ content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hh || 0, minute: mm || 0, channelId: CHANNEL } });
    else { const at = new Date(`${x.date}T00:00:00`); at.setHours(hh || 0, mm || 0, 0, 0); if (at.getTime() > Date.now()) await Notifications.scheduleNotificationAsync({ content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL } as any }); }
  }
  for (const h of await store.list('habits', { where: `${col('reminder_time')} is not null` })) {
    const [hh, mm] = String(h.reminder_time).split(':').map(Number);
    await Notifications.scheduleNotificationAsync({ content: { title: String(h.name).slice(0, 80), body: 'Habit reminder' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hh, minute: mm, channelId: CHANNEL } as any });
  }
}
