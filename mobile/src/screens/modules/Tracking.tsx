import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Checkbox, Chip, IconButton, List, ProgressBar, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { OnlineScreen, useAct, useGet } from '../../online';
import { ConfirmButton, PickField } from '../../components/forms';
import { OnlineStory } from '../../components/OnlineStory';
import { DateField } from '../../components/ui';
import { addDays, today } from '../../core/util';
import { EmptyState, Purpose, TabPills } from '../../ui/kit';

const TEMPLATES = [
  { name: 'Drink water', measure: 'count', target: 8, unit: 'glasses', period: 'day' }, { name: 'Walk', measure: 'duration', target: 30, unit: 'min', period: 'day' },
  { name: 'Read', measure: 'duration', target: 20, unit: 'min', period: 'day' }, { name: 'Meditate', measure: 'duration', target: 10, unit: 'min', period: 'day' },
  { name: 'Workout', measure: 'binary', target: 1, period: 'week', timesPerPeriod: 3 }, { name: 'Journal', measure: 'binary', target: 1, period: 'day' },
  { name: 'Limit social media', measure: 'duration', target: 30, unit: 'min', period: 'day', direction: 'reduce' }, { name: 'Weekly review', measure: 'binary', target: 1, period: 'week', timesPerPeriod: 1 },
];

function Heatmap({ id }: { id: string }) {
  const h = useGet<any>(`/habits/${id}/history?days=182`);
  if (!h.data) return <Text variant="bodySmall">Loading…</Text>;
  const days: any[] = h.data.days; const weeks: any[][] = []; const pad = (new Date(days[0].date + 'T12:00:00').getDay() + 6) % 7; const cells = [...Array(pad).fill(null), ...days];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return (<View><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>{weeks.map((w, i) => <View key={i} style={{ gap: 2 }}>{w.map((c, j) => <View key={j} style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: !c ? 'transparent' : c.met ? '#0f766e' : Number(c.value) > 0 ? '#99f6e4' : '#e5e7eb' }} />)}</View>)}</View>
    <Text variant="labelSmall">Last 26 weeks (dark = target met, light = partial)</Text>{h.data.notes.slice(0, 3).map((n: any) => <Text key={n.logDate} variant="bodySmall">{n.logDate}: {n.note}</Text>)}</View>);
}

