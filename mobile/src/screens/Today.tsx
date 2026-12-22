import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Portal, Snackbar } from '../ui/paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { today } from '../core/util';
import { useGet } from '../online';
import { CaptureSheet } from '../components/CaptureSheet';
import { CompanionHero, DayWidget, LandingHeader, ShortcutRow, SoftBackground, TodayList } from '../alive/Landing';
import { toggleTask } from './Tasks';
import { PRIORITY_HUE } from '../ui/colors';

/** Home page. Built to fit on one screen; it only scrolls on very small phones or very large text. */
export function TodayScreen({ navigation }: any) {
  const { syncing, syncNow, signedIn, store } = useApp(); const [cap, setCap] = useState(false); const [msg, setMsg] = useState<string | null>(null); const closeCapture = useCallback(() => setCap(false), []);
  const me = useGet<any>('/me'); const nudges = useGet<{ nudges: any[] }>('/nudges'); const tips = useGet<{ tips: { text: string }[] }>('/tips');
  const data = useLive(async (s) => {
    const open = `${col('status')} in ('todo','in_progress','waiting')`;
    const due = await s.list('tasks', { where: `${open} and ${col('due_date')} <= ?`, params: [today()], order: `${col('due_date')}, ${col('priority')} desc` });
    const habits = await s.list('habits', { where: `${col('archived_at')} is null` }); const logs = await s.list('habit_logs', { where: `${col('log_date')} = ?`, params: [today()] });
    const inbox = await s.count('inbox_items', `${col('status')} = 'pending'`);const pending = await s.count('tasks', `${open} and ${col('priority')} >= 2`);
    return { due, habits, logs: new Set(logs.map((l) => l.habit_id)), inbox };
  });
  const habitsDone = data ? data.habits.filter((h) => data.logs.has(h.id)).length : 0; const total = (data?.due.length ?? 0) + (data?.habits.length ?? 0);
  const due = data?.due ?? [];
  return (
    <View style={{ flex: 1 }}>
      <SoftBackground>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} overScrollMode="never" bounces={false}>
          <LandingHeader name={signedIn ? me.data?.display_name : undefined} unread={(nudges.data?.nudges?.length ?? 0) + (data?.inbox ?? 0) > 0} onBell={() => navigation.navigate('Notifications')} syncing={syncing} onSync={signedIn ? async () => setMsg((await syncNow()) ?? 'Up to date') : undefined} />
          <CompanionHero />
          <DayWidget done={habitsDone} total={total} onAdd={() => setCap(true)} />
          <ShortcutRow navigation={navigation} />
          <TodayList items={due.map((t: any) => ({ id: t.id, title: t.title, hue: PRIORITY_HUE[t.priority ?? 0], late: t.due_date < today(), when: t.due_date < today() ? `Overdue since ${t.due_date}` : t.due_time ? `Today at ${String(t.due_time).slice(0, 5)}` : 'Due today' }))}
            empty={data?.inbox ? `${data.inbox} item(s) in your inbox to sort.` : tips.data?.tips?.[0]?.text ?? 'Nothing due today. Start with one small step.'}
            onOpen={(id) => navigation.navigate('TaskEdit', { id })} onToggle={(id) => { const t = due.find((x: any) => x.id === id); if (t) toggleTask(store, t); }} onAll={() => navigation.navigate('Tabs', { screen: 'Tasks' })} />
        </ScrollView>
      </SoftBackground>
      <CaptureSheet visible={cap} onClose={closeCapture} onSaved={setMsg} />
      <Portal><Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={3500}>{msg}</Snackbar></Portal>
    </View>
  );
}
