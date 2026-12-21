import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Dialog, List, Portal, ProgressBar, SegmentedButtons, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useKeepAwake } from 'expo-keep-awake';
import * as Notifications from 'expo-notifications';
import { TimerRing } from '../../ui/kit';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { PickField, fmtMin, ResourceList } from '../../components/forms';
import { DateField, TimeField, Stat, Tabbed, Empty } from '../../components/ui';
import { shareText } from '../../platform/files';
import { addDays, today } from '../../core/util';

const clock = (s: number) => { const a = Math.max(0, Math.floor(s)); const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), x = a % 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };
const tzName = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const iso = (d: string, t: string) => new Date(`${d}T${t}:00`).toISOString();

/* ---------------- Focus ---------------- */
type Mode = 'pomodoro' | 'custom' | 'stopwatch' | 'countdown' | 'deep';
const DEFAULT_MIN: Record<Mode, number | null> = { pomodoro: 25, custom: 45, stopwatch: null, countdown: 10, deep: 90 };
function KeepAwake() { useKeepAwake(); return null; }

export function FocusScreen() {
  const cur = useGet<any>('/focus/current'); const sessions = useGet<any[]>('/focus/sessions?limit=10'); const report = useGet<any>(`/focus/report?days=14&tz=${encodeURIComponent(tzName())}`); const tasks = useGet<any[]>('/tasks?view=all'); const { act, banner } = useAct();
  const [mode, setMode] = useState<Mode>('pomodoro'); const [minutes, setMinutes] = useState('25'); const [task, setTask] = useState<string | null>(null); const [now, setNow] = useState(Date.now()); const [rounds, setRounds] = useState(0); const [rest, setRest] = useState<number | null>(null); const [distraction, setDistraction] = useState(''); const [ending, setEnding] = useState(false);
  const s = cur.data && cur.data.id ? cur.data : null;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const elapsed = s ? (now - +new Date(s.startedAt)) / 1000 : 0; const planned = s?.plannedMinutes ? s.plannedMinutes * 60 : null; const shown = planned ? planned - elapsed : elapsed;
  const refresh = () => { cur.reload(); sessions.reload(); report.reload(); };
  const end = async (status: 'completed' | 'abandoned', auto = false) => {
    if (!s || ending) return; setEnding(true);
    const endAt = auto && planned ? new Date(+new Date(s.startedAt) + planned * 1000).toISOString() : undefined;
    const r = await act('POST', `/focus/${s.id}/end`, { status, endAt }, status === 'completed' ? 'Session complete' : 'Session stopped'); refresh(); await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    if (r && status === 'completed' && s.mode === 'pomodoro') { const n = rounds + 1; setRounds(n); setRest(Date.now() + (n % 4 === 0 ? 15 : 5) * 60_000); } setEnding(false);
  };
  useEffect(() => { if (s && planned && elapsed >= planned) end('completed', true); });   // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    setRest(null); const m = Number(minutes) || 25; const r = await act('POST', '/focus', { mode, plannedMinutes: DEFAULT_MIN[mode] === null ? undefined : m, taskId: task ?? undefined }); refresh();
    if (r && DEFAULT_MIN[mode] !== null && (await Notifications.getPermissionsAsync()).granted) await Notifications.scheduleNotificationAsync({ content: { title: 'Focus session complete', body: 'Nice work. Time for a break?' }, trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: m * 60 } as any }).catch(() => {});
  };
  const breakLeft = rest ? Math.max(0, (rest - now) / 1000) : 0; useEffect(() => { if (rest && breakLeft <= 0) setRest(null); }, [breakLeft, rest]);
  const days: any[] = report.data?.byDay ?? [];
  return (<OnlineScreen title="Focus">{banner}{s && <KeepAwake />}
    <Card style={{ margin: 12 }}><Card.Content style={{ alignItems: 'center', gap: 10 }}>
      {s ? <>
        <Badge size={24}>{`${s.mode}${s.taskTitle ? ' · ' + s.taskTitle : ''}`}</Badge><TimerRing progress={planned ? elapsed / planned : 0} label={clock(shown)} sub={planned ? 'left' : 'elapsed'} />
        <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" onPress={() => end('completed')}>Finish</Button><Button mode="outlined" onPress={() => end('abandoned')}>Stop</Button></View>
        <TextInput style={{ alignSelf: 'stretch' }} label="What pulled you away? (optional)" value={distraction} onChangeText={setDistraction} />
        <Button onPress={async () => { await act('POST', `/focus/${s.id}/interrupt`, { note: distraction }); setDistraction(''); refresh(); }}>Log interruption ({s.interruptions})</Button></>
        : rest ? <><Badge size={24}>Break</Badge><TimerRing progress={1 - breakLeft / 300} label={clock(breakLeft)} sub="break" size={180} /><Button onPress={() => setRest(null)}>Skip break</Button></> : <>
        <PickField label="Mode" clearable={false} value={mode} onChange={(v) => { const m = (v ?? 'pomodoro') as Mode; setMode(m); setMinutes(String(DEFAULT_MIN[m] ?? 0)); }} options={[{ value: 'pomodoro', label: 'Pomodoro' }, { value: 'deep', label: 'Deep work' }, { value: 'custom', label: 'Custom' }, { value: 'countdown', label: 'Countdown' }, { value: 'stopwatch', label: 'Stopwatch' }]} />
        {DEFAULT_MIN[mode] !== null && <TextInput style={{ alignSelf: 'stretch' }} label="Minutes" keyboardType="number-pad" value={minutes} onChangeText={(v) => setMinutes(v.replace(/\D/g, ''))} />}
        <PickField label="Working on" value={task} onChange={setTask} options={(tasks.data ?? []).filter((t) => t.status !== 'done' && t.status !== 'cancelled').map((t) => ({ value: t.id, label: t.title }))} />
        <Button mode="contained" onPress={start}>Start</Button></>}</Card.Content></Card>
    <Stat><Text variant="titleSmall">Last 14 days</Text><Text>{fmtMin(report.data?.totalMinutes)} focused · {report.data?.sessions ?? 0} sessions · avg {fmtMin(report.data?.avgSessionMinutes)}{report.data?.abandoned ? ` · ${report.data.abandoned} stopped early` : ''}</Text>
      {days.map((d) => <View key={d.day} style={{ marginTop: 4 }}><Text variant="bodySmall">{d.day}: {d.minutes} min</Text><ProgressBar progress={Math.min(1, d.minutes / Math.max(30, ...days.map((x) => x.minutes)))} /></View>)}</Stat>
    <Stat><Text variant="titleSmall">Recent sessions</Text>{(sessions.data ?? []).length === 0 && <Text>None yet.</Text>}{(sessions.data ?? []).map((x) => <Text key={x.id}>{String(x.startedAt).slice(0, 16).replace('T', ' ')} · {x.taskTitle ?? x.mode} · {x.endedAt ? fmtMin(Math.round((+new Date(x.endedAt) - +new Date(x.startedAt)) / 60000)) : ''} · {x.status}</Text>)}</Stat>
  </OnlineScreen>);
}

