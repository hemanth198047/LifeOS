import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Holidays from 'date-holidays';
import { Button, Chip, Dialog, IconButton, List, Portal, Switch, Text, TextInput } from '../../ui/paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Panel, Purpose, SectionTitle, TabPills, EmptyState, useTokens } from '../../ui/kit';
import { Card3D as Card } from '../../alive/Card3D';
import { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { PickField } from '../../components/forms';
import { DateField, TimeField, Empty } from '../../components/ui';
import { OnlineStory } from '../../components/OnlineStory';
import { pickText, shareText } from '../../platform/files';
import { addDays, today, ymd } from '../../core/util';
import { browserTz, fromInstant, REMINDER_OPTIONS, REPEATS, toInstant } from '../../core/tz';

type Occ = { eventId: string; occurrenceDate: string; title: string; allDay: boolean; start: string; end: string; calendarId: string; color: string; recurring: boolean; location?: string; tz?: string };
type Draft = { id?: string; date?: string; occurrenceDate?: string } | null;

export function EventDialog({ draft, onClose, onSaved, calendars }: { draft: Draft; onClose: () => void; onSaved: () => void; calendars: any[] }) {
  const { act, banner } = useAct(); const o = useOnline(); const tzd = browserTz();
  const blank = { title: '', date: today(), endDate: today(), start: '09:00', end: '10:00', allDay: false, tz: tzd, rrule: '', location: '', meetingUrl: '', description: '', busy: true, reminders: ['10'] as string[], calendarId: '' };
  const [f, setF] = useState<any>(blank); const [recurring, setRecurring] = useState(false); const [conflicts, setConflicts] = useState<{ title: string }[]>([]);
  useEffect(() => {
    if (!draft) return; setConflicts([]);
    if (draft.id) { act('GET', `/events/${draft.id}`).then((e) => { if (!e) return; const tz = e.tz ?? tzd; const s = e.allDay ? { date: e.startDate, time: '00:00' } : fromInstant(e.startAt, tz); const en = e.allDay ? { date: addDays(e.endDate, -1), time: '00:00' } : fromInstant(e.endAt, tz);
      setF({ title: e.title, date: s.date, endDate: en.date, start: s.time, end: en.time, allDay: e.allDay, tz, rrule: e.rrule ?? '', location: e.location ?? '', meetingUrl: e.meetingUrl ?? '', description: e.description ?? '', busy: e.busy, reminders: (e.reminders ?? []).map(String), calendarId: e.calendarId }); setRecurring(!!e.rrule); }); }
    else { const d = draft.date ?? today(); setF({ ...blank, date: d, endDate: d, calendarId: calendars[0]?.id ?? '' }); setRecurring(false); }
  }, [draft?.id, draft?.date]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!draft || f.allDay || !f.date) return; let s: string, e: string; try { s = toInstant(f.date, f.start, f.tz); e = toInstant(f.endDate || f.date, f.end, f.tz); } catch { return; } if (!(e > s)) return;
    const h = setTimeout(() => o.send<any[]>('GET', `/calendar/conflicts?start=${encodeURIComponent(s)}&end=${encodeURIComponent(e)}${draft.id ? `&excludeEventId=${draft.id}` : ''}`).then(setConflicts).catch(() => setConflicts([])), 400); return () => clearTimeout(h);
  }, [f.date, f.endDate, f.start, f.end, f.tz, f.allDay]);   // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const save = async () => {
    const body: Record<string, unknown> = { calendarId: f.calendarId || undefined, title: f.title, description: f.description || undefined, location: f.location || undefined, meetingUrl: f.meetingUrl || undefined, allDay: f.allDay, rrule: f.rrule || undefined, busy: f.busy, reminders: f.reminders.map(Number) };
    if (f.allDay) { body.startDate = f.date; body.endDate = addDays(f.endDate || f.date, 1); } else { body.tz = f.tz; body.startAt = toInstant(f.date, f.start, f.tz); body.endAt = toInstant(f.endDate || f.date, f.end, f.tz); }
    const r = draft?.id ? await act('PUT', `/events/${draft.id}`, body) : await act('POST', '/events', body); if (r) { onSaved(); onClose(); }
  };
  const remove = async (only: boolean) => { if (!draft?.id) return; const r = only && draft.occurrenceDate ? await act('POST', `/events/${draft.id}/cancel-occurrence?date=${draft.occurrenceDate}`) : await act('DELETE', `/events/${draft.id}`); if (r) { onSaved(); onClose(); } };
  return (<Portal><Dialog visible={!!draft} onDismiss={onClose} style={{ maxHeight: '92%' }}><Dialog.Title>{draft?.id ? 'Edit event' : 'New event'}</Dialog.Title>
    <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8 }}>{banner}
      <TextInput label="Title *" value={f.title} onChangeText={(v) => set('title', v)} />
      <List.Item title="All day" right={() => <Switch value={f.allDay} onValueChange={(v) => set('allDay', v)} />} />
      <DateField label="Start date" value={f.date} onChange={(v) => v && set('date', v)} />{!f.allDay && <TimeField label="Start" value={f.start} onChange={(v) => v && set('start', v)} />}
      <DateField label="End date" value={f.endDate} onChange={(v) => v && set('endDate', v)} />{!f.allDay && <TimeField label="End" value={f.end} onChange={(v) => v && set('end', v)} />}
      {!f.allDay && <TextInput label="Time zone (IANA)" value={f.tz} onChangeText={(v) => set('tz', v)} />}
      {conflicts.length > 0 && <Text style={{ color: 'orange', marginVertical: 4 }}>Conflict: overlaps with {conflicts.map((c) => c.title).join(', ')}</Text>}
      <PickField label="Repeat" clearable={false} value={f.rrule} onChange={(v) => set('rrule', v ?? '')} options={REPEATS.map((r) => ({ value: r.value || '', label: r.label }))} />
      {calendars.length > 1 && <PickField label="Calendar" clearable={false} value={f.calendarId} onChange={(v) => set('calendarId', v)} options={calendars.map((c) => ({ value: c.id, label: c.name }))} />}
      <Text variant="labelLarge" style={{ marginTop: 8 }}>Reminders</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{REMINDER_OPTIONS.map((r) => <Chip key={r.value} selected={f.reminders.includes(r.value)} onPress={() => set('reminders', f.reminders.includes(r.value) ? f.reminders.filter((x: string) => x !== r.value) : [...f.reminders, r.value])}>{r.label}</Chip>)}</View>
      <TextInput label="Location" value={f.location} onChangeText={(v) => set('location', v)} style={{ marginTop: 4 }} /><TextInput label="Meeting link" value={f.meetingUrl} onChangeText={(v) => set('meetingUrl', v)} style={{ marginTop: 4 }} /><TextInput label="Notes" multiline value={f.description} onChangeText={(v) => set('description', v)} style={{ marginTop: 4 }} />
      <List.Item title="Show as busy" right={() => <Switch value={f.busy} onValueChange={(v) => set('busy', v)} />} />
      {draft?.id && <OnlineStory type="event" id={draft.id} />}</ScrollView></Dialog.ScrollArea>
    <Dialog.Actions>{draft?.id && recurring && draft.occurrenceDate && <Button onPress={() => remove(true)}>Delete this one</Button>}{draft?.id && <Button onPress={() => remove(false)}>{recurring ? 'Delete series' : 'Delete'}</Button>}<Button onPress={onClose}>Cancel</Button><Button disabled={!f.title.trim()} onPress={save}>Save</Button></Dialog.Actions></Dialog></Portal>);
}

