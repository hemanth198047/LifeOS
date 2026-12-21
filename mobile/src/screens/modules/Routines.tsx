import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Checkbox, Dialog, IconButton, List, Portal, ProgressBar, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { ScrollView } from 'react-native';
import { OnlineScreen, useAct, useGet } from '../../online';
import { ConfirmButton, fmtMin, PickField } from '../../components/forms';
import { OnlineStory } from '../../components/OnlineStory';

const TEMPLATES: Record<string, { name: string; steps: any[] }> = {
  'Morning routine': { name: 'Morning routine', steps: [{ title: 'Drink water', minutes: 2 }, { title: 'Stretch', minutes: 8 }, { title: 'Review today’s plan', minutes: 5, checklist: ['Top 3 tasks', 'Calendar'] }] },
  'Evening wind-down': { name: 'Evening wind-down', steps: [{ title: 'Tidy up', minutes: 10 }, { title: 'Plan tomorrow', minutes: 5 }, { title: 'Read', minutes: 20, optional: true }] },
  'Weekly planning': { name: 'Weekly planning', steps: [{ title: 'Clear the inbox', minutes: 10 }, { title: 'Review goals', minutes: 10 }, { title: 'Schedule the week', minutes: 15 }] },
  'Work shutdown': { name: 'Work shutdown', steps: [{ title: 'Capture loose ends', minutes: 5 }, { title: 'Update task list', minutes: 5 }, { title: 'Close the day', minutes: 1 }] },
};
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

