import { useState } from 'react';
import { ActionIcon, Alert, Badge, Button, Checkbox, Drawer, Group, Modal, NumberInput, Paper, Progress, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useBase, useList, useTaskOptions } from '../lib/common';

const HORIZONS = [['lifetime', 'Lifetime'], ['20y', '20 years'], ['10y', '10 years'], ['5y', '5 years'], ['3y', '3 years'], ['annual', 'Annual'], ['quarterly', 'Quarterly'], ['monthly', 'Monthly'], ['weekly', 'Weekly'], ['daily', 'Daily']].map(([value, label]) => ({ value, label }));
const dstr = (v: unknown) => (v ? dayjs(v as string).format('YYYY-MM-DD') : null);

/** Goal tree: long-term ambitions down to today's work, with honest "no actions" and "stalled" signals. */
import { StoryButton } from '../components/StoryPanel';
export function GoalsPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const list = useList<any[]>('goals', '/goals'); const [open, setOpen] = useState<string | null>(null); const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState(''); const [horizon, setHorizon] = useState<string>('annual'); const [parent, setParent] = useState<string | null>(null);
  const goals = list.data ?? []; const kids = (id: string | null) => goals.filter((g) => (g.parentId ?? null) === id);
  const ids = new Set(goals.map((g) => g.id));
  const roots = goals.filter((g) => !g.parentId || !ids.has(g.parentId));
  const node = (g: any, depth: number): React.ReactNode => (
    <div key={g.id} style={{ marginLeft: depth * 24 }}>
      <Paper withBorder p="sm" mb={6} style={{ cursor: 'pointer', opacity: g.status === 'active' ? 1 : 0.6 }} onClick={() => setOpen(g.id)}><div onClick={(e) => e.stopPropagation()} style={{ float: 'right' }}><StoryButton type="goal" id={g.id} /></div>
        <Group justify="space-between" wrap="nowrap"><div style={{ flex: 1 }}><Group gap="xs"><Text fw={500}>{g.title}</Text><Badge size="xs" variant="light">{HORIZONS.find((h) => h.value === g.horizon)?.label}</Badge>
          {g.status !== 'active' && <Badge size="xs" color="gray">{g.status}</Badge>}{g.noActions && <Badge size="xs" color="orange">no actions</Badge>}{g.stalledDays && <Badge size="xs" color="yellow">stalled {g.stalledDays}d</Badge>}</Group>
          <Progress value={g.progressPct} size="sm" mt={6} /></div><Text size="sm" w={40} ta="right">{g.progressPct}%</Text></Group>
        {g.suggestion && <Text size="xs" c="dimmed" mt={4}>{g.suggestion}</Text>}
      </Paper>{kids(g.id).map((c) => node(c, depth + 1))}</div>);
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Goals</Title><Button size="xs" onClick={() => setCreating(true)}>New goal</Button></Group>
      {goals.length === 0 && <Text c="dimmed">No goals yet. Start with one thing that matters this year.</Text>}
      {roots.map((g) => node(g, 0))}
      <Modal opened={creating} onClose={() => setCreating(false)} title="New goal"><Stack>
        <TextInput label="Goal" data-autofocus value={title} onChange={(e) => setTitle(e.currentTarget.value)} />
        <Select label="Horizon" data={HORIZONS} value={horizon} onChange={(v) => setHorizon(v ?? 'annual')} allowDeselect={false} />
        <Select label="Part of (optional)" clearable searchable data={goals.map((g) => ({ value: g.id, label: g.title }))} value={parent} onChange={setParent} />
        <Button disabled={!title.trim()} onClick={async () => { try { const r = await api<{ id: string }>(`${base}/goals`, 'POST', { title, horizon, parentId: parent }); setTitle(''); setParent(null); setCreating(false); qc.invalidateQueries({ queryKey: ['goals'] }); setOpen(r.id); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } }}>Create</Button></Stack></Modal>
      <GoalDrawer id={open} goals={goals} onClose={() => { setOpen(null); qc.invalidateQueries({ queryKey: ['goals'] }); }} />
    </Stack>
  );
}