const dayOf = (iso: string) => ymd(new Date(iso));
export function CalendarScreen() {
  const nav = useNavigation<any>(); const o = useOnline(); const { act, banner, setMsg } = useAct();
  const [view, setView] = useState('month'); const [anchor, setAnchor] = useState(today()); const [sel, setSel] = useState(today()); const [show, setShow] = useState({ tasks: true, blocks: true, holidays: true }); const [draft, setDraft] = useState<Draft>(null); const [imp, setImp] = useState<any>(null);
  const first = anchor.slice(0, 8) + '01'; const range = useMemo(() => {
    if (view === 'month') { const d = new Date(first + 'T12:00:00'); const lead = (d.getDay() + 6) % 7; const from = addDays(first, -lead); return { from, to: addDays(from, 42) }; }
    if (view === 'week') { const d = new Date(anchor + 'T12:00:00'); const from = addDays(anchor, -((d.getDay() + 6) % 7)); return { from, to: addDays(from, 7) }; }
    if (view === 'day') return { from: anchor, to: addDays(anchor, 1) }; return { from: anchor, to: addDays(anchor, 31) };   // agenda
  }, [view, anchor, first]);
  const cals = useGet<any[]>('/calendars'); const prefs = useGet<{ country: string | null; timezone: string }>('/me/planning-prefs');
  const occ = useGet<Occ[]>(`/calendar/occurrences?from=${encodeURIComponent(new Date(range.from + 'T00:00:00').toISOString())}&to=${encodeURIComponent(new Date(range.to + 'T00:00:00').toISOString())}`, [range.from, range.to]);
  const tasks = useGet<any[]>(show.tasks ? '/tasks?view=all' : null); const [blocks, setBlocks] = useState<any[]>([]);
  useEffect(() => { if (!show.blocks || !o.ready) { setBlocks([]); return; } let dead = false; (async () => { const days: string[] = []; for (let d = range.from; d < range.to && days.length < 8; d = addDays(d, 1)) days.push(d); if (view === 'month' || view === 'agenda') days.length = 0; const out: any[] = []; for (const d of days) { try { out.push(...((await o.send<any>('GET', `/planner/day?date=${d}`)).blocks ?? [])); } catch { /* ignore */ } } if (!dead) setBlocks(out); })(); return () => { dead = true; }; }, [show.blocks, range.from, range.to, o.ready, view]);   // eslint-disable-line react-hooks/exhaustive-deps
  const holidays = useMemo(() => { if (!show.holidays || !prefs.data?.country) return {} as Record<string, string>; try { const hd = new Holidays(prefs.data.country); const out: Record<string, string> = {}; for (const y of new Set([+range.from.slice(0, 4), +range.to.slice(0, 4)])) hd.getHolidays(y).filter((h: any) => h.type === 'public').forEach((h: any) => { out[h.date.slice(0, 10)] = h.name; }); return out; } catch { return {}; } }, [show.holidays, prefs.data?.country, range.from, range.to]);
  const visible = new Set((cals.data ?? []).filter((c) => c.visible).map((c) => c.id));
  type Item = { key: string; day: string; time: string; title: string; sub?: string; kind: 'event' | 'task' | 'block' | 'holiday'; color?: string; ev?: Occ; taskId?: string };
  const items: Item[] = useMemo(() => {
    const out: Item[] = [];
    (occ.data ?? []).filter((x) => visible.size === 0 || visible.has(x.calendarId)).forEach((x) => out.push({ key: `${x.eventId}|${x.occurrenceDate}`, day: x.allDay ? x.start.slice(0, 10) : dayOf(x.start), time: x.allDay ? 'All day' : new Date(x.start).toTimeString().slice(0, 5), title: x.title, sub: x.location, kind: 'event', color: x.color, ev: x }));
    if (show.tasks) (tasks.data ?? []).filter((t) => t.dueDate && t.status !== 'done' && t.status !== 'cancelled' && t.dueDate >= range.from && t.dueDate < range.to).forEach((t) => out.push({ key: 't' + t.id, day: t.dueDate, time: t.dueTime ? String(t.dueTime).slice(0, 5) : 'Task', title: `☐ ${t.title}`, kind: 'task', taskId: t.id }));
    if (show.blocks) blocks.forEach((b) => out.push({ key: 'b' + b.id, day: dayOf(b.startAt), time: new Date(b.startAt).toTimeString().slice(0, 5), title: `▣ ${b.title}`, kind: 'block' }));
    Object.entries(holidays).forEach(([d, n]) => { if (d >= range.from && d < range.to) out.push({ key: 'h' + d, day: d, time: 'Holiday', title: n, kind: 'holiday' }); });
    return out.sort((a, b) => (a.day + (a.time.length === 5 ? a.time : '00:00')).localeCompare(b.day + (b.time.length === 5 ? b.time : '00:00')));
  }, [occ.data, tasks.data, blocks, holidays, show, range.from, range.to, cals.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  const byDay = (d: string) => items.filter((i) => i.day === d); const reload = () => { occ.reload(); cals.reload(); };
  const shift = (n: number) => { if (view === 'month') { const d = new Date(first + 'T12:00:00'); d.setMonth(d.getMonth() + n); setAnchor(ymd(d)); } else { const a = addDays(anchor, n * (view === 'week' ? 7 : view === 'day' ? 1 : 31)); setAnchor(a); setSel(a); } };
  const open = (i: Item) => { if (i.kind === 'event' && i.ev) setDraft({ id: i.ev.eventId, occurrenceDate: i.ev.occurrenceDate }); else if (i.kind === 'task') nav.navigate('TaskEdit', { id: i.taskId }); };
  const days = view === 'month' ? [sel] : Array.from(new Set(items.map((i) => i.day)));
  const cells = view === 'month' ? Array.from({ length: 42 }, (_, i) => addDays(range.from, i)) : [];
  const _title = view === 'month' ? new Date(first + 'T12:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : `${range.from}${view === 'day' ? '' : ' →'}`;
  const k = useTokens(); const kindColor = (i: Item) => i.color ?? (i.kind === 'holiday' ? '#e11d48' : i.kind === 'task' ? '#10b981' : i.kind === 'block' ? '#8b5cf6' : k.primary);
  const fmtDay = (d: string, o: Intl.DateTimeFormatOptions) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, o);
  const Card1 = ({ i }: { i: Item }) => (
    <Pressable accessibilityRole="button" onPress={() => open(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginHorizontal: 14, marginTop: 8, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <View style={{ width: 5, alignSelf: 'stretch', borderRadius: 3, backgroundColor: kindColor(i) }} />
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: k.ink }} numberOfLines={2}>{i.title}</Text><Text style={{ color: k.muted, fontSize: 12.5 }}>{[i.time, i.sub].filter(Boolean).join(' · ')}</Text></View>
      <MaterialCommunityIcons name={i.kind === 'task' ? 'checkbox-blank-circle-outline' : i.kind === 'holiday' ? 'party-popper' : i.kind === 'block' ? 'timer-sand' : 'calendar'} size={20} color={kindColor(i)} />
    </Pressable>);
  const HOUR = 56; const START_H = 6; const END_H = 23;
  const mins = (hhmm: string) => +hhmm.slice(0, 2) * 60 + +hhmm.slice(3, 5);
  const Timeline = ({ d }: { d: string }) => {
    const all = byDay(d); const flat = all.filter((i) => !/^\d\d:\d\d$/.test(i.time)); const timed = all.filter((i) => /^\d\d:\d\d$/.test(i.time));
    const boxes = timed.map((i) => { const st = mins(i.time); let en = st + 30; if (i.ev && !i.ev.allDay) { const e = new Date(i.ev.end); en = Math.max(st + 20, e.getHours() * 60 + e.getMinutes() || st + 30); if (dayOf(i.ev.end) !== d) en = 24 * 60; } return { i, st, en, col: 0, cols: 1 }; });
    boxes.forEach((b, n) => { const used = boxes.slice(0, n).filter((o) => o.en > b.st && o.st < b.en).map((o) => o.col); while (used.includes(b.col)) b.col++; });
    boxes.forEach((b) => { b.cols = Math.max(b.col + 1, ...boxes.filter((o) => o.en > b.st && o.st < b.en).map((o) => o.col + 1)); });
    const nowM = d === today() ? new Date().getHours() * 60 + new Date().getMinutes() : -1;
    return (<View>
      {flat.length > 0 && <View style={{ marginHorizontal: 14, marginTop: 8, gap: 6 }}><Text style={{ color: k.muted, fontWeight: '700', fontSize: 12 }}>ALL DAY AND TASKS</Text>{flat.map((i) => <Pressable key={i.key} onPress={() => open(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 14, backgroundColor: k.tint(kindColor(i), 0.18) }}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: kindColor(i) }} /><Text style={{ flex: 1, color: k.ink, fontWeight: '700' }} numberOfLines={1}>{i.title}</Text><Text style={{ color: k.muted, fontSize: 12 }}>{i.time}</Text></Pressable>)}</View>}
      <View style={{ marginHorizontal: 14, marginTop: 12, height: (END_H - START_H) * HOUR + 10 }}>
        {Array.from({ length: END_H - START_H + 1 }, (_, h) => <View key={h} style={{ position: 'absolute', top: h * HOUR, left: 0, right: 0, flexDirection: 'row', alignItems: 'center' }}><Text style={{ width: 44, color: k.muted, fontSize: 11 }}>{String(START_H + h).padStart(2, '0')}:00</Text><View style={{ flex: 1, height: 1, backgroundColor: k.line }} /></View>)}
        {boxes.map((b) => { const top = Math.max(0, (b.st - START_H * 60) / 60 * HOUR); const h = Math.max(26, (b.en - b.st) / 60 * HOUR - 2); const w = `${100 / b.cols}%` as any;
          return <Pressable key={b.i.key} accessibilityRole="button" onPress={() => open(b.i)} style={{ position: 'absolute', top: top + 8, left: 48, right: 0, width: undefined, marginLeft: 0 }}><View style={{ marginLeft: `${(b.col / b.cols) * 100}%` as any, width: w, height: h, borderRadius: 12, padding: 6, backgroundColor: k.tint(kindColor(b.i), 0.3), borderLeftWidth: 4, borderLeftColor: kindColor(b.i), overflow: 'hidden' }}><Text style={{ fontWeight: '800', color: k.ink, fontSize: 12.5 }} numberOfLines={h > 44 ? 2 : 1}>{b.i.title}</Text>{h > 40 ? <Text style={{ color: k.muted, fontSize: 11 }}>{b.i.time}</Text> : null}</View></Pressable>; })}
        {nowM >= START_H * 60 && nowM <= END_H * 60 && <View pointerEvents="none" style={{ position: 'absolute', top: (nowM - START_H * 60) / 60 * HOUR + 8, left: 40, right: 0, height: 2, backgroundColor: '#ef4444' }} />}
      </View></View>);
  };
  const weekDays = view === 'week' ? Array.from({ length: 7 }, (_, n) => addDays(range.from, n)) : [];
  return (<OnlineScreen title="Calendar" actions={<Button onPress={() => setDraft({ date: sel })}>New</Button>}>{banner}
    <Purpose title="Your day at a glance" icon="calendar-month" hue="#06b6d4">Events, tasks with due dates, planned time blocks and public holidays in one place. Tap anything to open it, or tap New to add an event.</Purpose>
    <TabPills value={view} onChange={(v) => { setView(v); if (v === 'day') setAnchor(sel); }} items={[{ value: 'day', label: 'Day', icon: 'clock-outline' }, { value: 'week', label: 'Week', icon: 'view-week' }, { value: 'month', label: 'Month', icon: 'calendar-month' }, { value: 'agenda', label: 'Agenda', icon: 'format-list-bulleted' }]} />
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 14 }}>
      <IconButton icon="chevron-left" onPress={() => shift(-1)} accessibilityLabel="Previous" />
      <Pressable onPress={() => { setAnchor(today()); setSel(today()); }} accessibilityLabel="Go to today"><Text style={{ fontSize: 18, fontWeight: '800', color: k.ink, textAlign: 'center' }}>{view === 'month' ? fmtDay(first, { month: 'long', year: 'numeric' }) : view === 'day' ? fmtDay(anchor, { weekday: 'long', day: 'numeric', month: 'short' }) : view === 'week' ? `${fmtDay(range.from, { day: 'numeric', month: 'short' })} – ${fmtDay(addDays(range.to, -1), { day: 'numeric', month: 'short' })}` : 'Next 30 days'}</Text><Text style={{ color: k.primary, fontSize: 11.5, fontWeight: '700', textAlign: 'center' }}>Tap for today</Text></Pressable>
      <IconButton icon="chevron-right" onPress={() => shift(1)} accessibilityLabel="Next" />
    </View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginHorizontal: 14, marginBottom: 4 }}><Chip selected={show.tasks} onPress={() => setShow({ ...show, tasks: !show.tasks })}>Tasks</Chip><Chip selected={show.blocks} onPress={() => setShow({ ...show, blocks: !show.blocks })}>Time blocks</Chip><Chip selected={show.holidays} disabled={!prefs.data?.country} onPress={() => setShow({ ...show, holidays: !show.holidays })}>Holidays</Chip>
      {(cals.data ?? []).map((c) => <Chip key={c.id} selected={c.visible} style={{ backgroundColor: c.visible ? c.color + '55' : undefined }} onPress={async () => { await act('PATCH', `/calendars/${c.id}`, { name: c.name, visible: !c.visible }); reload(); }}>{c.name}</Chip>)}</View>
    {(view === 'month' || view === 'week') && <Panel style={{ paddingHorizontal: 6 }}>
      <View style={{ flexDirection: 'row' }}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', color: k.muted, fontSize: 11, fontWeight: '700' }}>{d}</Text>)}</View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{(view === 'month' ? cells : weekDays).map((d) => { const its = byDay(d); const inM = view === 'week' || d.slice(0, 7) === first.slice(0, 7); const isSel = d === sel; const isToday = d === today();
        return <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${fmtDay(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${its.length} items`} onPress={() => { setSel(d); }} style={{ width: '14.285%', alignItems: 'center', paddingVertical: 5 }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: isSel ? k.primary : 'transparent', borderWidth: isToday && !isSel ? 2 : 0, borderColor: k.primary }}><Text style={{ fontWeight: '800', color: isSel ? '#fff' : inM ? k.ink : k.muted, opacity: inM ? 1 : 0.45 }}>{+d.slice(8)}</Text></View>
          <View style={{ flexDirection: 'row', gap: 2, height: 7, marginTop: 2 }}>{Array.from(new Set(its.map(kindColor))).slice(0, 3).map((c) => <View key={c} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: c }} />)}</View>
        </Pressable>; })}</View></Panel>}
    {view === 'day' && <Timeline d={anchor} />}
    {view === 'month' && <><SectionTitle>{fmtDay(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</SectionTitle>{byDay(sel).length === 0 ? <EmptyState emoji="🌤️" title="Nothing on this day" actionLabel="Add an event" onAction={() => setDraft({ date: sel })} /> : byDay(sel).map((i) => <Card1 key={i.key} i={i} />)}</>}
    {view === 'week' && <><SectionTitle>{fmtDay(sel, { weekday: 'long', day: 'numeric', month: 'long' })}</SectionTitle>{byDay(sel).length === 0 ? <EmptyState emoji="🌤️" title="Nothing on this day" actionLabel="Add an event" onAction={() => setDraft({ date: sel })} /> : byDay(sel).map((i) => <Card1 key={i.key} i={i} />)}</>}
    {view === 'agenda' && (days.length === 0 ? <EmptyState emoji="📅" title="Nothing coming up in the next 30 days" actionLabel="Add an event" onAction={() => setDraft({ date: sel })} /> : days.map((d) => <View key={d} style={{ flexDirection: 'row', marginTop: 10 }}>
      <View style={{ width: 62, alignItems: 'center', paddingTop: 10 }}><Text style={{ color: d === today() ? k.primary : k.muted, fontWeight: '800', fontSize: 11.5 }}>{d === today() ? 'TODAY' : fmtDay(d, { weekday: 'short' }).toUpperCase()}</Text><Text style={{ color: k.ink, fontWeight: '800', fontSize: 24 }}>{+d.slice(8)}</Text><Text style={{ color: k.muted, fontSize: 11 }}>{fmtDay(d, { month: 'short' })}</Text></View>
      <View style={{ flex: 1, marginLeft: -14 }}>{byDay(d).map((i) => <Card1 key={i.key} i={i} />)}</View></View>))}
    <Panel>
      <Text style={{ fontWeight: '800', color: k.ink, fontSize: 15 }}>Bring your calendar in or share it out</Text>
      <Text style={{ color: k.muted, fontSize: 13, lineHeight: 19, marginTop: 4 }}>An .ics file is the standard calendar file that Google Calendar, Outlook and Apple Calendar all understand. Use it to move events between them and Livoriyo, or to keep a backup.</Text>
      <View style={{ gap: 8, marginTop: 10 }}>
        <Button icon="file-import" mode="outlined" onPress={async () => { const f = await pickText(['text/calendar', '*/*']); if (!f) return; const p = await act('POST', '/calendar/import/preview', { ics: f.text }); if (p) setImp({ ics: f.text, total: p.total, fresh: p.new, dup: p.duplicates }); }}>Bring in events from Google or Outlook (.ics file)</Button>
        <Text style={{ color: k.muted, fontSize: 12, marginTop: -4 }}>In Google Calendar choose Settings, then Import and export, to get a file. Pick it here and you see a preview before anything is added.</Text>
        <Button icon="file-export" mode="outlined" onPress={async () => { try { await shareText('livoriyo.ics', await o.session.text(`${o.base}/calendar/export.ics`), 'text/calendar'); } catch (e: any) { setMsg(e?.message); } }}>Send my events to another calendar or backup (.ics file)</Button>
        <Text style={{ color: k.muted, fontSize: 12, marginTop: -4 }}>Creates a file you can email to yourself or import into another calendar app.</Text></View>
    </Panel>
    <EventDialog draft={draft} onClose={() => setDraft(null)} onSaved={reload} calendars={cals.data ?? []} />
    <Portal><Dialog visible={!!imp} onDismiss={() => setImp(null)}><Dialog.Title>Import calendar file</Dialog.Title><Dialog.Content>{imp && <Text>{imp.total} events found: {imp.fresh} new, {imp.dup} already imported (skipped).</Text>}</Dialog.Content>
      <Dialog.Actions><Button onPress={() => setImp(null)}>Cancel</Button><Button disabled={!imp || imp.fresh === 0} onPress={async () => { const r = await act('POST', '/calendar/import', { ics: imp.ics }, 'Imported'); setImp(null); if (r) { reload(); setMsg(`Imported ${r.created} events. Undo from the web if needed (batch ${r.batchId}).`); } }}>Import</Button></Dialog.Actions></Dialog></Portal>
  </OnlineScreen>);
}