export function HabitsPlusScreen() {
  const q = useGet<any[]>('/habits'); const corr = useGet<any[]>('/habits/correlations'); const pauses = useGet<any[]>('/habits/pauses'); const { act, banner } = useAct();
  const [view, setView] = useState<'habits' | 'new' | 'rest'>('habits'); const adding = view === 'new'; const showVac = view === 'rest'; const setAdding = (b: boolean) => setView(b ? 'new' : 'habits'); const [f, setF] = useState<any>({ name: '', measure: 'binary', target: 1, period: 'day', timesPerPeriod: 1, direction: 'build', unit: '' }); const [vac, setVac] = useState<[string | null, string | null]>([null, null]); const [openH, setOpenH] = useState<string | null>(null); const [story, setStory] = useState<string | null>(null);
  const habits = q.data ?? []; const groups = [...new Set(habits.map((h) => h.grp ?? ''))]; const refresh = () => { q.reload(); corr.reload(); pauses.reload(); };
  const log = async (h: any, value: number) => { const r = await act('PUT', `/habits/${h.id}/log`, { value }); if (r?.stats?.milestone) await act('GET', '/me/settings').catch(() => 0); refresh(); };
  return (<OnlineScreen title="Habits (full)">{banner}<View style={{ padding: 12, gap: 8 }}>
    <Purpose title="Habits you repeat" icon="repeat" hue="#f97316">Tap a habit to log today. Streaks count days you did it; rest days and holidays never break a streak.</Purpose>
    <TabPills value={view} onChange={setView} style={{ marginHorizontal: 0 }} items={[{ value: 'habits', label: 'My habits', icon: 'check-circle-outline', badge: habits.length }, { value: 'new', label: 'New habit', icon: 'plus-circle-outline' }, { value: 'rest', label: 'Rest days', icon: 'beach' }]} />
    {adding && <Card><Card.Title title="New habit" /><Card.Content>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{TEMPLATES.map((t) => <Chip key={t.name} onPress={() => setF({ ...f, timesPerPeriod: 1, direction: 'build', unit: '', ...t })}>{t.name}</Chip>)}</View>
      <TextInput label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
      <PickField label="Type" clearable={false} value={f.measure} onChange={(v) => setF({ ...f, measure: v })} options={[{ value: 'binary', label: 'Done / not done' }, { value: 'count', label: 'Count' }, { value: 'duration', label: 'Duration (min)' }]} />
      <TextInput label={f.direction === 'reduce' ? 'Daily maximum' : 'Target'} keyboardType="decimal-pad" value={String(f.target)} onChangeText={(v) => setF({ ...f, target: v })} /><TextInput label="Unit" value={f.unit ?? ''} onChangeText={(v) => setF({ ...f, unit: v })} />
      <PickField label="Repeats" clearable={false} value={f.period} onChange={(v) => setF({ ...f, period: v })} options={[{ value: 'day', label: 'Every day' }, { value: 'week', label: 'Per week' }, { value: 'month', label: 'Per month' }]} />
      {f.period !== 'day' && <TextInput label="Times per period" keyboardType="number-pad" value={String(f.timesPerPeriod)} onChangeText={(v) => setF({ ...f, timesPerPeriod: v })} />}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Switch value={f.direction === 'reduce'} onValueChange={(v) => setF({ ...f, direction: v ? 'reduce' : 'build' })} /><Text style={{ marginLeft: 8 }}>I want to reduce this</Text></View>
      <Button mode="contained" disabled={!f.name.trim()} onPress={async () => { const r = await act('POST', '/habits', { ...f, target: Number(f.target) || 1, timesPerPeriod: Number(f.timesPerPeriod) || 1, unit: f.unit || undefined }, 'Habit created'); if (r) { setAdding(false); setF({ ...f, name: '' }); refresh(); } }}>Create</Button></Card.Content></Card>}
    {showVac && <Card><Card.Title title="Rest days & vacation" subtitle="Paused days don't count against any habit or break a streak" /><Card.Content><DateField label="From" value={vac[0]} onChange={(v) => setVac([v, vac[1]])} /><DateField label="To" value={vac[1]} onChange={(v) => setVac([vac[0], v])} />
      <Button mode="contained" disabled={!vac[0] || !vac[1]} onPress={async () => { if (await act('POST', '/habits/pauses', { fromDate: vac[0], toDate: vac[1], reason: 'vacation' }, 'Paused')) { setVac([null, null]); refresh(); } }}>Pause all habits for these days</Button>
      {(pauses.data ?? []).map((p) => <List.Item key={p.id} title={`${p.fromDate} → ${p.toDate}${p.habitId ? '' : ' (all habits)'}`} right={() => <IconButton icon="delete" onPress={async () => { await act('DELETE', `/habits/pauses/${p.id}`); refresh(); }} />} />)}</Card.Content></Card>}
    {view === 'habits' && habits.length === 0 && <EmptyState emoji="🌱" title="No habits yet" text="Start small: pick a ready-made habit in New habit." actionLabel="New habit" onAction={() => setView('new')} />}
    {view === 'habits' && groups.map((g) => <View key={g}>{g ? <Text variant="labelLarge" style={{ marginVertical: 4 }}>{g.toUpperCase()}</Text> : null}
      {habits.filter((h) => (h.grp ?? '') === g).map((h) => <Card key={h.id} style={{ marginBottom: 8 }}><Card.Title title={h.name} subtitle={`${h.stats.message}${h.period !== 'day' ? ` · ${h.timesPerPeriod}× per ${h.period}` : ''}${h.direction === 'reduce' ? ' · reduce' : ''}${h.pausedToday ? ' · paused' : ''}`} subtitleNumberOfLines={3}
        right={() => h.stats.ratePct != null ? <Badge style={{ marginRight: 12 }}>{h.stats.ratePct + '%'}</Badge> : null} />
        <Card.Content>{h.measure === 'binary' ? <Button mode={h.todayMet ? 'contained' : 'outlined'} icon="check" onPress={async () => { if (h.todayMet || h.todayValue != null) await act('DELETE', `/habits/${h.id}/log?date=${today()}`); else await log(h, 1); refresh(); }}>{h.todayMet ? 'Done today (tap to undo)' : 'Mark done'}</Button>
          : <TextInput label={`Today${h.unit ? ' (' + h.unit + ')' : ''} · target ${h.target}`} keyboardType="decimal-pad" defaultValue={h.todayValue != null ? String(h.todayValue) : ''} key={h.id + String(h.todayValue)} onEndEditing={(e) => e.nativeEvent.text !== '' && log(h, Number(e.nativeEvent.text.replace(/[^0-9.]/g, '')))} />}
          {h.stats.suggestion ? <Text variant="bodySmall" style={{ marginTop: 4 }}>💡 {h.stats.suggestion}</Text> : null}
          {openH === h.id && <View style={{ marginTop: 8 }}><Heatmap id={h.id} /></View>}{story === h.id && <OnlineStory type="habit" id={h.id} />}</Card.Content>
        <Card.Actions><Button compact onPress={() => setOpenH(openH === h.id ? null : h.id)}>History</Button><Button compact onPress={() => setStory(story === h.id ? null : h.id)}>Story</Button><ConfirmButton label="Archive" onConfirm={async () => { await act('POST', `/habits/${h.id}/archive`); refresh(); }} /></Card.Actions></Card>)}</View>)}
    {view === 'habits' && (corr.data?.length ?? 0) > 0 && <Card><Card.Title title="Patterns (association only)" /><Card.Content>{corr.data!.map((c, i) => <Text key={i}>{c.a} & {c.b}: {c.text}</Text>)}</Card.Content></Card>}
  </View></OnlineScreen>);
}

