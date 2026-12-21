import { MicButton } from '../../alive/Composer';
import React, { useState } from 'react';
import { View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { EmptyState, Purpose, TabPills, useTokens } from '../../ui/kit';
import { Button, Chip, List, ProgressBar, SegmentedButtons, Switch, Text, TextInput, IconButton } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { ConfirmButton, fmtMin, PickField } from '../../components/forms';
import { Chips, DateField, Stat, Tabbed, Empty } from '../../components/ui';
import { shareText } from '../../platform/files';
import { addDays, today } from '../../core/util';

/** Simple horizontal bar rows (no chart library needed on the phone). */
function Bars({ rows, unit = '' }: { rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <View>{rows.map((r, i) => <View key={i} style={{ marginVertical: 2 }}><Text variant="bodySmall">{r.label}: {r.value}{unit}</Text><ProgressBar progress={r.value / max} /></View>)}</View>;
}

/* ---------------- Journal ---------------- */
const JK = ['morning', 'evening', 'gratitude', 'reflection', 'free']; const MOODS = ['😞', '😕', '😐', '🙂', '😄'];
export function JournalScreen() {
  const o = useOnline(); const { act, banner, setMsg } = useAct(); const [q, setQ] = useState(''); const [kind, setKind] = useState<string | null>(null);
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(kind ? { kind } : {}) }).toString(); const list = useGet<any[]>(`/journal${qs ? '?' + qs : ''}`, [qs]); const otd = useGet<any[]>('/journal/on-this-day'); const prompts = useGet<string[]>('/journal/prompts');
  const [f, setF] = useState<any>({ kind: 'reflection', title: '', body: '', mood: null, hidden: false, entryDate: null }); const [pi, setPi] = useState(0); const [rev, setRev] = useState<Record<string, string>>({});
  const save = async () => { if (!f.body.trim()) return; const r = await act('POST', '/journal', { kind: f.kind, title: f.title || null, body: f.body, mood: f.mood, hidden: f.hidden, ...(f.entryDate ? { entryDate: f.entryDate } : {}) }); if (r) { setF({ ...f, title: '', body: '', mood: null, hidden: false }); list.reload(); otd.reload(); } };
  return (<OnlineScreen title="Journal">{banner}
    <Text style={{ margin: 12 }} variant="bodySmall">Private to you. Never shared with other members or sent to AI.</Text>
    <Card style={{ marginHorizontal: 12 }}><Card.Content>
      <PickField label="Type" clearable={false} value={f.kind} onChange={(v) => setF({ ...f, kind: v ?? 'reflection' })} options={JK.map((k) => ({ value: k, label: k }))} />
      <DateField label="Date" value={f.entryDate} onChange={(v) => setF({ ...f, entryDate: v })} />
      <TextInput label="Title (optional)" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ flex: 1 }} variant="bodySmall">Prompt: {prompts.data?.[pi % (prompts.data?.length || 1)]}</Text><Button compact onPress={() => setPi(pi + 1)}>Another</Button></View>
      <TextInput label="Write freely…" multiline value={f.body} onChangeText={(v) => setF({ ...f, body: v })} style={{ minHeight: 120 }} /><MicButton onText={(t) => setF((o: any) => ({ ...o, body: (o.body ? o.body + ' ' : '') + t }))} />
      <View style={{ flexDirection: 'row' }}>{MOODS.map((m, i) => <IconButton key={m} mode={f.mood === i + 1 ? 'contained' : undefined} icon={() => <Text>{m}</Text>} accessibilityLabel={`Mood ${i + 1} of 5`} onPress={() => setF({ ...f, mood: f.mood === i + 1 ? null : i + 1 })} />)}</View>
      <List.Item title="Hide content" right={() => <Switch value={f.hidden} onValueChange={(v) => setF({ ...f, hidden: v })} />} /><Button mode="contained" disabled={!f.body.trim()} onPress={save}>Save entry</Button></Card.Content></Card>
    {(otd.data ?? []).length > 0 && <Stat><Text variant="titleSmall">On this day</Text>{otd.data!.map((e) => <Text key={e.id}>{e.entryDate}: {e.body}</Text>)}</Stat>}
    <View style={{ padding: 12 }}><TextInput label="Search journal" value={q} onChangeText={setQ} /><PickField label="Type filter" value={kind} onChange={setKind} options={JK.map((k) => ({ value: k, label: k }))} />
      <Button icon="file-export" onPress={async () => { try { await shareText('journal.md', await o.session.text(`${o.base}/journal/export.md`), 'text/markdown'); } catch (e: any) { setMsg(e?.message); } }}>Export</Button></View>
    {(list.data ?? []).length === 0 && <Empty emoji="📔" text="No entries yet." />}
    {(list.data ?? []).map((e) => <Card key={e.id} style={{ marginHorizontal: 12, marginVertical: 5 }}><Card.Title title={`${e.entryDate} · ${e.kind}${e.mood ? ' ' + MOODS[e.mood - 1] : ''}${e.hidden ? ' 🔒' : ''}`} subtitle={e.title || undefined} /><Card.Content>
      {e.hidden && !rev[e.id] ? <Text style={{ fontStyle: 'italic' }}>Hidden entry</Text> : <Text>{rev[e.id] ?? e.body}</Text>}</Card.Content>
      <Card.Actions>{e.hidden && <Button onPress={async () => { if (rev[e.id]) { const { [e.id]: _x, ...rest } = rev; setRev(rest); } else { const r = await act('GET', `/journal/${e.id}?reveal=true`); if (r) setRev({ ...rev, [e.id]: r.body }); } }}>{rev[e.id] ? 'Hide' : 'Reveal'}</Button>}<ConfirmButton label="Delete" onConfirm={async () => { await act('DELETE', `/journal/${e.id}`); list.reload(); }} /></Card.Actions></Card>)}
  </OnlineScreen>);
}

