import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTokens } from '../../ui/kit';
import Holidays from 'date-holidays';
import { Badge, Button, Checkbox, Chip, Dialog, IconButton, List, Portal, ProgressBar, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { ScrollView } from 'react-native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { ConfirmButton, fmtMin, PickField } from '../../components/forms';
import { OnlineStory } from '../../components/OnlineStory';
import { Chips, DateField, Stat, Tabbed, TimeField, Empty } from '../../components/ui';
import { addDays, today, ymd } from '../../core/util';
import { browserTz } from '../../core/tz';

/* ---------------- Projects ---------------- */
const STATUSES = ['planning', 'active', 'on_hold', 'completed', 'cancelled']; const EK = ['risk', 'issue', 'decision', 'meeting', 'note', 'deliverable'];
const HEALTH: Record<string, string> = { green: '🟢', amber: '🟡', red: '🔴', paused: '⚪', done: '🔵' };
function ProjectDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useGet<any>(`/projects/${id}`); const p = q.data; const all = useGet<any[]>('/projects?archived=false'); const tasks = useGet<any[]>('/tasks?view=all'); const { act, banner } = useAct();
  const [ms, setMs] = useState(''); const [msDue, setMsDue] = useState<string | null>(null); const [ek, setEk] = useState('risk'); const [et, setEt] = useState(''); const [eb, setEb] = useState(''); const [f, setF] = useState<any>({});
  const call = async (path: string, method: string, body?: any) => { const r = await act(method, `/projects/${id}${path}`, body); if (r) q.reload(); return r; };
  if (!p) return <Text style={{ margin: 16 }}>Loading…</Text>; const cur = { ...p, ...f }; const set = (k: string, v: any) => setF({ ...f, [k]: v }); const commit = (patch: any) => call('', 'PATCH', patch);
  const taskOpts = (tasks.data ?? []).filter((t) => t.status !== 'done' && t.status !== 'cancelled').map((t) => ({ value: t.id, label: t.title }));
  return (<View>{banner}<Button icon="arrow-left" onPress={onClose}>All projects</Button>
    <Text variant="titleLarge" style={{ marginHorizontal: 12 }}>{p.name}</Text>
    <Tabbed tabs={[
      { key: 'o', label: 'Overview', render: () => <View style={{ padding: 12 }}>
        <Text>{HEALTH[p.health] ?? ''} {p.health} — {p.healthReason}</Text>
        <TextInput label="Name" value={cur.name} onChangeText={(v) => set('name', v)} onEndEditing={() => f.name !== undefined && commit({ name: f.name })} style={{ marginTop: 8 }} />
        <PickField label="Status" clearable={false} value={p.status} onChange={(v) => v && commit({ status: v })} options={STATUSES.map((s) => ({ value: s, label: s.replace('_', ' ') }))} />
        <TextInput label="Phase" value={cur.phase ?? ''} onChangeText={(v) => set('phase', v)} onEndEditing={() => f.phase !== undefined && commit({ phase: f.phase })} />
        <DateField label="Start" value={cur.startDate} onChange={(v) => commit({ startDate: v })} /><DateField label="Target" value={cur.targetDate} onChange={(v) => commit({ targetDate: v })} />
        {['description', 'objectives', 'retrospective'].map((k) => <TextInput key={k} label={k[0].toUpperCase() + k.slice(1)} multiline value={cur[k] ?? ''} onChangeText={(v) => set(k, v)} onEndEditing={() => f[k] !== undefined && commit({ [k]: f[k] })} style={{ marginTop: 6 }} />)}
        <TextInput label="Budget" keyboardType="decimal-pad" value={cur.budget == null ? '' : String(cur.budget)} onChangeText={(v) => set('budget', v)} onEndEditing={() => f.budget !== undefined && commit({ budget: f.budget || null })} /><TextInput label="Spent" keyboardType="decimal-pad" value={cur.spent == null ? '' : String(cur.spent)} onChangeText={(v) => set('spent', v)} onEndEditing={() => f.spent !== undefined && commit({ spent: f.spent || 0 })} />
        <Text style={{ marginTop: 6 }}>Time: {fmtMin(p.actualMinutes)} tracked · {fmtMin(p.openEstimateMinutes)} estimated remaining</Text>
        <PickField label="Add dependency (project this depends on)" value={null} onChange={(v) => v && call(`/dependencies/${v}`, 'POST')} options={(all.data ?? []).filter((x) => x.id !== p.id).map((x) => ({ value: x.id, label: x.name }))} />
        {p.dependsOn.map((d: any) => <List.Item key={d.id} title={`⛓ ${d.name}`} description={d.status} right={() => <IconButton icon="delete" onPress={() => call(`/dependencies/${d.id}`, 'DELETE')} />} />)}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><Button mode="outlined" onPress={async () => { await act('POST', `/projects/${id}/duplicate`, undefined, 'Project duplicated'); }}>Duplicate</Button><Button mode="outlined" onPress={async () => { if (await call('/archive?on=' + !p.archivedAt, 'POST')) onClose(); }}>{p.archivedAt ? 'Unarchive' : 'Archive'}</Button></View>
        <OnlineStory type="project" id={id} /></View> },
      { key: 't', label: `Tasks (${p.tasks.length})`, render: () => <View><View style={{ padding: 12 }}><PickField label="Add an existing task" value={null} onChange={(v) => v && call(`/tasks/${v}`, 'POST')} options={taskOpts} /></View>
        {p.tasks.map((t: any) => <List.Item key={t.id} title={t.title} description={t.dueDate} titleStyle={t.status === 'done' ? { textDecorationLine: 'line-through' } : undefined} right={() => <IconButton icon="link-off" onPress={() => call(`/tasks/${t.id}`, 'DELETE')} />} />)}</View> },
      { key: 'm', label: `Milestones (${p.milestones.length})`, render: () => <View style={{ padding: 12 }}><TextInput label="Milestone" value={ms} onChangeText={setMs} /><DateField label="Due" value={msDue} onChange={setMsDue} /><Button disabled={!ms.trim()} onPress={async () => { if (await call('/milestones', 'POST', { title: ms, dueDate: msDue ?? undefined })) { setMs(''); setMsDue(null); } }}>Add milestone</Button>
        {p.milestones.map((m: any) => <List.Item key={m.id} title={m.title} description={m.dueDate} left={() => <Checkbox status={m.doneAt ? 'checked' : 'unchecked'} onPress={() => call(`/milestones/${m.id}`, 'PATCH', { done: !m.doneAt })} />} right={() => <IconButton icon="delete" onPress={() => call(`/milestones/${m.id}`, 'DELETE')} />} />)}</View> },
      { key: 'l', label: `Log (${p.entries.length})`, render: () => <View style={{ padding: 12 }}><PickField label="Type" clearable={false} value={ek} onChange={(v) => setEk(v ?? 'note')} options={EK.map((k) => ({ value: k, label: k }))} /><TextInput label="Title" value={et} onChangeText={setEt} /><TextInput label="Details" multiline value={eb} onChangeText={setEb} /><Button disabled={!et.trim()} onPress={async () => { if (await call('/entries', 'POST', { kind: ek, title: et, body: eb })) { setEt(''); setEb(''); } }}>Add entry</Button>
        {p.entries.map((e: any) => <Card key={e.id} style={{ marginVertical: 4 }}><Card.Title title={e.title} subtitle={`${e.kind}${e.status ? ' · ' + e.status : ''}`} right={() => <IconButton icon="delete" onPress={() => call(`/entries/${e.id}`, 'DELETE')} />} />{(e.body || ['risk', 'issue'].includes(e.kind)) && <Card.Content>{e.body ? <Text>{e.body}</Text> : null}{['risk', 'issue'].includes(e.kind) && <PickField label="Status" clearable={false} value={e.status} onChange={(v) => v && call(`/entries/${e.id}`, 'PATCH', { status: v })} options={['open', 'mitigated', 'resolved', 'closed'].map((s) => ({ value: s, label: s }))} />}</Card.Content>}</Card>)}</View> },
    ]} /></View>);
}
export function ProjectsScreen() {
  const [archived, setArchived] = useState(false); const list = useGet<any[]>(`/projects?archived=${archived}`, [archived]); const load = useGet<any>('/projects/workload'); const [open, setOpen] = useState<string | null>(null); const [name, setName] = useState(''); const [creating, setCreating] = useState(false); const { act, banner } = useAct();
  return (<OnlineScreen title="Projects" actions={<><Button onPress={() => setArchived(!archived)}>{archived ? 'Active' : 'Archived'}</Button><Button onPress={() => setCreating(true)}>New</Button></>}>{banner}
    {open ? <ProjectDetail id={open} onClose={() => { setOpen(null); list.reload(); load.reload(); }} /> : <>
      {load.data && <Stat><Text>Your workload (next {load.data.days} days): {fmtMin(load.data.openMinutes)} of open estimated work vs {fmtMin(load.data.capacityMinutes)} capacity {load.data.overCapacity ? '⚠ over capacity' : ''}</Text></Stat>}
      {(list.data ?? []).length === 0 && <Empty emoji="📁" text="No projects yet." />}
      {(list.data ?? []).map((p) => <Card key={p.id} style={{ marginHorizontal: 12, marginVertical: 5 }} onPress={() => setOpen(p.id)}><Card.Title title={p.name} subtitle={`${HEALTH[p.health] ?? ''} ${p.health} · ${String(p.status).replace('_', ' ')}${p.targetDate ? ' · target ' + p.targetDate : ''}`} /><Card.Content><ProgressBar progress={(p.progressPct ?? 0) / 100} /><Text variant="bodySmall">{p.progressPct}% · {p.taskDone}/{p.taskCount} tasks · {p.milestoneDone}/{p.milestoneCount} milestones</Text></Card.Content></Card>)}
      {(list.data ?? []).filter((p) => p.startDate && p.targetDate).length > 0 && <Stat><Text variant="titleSmall">Timeline</Text>{list.data!.filter((p) => p.startDate && p.targetDate).map((p) => <Text key={p.id} variant="bodySmall">{p.name}: {p.startDate} → {p.targetDate}</Text>)}</Stat>}</>}
    <Portal><Dialog visible={creating} onDismiss={() => setCreating(false)}><Dialog.Title>New project</Dialog.Title><Dialog.Content><TextInput label="Name" value={name} onChangeText={setName} /></Dialog.Content><Dialog.Actions><Button onPress={() => setCreating(false)}>Cancel</Button><Button disabled={!name.trim()} onPress={async () => { const r = await act('POST', '/projects', { name }); if (r) { setName(''); setCreating(false); list.reload(); setOpen(r.id); } }}>Create</Button></Dialog.Actions></Dialog></Portal>
  </OnlineScreen>);
}