const HORIZONS = [['lifetime', 'Lifetime'], ['20y', '20 years'], ['10y', '10 years'], ['5y', '5 years'], ['3y', '3 years'], ['annual', 'Annual'], ['quarterly', 'Quarterly'], ['monthly', 'Monthly'], ['weekly', 'Weekly'], ['daily', 'Daily']].map(([value, label]) => ({ value, label }));

export function GoalsPlusScreen() {
  const nav = useNavigation<any>(); const list = useGet<any[]>('/goals'); const { act, banner } = useAct(); const [open, setOpen] = useState<string | null>(null); const [creating, setCreating] = useState(false); const [title, setTitle] = useState(''); const [horizon, setHorizon] = useState<string | null>('annual'); const [parent, setParent] = useState<string | null>(null);
  const goals = list.data ?? []; const ids = new Set(goals.map((g) => g.id)); const roots = goals.filter((g) => !g.parentId || !ids.has(g.parentId)); const kids = (id: string) => goals.filter((g) => g.parentId === id);
  const node = (g: any, depth: number): React.ReactNode => (<View key={g.id} style={{ marginLeft: depth * 14 }}>
    <Card style={{ marginBottom: 6, opacity: g.status === 'active' ? 1 : 0.65 }} onPress={() => setOpen(open === g.id ? null : g.id)}><Card.Title title={g.title} subtitle={[HORIZONS.find((h) => h.value === g.horizon)?.label, g.status !== 'active' ? g.status : '', g.noActions ? 'no actions' : '', g.stalledDays ? `stalled ${g.stalledDays}d` : ''].filter(Boolean).join(' · ')} right={() => <Text style={{ marginRight: 12 }}>{g.progressPct}%</Text>} />
      <Card.Content><ProgressBar progress={Math.min(1, (g.progressPct ?? 0) / 100)} />{g.suggestion ? <Text variant="bodySmall">{g.suggestion}</Text> : null}</Card.Content></Card>
    {open === g.id && <GoalDetail id={g.id} goals={goals} onChange={list.reload} onClose={() => setOpen(null)} />}{kids(g.id).map((c) => node(c, depth + 1))}</View>);
  return (<OnlineScreen title="Goals (full)">{banner}<View style={{ padding: 12 }}>
    <Button mode="contained" icon="map-marker-path" onPress={() => nav.navigate('PlanWizard')}>Build a plan for a goal</Button><Button mode="outlined" style={{ marginTop: 6 }} onPress={() => setCreating(!creating)}>New goal (quick)</Button>
    {creating && <Card style={{ marginVertical: 8 }}><Card.Content><TextInput label="Goal" value={title} onChangeText={setTitle} /><PickField label="Horizon" clearable={false} value={horizon} onChange={setHorizon} options={HORIZONS} /><PickField label="Part of (optional)" value={parent} onChange={setParent} options={goals.map((g) => ({ value: g.id, label: g.title }))} />
      <Button mode="contained" disabled={!title.trim()} onPress={async () => { const r = await act('POST', '/goals', { title, horizon, parentId: parent }, 'Goal created'); if (r) { setTitle(''); setParent(null); setCreating(false); list.reload(); setOpen(r.id); } }}>Create</Button></Card.Content></Card>}
    {goals.length === 0 && <Text style={{ marginTop: 8 }}>No goals yet. Start with one thing that matters this year.</Text>}
    <View style={{ marginTop: 8 }}>{roots.map((g) => node(g, 0))}</View></View></OnlineScreen>);
}

