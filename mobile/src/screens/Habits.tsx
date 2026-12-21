import React, { useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Appbar, Button, ProgressBar, Text, TextInput } from 'react-native-paper';
import { EmptyState, PageHeader, Panel, PillFab, ScreenHeader, SectionTitle, Soft, useTokens } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { addDays, today } from '../core/util';
import { TimeField } from '../components/ui';
import { StorySection } from '../components/Story';

export function streakOf(dates: Set<string>): number { let d = today(); if (!dates.has(d)) d = addDays(d, -1); let n = 0; while (dates.has(d)) { n++; d = addDays(d, -1); } return n; }

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const weekDays = () => { const d = new Date(); const dow = (d.getDay() + 6) % 7; const mon = addDays(today(), -dow); return Array.from({ length: 7 }, (_, i) => addDays(mon, i)); };
const part = (t?: string | null) => { if (!t) return 3; const h = parseInt(String(t).slice(0, 2), 10); return h < 12 ? 0 : h < 17 ? 1 : 2; };
const PARTS = [['🌅 Morning', '#f59e0b'], ['☀️ Afternoon', '#f97316'], ['🌙 Evening', '#8b5cf6'], ['✨ Anytime', '#10b981']];
const STARTERS = [['💧', 'Drink water'], ['📖', 'Read 10 minutes'], ['🚶', 'Go for a walk'], ['📝', 'Write in a journal']];