function Editor({ routine, habits, onSave, onClose }: { routine: any; habits: any[]; onSave: (r: any) => void; onClose: () => void }) {
  const [r, setR] = useState<any>({ ...routine, steps: routine.steps.map((s: any) => ({ ...s })) });
  const set = (i: number, p: any) => setR({ ...r, steps: r.steps.map((s: any, k: number) => (k === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: number) => { const s = [...r.steps]; const j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; setR({ ...r, steps: s }); };
  return (<Portal><Dialog visible onDismiss={onClose} style={{ maxHeight: '92%' }}><Dialog.Title>{r.id ? 'Edit routine' : 'New routine'}</Dialog.Title>
    <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8 }}>
      <TextInput label="Name" value={r.name} onChangeText={(v) => setR({ ...r, name: v })} />
      {r.steps.map((s: any, i: number) => (<Card key={i} style={{ marginVertical: 6 }}><Card.Content>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><TextInput style={{ flex: 1 }} label={`Step ${i + 1}`} value={s.title} onChangeText={(v) => set(i, { title: v })} /><IconButton icon="arrow-up" onPress={() => move(i, -1)} /><IconButton icon="arrow-down" onPress={() => move(i, 1)} /><IconButton icon="delete" onPress={() => setR({ ...r, steps: r.steps.filter((_: any, k: number) => k !== i) })} /></View>
        <TextInput label="Minutes" keyboardType="number-pad" value={s.minutes == null ? '' : String(s.minutes)} onChangeText={(v) => set(i, { minutes: v === '' ? null : Number(v.replace(/\D/g, '')) })} />
        <List.Item title="Optional" right={() => <Switch value={!!s.optional} onValueChange={(v) => set(i, { optional: v })} />} />
        <PickField label="Only on days" value={s.conditionDays ?? null} onChange={(v) => set(i, { conditionDays: v })} options={[{ value: 'MO,TU,WE,TH,FR', label: 'Weekdays' }, { value: 'SA,SU', label: 'Weekends' }, ...DAYS.map((d) => ({ value: d, label: d }))]} />
        <PickField label="Log habit when done" value={s.habitId ?? null} onChange={(v) => set(i, { habitId: v })} options={habits.map((h) => ({ value: h.id, label: h.name }))} />
        <TextInput label="Checklist (one item per line)" multiline value={(s.checklist ?? []).join('\n')} onChangeText={(v) => set(i, { checklist: v.split('\n') })} /></Card.Content></Card>))}
      <Button icon="plus" onPress={() => setR({ ...r, steps: [...r.steps, { title: '' }] })}>Add step</Button></ScrollView></Dialog.ScrollArea>
    <Dialog.Actions><Button onPress={onClose}>Cancel</Button><Button disabled={!r.name.trim() || r.steps.some((s: any) => !s.title.trim())} onPress={() => onSave({ ...r, steps: r.steps.map((s: any) => ({ ...s, checklist: (s.checklist ?? []).filter((x: string) => x.trim()) })) })}>Save</Button></Dialog.Actions></Dialog></Portal>);
}

function Runner({ routine, onDone, onClose }: { routine: any; onDone: (done: string[], skipped: string[]) => void; onClose: () => void }) {
  const dow = DAYS[(new Date().getDay() + 6) % 7]; const steps = routine.steps.filter((s: any) => !s.conditionDays || s.conditionDays.split(',').includes(dow));
  const [i, setI] = useState(0); const [done, setDone] = useState<string[]>([]); const [skipped, setSkipped] = useState<string[]>([]); const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<number | null>(null); const [running, setRunning] = useState(false); const s = steps[i];
  useEffect(() => { setLeft(s?.minutes ? s.minutes * 60 : null); setRunning(false); }, [i]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!running) return; const t = setInterval(() => setLeft((l) => (l == null || l <= 1 ? (setRunning(false), 0) : l - 1)), 1000); return () => clearInterval(t); }, [running]);
  const next = (d: string[], k: string[]) => (i + 1 >= steps.length ? onDone(d, k) : setI(i + 1));
  if (!s) return <Portal><Dialog visible onDismiss={onClose}><Dialog.Title>{routine.name}</Dialog.Title><Dialog.Content><Text>No steps apply today.</Text></Dialog.Content></Dialog></Portal>;
  const mm = left == null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (<Portal><Dialog visible onDismiss={onClose}><Dialog.Title>{routine.name}</Dialog.Title><Dialog.Content>
    <ProgressBar progress={i / steps.length} /><Text variant="labelSmall" style={{ marginTop: 6 }}>Step {i + 1} of {steps.length}{s.optional ? ' · optional' : ''}</Text><Text variant="headlineSmall" style={{ marginVertical: 10 }}>{s.title}</Text>
    {left != null && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Text variant="headlineMedium">{mm}</Text><Button mode="outlined" onPress={() => setRunning(!running)}>{running ? 'Pause' : left === 0 ? 'Restart' : 'Start timer'}</Button>{left === 0 && <Badge>Time's up</Badge>}</View>}
    {(s.checklist ?? []).map((c: string) => <List.Item key={c} title={c} left={() => <Checkbox status={checked[s.id + c] ? 'checked' : 'unchecked'} onPress={() => setChecked({ ...checked, [s.id + c]: !checked[s.id + c] })} />} />)}</Dialog.Content>
    <Dialog.Actions>{s.optional && <Button onPress={() => { const k = [...skipped, s.id]; setSkipped(k); next(done, k); }}>Skip</Button>}<Button onPress={onClose}>Close</Button><Button mode="contained" onPress={() => { const d = [...done, s.id]; setDone(d); next(d, skipped); }}>{i + 1 >= steps.length ? 'Finish' : 'Done, next'}</Button></Dialog.Actions></Dialog></Portal>);
}

export function RoutinesScreen() {
  const list = useGet<any[]>('/routines'); const habits = useGet<any[]>('/habits'); const { act, banner } = useAct(); const [edit, setEdit] = useState<any>(null); const [run, setRun] = useState<any>(null); const [story, setStory] = useState<string | null>(null);
  const open = async (id: string, mode: 'edit' | 'run') => { const r = await act('GET', `/routines/${id}`); if (r) (mode === 'edit' ? setEdit : setRun)(r); };
  return (<OnlineScreen title="Routines" actions={<Button onPress={() => setEdit({ name: '', steps: [{ title: '' }] })}>New</Button>}>{banner}
    <View style={{ padding: 12 }}><Text>{(list.data ?? []).length === 0 ? 'A routine is a short list of steps you do in order, like a morning start. Pick a ready-made one and change it:' : 'Add another from a template:'}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{Object.keys(TEMPLATES).map((t) => <Button key={t} mode="outlined" onPress={() => setEdit(JSON.parse(JSON.stringify(TEMPLATES[t])))}>{t}</Button>)}</View></View>
    {(list.data ?? []).map((r) => <Card key={r.id} style={{ marginHorizontal: 12, marginVertical: 6 }}><Card.Title title={r.name} subtitle={`${r.stepCount} steps · ${fmtMin(r.totalMinutes)} · ${r.runs30d} runs in 30 days${r.lastRun ? ` · last ${String(r.lastRun).slice(0, 10)}` : ''}`} />
      <Card.Actions><Button mode="contained" onPress={() => open(r.id, 'run')}>Start</Button><Button onPress={() => open(r.id, 'edit')}>Edit</Button><Button onPress={async () => { await act('POST', `/routines/${r.id}/duplicate`); list.reload(); }}>Duplicate</Button><Button onPress={() => setStory(story === r.id ? null : r.id)}>Story</Button><ConfirmButton label="Delete" onConfirm={async () => { await act('DELETE', `/routines/${r.id}`); list.reload(); }} /></Card.Actions>
      {story === r.id && <Card.Content><OnlineStory type="routine" id={r.id} /></Card.Content>}</Card>)}
    {edit && <Editor routine={edit} habits={habits.data ?? []} onClose={() => setEdit(null)} onSave={async (r) => { if (await act('PUT', `/routines${r.id ? `/${r.id}` : ''}`, r)) { setEdit(null); list.reload(); } }} />}
    {run && <Runner routine={run} onClose={() => setRun(null)} onDone={async (done, skipped) => { const r = await act('POST', `/routines/${run.id}/runs`, { done, skipped }, 'Routine complete'); setRun(null); if (r?.habitsLogged) void r; list.reload(); }} />}
  </OnlineScreen>);
}