/* ---------------- Wellbeing ---------------- */
const WHEEL = ['career', 'finances', 'family', 'relationships', 'health', 'learning', 'recreation', 'growth', 'spirituality'];
export function WellbeingScreen() {
  const day = useGet<any[]>('/wellbeing/day'); const [days, setDays] = useState('30'); const trends = useGet<any[]>(`/wellbeing/trends?days=${days}`, [days]); const assoc = useGet<any[]>('/wellbeing/associations'); const wheel = useGet<any>('/wellbeing/wheel');
  const [scores, setScores] = useState<Record<string, number>>(Object.fromEntries(WHEEL.map((a) => [a, 5]))); const { act, banner } = useAct(); const snaps: any[] = wheel.data?.snapshots ?? []; const last = snaps[0] ? JSON.parse(snaps[0].scores) : null;
  const log = async (m: any, value: number) => { if (await act('PUT', '/wellbeing/logs', { metricId: m.id, value })) { day.reload(); trends.reload(); } };
  return (<OnlineScreen title="Wellbeing">{banner}<Text style={{ margin: 12 }} variant="bodySmall">Optional self-tracking. These are your own numbers and observations, not medical advice or a diagnosis.</Text>
    <Tabbed tabs={[
      { key: 't', label: 'Today', render: () => <View>{(day.data ?? []).map((m) => { const lo = Number(m.minValue), hi = Number(m.maxValue); const small = hi <= 5; return <Stat key={m.id}><Text variant="titleSmall">{m.name}{m.unit ? ` (${m.unit})` : ''}</Text>
        {small ? <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>{Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((v) => <Chip key={v} selected={Number(m.value) === v} onPress={() => log(m, v)}>{v}</Chip>)}</View> : <TextInput keyboardType="decimal-pad" defaultValue={m.value == null ? '' : String(m.value)} onEndEditing={(e) => { const v = Number(e.nativeEvent.text); if (e.nativeEvent.text !== '' && !isNaN(v)) log(m, v); }} />}</Stat>; })}</View> },
      { key: 'tr', label: 'Trends', render: () => <View><View style={{ padding: 12 }}><SegmentedButtons value={days} onValueChange={setDays} buttons={[{ value: '14', label: '2 weeks' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} /></View>
        {(trends.data ?? []).length === 0 && <Text style={{ margin: 16 }}>Log a few days to see trends.</Text>}{(trends.data ?? []).map((t) => <Stat key={t.metric.id}><Text variant="titleSmall">{t.metric.name}</Text><Text variant="bodySmall">avg {t.average} · {t.entries} days{t.change ? ` · ${t.change}` : ''}</Text><Bars rows={t.points.slice(-14).map((p: any) => ({ label: p.logDate, value: Number(p.value) }))} /></Stat>)}
        {(assoc.data ?? []).length > 0 && <Stat><Text variant="titleSmall">Possible patterns</Text>{assoc.data!.map((a, i) => <Text key={i}>{a.text}</Text>)}</Stat>}</View> },
      { key: 'w', label: 'Wheel of Life', render: () => <View><Stat><Text variant="titleSmall">Rate each area (1–10)</Text>{WHEEL.map((a) => <View key={a} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={{ textTransform: 'capitalize' }}>{a}: {scores[a]}</Text><View style={{ flexDirection: 'row' }}><IconButton icon="minus" size={18} onPress={() => setScores({ ...scores, [a]: Math.max(1, scores[a] - 1) })} /><IconButton icon="plus" size={18} onPress={() => setScores({ ...scores, [a]: Math.min(10, scores[a] + 1) })} /></View></View>)}
        <Button mode="contained" onPress={async () => { if (await act('POST', '/wellbeing/wheel', { scores }, 'Snapshot saved')) wheel.reload(); }}>Save snapshot</Button></Stat>
        <Stat><Text variant="titleSmall">{snaps[0] ? `Latest snapshot (${snaps[0].takenOn})` : 'No snapshots yet'}</Text>{last && <Bars rows={WHEEL.map((a) => ({ label: a, value: last[a] }))} />}</Stat></View> },
    ]} /></OnlineScreen>);
}

/* ---------------- Analytics ---------------- */
export function AnalyticsScreen() {
  const o = useOnline(); const [days, setDays] = useState('30'); const { setMsg, banner } = useAct(); const qs = `?from=${addDays(today(), -(Number(days) - 1))}&to=${today()}`; const q = useGet<any>(`/analytics/summary${qs}`, [days]); const a = q.data;
  return (<OnlineScreen title="Analytics">{banner}
    <View style={{ padding: 12, gap: 8 }}><SegmentedButtons value={days} onValueChange={setDays} buttons={[{ value: '7', label: '7d' }, { value: '30', label: '30d' }, { value: '90', label: '90d' }, { value: '365', label: 'Year' }]} />
      <Button icon="file-export" onPress={async () => { try { await shareText('analytics.csv', await o.session.text(`${o.base}/analytics/export.csv${qs}`), 'text/csv'); } catch (e: any) { setMsg(e?.message); } }}>Export CSV</Button></View>
    {!a ? (q.error ? <View style={{ margin: 16, gap: 8 }}><Text>Couldn't load your analytics: {q.error}</Text><Button mode="contained" onPress={q.reload}>Try again</Button></View> : <Text style={{ margin: 16 }}>{q.loading ? 'Loading…' : 'Waiting for your account to sync…'}</Text>) : <>
      <Text style={{ marginHorizontal: 12 }} variant="bodySmall">What happened in this period, from your own records. It describes activity, not causes.</Text>
      <Stat><Text variant="titleSmall">Tasks completed per day</Text><Bars rows={a.tasksCompletedPerDay.slice(-14).map((d: any) => ({ label: d.day, value: Number(d.completed) }))} /></Stat>
      <Stat><Text variant="titleSmall">Focus minutes per day</Text><Bars rows={a.focusMinutesPerDay.slice(-14).map((d: any) => ({ label: d.day, value: Number(d.minutes) }))} unit=" min" /></Stat>
      <Stat><Text variant="titleSmall">Time by category</Text>{a.timeByCategory.length === 0 ? <Text>No tracked time.</Text> : <Bars rows={a.timeByCategory.map((c: any) => ({ label: c.category, value: Number(c.minutes) }))} unit=" min" />}</Stat>
      <Stat><Text variant="titleSmall">Tasks by priority</Text>{a.tasksByPriority.map((p: any) => <Text key={p.priority}>P{p.priority}: {p.done} of {p.total} done</Text>)}</Stat>
      <Stat><Text variant="titleSmall">Habit consistency</Text>{a.habitConsistency.map((h: any) => <View key={h.id} style={{ marginVertical: 3 }}><Text>{h.name}: {h.loggedDays}/{a.periodDays} days</Text><ProgressBar progress={h.loggedDays / a.periodDays} /></View>)}</Stat>
      <Stat><Text variant="titleSmall">Planning accuracy</Text><Text>Deadlines: {a.deadlines.onTime} on time, {a.deadlines.late} late · {a.tasksOverdue} overdue now</Text><Text>Estimates vs actual ({a.estimateVsActual.tasks} tasks): {fmtMin(a.estimateVsActual.estimated)} estimated, {fmtMin(a.estimateVsActual.actual)} actual</Text><Text>Routine runs: {a.routineRuns}</Text></Stat>
      {(a.wellbeing ?? []).length > 0 && <Stat><Text variant="titleSmall">Mood, energy and stress</Text>{a.wellbeing.slice(-21).map((r: any, i: number) => <Text key={i} variant="bodySmall">{r.logDate} {r.name}: {r.value}</Text>)}</Stat>}</>}
  </OnlineScreen>);
}

/* ---------------- Progress ---------------- */
export function ProgressScreen() {
  const q = useGet<any>('/progress'); const p = q.data; const { act, banner } = useAct(); const [name, setName] = useState(''); const [cost, setCost] = useState('50');
  return (<OnlineScreen title="Progress">{banner}
    <List.Item title="Show progress and rewards" right={() => <Switch value={!!p?.enabled} onValueChange={async (v) => { await act('PUT', '/me/settings', { gamification: v }); q.reload(); }} />} />
    {!p?.enabled ? <Text style={{ margin: 16 }}>Off by default. When on, points come from work you actually did (tasks, habits, focus, routines, journaling, goals). Nothing expires and nothing is lost if you take a break.</Text> : <>
      <Stat><Text variant="titleLarge">Level {p.level}</Text><Text>{p.xp} XP · {p.points} points to spend</Text><ProgressBar progress={(p.xp - p.levelStartXp) / Math.max(1, p.nextLevelXp - p.levelStartXp)} /><Text variant="bodySmall">{p.nextLevelXp - p.xp} XP to level {p.level + 1}</Text></Stat>
      <Stat><Text variant="titleSmall">Achievements</Text>{p.achievements.map((a: any) => <View key={a.id} style={{ marginVertical: 3 }}><Text>{a.name} {a.unlocked ? '✓' : `${a.progress}/${a.goal}`}</Text><ProgressBar progress={Math.min(1, a.progress / a.goal)} /></View>)}</Stat>
      <Stat><Text variant="titleSmall">Personal records</Text>{p.records.map((r: any) => <Text key={r.name}>{r.name}: {r.value}</Text>)}</Stat>
      <Stat><Text variant="titleSmall">Your rewards</Text>{p.rewards.map((r: any) => <List.Item key={r.id} title={r.name} description={`${r.cost} pts`} right={() => <View style={{ flexDirection: 'row' }}><Button compact disabled={p.points < r.cost} onPress={async () => { await act('POST', `/rewards/${r.id}/claim`, undefined, `Enjoy: ${r.name}`); q.reload(); }}>Claim</Button><Button compact onPress={async () => { await act('DELETE', `/rewards/${r.id}`); q.reload(); }}>×</Button></View>} />)}
        <TextInput label="Reward" placeholder="Coffee out, a movie night…" value={name} onChangeText={setName} /><TextInput label="Cost (points)" keyboardType="number-pad" value={cost} onChangeText={(v) => setCost(v.replace(/\D/g, ''))} /><Button disabled={!name.trim()} onPress={async () => { if (await act('POST', '/rewards', { name, cost: Number(cost) || 1 })) { setName(''); q.reload(); } }}>Add</Button></Stat></>}
  </OnlineScreen>);
}

/* ---------------- Templates ---------------- */
const TKIND: Record<string, { label: string; icon: string; hue: string; what: string }> = {
  goal: { label: 'Goals', icon: 'flag-checkered', hue: '#ec4899', what: 'Start a goal with milestones' },
  habit: { label: 'Habits', icon: 'repeat', hue: '#f97316', what: 'Build a daily or weekly habit' },
  routine: { label: 'Routines', icon: 'format-list-checks', hue: '#8b5cf6', what: 'Step-by-step routines like a morning start' },
  project: { label: 'Projects', icon: 'folder-outline', hue: '#3b82f6', what: 'Plan something with several tasks' },
  journal: { label: 'Journal', icon: 'notebook-outline', hue: '#10b981', what: 'Prompts for reflection' },
  note: { label: 'Notes', icon: 'note-text-outline', hue: '#eab308', what: 'Ready-made note layouts' },
};
export function TemplatesScreen() {
  const nav = useNavigation<any>(); const k = useTokens(); const [kind, setKind] = useState('all'); const q = useGet<any[]>('/templates'); const { act, banner } = useAct();
  const go: Record<string, string> = { project: 'Projects', routine: 'Routines', habit: 'Habits', goal: 'Goals', journal: 'Journal' };
  const all = q.data ?? []; const kinds = Object.keys(TKIND).filter((x) => all.some((t) => t.kind === x)); const shown = kind === 'all' ? kinds : [kind];
  return (<OnlineScreen title="Templates">{banner}
    <Purpose title="Ready-made starting points" icon="shape-plus" hue="#06b6d4">Do not start from a blank page. Pick a template, tap Use, and it is created for you to edit.</Purpose>
    <TabPills value={kind} onChange={setKind} items={[{ value: 'all', label: 'All', icon: 'view-grid-outline' }, ...kinds.map((x) => ({ value: x, label: TKIND[x].label, icon: TKIND[x].icon }))]} />
    {all.length === 0 && <EmptyState emoji="🧩" title="No templates yet" />}
    {shown.map((x) => { const m = TKIND[x]; const items = all.filter((t) => t.kind === x); return (<View key={x}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginTop: 14 }}><View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: m.hue, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={m.icon as any} size={19} color="#fff" /></View><View><Text style={{ fontWeight: '800', color: k.ink, fontSize: 16 }}>{m.label}</Text><Text style={{ color: k.muted, fontSize: 12 }}>{m.what}</Text></View></View>
      {items.map((t) => <View key={t.id} style={{ marginHorizontal: 14, marginTop: 8, padding: 14, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, gap: 4 }}>
        <Text style={{ fontWeight: '800', color: k.ink }}>{t.name}</Text>{t.description ? <Text style={{ color: k.muted, fontSize: 13 }}>{t.description}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}><Button mode="contained" compact onPress={async () => { const r = await act('POST', `/templates/use?id=${encodeURIComponent(t.id)}`, undefined, 'Created. Check Sync, then open it.'); if (r && go[r.kind]) nav.navigate(go[r.kind]); }}>Use</Button>
          {!t.builtin && <ConfirmButton label="Delete" onConfirm={async () => { await act('DELETE', `/templates/${t.id}`); q.reload(); }} />}</View></View>)}</View>); })}
  </OnlineScreen>);
}

/* ---------------- Reviews ---------------- */
const RK: [string, string][] = [['daily', 'Daily'], ['morning', 'Morning'], ['midday', 'Midday'], ['evening', 'Evening'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['half_yearly', 'Half-yearly'], ['annual', 'Annual'], ['goal', 'Goal review'], ['habit', 'Habit review'], ['project', 'Project retrospective'], ['financial', 'Financial review'], ['career', 'Career review'], ['life_balance', 'Life balance'], ['birthday', 'Birthday']];
export function ReviewsScreen() {
  const [kind, setKind] = useState<string | null>(null); const [answers, setAnswers] = useState<Record<string, string>>({}); const [q, setQ] = useState(''); const { act, banner } = useAct();
  const prep = useGet<any>(kind ? `/reviews/prepare?kind=${kind}` : null, [kind]); const past = useGet<any[]>(`/reviews${q ? `?q=${encodeURIComponent(q)}` : ''}`, [q]); const p = prep.data; const d = p?.data;
  const save = async (complete: boolean) => { if (await act('POST', '/reviews', { kind, periodStart: p.periodStart, periodEnd: p.periodEnd, answers, complete }, complete ? 'Review saved' : 'Draft saved')) { setAnswers({}); setKind(null); past.reload(); } };
  return (<OnlineScreen title="Reviews">{banner}<View style={{ padding: 12 }}><PickField label="Start a review" value={kind} onChange={(v) => { setKind(v); setAnswers({}); }} options={RK.map(([v, l]) => ({ value: v, label: l }))} /></View>
    {kind && p && <Card style={{ marginHorizontal: 12 }}><Card.Content>
      <Text variant="titleMedium">{RK.find(([v]) => v === kind)?.[1]} review · {p.periodStart}{p.periodEnd !== p.periodStart ? ` to ${p.periodEnd}` : ''}</Text>
      <Chips items={[{ key: 'a', label: `${d.tasksCompleted} tasks done` }, { key: 'b', label: `${d.overdueTasks.length} overdue` }, { key: 'c', label: `${fmtMin(d.focusMinutes)} focus` }, { key: 'd', label: `${fmtMin(d.trackedMinutes)} tracked` }, { key: 'e', label: `${d.inboxPending} in inbox` }, { key: 'f', label: `${d.journalEntries} journal entries` }]} />
      <List.Accordion title={`Completed (${d.tasksCompleted})`}>{d.completedTasks.map((t: any) => <List.Item key={t.id} title={t.title} />)}</List.Accordion>
      <List.Accordion title={`Overdue (${d.overdueTasks.length})`}>{d.overdueTasks.map((t: any) => <List.Item key={t.id} title={t.title} description={`due ${t.dueDate}`} />)}</List.Accordion>
      <List.Accordion title="Habits">{d.habits.map((h: any) => <List.Item key={h.id} title={h.name} description={`${h.loggedDays} of ${d.periodDays} days`} />)}</List.Accordion>
      <List.Accordion title="Goals and projects">{d.goals.map((g: any) => <List.Item key={g.id} title={`Goal: ${g.title}`} description={g.targetValue ? `${g.currentValue ?? 0}/${g.targetValue}` : undefined} />)}{d.projects.map((x: any) => <List.Item key={x.id} title={`Project: ${x.name}`} />)}</List.Accordion>
      {d.wellbeing.length > 0 && <List.Accordion title="Wellbeing averages">{d.wellbeing.map((w: any) => <List.Item key={w.name} title={w.name} description={String(w.average)} />)}</List.Accordion>}
      {p.questions.map((qn: string) => <View key={qn}><TextInput label={qn} multiline value={answers[qn] ?? ''} onChangeText={(v) => setAnswers({ ...answers, [qn]: v })} style={{ marginTop: 8 }} />
        {(answers[qn] ?? '').trim() ? <Button compact onPress={async () => { await act('POST', '/reviews/tasks', { title: answers[qn].split('\n')[0].slice(0, 200) }, 'Task created'); }}>Make the first line a task</Button> : null}</View>)}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}><Button mode="contained" onPress={() => save(true)}>Complete review</Button><Button mode="outlined" onPress={() => save(false)}>Save draft</Button></View></Card.Content></Card>}
    <View style={{ padding: 12 }}><TextInput label="Search past reviews" value={q} onChangeText={setQ} /></View>
    {(past.data ?? []).length === 0 ? <Empty emoji="🗒️" text="No reviews yet." /> : past.data!.map((r) => { const a = (() => { try { return JSON.parse(r.answers); } catch { return {}; } })(); return <Card key={r.id} style={{ marginHorizontal: 12, marginVertical: 5 }}><Card.Title title={`${r.kind} · ${r.periodStart}${r.periodEnd !== r.periodStart ? ' – ' + r.periodEnd : ''}`} subtitle={r.completedAt ? 'Complete' : 'Draft'} /><Card.Content>{Object.entries(a).map(([k, v]) => <Text key={k} variant="bodySmall"><Text style={{ fontWeight: 'bold' }}>{k}</Text> {String(v)}</Text>)}</Card.Content></Card>; })}
  </OnlineScreen>);
}
