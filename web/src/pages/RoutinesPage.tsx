import { useEffect, useRef, useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, Group, Modal, NumberInput, Paper, Progress, Select, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { fmtMin, useBase, useList } from '../lib/common';
import { StoryButton } from '../components/StoryPanel';

const TEMPLATES: Record<string, { name: string; steps: any[] }> = {
  'Morning routine': { name: 'Morning routine', steps: [{ title: 'Drink water', minutes: 2 }, { title: 'Stretch', minutes: 8 }, { title: 'Review today’s plan', minutes: 5, checklist: ['Top 3 tasks', 'Calendar'] }] },
  'Evening wind-down': { name: 'Evening wind-down', steps: [{ title: 'Tidy up', minutes: 10 }, { title: 'Plan tomorrow', minutes: 5 }, { title: 'Read', minutes: 20, optional: true }] },
  'Weekly planning': { name: 'Weekly planning', steps: [{ title: 'Clear the inbox', minutes: 10 }, { title: 'Review goals', minutes: 10 }, { title: 'Schedule the week', minutes: 15 }] },
  'Work shutdown': { name: 'Work shutdown', steps: [{ title: 'Capture loose ends', minutes: 5 }, { title: 'Update task list', minutes: 5 }, { title: 'Close the day', minutes: 1 }] },
};
const DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

export function RoutinesPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const list = useList<any[]>('routines', '/routines'); const habits = useList<any[]>('habits', '/habits');
  const [edit, setEdit] = useState<any | null>(null); const [run, setRun] = useState<any | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['routines'] });
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const open = async (id: string, mode: 'edit' | 'run') => { const r = await api<any>(`${base}/routines/${id}`); mode === 'edit' ? setEdit(r) : setRun(r); };
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Routines</Title><Button size="xs" onClick={() => setEdit({ name: '', steps: [{ title: '' }] })}>New routine</Button></Group>
      {(list.data ?? []).length === 0 && <Stack gap="xs"><Text c="dimmed">No routines yet. Start from a template:</Text><Group>{Object.keys(TEMPLATES).map((t) => <Button key={t} size="xs" variant="light" onClick={() => setEdit(structuredClone(TEMPLATES[t]))}>{t}</Button>)}</Group></Stack>}
      {(list.data ?? []).map((r) => (
        <Paper key={r.id} withBorder p="md"><Group justify="space-between"><div><Text fw={600}>{r.name}</Text><Text size="xs" c="dimmed">{r.stepCount} steps · {fmtMin(r.totalMinutes)} · {r.runs30d} runs in 30 days{r.lastRun ? ` · last ${dayjs(r.lastRun).format('MMM D')}` : ''}</Text></div>
          <Group gap="xs"><StoryButton type="routine" id={r.id} /><Button size="xs" onClick={() => open(r.id, 'run')}>Start</Button><Button size="xs" variant="default" onClick={() => open(r.id, 'edit')}>Edit</Button>
            <Button size="xs" variant="default" onClick={async () => { await api(`${base}/routines/${r.id}/duplicate`, 'POST'); refresh(); }}>Duplicate</Button>
            <ActionIcon variant="subtle" color="red" aria-label="Delete routine" onClick={async () => { await api(`${base}/routines/${r.id}`, 'DELETE'); refresh(); }}><IconTrash size={16} /></ActionIcon></Group></Group></Paper>))}
      {edit && <Editor routine={edit} habits={habits.data ?? []} onClose={() => setEdit(null)} onSave={async (r) => { try { await api(`${base}/routines${r.id ? `/${r.id}` : ''}`, 'PUT', r); setEdit(null); refresh(); } catch (e) { fail(e); } }} />}
      {run && <Runner routine={run} onClose={() => setRun(null)} onDone={async (done, skipped) => { try { const r = await api<any>(`${base}/routines/${run.id}/runs`, 'POST', { done, skipped }); notifications.show({ title: 'Routine complete', message: r.habitsLogged ? `${r.habitsLogged} linked habit(s) logged.` : 'Nicely done.' }); qc.invalidateQueries({ queryKey: ['habits'] }); setRun(null); refresh(); } catch (e) { fail(e); } }} />}
    </Stack>
  );
}

