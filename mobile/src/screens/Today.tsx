import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Banner, Button, Checkbox, Chip, Dialog, List, Portal, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../alive/Card3D';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { parseCapture, today } from '../core/util';
import { TaskRow } from './Tasks';
import { CompanionGreeting, NudgeCard, StudyTodayCard } from '../alive/parts';
import { routeAllowed, useExperience } from '../experience';
import { useGet } from '../online';
import { CompanionHero, DayWidget, DueCard, FeatureGrid, LandingHeader, SoftBackground, TipBanner, Tap } from '../alive/Landing';

export function TodayScreen({ navigation }: any) {
  const { store, syncing, syncNow, signedIn } = useApp(); const [cap, setCap] = useState(false); const [text, setText] = useState(''); const [msg, setMsg] = useState<string | null>(null);
  const { mode } = useExperience(); const me = useGet<any>('/me'); const nudgeCount = useGet<{ nudges: any[] }>('/nudges'); const tips = useGet<{ tips: { text: string }[] }>('/tips');
  const data = useLive(async (s) => {
    const open = `${col('status')} in ('todo','in_progress','waiting')`;
    const due = await s.list('tasks', { where: `${open} and ${col('due_date')} <= ?`, params: [today()], order: `${col('due_date')}, ${col('priority')} desc` });
    const habits = await s.list('habits', { where: `${col('archived_at')} is null` }); const logs = await s.list('habit_logs', { where: `${col('log_date')} = ?`, params: [today()] });
    const inbox = await s.count('inbox_items', `${col('status')} = 'pending'`); const pending = await s.count('tasks', `${open} and ${col('priority')} >= 2`);
    const links = await s.list('entity_links', { where: `${col('role')} = 'why' and ${col('from_type')} = 'task'` }); const whyIds = new Set(links.map((l) => l.from_id));
    const noWhy = (await s.list('tasks', { where: `${open} and ${col('priority')} >= 2` })).filter((t) => !whyIds.has(t.id));
    return { due, habits, logs: new Set(logs.map((l) => l.habit_id)), inbox, pending, noWhy };
  }) ;
  const habitsDone = data ? data.habits.filter((h) => data.logs.has(h.id)).length : 0; const totalN = (data?.due.length ?? 0) + (data?.habits.length ?? 0); const doneN = habitsDone;
  const addTask = async () => { const p = parseCapture(text); if (p.title) await store.create('tasks', { title: p.title, status: 'todo', priority: p.priority, due_date: p.due_date }); setText(''); setCap(false); };
  const toInbox = async () => { if (text.trim()) await store.create('inbox_items', { kind: 'task', raw_text: text.trim(), status: 'pending', source: 'mobile' }); setText(''); setCap(false); };
  const toggleHabit = async (hid: string, done: boolean) => { const id = `${hid}|${today()}`; if (done) await store.remove('habit_logs', id); else await store.create('habit_logs', { habit_id: hid, log_date: today(), value: 1 }, id); };
  return (
    <View style={{ flex: 1 }}>
      <SoftBackground>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        <LandingHeader name={me.data?.displayName} unread={(nudgeCount.data?.nudges?.length ?? 0) + (data?.inbox ?? 0) > 0} onBell={() => navigation.navigate('Notifications')} />
        {signedIn && <Button compact icon={syncing ? 'sync' : 'cloud-sync-outline'} style={{ alignSelf: 'flex-end', marginRight: 10 }} onPress={async () => setMsg((await syncNow()) ?? 'Up to date')}>{syncing ? 'Syncing' : 'Sync now'}</Button>}
        <Banner visible={!!msg} actions={[{ label: 'OK', onPress: () => setMsg(null) }]}>{msg}</Banner>
        <CompanionHero allowed={(r) => routeAllowed(mode, r)} />
        <DayWidget done={doneN} total={totalN} onAdd={() => setCap(true)} />
        <FeatureGrid navigation={navigation} pending={data?.pending ?? 0} habitsDone={habitsDone} habitsTotal={data?.habits.length ?? 0} />
        <DueCard count={data?.due.length ?? 0} onNew={() => setCap(true)} />
        <TipBanner text={tips.data?.tips?.[0]?.text} />
        <StudyTodayCard /><NudgeCard />
        {data && data.inbox > 0 && <Card style={{ margin: 12 }} onPress={() => navigation.navigate('Inbox')}><Card.Content><Text>{data.inbox} item(s) in your inbox to sort</Text></Card.Content></Card>}
        <List.Subheader>Due today and overdue</List.Subheader>
        {data?.due.length ? data.due.map((t) => <TaskRow key={t.id} t={t} onOpen={() => navigation.navigate('TaskEdit', { id: t.id })} />) : <Text style={{ marginHorizontal: 16 }}>Nothing due. Enjoy the space.</Text>}
        <List.Subheader>Habits</List.Subheader>
        {data?.habits.length ? data.habits.map((h) => { const done = data.logs.has(h.id); return <List.Item key={h.id} title={h.name} onPress={() => navigation.navigate('HabitEdit', { id: h.id })} left={() => <Checkbox status={done ? 'checked' : 'unchecked'} onPress={() => toggleHabit(h.id, done)} />} />; }) : <Text style={{ marginHorizontal: 16 }}>No habits yet.</Text>}
        {data && data.noWhy.length > 0 && <Card style={{ margin: 12 }} onPress={() => navigation.navigate('TaskEdit', { id: data.noWhy[0].id })}><Card.Content><Text variant="titleSmall">Why?</Text><Text>{data.noWhy.length} important task(s) are not linked to a goal, e.g. “{data.noWhy[0].title}”. Tap to connect the story.</Text></Card.Content></Card>}
      </ScrollView>
      </SoftBackground>
      <Tap label="Capture" onPress={() => setCap(true)} style={{ position: 'absolute', right: 16, bottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e0e7ff', borderRadius: 26, paddingVertical: 14, paddingHorizontal: 20, elevation: 6, shadowColor: '#6366f1', shadowOpacity: 0.3, shadowRadius: 10 }}>
          <MaterialCommunityIcons name="plus" size={20} color="#4338ca" /><Text style={{ color: '#4338ca', fontWeight: '800' }}>Capture</Text>
        </View>
      </Tap>
      <Portal><Dialog visible={cap} onDismiss={() => setCap(false)}><Dialog.Title>Capture</Dialog.Title><Dialog.Content>
        <TextInput autoFocus label="What's on your mind?" value={text} onChangeText={setText} multiline />
        <Text variant="bodySmall" style={{ marginTop: 6 }}>Try: “Call mum tomorrow p2”. p1-p4 sets priority; today, tomorrow, next week or 2027-01-31 sets the date.</Text></Dialog.Content>
        <Dialog.Actions><Button onPress={toInbox}>Save to inbox</Button><Button mode="contained" onPress={addTask}>Add task</Button></Dialog.Actions></Dialog></Portal>
    </View>
  );
}
