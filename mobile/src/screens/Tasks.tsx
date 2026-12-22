import React, { useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput as RNInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Appbar, Button, Chip, Text, TextInput } from '../ui/paper';
import { EmptyState, PageHeader, PillFab, ScreenHeader, SectionTitle, Soft, useTokens , ScreenTop } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import type { Row } from '../core/types';
import { addDays, today } from '../core/util';
import { DateField, Empty, TimeField, pri } from '../components/ui';
import { StorySection } from '../components/Story';
import { HUE, PRIORITY_HUE } from '../ui/colors';

export async function toggleTask(store: any, t: Row) { await store.update('tasks', t.id, t.status === 'done' ? { status: 'todo', completed_at: null } : { status: 'done', completed_at: new Date().toISOString() }); }

const TAB_COLOR: Record<string, string> = { open: HUE.tasks, today: HUE.calendar, upcoming: HUE.study, done: HUE.habits };
const niceDate = (d: string) => (d === today() ? 'Today' : d === addDays(today(), 1) ? 'Tomorrow' : d < today() ? `Overdue · ${d}` : d);

export function TaskRow({ t, onOpen }: { t: Row; onOpen: () => void }) {
  const { store } = useApp(); const k = useTokens(); const done = t.status === 'done'; const late = t.due_date && t.due_date < today() && !done;
  const meta = t.due_date ? niceDate(t.due_date) + (t.due_time ? ' · ' + String(t.due_time).slice(0, 5) : '') : ''; const hue = PRIORITY_HUE[t.priority ?? 0];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${t.title}${meta ? ', ' + meta : ''}${t.priority > 0 ? `, ${pri[t.priority]} priority` : ''}`} onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 10, padding: 14, borderRadius: 20, backgroundColor: k.card, borderWidth: 1, borderColor: late ? '#fecaca' : k.line, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Mark ${t.title} ${done ? 'not done' : 'done'}`} hitSlop={10} onPress={() => toggleTask(store, t)}
        style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: done ? k.primary : k.dark ? '#5b6078' : '#c4c9d8', backgroundColor: done ? k.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {done ? <MaterialCommunityIcons name="check" size={18} color="#fff" /> : null}
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontWeight: '700', fontSize: 15.5, color: k.ink, textDecorationLine: done ? 'line-through' : 'none', opacity: done ? 0.55 : 1 }}>{t.title}</Text>
        {meta ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><MaterialCommunityIcons name="calendar-outline" size={13} color={late ? '#ef4444' : k.muted} /><Text style={{ fontSize: 12, color: late ? '#ef4444' : k.muted }}>{meta}</Text></View> : null}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 12, bottom: 12, width: 5, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: hue }} />
      {t.priority > 0 ? <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, backgroundColor: k.tint(hue, 0.14) }}><Text style={{ fontSize: 11, fontWeight: '700', color: k.ink }}>{pri[t.priority]}</Text></View> : null}
    </Pressable>
  );
}

const SUGGEST = [['📖', 'Read 10 pages of a book'], ['🛒', 'Grocery shopping'], ['💧', 'Drink 8 glasses of water'], ['📞', 'Call a friend or family']];