/* ---------------- Vision ---------------- */
const GROUPS: Record<string, { label: string; kinds: [string, string][] }> = {
  core: { label: 'Vision & values', kinds: [['vision', 'Vision statement'], ['mission', 'Mission'], ['purpose', 'Life purpose'], ['value', 'Personal value']] },
  dreams: { label: 'Dreams', kinds: [['dream', 'Dream'], ['bucket', 'Bucket list'], ['travel', 'Travel dream'], ['skill', 'Skill to master'], ['book', 'Book to read'], ['experience', 'Experience'], ['milestone', 'Life milestone']] },
  inspire: { label: 'Inspiration', kinds: [['quote', 'Quote']] }, letters: { label: 'Legacy & letters', kinds: [['legacy', 'Legacy'], ['letter', 'Letter to future self']] },
};
/** Example wording per type: tap to fill the title, then change it to your own. */
const EXAMPLES: Record<string, { t: string; b: string }[]> = {
  vision: [{ t: 'A calm, healthy and curious life', b: 'In five years I am fit, financially secure, learning something new each year and spending time with people I love.' }],
  mission: [{ t: 'Help others while growing myself', b: 'I use my skills to make things easier for people around me.' }],
  purpose: [{ t: 'Learn, create and be kind', b: 'What gets me up in the morning is learning, making things and helping.' }],
  value: [{ t: 'Honesty', b: 'I tell the truth, kindly.' }, { t: 'Health first', b: 'Sleep, movement and food come before busyness.' }, { t: 'Family time', b: 'I protect time with the people who matter.' }],
  dream: [{ t: 'Start my own project', b: '' }], bucket: [{ t: 'See the northern lights', b: '' }, { t: 'Run a 10 km race', b: '' }], travel: [{ t: 'Visit a place I have never been', b: '' }],
  skill: [{ t: 'Learn to play an instrument', b: '' }, { t: 'Become fluent in a new language', b: '' }], book: [{ t: 'Read 12 books this year', b: '' }], experience: [{ t: 'Go on a solo trek', b: '' }], milestone: [{ t: 'Graduate / get my dream job', b: '' }],
  quote: [{ t: 'Small steps every day add up', b: '' }], legacy: [{ t: 'What I want to be remembered for', b: '' }], letter: [{ t: 'A letter to me one year from now', b: 'Dear me, by now I hope…' }],
};
export function VisionScreen() {
  const q = useGet<any[]>('/vision'); const items = q.data ?? []; const [group, setGroup] = useState('core'); const [adding, setAdding] = useState(false); const { act, banner } = useAct(); const [story, setStory] = useState<string | null>(null);
  const [f, setF] = useState<any>({ kind: 'dream', title: '', body: '', imageUrl: '', deliverOn: null }); const kinds = GROUPS[group].kinds.map(([v]) => v); const shown = items.filter((i) => kinds.includes(i.kind)); const all = Object.values(GROUPS).flatMap((g) => g.kinds); const label = (k: string) => all.find(([v]) => v === k)?.[1] ?? k;
  return (<OnlineScreen title="Vision & life planning" actions={<Button onPress={() => { setF({ ...f, kind: GROUPS[group].kinds[0][0] }); setAdding(true); }}>Add</Button>}>{banner}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 12 }}>{Object.entries(GROUPS).map(([k, g]) => <Chip key={k} selected={group === k} onPress={() => setGroup(k)}>{g.label}</Chip>)}</View>
    {shown.length === 0 && <Empty emoji="✨" text="Nothing here yet." />}
    {shown.map((i) => <Card key={i.id} style={{ marginHorizontal: 12, marginVertical: 5, opacity: i.doneAt ? 0.6 : 1 }}><Card.Title title={i.title} subtitle={`${label(i.kind)}${i.convertedTo ? ' → ' + String(i.convertedTo).split(':')[0] : ''}`} />
      <Card.Content>{i.imageUrl ? <Text variant="bodySmall">Image: {i.imageUrl}</Text> : null}{i.body && !(i.deliverOn && i.deliverOn > today()) ? <Text>{i.body}</Text> : null}{i.deliverOn ? <Text variant="bodySmall">Opens on {i.deliverOn}{i.deliverOn > today() ? ' (hidden until then; stored as plain text, not encrypted)' : ''}</Text> : null}</Card.Content>
      <Card.Actions><Button onPress={async () => { await act('PATCH', `/vision/${i.id}`, { done: !i.doneAt }); q.reload(); }}>{i.doneAt ? 'Not done' : 'Done'}</Button>
        {['goal', 'habit', 'task'].map((t) => <Button key={t} onPress={async () => { await act('POST', `/vision/${i.id}/convert?to=${t}`, undefined, `Created a ${t} from this`); q.reload(); }}>→ {t}</Button>)}<Button onPress={() => setStory(story === i.id ? null : i.id)}>Story</Button><ConfirmButton label="Delete" onConfirm={async () => { await act('DELETE', `/vision/${i.id}`); q.reload(); }} /></Card.Actions>
      {story === i.id && <Card.Content><OnlineStory type="vision" id={i.id} /></Card.Content>}</Card>)}
    <Portal><Dialog visible={adding} onDismiss={() => setAdding(false)}><Dialog.Title>Add to your vision</Dialog.Title><Dialog.ScrollArea style={{ maxHeight: 400 }}><ScrollView keyboardShouldPersistTaps="handled">
      <PickField label="Type" clearable={false} value={f.kind} onChange={(v) => setF({ ...f, kind: v ?? 'dream' })} options={all.map(([value, l]) => ({ value, label: l }))} /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{(EXAMPLES[f.kind] ?? []).map((x) => <Chip key={x.t} compact onPress={() => setF({ ...f, title: x.t, body: f.body || x.b })}>{x.t}</Chip>)}</View><TextInput label="Title" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} /><TextInput label="Details" multiline value={f.body} onChangeText={(v) => setF({ ...f, body: v })} /><TextInput label="Image link (optional, https)" value={f.imageUrl} onChangeText={(v) => setF({ ...f, imageUrl: v })} />
      {f.kind === 'letter' && <DateField label="Deliver on" value={f.deliverOn} onChange={(v) => setF({ ...f, deliverOn: v })} />}</ScrollView></Dialog.ScrollArea>
      <Dialog.Actions><Button onPress={() => setAdding(false)}>Cancel</Button><Button disabled={!f.title.trim()} onPress={async () => { if (await act('POST', '/vision', { ...f, imageUrl: f.imageUrl || undefined, deliverOn: f.deliverOn ?? undefined })) { setAdding(false); setF({ ...f, title: '', body: '', imageUrl: '' }); q.reload(); } }}>Save</Button></Dialog.Actions></Dialog></Portal>
  </OnlineScreen>);
}

