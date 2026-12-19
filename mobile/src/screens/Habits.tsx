import React, { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Appbar, Button, Checkbox, FAB, List, Text, TextInput } from 'react-native-paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { addDays, today } from '../core/util';
import { Empty, TimeField } from '../components/ui';
import { StorySection } from '../components/Story';

export function streakOf(dates: Set<string>): number { let d = today(); if (!dates.has(d)) d = addDays(d, -1); let n = 0; while (dates.has(d)) { n++; d = addDays(d, -1); } return n; }

export function HabitsScreen({ navigation }: any) {
  const { store } = useApp();
  const data = useLive(async (s) => { const habits = await s.list('habits', { where: `${col('archived_at')} is null`, order: 'local_updated_at desc' }); const logs = await s.list('habit_logs', { where: `${col('log_date')} >= ?`, params: [addDays(today(), -400)] });
    const by = new Map<string, Set<string>>(); logs.forEach((l) => { if (!by.has(l.habit_id)) by.set(l.habit_id, new Set()); by.get(l.habit_id)!.add(l.log_date); }); return { habits, by }; });
  const toggle = async (hid: string, done: boolean) => { const id = `${hid}|${today()}`; if (done) await store.remove('habit_logs', id); else await store.create('habit_logs', { habit_id: hid, log_date: today(), value: 1 }, id); };
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.Content title="Habits" /></Appbar.Header>
      <FlatList data={data?.habits ?? []} keyExtractor={(h) => h.id} ListEmptyComponent={<Empty text="No habits yet. Start with one small thing." />} contentContainerStyle={{ paddingBottom: 96 }}
        renderItem={({ item }) => { const dates = data!.by.get(item.id) ?? new Set<string>(); const done = dates.has(today()); const st = streakOf(dates);
          return <List.Item title={item.name} description={st ? `${st}-day streak` : 'No streak yet'} onPress={() => navigation.navigate('HabitEdit', { id: item.id })} left={() => <Checkbox status={done ? 'checked' : 'unchecked'} onPress={() => toggle(item.id, done)} />} />; }} />
      <FAB icon="plus" label="Habit" style={{ position: 'absolute', right: 16, bottom: 16 }} onPress={() => navigation.navigate('HabitEdit', {})} />
    </View>
  );
}

export function HabitEditScreen({ route, navigation }: any) {
  const { store } = useApp(); const id: string | undefined = route.params?.id;
  const existing = useLive(async (s) => (id ? s.get('habits', id) : null), [id]);
  const [f, setF] = useState<any>(null);
  if (id && !existing) return <View style={{ flex: 1 }}><Appbar.Header><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Habit" /></Appbar.Header></View>;
  const cur = f ?? existing ?? { name: '', description: '', reminder_time: null }; const set = (k: string, v: any) => setF({ ...cur, [k]: v });
  const save = async () => {
    if (!String(cur.name).trim()) return; const data = { name: String(cur.name).trim(), description: cur.description || null, reminder_time: cur.reminder_time || null };
    if (id) await store.update('habits', id, data); else await store.create('habits', { ...data, direction: 'build', measure: 'binary', target: 1, period: 'day', times_per_period: 1, difficulty: 3 });
    navigation.goBack();
  };
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title={id ? 'Habit' : 'New habit'} />
        {id && <Appbar.Action icon="archive" accessibilityLabel="Archive" onPress={async () => { await store.update('habits', id, { archived_at: new Date().toISOString() }); navigation.goBack(); }} />}
        {id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('habits', id); navigation.goBack(); }} />}</Appbar.Header>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64 }} keyboardShouldPersistTaps="handled">
        <TextInput label="Habit" value={cur.name} onChangeText={(v) => set('name', v)} autoFocus={!id} />
        <TextInput label="Why it matters / notes" value={cur.description ?? ''} onChangeText={(v) => set('description', v)} multiline style={{ marginTop: 8 }} />
        <TimeField label="Reminder" value={cur.reminder_time} onChange={(v) => set('reminder_time', v)} />
        <Text variant="bodySmall" style={{ marginTop: 4 }}>Reminders are local notifications. Weekly and counted habits are set up on the web; here a habit is a daily check-off.</Text>
        <Button mode="contained" onPress={save} style={{ marginTop: 16 }}>Save</Button>
        {id && <StorySection type="habit" id={id} />}
      </ScrollView>
    </View>
  );
}