export function TasksScreen({ navigation }: any) {
  const [filter, setFilter] = useState('open'); const [q, setQ] = useState(''); const k = useTokens(); const { store } = useApp();
  const openW = `${col('status')} in ('todo','in_progress','waiting')`; const td = today();
  const stats = useLive(async (s) => ({
    open: await s.count('tasks', openW), today: await s.count('tasks', `${openW} and ${col('due_date')} <= '${td}'`), later: await s.count('tasks', `${openW} and ${col('due_date')} > '${td}'`),
    done: await s.count('tasks', `${col('status')} = 'done'`), doneToday: await s.count('tasks', `${col('status')} = 'done' and ${col('completed_at')} >= '${td}'`) }));
  const tasks = useLive(async (s) => {
    const parts: Record<string, [string, any[], string]> = {
      open: [openW, [], `${col('due_date')} is null, ${col('due_date')}, ${col('priority')} desc`], today: [`${openW} and ${col('due_date')} <= ?`, [td], `${col('due_date')}, ${col('priority')} desc`],
      upcoming: [`${openW} and ${col('due_date')} > ?`, [td], `${col('due_date')}`], done: [`${col('status')} = 'done'`, [], `${col('completed_at')} desc`] };
    const [w, p, o] = parts[filter]; return s.list('tasks', { where: w, params: p, order: o, limit: 300 });
  }, [filter]) ?? [];
  const shown = tasks.filter((t) => !q || String(t.title).toLowerCase().includes(q.toLowerCase()));
  const dueTotal = (stats?.today ?? 0) + (stats?.doneToday ?? 0);
  const tabs: [string, string, number | undefined][] = [['open', 'Open', stats?.open], ['today', 'Today', stats?.today], ['upcoming', 'Later', stats?.later], ['done', 'Done', stats?.done]];
  const add = (title: string) => store.create('tasks', { title, status: 'todo', priority: 0, due_date: td });
  return (
    <View style={{ flex: 1 }}>
      <Soft>
        <ScreenHeader title="Tasks" badge={dueTotal ? `${stats?.doneToday ?? 0} of ${dueTotal} done` : undefined} />
        <View style={{ marginHorizontal: 14, marginTop: 6, flexDirection: 'row', backgroundColor: k.card, borderRadius: 18, padding: 4, borderWidth: 1, borderColor: k.line }} accessibilityRole="tablist">
          {tabs.map(([v, l, n]) => <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: filter === v }} onPress={() => setFilter(v)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, backgroundColor: filter === v ? TAB_COLOR[v] : 'transparent' }}>
            <Text style={{ fontWeight: '700', fontSize: 13, color: filter === v ? '#fff' : k.ink }}>{l}</Text>{n !== undefined ? <Text style={{ fontWeight: '800', fontSize: 15, color: filter === v ? '#fff' : TAB_COLOR[v] }}>{n}</Text> : null}</Pressable>)}
        </View>
        <View style={{ marginHorizontal: 14, marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: k.card, borderRadius: 18, borderWidth: 1, borderColor: k.line, paddingHorizontal: 12 }}>
          <MaterialCommunityIcons name="magnify" size={20} color={k.muted} /><RNInput accessibilityLabel="Search tasks" placeholder="Search tasks…" placeholderTextColor={k.muted} value={q} onChangeText={setQ} style={{ flex: 1, paddingVertical: 11, color: k.ink }} />
        </View>
        <FlatList data={shown} keyExtractor={(t) => t.id} renderItem={({ item }) => <TaskRow t={item} onOpen={() => navigation.navigate('TaskEdit', { id: item.id })} />}
          ListEmptyComponent={<EmptyState icon="check-circle-outline" title={filter === 'done' ? 'Nothing finished yet' : "You're all caught up!"} text={filter === 'done' ? 'Finished tasks will appear here.' : 'Nothing here right now. Enjoy it, or add something small.'} actionLabel={filter === 'done' ? undefined : 'Create task'} onAction={() => navigation.navigate('TaskEdit', {})} />}
          ListFooterComponent={filter === 'open' && !q && (stats?.open ?? 0) < 3 ? <View style={{ marginTop: 8 }}><SectionTitle>Quick add (tap to add for today)</SectionTitle>
            {SUGGEST.map(([e, t]) => <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Add task ${t}`} onPress={() => add(t)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 8, padding: 12, borderRadius: 18, backgroundColor: k.soft(0.08), borderWidth: 1, borderColor: k.line }}>
              <Text style={{ fontSize: 22 }}>{e}</Text><Text style={{ flex: 1, color: k.ink, fontWeight: '600' }}>{t}</Text><MaterialCommunityIcons name="plus-circle-outline" size={22} color={k.primary} /></Pressable>)}</View> : undefined}
          contentContainerStyle={{ paddingBottom: 120 }} />
        <PillFab label="Task" onPress={() => navigation.navigate('TaskEdit', {})} />
      </Soft>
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
  if (id && !existing && !f) return <View style={{ flex: 1 }}><ScreenTop title="Task" onBack={() => navigation.goBack()} /></View>;
  return (
    <View style={{ flex: 1 }}>
      <ScreenTop title={id ? 'Task' : 'New task'} onBack={() => navigation.goBack()} actions={<>{id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('tasks', id); navigation.goBack(); }} />}<Appbar.Action icon="check" accessibilityLabel="Save" onPress={save} /></>} />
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
