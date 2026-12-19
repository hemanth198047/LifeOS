import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { Store } from '../core/store';
import { col } from '../core/store';
import { today } from '../core/util';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

export async function ensurePermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync(); if (cur.granted) return true;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('reminders', { name: 'Reminders', importance: Notifications.AndroidImportance.DEFAULT });
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Local reminders: they work with no server. Titles only (nothing else is put in a notification). Rebuilt whenever data changes. */
export async function rescheduleReminders(store: Store) {
  if ((await store.kvGet('reminders')) !== '1') { await Notifications.cancelAllScheduledNotificationsAsync(); return; }
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  const now = Date.now(); const tasks = await store.list('tasks', { where: `${col('status')} in ('todo','in_progress','waiting') and ${col('due_date')} is not null and ${col('due_date')} >= ?`, params: [today()], order: `${col('due_date')}, ${col('due_time')}`, limit: 50 });
  for (const t of tasks) {
    const [h, m] = String(t.due_time ?? '09:00').split(':').map(Number); const at = new Date(`${t.due_date}T00:00:00`); at.setHours(h || 0, m || 0, 0, 0);
    if (at.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({ content: { title: String(t.title).slice(0, 80), body: t.due_time ? 'Due now' : 'Due today' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' } as any });
  }
  for (const h of await store.list('habits', { where: `${col('reminder_time')} is not null` })) {
    const [hh, mm] = String(h.reminder_time).split(':').map(Number);
    await Notifications.scheduleNotificationAsync({ content: { title: String(h.name).slice(0, 80), body: 'Habit reminder' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: hh, minute: mm, channelId: 'reminders' } as any });
  }
}