export function HabitsScreen({ navigation }: any) {
  const { store } = useApp(); const k = useTokens();
  const data = useLive(async (s) => { const habits = await s.list('habits', { where: `${col('archived_at')} is null`, order: 'local_updated_at desc' }); const logs = await s.list('habit_logs', { where: `${col('log_date')} >= ?`, params: [addDays(today(), -400)] });
    const by = new Map<string, Set<string>>(); logs.forEach((l) => { if (!by.has(l.habit_id)) by.set(l.habit_id, new Set()); by.get(l.habit_id)!.add(l.log_date); }); return { habits, by }; });
  const toggle = async (hid: string, done: boolean) => { const id = `${hid}|${today()}`; if (done) await store.remove('habit_logs', id); else await store.create('habit_logs', { habit_id: hid, log_date: today(), value: 1 }, id); };
  const habits = data?.habits ?? []; const by = data?.by ?? new Map<string, Set<string>>(); const td = today();
  const doneN = habits.filter((h) => by.get(h.id)?.has(td)).length; const best = habits.reduce((m, h) => Math.max(m, streakOf(by.get(h.id) ?? new Set())), 0);
  const days = weekDays(); const anyOn = (d: string) => habits.some((h) => by.get(h.id)?.has(d));
  const groups = PARTS.map(([label, hue], i) => ({ label, hue, items: habits.filter((h) => part(h.reminder_time) === i) })).filter((g) => g.items.length);
  return (
    <View style={{ flex: 1 }}>
      <Soft>
        <ScreenHeader title="Habits" badge={best ? `🔥 ${best} day streak` : undefined} />
        <FlatList data={groups} keyExtractor={(g) => g.label} contentContainerStyle={{ paddingBottom: 120 }}
          ListHeaderComponent={<View>
            <Panel style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{days.map((d, i) => { const on = anyOn(d); const isToday = d === td; return (
                <View key={d} style={{ alignItems: 'center', gap: 5 }} accessible accessibilityLabel={`${WEEK[i]}, ${on ? 'done' : isToday ? 'today' : d > td ? 'coming up' : 'missed'}`}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: isToday ? k.primary : k.muted }}>{WEEK[i]}</Text>
                  <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? k.primary : 'transparent', borderWidth: on ? 0 : 2, borderColor: isToday ? k.primary : k.line }}>
                    {on ? <MaterialCommunityIcons name="check" size={18} color="#fff" /> : null}</View></View>); })}</View>
              {habits.length ? <View style={{ gap: 6 }}><Text style={{ fontWeight: '800', color: k.ink }}>Today: {doneN} of {habits.length} done</Text><ProgressBar progress={habits.length ? doneN / habits.length : 0} color={k.primary} style={{ height: 10, borderRadius: 6 }} /></View> : null}
            </Panel>
            {!habits.length ? <View>
              <EmptyState emoji="🌱" title="Start with one small habit" text="Tiny habits, done daily, add up. Tap a starter or create your own." actionLabel="New habit" onAction={() => navigation.navigate('HabitEdit', {})} />
              <SectionTitle>Starter ideas (tap to add)</SectionTitle>
              {STARTERS.map(([e, t]) => <Pressable key={t} accessibilityRole="button" accessibilityLabel={`Add habit ${t}`} onPress={() => store.create('habits', { name: t, direction: 'build', measure: 'binary', target: 1, period: 'day', times_per_period: 1, difficulty: 3 })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 8, padding: 12, borderRadius: 18, backgroundColor: k.soft(0.08), borderWidth: 1, borderColor: k.line }}>
                <Text style={{ fontSize: 22 }}>{e}</Text><Text style={{ flex: 1, color: k.ink, fontWeight: '600' }}>{t}</Text><MaterialCommunityIcons name="plus-circle-outline" size={22} color={k.primary} /></Pressable>)}
            </View> : null}
          </View>}
          renderItem={({ item: g }) => {
            const gd = g.items.filter((h) => by.get(h.id)?.has(td)).length;
            return (<View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 18, marginTop: 18 }}>
                <Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>{g.label}</Text><Text style={{ fontWeight: '800', color: g.hue }}>{Math.round((gd / g.items.length) * 100)}%</Text></View>
              <View style={{ marginHorizontal: 18, marginTop: 6 }}><ProgressBar progress={gd / g.items.length} color={g.hue} style={{ height: 6, borderRadius: 4 }} /></View>
              {g.items.map((h) => { const dates = by.get(h.id) ?? new Set<string>(); const done = dates.has(td); const st = streakOf(dates);
                return (<Pressable key={h.id} accessibilityRole="button" accessibilityLabel={`${h.name}, ${st ? st + ' day streak' : 'no streak yet'}`} onPress={() => navigation.navigate('HabitEdit', { id: h.id })}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 10, padding: 14, borderRadius: 20, backgroundColor: done ? k.soft(0.14) : k.card, borderWidth: 1, borderColor: done ? k.primary : k.line, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Mark ${h.name} ${done ? 'not done' : 'done'} today`} hitSlop={10} onPress={() => toggle(h.id, done)}
                    style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: done ? k.primary : k.dark ? '#5b6078' : '#c4c9d8', backgroundColor: done ? k.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <MaterialCommunityIcons name="check" size={19} color="#fff" /> : null}</Pressable>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontWeight: '700', fontSize: 15.5, color: k.ink }}>{h.name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      {Array.from({ length: 7 }, (_, i) => addDays(td, i - 6)).map((d) => <View key={d} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dates.has(d) ? k.primary : k.soft(0.2) }} />)}
                      <Text style={{ fontSize: 12, color: k.muted, marginLeft: 6 }}>{st ? `🔥 ${st}-day streak` : 'No streak yet'}{h.reminder_time ? `  ·  ⏰ ${String(h.reminder_time).slice(0, 5)}` : ''}</Text></View>
                  </View></Pressable>); })}
            </View>); }} />
        <PillFab label="Habit" onPress={() => navigation.navigate('HabitEdit', {})} />
      </Soft>
    </View>
  );
}

export function HabitEditScreen({ route, navigation }: any) {
  const { store } = useApp(); const id: string | undefined = route.params?.id;
  const existing = useLive(async (s) => (id ? s.get('habits', id) : null), [id]);
  const [f, setF] = useState<any>(null);
  if (id && !existing) return <View style={{ flex: 1 }}><PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Habit" /></PageHeader></View>;
  const cur = f ?? existing ?? { name: '', description: '', reminder_time: null }; const set = (k: string, v: any) => setF({ ...cur, [k]: v });
  const save = async () => {
    if (!String(cur.name).trim()) return; const data = { name: String(cur.name).trim(), description: cur.description || null, reminder_time: cur.reminder_time || null };
    if (id) await store.update('habits', id, data); else await store.create('habits', { ...data, direction: 'build', measure: 'binary', target: 1, period: 'day', times_per_period: 1, difficulty: 3 });
    navigation.goBack();
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title={id ? 'Habit' : 'New habit'} />
        {id && <Appbar.Action icon="archive" accessibilityLabel="Archive" onPress={async () => { await store.update('habits', id, { archived_at: new Date().toISOString() }); navigation.goBack(); }} />}
        {id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('habits', id); navigation.goBack(); }} />}</PageHeader>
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