function Editor({ routine, habits, onSave, onClose }: { routine: any; habits: any[]; onSave: (r: any) => void; onClose: () => void }) {
  const [r, setR] = useState<any>({ ...routine, steps: routine.steps.map((s: any) => ({ ...s })) });
  const set = (i: number, p: any) => setR({ ...r, steps: r.steps.map((s: any, k: number) => (k === i ? { ...s, ...p } : s)) });
  const move = (i: number, d: number) => { const s = [...r.steps]; const j = i + d; if (j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; setR({ ...r, steps: s }); };
  return (
    <Modal opened onClose={onClose} title={r.id ? 'Edit routine' : 'New routine'} size="xl"><Stack>
      <TextInput label="Name" value={r.name} onChange={(e) => setR({ ...r, name: e.currentTarget.value })} />
      {r.steps.map((s: any, i: number) => (
        <Paper key={i} withBorder p="xs"><Stack gap={6}>
          <Group wrap="nowrap" align="flex-end"><TextInput label={`Step ${i + 1}`} style={{ flex: 1 }} value={s.title} onChange={(e) => set(i, { title: e.currentTarget.value })} /><NumberInput label="Minutes" w={90} min={0} value={s.minutes ?? ''} onChange={(v) => set(i, { minutes: v === '' ? null : v })} />
            <ActionIcon variant="subtle" onClick={() => move(i, -1)} aria-label="Move up"><IconArrowUp size={14} /></ActionIcon><ActionIcon variant="subtle" onClick={() => move(i, 1)} aria-label="Move down"><IconArrowDown size={14} /></ActionIcon>
            <ActionIcon variant="subtle" color="red" onClick={() => setR({ ...r, steps: r.steps.filter((_: any, k: number) => k !== i) })} aria-label="Remove step"><IconTrash size={14} /></ActionIcon></Group>
          <Group grow align="flex-end"><Switch label="Optional" checked={!!s.optional} onChange={(e) => set(i, { optional: e.currentTarget.checked })} />
            <Select placeholder="Only on days…" clearable data={[{ value: 'MO,TU,WE,TH,FR', label: 'Weekdays' }, { value: 'SA,SU', label: 'Weekends' }, ...DAYS.map((d) => ({ value: d, label: d }))]} value={s.conditionDays ?? null} onChange={(v) => set(i, { conditionDays: v })} />
            <Select placeholder="Log habit when done" clearable data={habits.map((h) => ({ value: h.id, label: h.name }))} value={s.habitId ?? null} onChange={(v) => set(i, { habitId: v })} /></Group>
          <Textarea placeholder="Checklist (one item per line)" autosize minRows={1} value={(s.checklist ?? []).join('\n')} onChange={(e) => set(i, { checklist: e.currentTarget.value.split('\n') })} />
        </Stack></Paper>))}
      <Group justify="space-between"><Button variant="default" onClick={() => setR({ ...r, steps: [...r.steps, { title: '' }] })}>Add step</Button>
        <Button disabled={!r.name.trim() || r.steps.some((s: any) => !s.title.trim())} onClick={() => onSave({ ...r, steps: r.steps.map((s: any) => ({ ...s, checklist: (s.checklist ?? []).filter((x: string) => x.trim()) })) })}>Save routine</Button></Group>
    </Stack></Modal>
  );
}

/** Guided run: one step at a time, optional per-step countdown, skip allowed for optional steps. */
function Runner({ routine, onDone, onClose }: { routine: any; onDone: (done: string[], skipped: string[]) => void; onClose: () => void }) {
  const dow = DAYS[(dayjs().day() + 6) % 7];
  const steps = routine.steps.filter((s: any) => !s.conditionDays || s.conditionDays.split(',').includes(dow));
  const [i, setI] = useState(0); const [done, setDone] = useState<string[]>([]); const [skipped, setSkipped] = useState<string[]>([]); const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [left, setLeft] = useState<number | null>(null); const [running, setRunning] = useState(false); const tick = useRef<number | undefined>(undefined);
  const s = steps[i];
  useEffect(() => { setLeft(s?.minutes ? s.minutes * 60 : null); setRunning(false); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!running) return; tick.current = window.setInterval(() => setLeft((l) => (l == null || l <= 1 ? (setRunning(false), 0) : l - 1)), 1000); return () => clearInterval(tick.current); }, [running]);
  const next = (d: string[], k: string[]) => (i + 1 >= steps.length ? onDone(d, k) : setI(i + 1));
  if (!s) return <Modal opened onClose={onClose} title={routine.name}><Text>No steps apply today.</Text></Modal>;
  const mm = left == null ? '' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <Modal opened onClose={onClose} title={routine.name} size="md" closeOnClickOutside={false}><Stack>
      <Progress value={(i / steps.length) * 100} /><Text size="xs" c="dimmed">Step {i + 1} of {steps.length}{s.optional && ' · optional'}</Text>
      <Title order={3}>{s.title}</Title>
      {left != null && <Group><Text size="xl" fw={700} ff="monospace" aria-live="off">{mm}</Text><Button size="xs" variant="default" onClick={() => setRunning(!running)}>{running ? 'Pause' : left === 0 ? 'Restart' : 'Start timer'}</Button>{left === 0 && <Badge color="teal">Time's up</Badge>}</Group>}
      {(s.checklist ?? []).map((c: string) => <Checkbox key={c} label={c} checked={!!checked[s.id + c]} onChange={(e) => setChecked({ ...checked, [s.id + c]: e.currentTarget.checked })} />)}
      <Group justify="space-between">{s.optional ? <Button variant="subtle" onClick={() => { const k = [...skipped, s.id]; setSkipped(k); next(done, k); }}>Skip</Button> : <span />}
        <Button onClick={() => { const d = [...done, s.id]; setDone(d); next(d, skipped); }}>{i + 1 >= steps.length ? 'Finish' : 'Done, next'}</Button></Group>
    </Stack></Modal>
  );
}