function GoalDetail({ id, goals, onChange, onClose }: { id: string; goals: any[]; onChange: () => void; onClose: () => void }) {
  const q = useGet<any>(`/goals/${id}`); const tasks = useGet<any[]>('/tasks?view=open'); const projects = useGet<any[]>('/projects?archived=false'); const habits = useGet<any[]>('/habits'); const { act, banner } = useAct(); const g = q.data;
  const [val, setVal] = useState(''); const [note, setNote] = useState(''); const [ms, setMs] = useState('');
  if (!g) return <Text>Loading…</Text>;
  const call = async (path: string, method: string, body?: unknown, okMsg?: string) => { const r = await act(method, `/goals/${id}${path}`, body, okMsg); q.reload(); onChange(); return r; };
  const set = (p: Record<string, unknown>) => call('', 'PATCH', p); const link = (kind: string) => (v: string | null) => v && call('/links', 'POST', { kind, refId: v });
  const text = (label: string, key: string, multiline = false) => <TextInput label={label} multiline={multiline} defaultValue={g[key] ?? ''} key={key + g.version} onEndEditing={(e) => e.nativeEvent.text !== (g[key] ?? '') && set({ [key]: e.nativeEvent.text })} />;
  return (<Card style={{ marginBottom: 10 }}><Card.Content>{banner}
    {g.suggestion ? <Text style={{ color: '#a16207' }}>{g.suggestion}</Text> : null}<ProgressBar progress={Math.min(1, (g.progressPct ?? 0) / 100)} /><Text>{g.progressPct}% {g.targetValue != null ? `· ${g.currentValue ?? g.startValue ?? 0} of ${g.targetValue} ${g.unit ?? ''}` : ''}</Text>
    {text('Title', 'title')}<PickField label="Horizon" clearable={false} value={g.horizon} onChange={(v) => v && set({ horizon: v })} options={HORIZONS} /><PickField label="Status" clearable={false} value={g.status} onChange={(v) => v && set({ status: v })} options={['active', 'paused', 'achieved', 'abandoned'].map((s) => ({ value: s, label: s }))} />
    <PickField label="Framework" clearable={false} value={g.framework} onChange={(v) => v && set({ framework: v })} options={[{ value: 'smart', label: 'SMART' }, { value: 'okr', label: 'OKR' }, { value: 'simple', label: 'Simple' }]} />
    <PickField label="Parent goal" value={g.parentId} onChange={(v) => set({ parentId: v })} options={goals.filter((x) => x.id !== g.id).map((x) => ({ value: x.id, label: x.title }))} />
    {text('Purpose / motivation', 'purpose', true)}{text('Start value', 'startValue')}{text('Target value', 'targetValue')}{text('Unit', 'unit')}
    <DateField label="Target date" value={g.targetDate} onChange={(v) => set({ targetDate: v })} /><PickField label="Review" value={g.reviewFrequency} onChange={(v) => set({ reviewFrequency: v })} options={['weekly', 'monthly', 'quarterly', 'yearly'].map((s) => ({ value: s, label: s }))} />
    {text('Completion criteria', 'completionCriteria', true)}{text('Obstacles & risks', 'obstacles', true)}{text('Resources needed', 'resources', true)}
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Linked work</Text>
    <PickField label="Link a task" value={null} onChange={link('task')} options={(tasks.data ?? []).map((t) => ({ value: t.id, label: t.title }))} /><PickField label="Link a project" value={null} onChange={link('project')} options={(projects.data ?? []).map((p) => ({ value: p.id, label: p.name }))} /><PickField label="Link a habit" value={null} onChange={link('habit')} options={(habits.data ?? []).map((h) => ({ value: h.id, label: h.name }))} />
    {[['task', g.tasks, 'title'], ['project', g.projects, 'name'], ['habit', g.habits, 'name']].flatMap(([kind, items, key]: any) => items.map((i: any) => <List.Item key={kind + i.id} title={i[key]} description={kind} right={() => <IconButton icon="close" onPress={() => call(`/links/${kind}/${i.id}`, 'DELETE')} />} />))}
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Milestones</Text><View style={{ flexDirection: 'row', gap: 8 }}><TextInput style={{ flex: 1 }} label="Add a milestone" value={ms} onChangeText={setMs} /><Button disabled={!ms.trim()} onPress={async () => { await call('/milestones', 'POST', { title: ms }); setMs(''); }}>Add</Button></View>
    {g.milestones.map((m: any) => <List.Item key={m.id} title={m.title} left={() => <Checkbox status={m.doneAt ? 'checked' : 'unchecked'} onPress={() => call(`/milestones/${m.id}`, 'PATCH', { done: !m.doneAt })} />} right={() => <IconButton icon="delete" onPress={() => call(`/milestones/${m.id}`, 'DELETE')} />} />)}
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Progress journal</Text><TextInput label="Current value" keyboardType="decimal-pad" value={val} onChangeText={setVal} /><TextInput label="Note" value={note} onChangeText={setNote} />
    <Button mode="outlined" disabled={!note.trim() && val === ''} onPress={async () => { await call('/updates', 'POST', { note, value: val === '' ? null : Number(val) }); setNote(''); setVal(''); }}>Log</Button>
    {g.updates.map((u: any) => <Text key={u.id}><Text variant="labelSmall">{new Date(u.createdAt).toLocaleDateString()} </Text>{u.value != null ? `${u.value} ` : ''}{u.note}</Text>)}
    <OnlineStory type="goal" id={id} />
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><Button onPress={onClose}>Close</Button><ConfirmButton label="Delete goal" onConfirm={async () => { await act('DELETE', `/goals/${id}`); onChange(); onClose(); }} /></View>
  </Card.Content></Card>);
}
