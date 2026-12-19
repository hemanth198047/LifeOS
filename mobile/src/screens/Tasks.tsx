import React, { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Appbar, Button, Checkbox, Chip, FAB, List, SegmentedButtons, Searchbar, Text, TextInput, useTheme } from 'react-native-paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import type { Row } from '../core/types';
import { addDays, today } from '../core/util';
import { DateField, Empty, TimeField, pri } from '../components/ui';
import { StorySection } from '../components/Story';

export async function toggleTask(store: any, t: Row) { await store.update('tasks', t.id, t.status === 'done' ? { status: 'todo', completed_at: null } : { status: 'done', completed_at: new Date().toISOString() }); }

export function TaskRow({ t, onOpen }: { t: Row; onOpen: () => void }) {
  const { store } = useApp(); const theme = useTheme(); const late = t.due_date && t.due_date < today() && t.status !== 'done';
  return (
    <List.Item title={t.title} titleStyle={t.status === 'done' ? { textDecorationLine: 'line-through', opacity: 0.6 } : undefined} onPress={onOpen}
      description={[t.due_date ? `${t.due_date}${t.due_time ? ' ' + String(t.due_time).slice(0, 5) : ''}` : null, t.priority > 1 ? pri[t.priority] : null].filter(Boolean).join(' · ') || undefined} descriptionStyle={late ? { color: theme.colors.error } : undefined}
      left={() => <Checkbox status={t.status === 'done' ? 'checked' : 'unchecked'} onPress={() => toggleTask(store, t)} />} />
  );
}

export function TasksScreen({ navigation }: any) {
  const [filter, setFilter] = useState('open'); const [q, setQ] = useState('');
  const tasks = useLive(async (s) => {
    const open = `${col('status')} in ('todo','in_progress','waiting')`; const parts: Record<string, [string, any[], string]> = {
      open: [open, [], `${col('due_date')} is null, ${col('due_date')}, ${col('priority')} desc`], today: [`${open} and ${col('due_date')} <= ?`, [today()], `${col('due_date')}, ${col('priority')} desc`],
      upcoming: [`${open} and ${col('due_date')} > ?`, [today()], `${col('due_date')}`], done: [`${col('status')} = 'done'`, [], `${col('completed_at')} desc`] };
    const [w, p, o] = parts[filter]; return s.list('tasks', { where: w, params: p, order: o, limit: 300 });
  }, [filter]) ?? [];
  const shown = tasks.filter((t) => !q || String(t.title).toLowerCase().includes(q.toLowerCase()));
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.Content title="Tasks" /></Appbar.Header>
      <View style={{ padding: 12, gap: 8 }}>
        <SegmentedButtons value={filter} onValueChange={setFilter} buttons={[{ value: 'open', label: 'Open' }, { value: 'today', label: 'Today' }, { value: 'upcoming', label: 'Later' }, { value: 'done', label: 'Done' }]} />
        <Searchbar placeholder="Search tasks" value={q} onChangeText={setQ} />
      </View>
      <FlatList data={shown} keyExtractor={(t) => t.id} renderItem={({ item }) => <TaskRow t={item} onOpen={() => navigation.navigate('TaskEdit', { id: item.id })} />} ListEmptyComponent={<Empty text="No tasks here." />} contentContainerStyle={{ paddingBottom: 96 }} />
      <FAB icon="plus" label="Task" style={{ position: 'absolute', right: 16, bottom: 16 }} onPress={() => navigation.navigate('TaskEdit', {})} />
    </View>
  );
}

import { TaskServerPanel } from './modules/Work';
export function TaskEditScreen({ route, navigation }: any) {
  const { store, signedIn } = useApp(); const [srv, setSrv] = useState(false); const id: string | undefined = route.params?.id;
  const existing = useLive(async (s) => (id ? s.get('tasks', id) : null), [id]);
  const [f, setF] = useState<any>(null); const cur = f ?? existing ?? { title: '', description: '', priority: 0, due_date: null, due_time: null, estimate_minutes: null, status: 'todo' };
  const set = (k: string, v: any) => setF({ ...cur, [k]: v });
  const save = async () => {
    if (!String(cur.title).trim()) return;
    const data = { title: String(cur.title).trim(), description: cur.description || null, priority: cur.priority ?? 0, due_date: cur.due_date || null, due_time: cur.due_time || null, estimate_minutes: cur.estimate_minutes ? Number(cur.estimate_minutes) : null };
    if (id) await store.update('tasks', id, data); else await store.create('tasks', { ...data, status: 'todo' });
    navigation.goBack();
  };
  if (id && !existing && !f) return <View style={{ flex: 1 }}><Appbar.Header><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Task" /></Appbar.Header></View>;
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title={id ? 'Task' : 'New task'} />
        {id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('tasks', id); navigation.goBack(); }} />}<Appbar.Action icon="check" accessibilityLabel="Save" onPress={save} /></Appbar.Header>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64 }} keyboardShouldPersistTaps="handled">
        <TextInput label="Title" value={cur.title} onChangeText={(v) => set('title', v)} autoFocus={!id} />
        <TextInput label="Notes" value={cur.description ?? ''} onChangeText={(v) => set('description', v)} multiline style={{ marginTop: 8 }} />
        <Text variant="labelLarge" style={{ marginTop: 12 }}>Priority</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{[0, 1, 2, 3, 4].map((p) => <Chip key={p} selected={cur.priority === p} onPress={() => set('priority', p)}>{p === 0 ? 'None' : pri[p]}</Chip>)}</View>
        <DateField label="Due" value={cur.due_date} onChange={(v) => set('due_date', v)} />
        {cur.due_date ? <TimeField label="At" value={cur.due_time} onChange={(v) => set('due_time', v)} /> : null}
        <View style={{ flexDirection: 'row', gap: 6, marginVertical: 4 }}>{[['Today', today()], ['Tomorrow', addDays(today(), 1)], ['Next week', addDays(today(), 7)]].map(([l, d]) => <Chip key={l} onPress={() => set('due_date', d)}>{l}</Chip>)}</View>
        <TextInput label="Estimate (minutes)" keyboardType="number-pad" value={cur.estimate_minutes ? String(cur.estimate_minutes) : ''} onChangeText={(v) => set('estimate_minutes', v.replace(/\D/g, ''))} style={{ marginTop: 8 }} />
        {cur.recurrence_rrule ? <Text variant="bodySmall" style={{ marginTop: 8 }}>This task repeats. Repeats are managed on the web; completing it here only completes this one.</Text> : null}
        <Button mode="contained" onPress={save} style={{ marginTop: 16 }}>Save</Button>
        {id && signedIn && <><Button mode="outlined" icon="cloud-outline" onPress={() => setSrv(!srv)} style={{ marginTop: 12 }}>{srv ? 'Hide' : 'Show'} server details (tags, repeat, checklist, comments…)</Button>{srv && <TaskServerPanel id={id} />}</>}
        {id && <StorySection type="task" id={id} />}
      </ScrollView>
    </View>
  );
}
