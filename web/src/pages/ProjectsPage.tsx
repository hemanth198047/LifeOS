import { useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, Drawer, Group, Modal, NumberInput, Paper, Progress, Select, SimpleGrid, Stack, Tabs, Text, TextInput, Textarea, Title, Tooltip } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { HEALTH_COLOR, fmtMin, useBase, useList, useTaskOptions } from '../lib/common';

const STATUSES = ['planning', 'active', 'on_hold', 'completed', 'cancelled'].map((v) => ({ value: v, label: v.replace('_', ' ') }));
const KINDS = ['risk', 'issue', 'decision', 'meeting', 'note', 'deliverable'];
const dstr = (v: unknown) => (v ? dayjs(v as string).format('YYYY-MM-DD') : null);

import { StoryButton } from '../components/StoryPanel';
export function ProjectsPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null); const [creating, setCreating] = useState(false); const [archived, setArchived] = useState(false);
  const list = useList<any[]>('projects', `/projects?archived=${archived}`); const load = useList<any>('workload', '/projects/workload');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['projects'] }); qc.invalidateQueries({ queryKey: ['workload'] }); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const [name, setName] = useState('');
  const projects = list.data ?? [];
  // Portfolio timeline: shared axis across projects that have dates
  const dated = projects.filter((p) => p.startDate && p.targetDate);
  const min = dated.length ? Math.min(...dated.map((p) => +new Date(p.startDate))) : 0, max = dated.length ? Math.max(...dated.map((p) => +new Date(p.targetDate))) : 1;
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Projects</Title><Group><Button variant="default" size="xs" onClick={() => setArchived(!archived)}>{archived ? 'Show active' : 'Show archived'}</Button><Button size="xs" onClick={() => setCreating(true)}>New project</Button></Group></Group>
      {load.data && <Paper withBorder p="sm"><Group justify="space-between"><Text size="sm">Your workload (next {load.data.days} days): <b>{fmtMin(load.data.openMinutes)}</b> of open estimated work vs <b>{fmtMin(load.data.capacityMinutes)}</b> capacity</Text>
        {load.data.overCapacity && <Badge color="yellow">Over capacity</Badge>}</Group></Paper>}
      <Tabs defaultValue="cards"><Tabs.List><Tabs.Tab value="cards">Portfolio</Tabs.Tab><Tabs.Tab value="timeline">Timeline</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="cards" pt="sm"><SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {projects.map((p) => (
            <Paper key={p.id} withBorder p="md" style={{ cursor: 'pointer' }} onClick={() => setOpen(p.id)}><div onClick={(e) => e.stopPropagation()} style={{ float: 'right' }}><StoryButton type="project" id={p.id} /></div>
              <Group justify="space-between" mb={4}><Text fw={600}>{p.name}</Text><Tooltip label={p.healthReason}><Badge color={HEALTH_COLOR[p.health]} variant="light">{p.health}</Badge></Tooltip></Group>
              <Text size="xs" c="dimmed" mb="xs">{p.status.replace('_', ' ')}{p.targetDate ? ` · target ${dayjs(p.targetDate).format('MMM D, YYYY')}` : ''}</Text>
              <Progress value={p.progressPct} mb={4} /><Text size="xs">{p.progressPct}% · {p.taskDone}/{p.taskCount} tasks · {p.milestoneDone}/{p.milestoneCount} milestones</Text>
            </Paper>))}
          {projects.length === 0 && <Text c="dimmed">No projects yet.</Text>}
        </SimpleGrid></Tabs.Panel>
        <Tabs.Panel value="timeline" pt="sm"><Paper withBorder p="md"><Stack gap="xs">
          {dated.length === 0 && <Text c="dimmed" size="sm">Give projects a start and target date to see them here.</Text>}
          {dated.map((p) => { const l = ((+new Date(p.startDate) - min) / (max - min || 1)) * 100, w = Math.max(2, ((+new Date(p.targetDate) - +new Date(p.startDate)) / (max - min || 1)) * 100);
            return <div key={p.id}><Text size="xs">{p.name}</Text><div style={{ position: 'relative', height: 16, background: 'var(--mantine-color-gray-1)', borderRadius: 4 }}>
              <div style={{ position: 'absolute', left: `${l}%`, width: `${w}%`, height: '100%', borderRadius: 4, background: `var(--mantine-color-${HEALTH_COLOR[p.health]}-5)`, opacity: 0.85 }} title={`${p.startDate} → ${p.targetDate}`} /></div></div>; })}
          {dated.length > 0 && <Group justify="space-between"><Text size="xs" c="dimmed">{dayjs(min).format('MMM YYYY')}</Text><Text size="xs" c="dimmed">{dayjs(max).format('MMM YYYY')}</Text></Group>}
        </Stack></Paper></Tabs.Panel></Tabs>
      <Modal opened={creating} onClose={() => setCreating(false)} title="New project"><Stack>
        <TextInput label="Name" data-autofocus value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <Button disabled={!name.trim()} onClick={async () => { try { const r = await api<{ id: string }>(`${base}/projects`, 'POST', { name }); setName(''); setCreating(false); refresh(); setOpen(r.id); } catch (e) { fail(e); } }}>Create</Button></Stack></Modal>
      <ProjectDrawer id={open} onClose={() => { setOpen(null); refresh(); }} />
    </Stack>
  );
}

function ProjectDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { base } = useBase(); const qc = useQueryClient();
  const q = useList<any>('project', `/projects/${id}`, !!id); const p = q.data;
  const taskOpts = useTaskOptions(); const all = useList<any[]>('projects', '/projects?archived=false', !!id);
  const [ms, setMs] = useState(''); const [msDue, setMsDue] = useState<string | null>(null); const [ek, setEk] = useState('risk'); const [et, setEt] = useState(''); const [eb, setEb] = useState('');
  const reload = () => qc.invalidateQueries({ queryKey: ['project'] });
  const call = async (path: string, method: string, body?: unknown) => { try { await api(`${base}/projects/${id}${path}`, method, body); reload(); qc.invalidateQueries({ queryKey: ['projects'] }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } };
  if (!id) return null;
  const set = (patch: Record<string, unknown>) => call('', 'PATCH', patch);
  return (
    <Drawer opened onClose={onClose} position="right" size="xl" title={p?.name ?? 'Project'}>
      {!p ? <Text>Loading…</Text> : <Tabs defaultValue="overview"><Tabs.List><Tabs.Tab value="overview">Overview</Tabs.Tab><Tabs.Tab value="tasks">Tasks ({p.tasks.length})</Tabs.Tab><Tabs.Tab value="ms">Milestones ({p.milestones.length})</Tabs.Tab><Tabs.Tab value="log">Log ({p.entries.length})</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="overview" pt="sm"><Stack key={p.id + p.status}>
          <Group><Badge color={HEALTH_COLOR[p.health]}>{p.health}</Badge><Text size="sm">{p.healthReason}</Text></Group>
          <TextInput label="Name" defaultValue={p.name} onBlur={(e) => e.currentTarget.value !== p.name && set({ name: e.currentTarget.value })} />
          <Group grow><Select label="Status" data={STATUSES} value={p.status} allowDeselect={false} onChange={(v) => v && set({ status: v })} /><TextInput label="Phase" defaultValue={p.phase ?? ''} onBlur={(e) => set({ phase: e.currentTarget.value })} /></Group>
          <Group grow><DateInput label="Start" clearable value={p.startDate} onChange={(v) => set({ startDate: dstr(v) })} /><DateInput label="Target" clearable value={p.targetDate} onChange={(v) => set({ targetDate: dstr(v) })} /></Group>
          <Textarea label="Description" autosize minRows={2} defaultValue={p.description ?? ''} onBlur={(e) => set({ description: e.currentTarget.value })} />
          <Textarea label="Objectives" autosize minRows={2} defaultValue={p.objectives ?? ''} onBlur={(e) => set({ objectives: e.currentTarget.value })} />
          <Group grow><NumberInput label="Budget" defaultValue={p.budget ?? undefined} onBlur={(e) => set({ budget: e.currentTarget.value || null })} /><NumberInput label="Spent" defaultValue={p.spent} onBlur={(e) => set({ spent: e.currentTarget.value || 0 })} /></Group>
          <Text size="sm">Time: {fmtMin(p.actualMinutes)} tracked · {fmtMin(p.openEstimateMinutes)} estimated remaining</Text>
          <Select label="Depends on (another project)" placeholder="Add dependency" searchable data={(all.data ?? []).filter((x) => x.id !== p.id).map((x) => ({ value: x.id, label: x.name }))} value={null} onChange={(v) => v && call(`/dependencies/${v}`, 'POST')} />
          {p.dependsOn.map((d: any) => <Group key={d.id} gap="xs"><Text size="sm">⛓ {d.name} ({d.status})</Text><ActionIcon size="sm" variant="subtle" color="red" onClick={() => call(`/dependencies/${d.id}`, 'DELETE')}><IconTrash size={14} /></ActionIcon></Group>)}
          <Textarea label="Retrospective" autosize minRows={2} defaultValue={p.retrospective ?? ''} onBlur={(e) => set({ retrospective: e.currentTarget.value })} />
          <Group><Button variant="default" onClick={async () => { await api(`${base}/projects/${id}/duplicate`, 'POST'); qc.invalidateQueries({ queryKey: ['projects'] }); notifications.show({ message: 'Project duplicated' }); }}>Duplicate</Button>
            <Button variant="default" onClick={async () => { await call('/archive?on=' + !p.archivedAt, 'POST'); onClose(); }}>{p.archivedAt ? 'Unarchive' : 'Archive'}</Button></Group>
        </Stack></Tabs.Panel>
        <Tabs.Panel value="tasks" pt="sm"><Stack>
          <Select label="Add an existing task" searchable placeholder="Search tasks…" data={taskOpts} value={null} onChange={(v) => v && call(`/tasks/${v}`, 'POST')} />
          {p.tasks.map((t: any) => <Group key={t.id} justify="space-between"><Text size="sm" td={t.status === 'done' ? 'line-through' : undefined}>{t.title}</Text><Group gap="xs">{t.dueDate && <Text size="xs" c="dimmed">{t.dueDate}</Text>}<ActionIcon size="sm" variant="subtle" onClick={() => call(`/tasks/${t.id}`, 'DELETE')} aria-label="Remove from project"><IconTrash size={14} /></ActionIcon></Group></Group>)}</Stack></Tabs.Panel>
        <Tabs.Panel value="ms" pt="sm"><Stack>
          <Group align="flex-end"><TextInput label="Milestone" style={{ flex: 1 }} value={ms} onChange={(e) => setMs(e.currentTarget.value)} /><DateInput label="Due" clearable value={msDue} onChange={setMsDue} /><Button disabled={!ms.trim()} onClick={async () => { await call('/milestones', 'POST', { title: ms, dueDate: dstr(msDue) }); setMs(''); setMsDue(null); }}>Add</Button></Group>
          {p.milestones.map((m: any) => <Group key={m.id} justify="space-between"><Checkbox label={m.title} checked={!!m.doneAt} onChange={(e) => call(`/milestones/${m.id}`, 'PATCH', { done: e.currentTarget.checked })} />
            <Group gap="xs">{m.dueDate && <Badge variant="light" color={!m.doneAt && dayjs(m.dueDate).isBefore(dayjs(), 'day') ? 'red' : 'gray'}>{m.dueDate}</Badge>}<ActionIcon size="sm" variant="subtle" color="red" onClick={() => call(`/milestones/${m.id}`, 'DELETE')}><IconTrash size={14} /></ActionIcon></Group></Group>)}</Stack></Tabs.Panel>
        <Tabs.Panel value="log" pt="sm"><Stack>
          <Group align="flex-end"><Select label="Type" w={140} data={KINDS} value={ek} onChange={(v) => setEk(v ?? 'note')} allowDeselect={false} /><TextInput label="Title" style={{ flex: 1 }} value={et} onChange={(e) => setEt(e.currentTarget.value)} /></Group>
          <Textarea placeholder="Details" autosize minRows={2} value={eb} onChange={(e) => setEb(e.currentTarget.value)} />
          <Button disabled={!et.trim()} onClick={async () => { await call('/entries', 'POST', { kind: ek, title: et, body: eb }); setEt(''); setEb(''); }}>Add entry</Button>
          {p.entries.map((e: any) => <Paper key={e.id} withBorder p="xs"><Group justify="space-between"><Group gap="xs"><Badge variant="light">{e.kind}</Badge><Text size="sm" fw={500}>{e.title}</Text></Group>
            <Group gap="xs">{['risk', 'issue'].includes(e.kind) && <Select size="xs" w={110} data={['open', 'mitigated', 'resolved', 'closed']} value={e.status} allowDeselect={false} onChange={(v) => v && call(`/entries/${e.id}`, 'PATCH', { status: v })} />}
              <ActionIcon size="sm" variant="subtle" color="red" onClick={() => call(`/entries/${e.id}`, 'DELETE')}><IconTrash size={14} /></ActionIcon></Group></Group>{e.body && <Text size="xs" c="dimmed">{e.body}</Text>}</Paper>)}</Stack></Tabs.Panel>
      </Tabs>}
    </Drawer>
  );
}
