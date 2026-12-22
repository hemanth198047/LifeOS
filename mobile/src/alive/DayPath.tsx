/** The home page's signature: today as a winding path, with the companion standing on what comes next. */
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Text } from '../ui/paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { today } from '../core/util';
import { useGet, useOnline } from '../online';
import { useTokens } from '../ui/kit';
import { routeAllowed, useExperience } from '../experience';
import { browserTz } from '../core/tz';
import { clock, minutesOf, windowStops, type Stop } from '../core/daypath';
import { CompanionAvatar, type AvatarKind } from './parts';
import { toggleTask } from '../screens/Tasks';

const minutesNow = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const atOf = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
const ICON: Record<Stop['kind'], string> = { task: 'checkbox-blank-circle-outline', habit: 'repeat', event: 'calendar', study: 'book-open-variant', reflect: 'weather-night' };
const HUE: Record<Stop['kind'], string> = { task: '#0F6B63', habit: '#C9791A', event: '#2F5F9E', study: '#6A4FB0', reflect: '#5A6B7B' };

/** Today's stops. Tasks and habits work offline; events, planned times, study and the journal need the server. */
export function useDayStops() {
  const { mode } = useExperience(); const t = today();
  const local = useLive(async (s) => {
    const since = new Date(today() + 'T00:00:00').toISOString();
    const open = await s.list('tasks', { where: `${col('status')} in ('todo','in_progress','waiting') and ${col('due_date')} <= ?`, params: [today()] });
    const finished = await s.list('tasks', { where: `${col('status')} = 'done' and ${col('completed_at')} >= ?`, params: [since] });
    const habits = await s.list('habits', { where: `${col('archived_at')} is null` }); const logs = await s.list('habit_logs', { where: `${col('log_date')} = ?`, params: [today()] });
    return { tasks: [...open, ...finished], habits, logged: new Set(logs.map((l) => l.habit_id)) };
  });
  const day = useGet<any>(routeAllowed(mode, 'Planner') ? `/planner/day?date=${t}&tz=${encodeURIComponent(browserTz())}` : null, [t]);
  const study = useGet<any>(routeAllowed(mode, 'StudyToday') ? '/me/study-plans/today' : null);
  const journal = useGet<any[]>(routeAllowed(mode, 'Journal') ? '/journal' : null);
  const stops: Stop[] = [];
  const blocks: any[] = day.data?.blocks ?? []; const planned = new Map(blocks.filter((b) => b.taskId).map((b) => [b.taskId, atOf(b.startAt)]));
  for (const x of local?.tasks ?? []) {
    const late = x.due_date < t && x.status !== 'done';
    stops.push({ key: 't' + x.id, id: x.id, kind: 'task', title: x.title, done: x.status === 'done', at: late ? null : minutesOf(x.due_time) ?? planned.get(x.id) ?? null, sub: late ? 'overdue' : 'task' });
  }
  for (const h of local?.habits ?? []) stops.push({ key: 'h' + h.id, id: h.id, kind: 'habit', title: h.name, done: local!.logged.has(h.id), at: minutesOf(h.reminder_time), sub: 'habit' });
  for (const o of (day.data?.occurrences ?? []).filter((o: any) => !o.allDay)) stops.push({ key: 'e' + o.eventId + o.start, id: o.eventId, kind: 'event', title: o.title, done: false, at: atOf(o.start), sub: o.location || 'event' });
  const listed = new Set((local?.tasks ?? []).map((x) => x.id));
  for (const b of blocks.filter((b) => !b.taskId || !listed.has(b.taskId))) stops.push({ key: 'b' + b.id, id: b.id, kind: 'event', title: b.title, done: false, at: atOf(b.startAt), sub: 'planned' });
  for (const s of study.data?.today ?? []) stops.push({ key: 's' + s.id, id: s.id, kind: 'study', title: s.title, done: s.status === 'done', at: null, sub: `${s.minutes} min study` });
  if (journal.data) stops.push({ key: 'reflect', id: 'reflect', kind: 'reflect', title: 'Wind down and reflect', done: journal.data.some((e) => e.entryDate === t), at: 21 * 60 + 30, sub: 'journal' });
  return { stops, ready: !!local, reloadStudy: study.reload };
}