/* ---------------- Time tracking ---------------- */
function Entries({ projects, cats, tasks, onChange }: { projects: any[]; cats: any[]; tasks: any[]; onChange: () => void }) {
  const [weekStart, setWeekStart] = useState(() => { const d = new Date(); const diff = (d.getDay() + 6) % 7; d.setDate(d.getDate() - diff); return d.toISOString().slice(0, 10); });
  const list = useGet<any[]>(`/time/entries?from=${encodeURIComponent(iso(weekStart, '00:00'))}&to=${encodeURIComponent(iso(addDays(weekStart, 7), '00:00'))}`, [weekStart]); const { act, banner } = useAct();
  const [adding, setAdding] = useState(false); const [m, setM] = useState<any>({ date: today(), start: '09:00', end: '10:00', note: '', taskId: null, projectId: null, categoryId: null, billable: false });
  const total = (list.data ?? []).filter((e) => e.endedAt).reduce((a, e) => a + e.minutes, 0);
  return (<View>{banner}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }}><Button onPress={() => setWeekStart(addDays(weekStart, -7))}>‹</Button><Text>{weekStart} – {addDays(weekStart, 6)} · {fmtMin(total)}</Text><Button onPress={() => setWeekStart(addDays(weekStart, 7))}>›</Button></View>
    <Button icon="plus" onPress={() => setAdding(true)}>Add time manually</Button>
    {(list.data ?? []).map((e) => <List.Item key={e.id} title={e.note || e.taskTitle || '—'} description={`${String(e.startedAt).slice(5, 16).replace('T', ' ')}${e.endedAt ? ' → ' + String(e.endedAt).slice(11, 16) : ' → now'} · ${[e.projectName, e.categoryName].filter(Boolean).join(' · ')}${e.billable ? ' · billable' : ''}`} right={() => <View style={{ flexDirection: 'row', alignItems: 'center' }}><Text>{fmtMin(e.minutes)}</Text>{e.endedAt && <Button compact onPress={async () => { await act('DELETE', `/time/entries/${e.id}`); onChange(); list.reload(); }}>×</Button>}</View>} />)}
    {(list.data ?? []).length === 0 && <Empty emoji="⏱️" text="No time logged this week." />}
    <Portal><Dialog visible={adding} onDismiss={() => setAdding(false)}><Dialog.Title>Add time</Dialog.Title><Dialog.Content>
      <DateField label="Date" value={m.date} onChange={(v) => setM({ ...m, date: v ?? m.date })} /><TimeField label="From" value={m.start} onChange={(v) => setM({ ...m, start: v ?? m.start })} /><TimeField label="To" value={m.end} onChange={(v) => setM({ ...m, end: v ?? m.end })} />
      <TextInput label="Note" value={m.note} onChangeText={(v) => setM({ ...m, note: v })} />
      <PickField label="Task" value={m.taskId} onChange={(v) => setM({ ...m, taskId: v })} options={tasks} /><PickField label="Project" value={m.projectId} onChange={(v) => setM({ ...m, projectId: v })} options={projects} /><PickField label="Category" value={m.categoryId} onChange={(v) => setM({ ...m, categoryId: v })} options={cats} />
      <List.Item title="Billable" right={() => <Switch value={m.billable} onValueChange={(v) => setM({ ...m, billable: v })} />} /></Dialog.Content>
      <Dialog.Actions><Button onPress={() => setAdding(false)}>Cancel</Button><Button onPress={async () => { const r = await act('POST', '/time/entries', { startedAt: iso(m.date, m.start), endedAt: iso(m.date, m.end), note: m.note || undefined, taskId: m.taskId ?? undefined, projectId: m.projectId ?? undefined, categoryId: m.categoryId ?? undefined, billable: m.billable }, 'Saved'); if (r) { setAdding(false); onChange(); list.reload(); } }}>Save</Button></Dialog.Actions></Dialog></Portal></View>);
}
function Report() {
  const o = useOnline(); const [span, setSpan] = useState('week'); const { setMsg, banner } = useAct();
  const d0 = new Date(); const start = span === 'week' ? (() => { const d = new Date(d0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); })() : today().slice(0, 8) + '01'; const end = span === 'week' ? addDays(start, 7) : (() => { const d = new Date(start + 'T12:00:00'); d.setMonth(d.getMonth() + 1); return d.toISOString().slice(0, 10); })();
  const from = iso(start, '00:00'), to = iso(end, '00:00'); const q = useGet<any>(`/time/report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&tz=${encodeURIComponent(tzName())}`, [span]); const d = q.data;
  return (<View>{banner}<View style={{ padding: 12, gap: 8 }}><SegmentedButtons value={span} onValueChange={setSpan} buttons={[{ value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }]} />
    <Button icon="file-export" onPress={async () => { try { await shareText('time-report.csv', await o.session.text(`${o.base}/time/export.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`), 'text/csv'); } catch (e: any) { setMsg(e?.message); } }}>Export CSV</Button></View>
    {d && <><Stat>{[['Tracked', d.totalMinutes], ['Billable', d.billableMinutes], ['Focus sessions', d.focusMinutes], ['Calendar busy', d.calendarBusyMinutes], ['Marked unproductive', d.unproductiveMinutes]].map(([l, v]) => <Text key={l as string}>{l}: {fmtMin(v as number)}</Text>)}</Stat>
      <Stat><Text variant="titleSmall">By category</Text>{d.byCategory.length === 0 && <Text>Nothing tracked in this period.</Text>}{d.byCategory.map((c: any) => <View key={c.name} style={{ marginVertical: 3 }}><Text>{c.name}{c.productive === true ? ' (productive)' : c.productive === false ? ' (unproductive)' : ''}: {fmtMin(c.minutes)}</Text><ProgressBar progress={Math.min(1, c.minutes / Math.max(1, ...d.byCategory.map((x: any) => x.minutes)))} /></View>)}</Stat>
      {d.budgets.length > 0 && <Stat><Text variant="titleSmall">Time budgets</Text>{d.budgets.map((b: any) => <Text key={b.name}>{b.name}: {fmtMin(b.actualMinutes)} of {fmtMin(b.budgetMinutes)}</Text>)}</Stat>}
      {d.leakage.length > 0 && <Stat><Text variant="titleSmall">Time you marked as unproductive</Text><Text>{d.leakage.map((c: any) => `${c.name}: ${fmtMin(c.minutes)}`).join(' · ')}</Text></Stat>}
      <Stat><Text variant="titleSmall">Timesheet</Text>{d.timesheet.map((x: any, i: number) => <Text key={i} variant="bodySmall">{x.day} · {x.label}: {fmtMin(x.minutes)}</Text>)}</Stat></>}</View>);
}
export function TimeScreen() {
  const running = useGet<any>('/time/running'); const cats = useGet<any[]>('/time/categories'); const projects = useGet<any[]>('/projects?archived=false'); const tasks = useGet<any[]>('/tasks?view=all'); const { act, banner } = useAct();
  const [now, setNow] = useState(Date.now()); const [f, setF] = useState<any>({ note: '', taskId: null, projectId: null, categoryId: null, billable: false }); const [cut, setCut] = useState('0'); const [rev, setRev] = useState(0);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []); const r = running.data?.id ? running.data : null;
  const opts = (xs?: any[], k = 'name') => (xs ?? []).map((x) => ({ value: x.id, label: x[k] })); const topts = (tasks.data ?? []).filter((t) => t.status !== 'done' && t.status !== 'cancelled').map((t) => ({ value: t.id, label: t.title }));
  return (<OnlineScreen title="Time">{banner}
    <Card style={{ margin: 12 }}><Card.Content>{r ? <><Text variant="titleMedium">{r.note || r.taskTitle || r.projectName || 'Tracking'}</Text><Text variant="bodySmall">{[r.projectName, r.categoryName].filter(Boolean).join(' · ')}</Text><Text variant="displaySmall">{clock((now - +new Date(r.startedAt)) / 1000)}</Text>
      <TextInput label="Minutes idle to discard" keyboardType="number-pad" value={cut} onChangeText={(v) => setCut(v.replace(/\D/g, ''))} /><Button mode="contained" onPress={async () => { await act('POST', '/time/stop', Number(cut) > 0 ? { endAt: new Date(Date.now() - Number(cut) * 60_000).toISOString() } : {}); setCut('0'); running.reload(); setRev((x) => x + 1); }}>Stop</Button></>
      : <><TextInput label="What are you doing?" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} /><PickField label="Task" value={f.taskId} onChange={(v) => setF({ ...f, taskId: v })} options={topts} /><PickField label="Project" value={f.projectId} onChange={(v) => setF({ ...f, projectId: v })} options={opts(projects.data)} /><PickField label="Category" value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v })} options={opts(cats.data)} />
        <List.Item title="Billable" right={() => <Switch value={f.billable} onValueChange={(v) => setF({ ...f, billable: v })} />} /><Button mode="contained" onPress={async () => { if (await act('POST', '/time/start', { ...f, note: f.note || undefined })) running.reload(); }}>Start timer</Button></>}</Card.Content></Card>
    <Tabbed key={rev} tabs={[
      { key: 'e', label: 'Entries', render: () => <Entries projects={opts(projects.data)} cats={opts(cats.data)} tasks={topts} onChange={running.reload} /> },
      { key: 'r', label: 'Report', render: () => <Report /> },
      { key: 'c', label: 'Categories', render: () => <ResourceList path="/time/categories" fields={[{ key: 'name', label: 'Name', required: true }, { key: 'color', label: 'Colour (#hex)' }, { key: 'productive', label: 'Productive (true/false, empty = neutral)', table: false }, { key: 'billableDefault', label: 'Billable by default', type: 'bool' }, { key: 'weeklyBudgetMinutes', label: 'Weekly budget (min)', type: 'number' }]} /> },
    ]} /></OnlineScreen>);
}