function GoalDrawer({ id, goals, onClose }: { id: string | null; goals: any[]; onClose: () => void }) {
  const { base } = useBase(); const qc = useQueryClient();
  const q = useList<any>('goal', `/goals/${id}`, !!id); const g = q.data;
  const tasks = useTaskOptions(); const projects = useList<any[]>('projects', '/projects?archived=false', !!id); const habits = useList<any[]>('habits', `/habits`, !!id);
  const [val, setVal] = useState<number | string>(''); const [note, setNote] = useState(''); const [ms, setMs] = useState('');
  const call = async (path: string, method: string, body?: unknown) => { try { await api(`${base}/goals/${id}${path}`, method, body); qc.invalidateQueries({ queryKey: ['goal'] }); qc.invalidateQueries({ queryKey: ['goals'] }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } };
  if (!id) return null; const set = (p: Record<string, unknown>) => call('', 'PATCH', p);
  const link = (kind: string) => (v: string | null) => v && call('/links', 'POST', { kind, refId: v });
  return (
    <Drawer opened onClose={onClose} position="right" size="xl" title={g?.title ?? 'Goal'}>
      {!g ? <Text>Loading…</Text> : <Stack key={g.id}>
        {g.noActions && <Alert color="orange" p="xs">{g.suggestion}</Alert>}{!g.noActions && g.suggestion && <Alert color="yellow" p="xs">{g.suggestion}</Alert>}
        <Progress value={g.progressPct} size="lg" /><Text size="sm">{g.progressPct}% {g.targetValue != null && `· ${g.currentValue ?? g.startValue ?? 0} of ${g.targetValue} ${g.unit ?? ''}`}</Text>
        <TextInput label="Title" defaultValue={g.title} onBlur={(e) => e.currentTarget.value !== g.title && set({ title: e.currentTarget.value })} />
        <Group grow><Select label="Horizon" data={HORIZONS} value={g.horizon} allowDeselect={false} onChange={(v) => v && set({ horizon: v })} />
          <Select label="Status" data={['active', 'paused', 'achieved', 'abandoned']} value={g.status} allowDeselect={false} onChange={(v) => v && set({ status: v })} />
          <Select label="Framework" data={[{ value: 'smart', label: 'SMART' }, { value: 'okr', label: 'OKR' }, { value: 'simple', label: 'Simple' }]} value={g.framework} allowDeselect={false} onChange={(v) => v && set({ framework: v })} /></Group>
        <Select label="Parent goal" clearable searchable data={goals.filter((x) => x.id !== g.id).map((x) => ({ value: x.id, label: x.title }))} value={g.parentId} onChange={(v) => set({ parentId: v })} />
        <Textarea label="Purpose / motivation" autosize minRows={2} defaultValue={g.purpose ?? ''} onBlur={(e) => set({ purpose: e.currentTarget.value })} />
        <Group grow><NumberInput label="Start value" defaultValue={g.startValue ?? undefined} onBlur={(e) => set({ startValue: e.currentTarget.value || null })} /><NumberInput label="Target value" defaultValue={g.targetValue ?? undefined} onBlur={(e) => set({ targetValue: e.currentTarget.value || null })} />
          <TextInput label="Unit" defaultValue={g.unit ?? ''} onBlur={(e) => set({ unit: e.currentTarget.value })} /></Group>
        <Group grow><DateInput label="Target date" clearable value={g.targetDate} onChange={(v) => set({ targetDate: dstr(v) })} /><Select label="Review" clearable data={['weekly', 'monthly', 'quarterly', 'yearly']} value={g.reviewFrequency} onChange={(v) => set({ reviewFrequency: v })} /></Group>
        <Textarea label="Completion criteria" autosize minRows={1} defaultValue={g.completionCriteria ?? ''} onBlur={(e) => set({ completionCriteria: e.currentTarget.value })} />
        <Textarea label="Obstacles & risks" autosize minRows={1} defaultValue={g.obstacles ?? ''} onBlur={(e) => set({ obstacles: e.currentTarget.value })} />
        <Textarea label="Resources needed" autosize minRows={1} defaultValue={g.resources ?? ''} onBlur={(e) => set({ resources: e.currentTarget.value })} />
        <Text fw={600}>Linked work</Text>
        <Group grow><Select placeholder="Link a task" searchable data={tasks} value={null} onChange={link('task')} /><Select placeholder="Link a project" searchable data={(projects.data ?? []).map((p) => ({ value: p.id, label: p.name }))} value={null} onChange={link('project')} />
          <Select placeholder="Link a habit" searchable data={(habits.data ?? []).map((h) => ({ value: h.id, label: h.name }))} value={null} onChange={link('habit')} /></Group>
        {[['task', g.tasks, 'title'], ['project', g.projects, 'name'], ['habit', g.habits, 'name']].flatMap(([kind, items, key]: any) => items.map((i: any) =>
          <Group key={kind + i.id} gap="xs"><Badge variant="light" size="xs">{kind}</Badge><Text size="sm">{i[key]}</Text><ActionIcon size="sm" variant="subtle" color="red" onClick={() => call(`/links/${kind}/${i.id}`, 'DELETE')}><IconTrash size={14} /></ActionIcon></Group>))}
        <Text fw={600}>Milestones</Text>
        <Group><TextInput placeholder="Add a milestone" style={{ flex: 1 }} value={ms} onChange={(e) => setMs(e.currentTarget.value)} /><Button disabled={!ms.trim()} onClick={async () => { await call('/milestones', 'POST', { title: ms }); setMs(''); }}>Add</Button></Group>
        {g.milestones.map((m: any) => <Group key={m.id} justify="space-between"><Checkbox label={m.title} checked={!!m.doneAt} onChange={(e) => call(`/milestones/${m.id}`, 'PATCH', { done: e.currentTarget.checked })} /><ActionIcon size="sm" variant="subtle" color="red" onClick={() => call(`/milestones/${m.id}`, 'DELETE')}><IconTrash size={14} /></ActionIcon></Group>)}
        <Text fw={600}>Progress journal</Text>
        <Group align="flex-end"><NumberInput label="Current value" w={140} value={val} onChange={setVal} /><TextInput label="Note" style={{ flex: 1 }} value={note} onChange={(e) => setNote(e.currentTarget.value)} />
          <Button disabled={!note.trim() && val === ''} onClick={async () => { await call('/updates', 'POST', { note, value: val === '' ? null : val }); setNote(''); setVal(''); }}>Log</Button></Group>
        {g.updates.map((u: any) => <Text key={u.id} size="sm"><Text span c="dimmed" size="xs">{dayjs(u.createdAt).format('MMM D')} </Text>{u.value != null && <b>{u.value} </b>}{u.note}</Text>)}
        <Button color="red" variant="subtle" onClick={async () => { await api(`${base}/goals/${id}`, 'DELETE'); onClose(); }}>Delete goal</Button>
      </Stack>}
    </Drawer>
  );
}