export function DayPath({ navigation, onAdd }: { navigation: any; onAdd: () => void }) {
  const k = useTokens(); const { store } = useApp(); const o = useOnline(); const { mode, prefs } = useExperience(); const s = Math.max(1, prefs.text_scale / 100);
  const [h, setH] = useState(0); const [now, setNow] = useState(minutesNow()); useEffect(() => { const id = setInterval(() => setNow(minutesNow()), 60_000); return () => clearInterval(id); }, []);
  const { stops, ready, reloadStudy } = useDayStops(); const buddy = useGet<any>('/me/companion');
  const ROW = 58 * s; const CUR = 128 * s;
  const w = windowStops(stops, now, h ? 1 + Math.floor((h - CUR) / ROW) : 1);
  const heights = w.shown.map((_, i) => (i === w.current ? CUR : ROW));
  const xs = w.shown.map((_, i) => (i === w.current ? 32 : i % 2 ? 46 : 20));
  const ys = heights.map((hh, i) => heights.slice(0, i).reduce((a, b) => a + b, 0) + hh / 2);
  const toggle = async (x: Stop) => {
    if (x.kind === 'task') { const row = (await store.list('tasks', { where: 'id = ?', params: [x.id] }))[0]; if (row) await toggleTask(store, row); }
    else if (x.kind === 'habit') { const id = `${x.id}|${today()}`; if (x.done) await store.remove('habit_logs', id); else await store.create('habit_logs', { habit_id: x.id, log_date: today(), value: 1 }, id); }
    else if (x.kind === 'study') { try { await o.send('PATCH', `/me/study-plans/items/${x.id}`, { status: x.done ? 'planned' : 'done' }); reloadStudy(); } catch { open(x); } }
    else open(x);
  };
  const open = (x: Stop) => {
    if (x.kind === 'task') navigation.navigate('TaskEdit', { id: x.id }); else if (x.kind === 'habit') navigation.navigate('HabitEdit', { id: x.id });
    else navigation.navigate(x.kind === 'event' ? 'Calendar' : x.kind === 'study' ? 'StudyToday' : 'Journal');
  };
  const note = [w.before ? `${w.before} earlier` : '', w.after ? `${w.after} later` : ''].filter(Boolean).join(' · ');
  return (
    <View style={{ flex: 1, minHeight: 240, marginHorizontal: 14, marginTop: 6, borderRadius: 24, backgroundColor: k.card, borderWidth: k.child ? 3 : 1, borderColor: k.line, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>
        <Text accessibilityRole="header" style={[k.heading, { fontSize: 18, color: k.ink }]}>{k.child ? 'Today’s trail' : 'Your day path'}</Text>
        <Text style={{ fontSize: 12, fontWeight: '700', color: k.primary }}>{w.total ? `${w.done} of ${w.total} done` : ''}{note ? `  ·  ${note}` : ''}</Text>
      </View>
      <View style={{ flex: 1 }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {ready && !w.total ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 8 }}>
            <Text style={{ fontSize: 34 }}>{k.child ? '🌟' : '🌱'}</Text><Text style={[k.heading, { fontSize: 18, color: k.ink, textAlign: 'center' }]}>{k.child ? 'Let’s plan an adventure' : 'Your day is open'}</Text>
            <Text style={{ color: k.muted, textAlign: 'center' }}>Add one thing and your path starts here.</Text><Button mode="contained" icon="plus" onPress={onAdd}>Add</Button>
          </View>
        ) : h ? (
          <View>
            <Svg width={90} height={h} style={{ position: 'absolute', left: 8, top: 0 }}>
              {ys.slice(1).map((y, i) => <Path key={i} d={`M${xs[i]} ${ys[i]} C${xs[i]} ${(ys[i] + y) / 2} ${xs[i + 1]} ${(ys[i] + y) / 2} ${xs[i + 1]} ${y}`} stroke={w.shown[i].done ? k.primary : k.line} strokeWidth={k.child ? 8 : 4} strokeLinecap="round" strokeDasharray={w.shown[i].done ? undefined : '2 10'} fill="none" />)}
            </Svg>
            {w.shown.map((x, i) => { const cur = i === w.current; const size = cur ? 52 : 28; const time = x.at !== null ? clock(x.at) : null; return (
              <View key={x.key} style={{ height: heights[i] }}>
                <Pressable accessibilityRole={cur ? 'button' : 'checkbox'} accessibilityState={{ checked: x.done }} accessibilityLabel={cur ? 'Talk to your companion' : `Mark ${x.title} ${x.done ? 'not done' : 'done'}`} hitSlop={10}
                  onPress={() => (cur ? navigation.navigate('Companion') : toggle(x))}
                  style={{ position: 'absolute', left: 8 + xs[i] - size / 2, top: heights[i] / 2 - size / 2, width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: cur ? k.tint(k.fab, 0.3) : x.done ? k.primary : k.card, borderWidth: cur || x.done ? 0 : 3, borderColor: HUE[x.kind] }}>
                  {cur ? <CompanionAvatar look={buddy.data?.look} kind={(buddy.data?.avatar ?? 'orb') as AvatarKind} state="happy" size={46} label={buddy.data?.name ?? 'Your companion'} />
                    : <MaterialCommunityIcons name={(x.done ? 'check' : ICON[x.kind]) as any} size={15} color={x.done ? k.onPrimary : HUE[x.kind]} />}
                </Pressable>
                {cur ? (
                  <View style={{ position: 'absolute', left: 74, right: 10, top: 6, bottom: 6, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 18, backgroundColor: k.tint(k.fab, 0.14) }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: k.dark ? k.fab : '#8A4B00' }}>{k.child ? 'YOU ARE HERE' : x.sub === 'overdue' ? 'OVERDUE' : 'NEXT'}{time ? ` · ${time}` : ''}</Text>
                    <Pressable accessibilityRole="button" onPress={() => open(x)}><Text numberOfLines={2} style={{ fontWeight: '800', fontSize: k.child ? 18 : 16, color: k.ink }}>{x.title}</Text></Pressable>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      {x.kind === 'task' && routeAllowed(mode, 'Focus') ? <Button mode="contained" compact onPress={() => navigation.navigate('Focus')}>Start focus</Button> : null}
                      {x.kind === 'study' ? <Button mode="contained" compact onPress={() => open(x)}>Start</Button> : null}
                      {x.kind === 'event' || x.kind === 'reflect' ? <Button mode="contained" compact onPress={() => open(x)}>{x.kind === 'reflect' ? 'Write' : 'Open'}</Button>
                        : <Button mode={x.kind === 'habit' || (x.kind === 'task' && !routeAllowed(mode, 'Focus')) ? 'contained' : 'outlined'} compact onPress={() => toggle(x)}>Done</Button>}
                    </View>
                  </View>
                ) : (
                  <Pressable accessibilityRole="button" accessibilityLabel={`${x.title}${time ? ', ' + time : ''}`} onPress={() => open(x)} style={{ position: 'absolute', left: 92, right: 12, top: 0, bottom: 0, justifyContent: 'center' }}>
                    <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: k.child ? 16 : 14, color: x.done ? k.muted : k.ink, textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.title}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 12, color: k.muted }}>{[time, x.sub].filter(Boolean).join(' · ')}</Text>
                  </Pressable>
                )}
              </View>); })}
          </View>
        ) : null}
      </View>
    </View>
  );
}