/* ---------------- Planner ---------------- */
const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']; const COUNTRIES = ['', ...Object.keys(new Holidays().getCountries()).sort()];
function Prefs({ prefs, onSaved }: { prefs?: any; onSaved: () => void }) {
  const [p, setP] = useState<any>({}); const { act, banner } = useAct(); useEffect(() => { if (prefs) setP({ ...prefs, timezone: prefs.timezone === 'UTC' ? browserTz() : prefs.timezone }); }, [prefs]);
  const set = (k: string, v: any) => setP((x: any) => ({ ...x, [k]: v })); const days: string[] = (p.workingDays ?? '').split(',').filter(Boolean); const num = (k: string, l: string) => <TextInput label={l} keyboardType="number-pad" value={String(p[k] ?? '')} onChangeText={(v) => set(k, Number(v.replace(/\D/g, '')))} />;
  const t = (k: string, l: string) => <TimeField label={l} value={(p[k] ?? '').slice?.(0, 5) || null} onChange={(v) => set(k, v)} />;
  const save = async () => { if (await act('PUT', '/me/planning-prefs', { ...p, workStart: p.workStart?.slice(0, 5), workEnd: p.workEnd?.slice(0, 5), lunchStart: p.lunchStart?.slice(0, 5), eveningStart: p.eveningStart?.slice(0, 5) || null, quietStart: p.quietStart?.slice(0, 5) || null, quietEnd: p.quietEnd?.slice(0, 5) || null, noMeetingsAfter: p.noMeetingsAfter?.slice(0, 5) || null }, 'Preferences saved')) onSaved(); };
  return (<View style={{ padding: 12 }}>{banner}{t('workStart', 'Work starts')}{t('workEnd', 'Work ends')}{t('lunchStart', 'Lunch at')}{num('lunchMinutes', 'Lunch (min)')}{num('bufferMinutes', 'Buffer between items (min)')}{num('maxFocusBlockMinutes', 'Longest focus block (min)')}{num('defaultEstimateMinutes', 'Default task length (min)')}
    {t('eveningStart', 'Protected evening starts')}{t('quietStart', 'Quiet hours start')}{t('quietEnd', 'Quiet hours end')}<TextInput label="Time zone" value={p.timezone ?? ''} onChangeText={(v) => set('timezone', v)} />
    <PickField label="Country (holidays)" value={p.country || null} onChange={(v) => set('country', v || null)} options={COUNTRIES.filter(Boolean).map((c) => ({ value: c, label: c }))} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>{WEEKDAYS.map((d) => <Chip key={d} selected={days.includes(d)} onPress={() => set('workingDays', WEEKDAYS.filter((x) => (x === d ? !days.includes(d) : days.includes(x))).join(','))}>{d}</Chip>)}</View>
    <List.Item title="Place hard (high-energy) tasks in the morning" right={() => <Switch value={!!p.hardTasksMorning} onValueChange={(v) => set('hardTasksMorning', v)} />} /><Button mode="contained" onPress={save}>Save preferences</Button></View>);
}
/** Previous day, the chosen date (tap to pick), next day. */
function DayBar({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const k = useTokens(); const [pick, setPick] = useState(false); const d = new Date(date + 'T12:00:00');
  const arrow = (icon: string, label: string, n: number) => <IconButton icon={icon} accessibilityLabel={label} onPress={() => onChange(addDays(date, n))} />;
  return (<View style={{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: k.line, backgroundColor: k.card }}>
    {arrow('chevron-left', 'Previous day', -1)}
    <Pressable accessibilityRole="button" accessibilityLabel="Choose a day" onPress={() => setPick(true)} style={{ flex: 1, alignItems: 'center', paddingVertical: 6 }}>
      <Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>{d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</Text>
      <Text variant="bodySmall" style={{ color: k.muted }}>{date === today() ? 'Today' : 'Tap to change'}</Text></Pressable>
    {arrow('chevron-right', 'Next day', 1)}
    {pick && <DateTimePicker value={d} mode="date" onChange={(e, x) => { setPick(false); if (e.type !== 'dismissed' && x) onChange(ymd(x)); }} />}
  </View>);
}
/** All five sections in one even row: icon above a short name. */
function PlannerTabs({ tabs }: { tabs: { key: string; label: string; render: () => React.ReactNode }[] }) {
  const k = useTokens(); const [cur, setCur] = useState(tabs[0].key); const t = tabs.find((x) => x.key === cur) ?? tabs[0];
  const look: Record<string, [string, string]> = { tl: ['timeline-clock-outline', 'Timeline'], pl: ['auto-fix', 'Plan'], mo: ['weather-sunset-up', 'Morning'], ev: ['weather-night', 'Evening'], pf: ['tune', 'Settings'] };
  return (<View>
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 6, marginHorizontal: 12, marginVertical: 8 }}>
      {tabs.map((x) => { const on = x.key === t.key; const [icon, label] = look[x.key]; return (
        <Pressable key={x.key} accessibilityRole="tab" accessibilityLabel={x.label} accessibilityState={{ selected: on }} onPress={() => setCur(x.key)} style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: on ? k.primary : k.line, backgroundColor: on ? k.primary : k.card }}>
          <MaterialCommunityIcons name={icon as any} size={19} color={on ? '#fff' : k.primary} /><Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', color: on ? '#fff' : k.ink }}>{label}</Text></Pressable>); })}
    </View>
    <View key={t.key}>{t.render()}</View></View>);
}
export function PlannerScreen() {
  const [date, setDate] = useState(today()); const prefs = useGet<any>('/me/planning-prefs'); const tz = prefs.data?.timezone && prefs.data.timezone !== 'UTC' ? prefs.data.timezone : browserTz(); const day = useGet<any>(`/planner/day?date=${date}&tz=${encodeURIComponent(tz)}`, [date, tz]); const { act, banner } = useAct();
  const [plan, setPlan] = useState<any>(null); const [undo, setUndo] = useState<string | null>(null); const [n, setN] = useState<any>({ intention: '', accomplishments: '', gratitude: '', reflection: '' });
  useEffect(() => { const x = day.data?.note; setN({ intention: x?.intention ?? '', accomplishments: x?.accomplishments ?? '', gratitude: x?.gratitude ?? '', reflection: x?.reflection ?? '' }); setPlan(null); }, [day.data?.date, day.data?.note?.intention]);   // eslint-disable-line react-hooks/exhaustive-deps
  const fmt = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: tz }); const d = day.data;
  const timeline = [...(d?.occurrences ?? []).filter((o: any) => !o.allDay).map((o: any) => ({ key: o.eventId + o.start, at: o.start, to: o.end, title: o.title, kind: 'event', sub: o.location, id: '', locked: false })), ...(d?.blocks ?? []).map((b: any) => ({ key: b.id, at: b.startAt, to: b.endAt, title: b.title, kind: 'block', sub: b.reason, id: b.id, locked: b.locked }))].sort((a: any, b: any) => a.at.localeCompare(b.at));
  const conflictBlocks = new Set((d?.conflicts ?? []).map((c: any) => c.blockId)); const q = `date=${date}&tz=${encodeURIComponent(tz)}`;
  return (<OnlineScreen title="Daily Planner">{banner}
    <DayBar date={date} onChange={setDate} />
    <PlannerTabs tabs={[
      { key: 'tl', label: 'Timeline', render: () => <View>
        {(d?.occurrences ?? []).filter((o: any) => o.allDay).length > 0 && <Chips items={d.occurrences.filter((o: any) => o.allDay).map((o: any) => ({ key: o.eventId, label: o.title }))} />}
        {(d?.conflicts ?? []).length > 0 && <Stat><Text style={{ color: 'orange' }}>Conflicts: {d.conflicts.map((c: any) => c.eventTitle).join(', ')} overlap with planned blocks. Move a block or re-run Plan my day.</Text></Stat>}
        {timeline.length === 0 && <Empty emoji="📅" text="Nothing scheduled. Use “Plan my day” to place your tasks around your events." />}
        {timeline.map((t: any) => <View key={t.key} style={{ flexDirection: 'row', marginHorizontal: 12, marginTop: 8, gap: 10 }}>
          <View style={{ width: 62, paddingTop: 10 }}><Text style={{ fontWeight: '800', fontSize: 13 }}>{fmt(t.at)}</Text><Text variant="bodySmall" style={{ opacity: 0.6 }}>{fmt(t.to)}</Text></View>
          <Card style={{ flex: 1, borderLeftWidth: 5, borderLeftColor: t.kind === 'event' ? '#4F46E5' : conflictBlocks.has(t.id) ? '#f08c00' : '#74c0fc' }}><View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingLeft: 12 }}>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{t.title}</Text>{t.sub ? <Text variant="bodySmall" numberOfLines={2} style={{ opacity: 0.7 }}>{t.sub}</Text> : null}</View>
            {t.kind === 'block' ? <><IconButton size={18} accessibilityLabel={t.locked ? 'Unlock block' : 'Lock block'} icon={t.locked ? 'lock' : 'lock-open-variant'} onPress={async () => { await act('PATCH', `/planner/blocks/${t.id}`, { locked: !t.locked }); day.reload(); }} /><IconButton size={18} accessibilityLabel="Remove block" icon="delete" onPress={async () => { await act('DELETE', `/planner/blocks/${t.id}`); day.reload(); }} /></> : null}
          </View></Card></View>)}
        {(d?.dueTasks ?? []).length > 0 && <><List.Subheader>Due this day</List.Subheader>{d.dueTasks.map((t: any) => <List.Item key={t.id} title={`☐ ${t.title}`} description={t.dueTime?.slice(0, 5)} />)}</>}</View> },
      { key: 'pl', label: 'Plan my day', render: () => <View style={{ padding: 12 }}><Text variant="bodySmall">Deterministic: your free time minus events, lunch and buffers; tasks ranked by priority and due date. Same inputs always give the same plan, and each placement says why.</Text>
        {!plan && <Button mode="contained" style={{ marginTop: 8 }} onPress={async () => { const r = await act('POST', `/planner/auto?${q}`); if (r) setPlan(r); }}>Preview plan</Button>}
        {plan && <View>{plan.message && <Text>{plan.message}</Text>}{plan.placed.map((x: any) => <Card key={x.taskId} style={{ marginVertical: 4 }}><Card.Content><Text variant="titleSmall">{x.title}</Text><Text>{fmt(x.start)}–{fmt(x.end)}</Text><Text variant="bodySmall">{x.reason}</Text></Card.Content></Card>)}{plan.unplaced.map((x: any) => <Text key={x.taskId} style={{ color: 'orange' }}>{x.title}: {x.reason}</Text>)}
          {plan.placed.length === 0 && plan.unplaced.length === 0 && !plan.message && <Text>No tasks to schedule — nothing is due or high priority.</Text>}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}><Button mode="contained" disabled={plan.placed.length === 0} onPress={async () => { const r = await act('POST', `/planner/auto?${q}&apply=true`, undefined, `Planned ${plan.placed.length} task(s)`); if (r) { setUndo(r.batchId); setPlan(null); day.reload(); } }}>Apply plan</Button><Button onPress={() => setPlan(null)}>Discard</Button></View></View>}
        {undo && <Button onPress={async () => { await act('POST', `/planner/undo/${undo}`, undefined, 'Plan undone'); setUndo(null); day.reload(); }}>Undo last applied plan</Button>}</View> },
      { key: 'mo', label: 'Morning', render: () => <View style={{ padding: 12 }}><TextInput label="Today's intention" multiline value={n.intention} onChangeText={(v) => setN({ ...n, intention: v })} /><Button onPress={async () => { await act('PUT', `/planner/notes?date=${date}`, { intention: n.intention }, 'Saved'); day.reload(); }}>Save</Button></View> },
      { key: 'ev', label: 'Evening', render: () => <View style={{ padding: 12 }}><TextInput label="Accomplishments" multiline value={n.accomplishments} onChangeText={(v) => setN({ ...n, accomplishments: v })} /><TextInput label="Gratitude" multiline value={n.gratitude} onChangeText={(v) => setN({ ...n, gratitude: v })} /><TextInput label="Reflection" multiline value={n.reflection} onChangeText={(v) => setN({ ...n, reflection: v })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}><Button mode="outlined" onPress={async () => { await act('PUT', `/planner/notes?date=${date}`, { accomplishments: n.accomplishments, gratitude: n.gratitude, reflection: n.reflection }, 'Saved'); day.reload(); }}>Save</Button>
          <Button mode="outlined" onPress={async () => { const r = await act('POST', `/planner/rollover?from=${date}&to=${addDays(date, 1)}`); if (r) await act('GET', '/me/settings', undefined, `Moved ${r.moved} unfinished task(s) to tomorrow`); day.reload(); }}>Roll unfinished to tomorrow</Button>
          <Button mode="contained" disabled={!!d?.note?.shutdownAt} onPress={async () => { const r = await act('POST', `/planner/shutdown?${q}`, undefined, 'Day closed'); void r; day.reload(); }}>{d?.note?.shutdownAt ? 'Day closed ✓' : 'Close the day'}</Button></View></View> },
      { key: 'pf', label: 'Preferences', render: () => <Prefs prefs={prefs.data} onSaved={() => { prefs.reload(); day.reload(); }} /> },
    ]} /></OnlineScreen>);
}
