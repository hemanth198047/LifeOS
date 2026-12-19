import { useEffect, useState } from 'react';
import { ActionIcon, Alert, Badge, Button, ColorInput, Group, Modal, NumberInput, Paper, SegmentedControl, Select, SimpleGrid, Stack, Switch, Table, Tabs, Text, TextInput, Title } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError, download } from '../api';
import { browserTz, toInstant } from '../lib/time';
import { fmtMin, useBase, useList, useTaskOptions } from '../lib/common';

const clock = (s: number) => { const a = Math.max(0, Math.floor(s)); return `${Math.floor(a / 3600)}:${String(Math.floor((a % 3600) / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`; };

export function TimePage() {
  const { base } = useBase(); const qc = useQueryClient();
  const running = useList<any>('time-running', '/time/running'); const cats = useList<any[]>('time-cats', '/time/categories'); const projects = useList<any[]>('projects', '/projects?archived=false'); const tasks = useTaskOptions();
  const [now, setNow] = useState(Date.now()); const [f, setF] = useState<any>({ note: '', taskId: null, projectId: null, categoryId: null, billable: false });
  const [cut, setCut] = useState<number | string>(0);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const refresh = () => { ['time-running', 'time-entries', 'time-report', 'tasks'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const r = running.data?.id ? running.data : null;
  const opts = (xs?: any[], k = 'name') => (xs ?? []).map((x) => ({ value: x.id, label: x[k] }));
  return (
    <Stack>
      <Title order={3}>Time</Title>
      <Paper withBorder p="md">
        {r ? <Group justify="space-between"><div><Text fw={600}>{r.note || r.taskTitle || r.projectName || 'Tracking'}</Text><Text size="xs" c="dimmed">{[r.projectName, r.categoryName].filter(Boolean).join(' · ')}</Text></div>
          <Group><Text size="xl" ff="monospace" fw={700}>{clock((now - +new Date(r.startedAt)) / 1000)}</Text>
            <NumberInput w={110} size="xs" min={0} value={cut} onChange={setCut} suffix=" min idle" aria-label="Minutes idle to discard" />
            <Button color="red" onClick={async () => { try { await api(`${base}/time/stop`, 'POST', Number(cut) > 0 ? { endAt: new Date(Date.now() - Number(cut) * 60_000).toISOString() } : {}); setCut(0); refresh(); } catch (e) { fail(e); } }}>Stop</Button></Group></Group>
          : <Stack gap="xs"><Group grow align="flex-end"><TextInput label="What are you doing?" value={f.note} onChange={(e) => setF({ ...f, note: e.currentTarget.value })} />
              <Select label="Task" clearable searchable data={tasks} value={f.taskId} onChange={(v) => setF({ ...f, taskId: v })} /><Select label="Project" clearable data={opts(projects.data)} value={f.projectId} onChange={(v) => setF({ ...f, projectId: v })} />
              <Select label="Category" clearable data={opts(cats.data)} value={f.categoryId} onChange={(v) => setF({ ...f, categoryId: v })} /></Group>
            <Group justify="space-between"><Switch label="Billable" checked={f.billable} onChange={(e) => setF({ ...f, billable: e.currentTarget.checked })} />
              <Button onClick={async () => { try { await api(`${base}/time/start`, 'POST', { ...f, note: f.note || undefined }); refresh(); } catch (e) { fail(e); } }}>Start timer</Button></Group></Stack>}
      </Paper>
      <Tabs defaultValue="entries"><Tabs.List><Tabs.Tab value="entries">Entries</Tabs.Tab><Tabs.Tab value="report">Report</Tabs.Tab><Tabs.Tab value="cats">Categories</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="entries" pt="sm"><Entries projects={opts(projects.data)} cats={opts(cats.data)} tasks={tasks} onChange={refresh} /></Tabs.Panel>
        <Tabs.Panel value="report" pt="sm"><Report /></Tabs.Panel>
        <Tabs.Panel value="cats" pt="sm"><Categories /></Tabs.Panel></Tabs>
    </Stack>
  );
}

function Entries({ projects, cats, tasks, onChange }: { projects: any[]; cats: any[]; tasks: any[]; onChange: () => void }) {
  const { base } = useBase(); const [week, setWeek] = useState(dayjs().startOf('week').add(1, 'day'));
  const from = week.startOf('day').toISOString(), to = week.add(7, 'day').toISOString();
  const list = useList<any[]>('time-entries', `/time/entries?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  const [adding, setAdding] = useState(false); const [m, setM] = useState<any>({ date: dayjs().format('YYYY-MM-DD'), start: '09:00', end: '10:00', note: '', taskId: null, projectId: null, categoryId: null, billable: false });
  const [overlap, setOverlap] = useState<any[]>([]);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const total = (list.data ?? []).filter((e) => e.endedAt).reduce((a, e) => a + e.minutes, 0);
  return (
    <Stack>
      <Group justify="space-between"><Group gap="xs"><Button size="xs" variant="default" onClick={() => setWeek(week.subtract(7, 'day'))}>‹</Button><Text size="sm" fw={500}>{week.format('MMM D')} – {week.add(6, 'day').format('MMM D, YYYY')} · {fmtMin(total)}</Text><Button size="xs" variant="default" onClick={() => setWeek(week.add(7, 'day'))}>›</Button></Group><Button size="xs" onClick={() => { setOverlap([]); setAdding(true); }}>Add time</Button></Group>
      <Table verticalSpacing="xs"><Table.Tbody>{(list.data ?? []).map((e) => (
        <Table.Tr key={e.id}><Table.Td w={120}><Text size="xs">{dayjs(e.startedAt).format('ddd MMM D')}<br />{dayjs(e.startedAt).format('HH:mm')}–{e.endedAt ? dayjs(e.endedAt).format('HH:mm') : 'now'}</Text></Table.Td>
          <Table.Td><Text size="sm">{e.note || e.taskTitle || '—'}</Text><Text size="xs" c="dimmed">{[e.projectName, e.categoryName].filter(Boolean).join(' · ')}</Text></Table.Td>
          <Table.Td>{e.billable && <Badge size="xs" color="green">billable</Badge>} {e.source !== 'manual' && <Badge size="xs" variant="light">{e.source}</Badge>}</Table.Td>
          <Table.Td ta="right"><Text size="sm">{fmtMin(e.minutes)}</Text></Table.Td>
          <Table.Td w={40}>{e.endedAt && <ActionIcon variant="subtle" color="red" aria-label="Delete entry" onClick={async () => { await api(`${base}/time/entries/${e.id}`, 'DELETE'); onChange(); }}><IconTrash size={14} /></ActionIcon>}</Table.Td></Table.Tr>))}</Table.Tbody></Table>
      {(list.data ?? []).length === 0 && <Text size="sm" c="dimmed">No time logged this week.</Text>}
      <Modal opened={adding} onClose={() => setAdding(false)} title="Add time manually"><Stack>
        <Group grow><DateInput label="Date" value={m.date} onChange={(v) => v && setM({ ...m, date: dayjs(v).format('YYYY-MM-DD') })} /><TimeInput label="From" value={m.start} onChange={(e) => setM({ ...m, start: e.currentTarget.value })} /><TimeInput label="To" value={m.end} onChange={(e) => setM({ ...m, end: e.currentTarget.value })} /></Group>
        <TextInput label="Note" value={m.note} onChange={(e) => setM({ ...m, note: e.currentTarget.value })} />
        <Group grow><Select label="Task" clearable searchable data={tasks} value={m.taskId} onChange={(v) => setM({ ...m, taskId: v })} /><Select label="Project" clearable data={projects} value={m.projectId} onChange={(v) => setM({ ...m, projectId: v })} /><Select label="Category" clearable data={cats} value={m.categoryId} onChange={(v) => setM({ ...m, categoryId: v })} /></Group>
        <Switch label="Billable" checked={m.billable} onChange={(e) => setM({ ...m, billable: e.currentTarget.checked })} />
        {overlap.length > 0 && <Alert color="orange" title="Overlaps existing entries">The time was saved. Review the overlapping entries below and delete one if it is a duplicate.</Alert>}
        <Button onClick={async () => { try { const tz = browserTz(); const r = await api<any>(`${base}/time/entries`, 'POST', { startedAt: toInstant(m.date, m.start, tz), endedAt: toInstant(m.date, m.end, tz), note: m.note || undefined, taskId: m.taskId ?? undefined, projectId: m.projectId ?? undefined, categoryId: m.categoryId ?? undefined, billable: m.billable }); onChange(); if (r.overlaps.length) setOverlap(r.overlaps); else setAdding(false); } catch (e) { fail(e); } }}>Save</Button></Stack></Modal>
    </Stack>
  );
}

function Report() {
  const { base } = useBase(); const [span, setSpan] = useState('week'); const tz = browserTz();
  const start = span === 'week' ? dayjs().startOf('week').add(1, 'day') : dayjs().startOf('month'); const end = span === 'week' ? start.add(7, 'day') : start.add(1, 'month');
  const from = start.toISOString(), to = end.toISOString();
  const q = useList<any>('time-report', `/time/report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&tz=${encodeURIComponent(tz)}`); const d = q.data;
  const max = Math.max(1, ...(d?.byCategory ?? []).map((c: any) => c.minutes));
  const labels: string[] = d ? [...new Set<string>(d.timesheet.map((x: any) => x.label))] : []; const dates = [...Array(span === 'week' ? 7 : end.diff(start, 'day'))].map((_, i) => start.add(i, 'day').format('YYYY-MM-DD'));
  const cell = (l: string, day: string) => d.timesheet.find((x: any) => x.label === l && x.day === day)?.minutes;
  return (
    <Stack>
      <Group justify="space-between"><SegmentedControl value={span} onChange={setSpan} data={[{ value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }]} />
        <Button size="xs" variant="default" onClick={async () => { const t = await download(`${base}/time/export.csv?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`); const u = URL.createObjectURL(new Blob([t], { type: 'text/csv' })); const a = document.createElement('a'); a.href = u; a.download = 'time-report.csv'; a.click(); URL.revokeObjectURL(u); }}>Export CSV</Button></Group>
      {d && <>
        <SimpleGrid cols={{ base: 2, md: 5 }}>{[['Tracked', d.totalMinutes], ['Billable', d.billableMinutes], ['Focus sessions', d.focusMinutes], ['Calendar busy', d.calendarBusyMinutes], ['Marked unproductive', d.unproductiveMinutes]].map(([l, v]) => <Paper key={l as string} withBorder p="sm"><Text size="xs" c="dimmed">{l}</Text><Text fw={700}>{fmtMin(v as number)}</Text></Paper>)}</SimpleGrid>
        <Paper withBorder p="md"><Text fw={600} mb="xs">By category</Text>{d.byCategory.length === 0 && <Text size="sm" c="dimmed">Nothing tracked in this period.</Text>}
          {d.byCategory.map((c: any) => <div key={c.name}><Group justify="space-between"><Text size="sm">{c.name} {c.productive === true && <Badge size="xs" color="teal" variant="light">productive</Badge>} {c.productive === false && <Badge size="xs" color="orange" variant="light">unproductive</Badge>}</Text><Text size="sm">{fmtMin(c.minutes)}</Text></Group>
            <div style={{ height: 8, borderRadius: 4, width: `${(c.minutes / max) * 100}%`, background: c.color ?? 'var(--mantine-color-indigo-5)', marginBottom: 6 }} /></div>)}</Paper>
        {d.budgets.length > 0 && <Paper withBorder p="md"><Text fw={600} mb="xs">Time budgets</Text>{d.budgets.map((b: any) => <Group key={b.name} justify="space-between"><Text size="sm">{b.name}</Text><Text size="sm" c={b.actualMinutes > b.budgetMinutes ? 'red' : undefined}>{fmtMin(b.actualMinutes)} of {fmtMin(b.budgetMinutes)}</Text></Group>)}</Paper>}
        {d.leakage.length > 0 && <Alert color="orange" title="Time you marked as unproductive">{d.leakage.map((c: any) => `${c.name}: ${fmtMin(c.minutes)}`).join(' · ')}</Alert>}
        <Paper withBorder p="md" style={{ overflowX: 'auto' }}><Text fw={600} mb="xs">Timesheet</Text><Table withTableBorder={false} verticalSpacing={4}><Table.Thead><Table.Tr><Table.Th />{dates.map((x) => <Table.Th key={x} ta="center"><Text size="xs">{dayjs(x).format(span === 'week' ? 'ddd D' : 'D')}</Text></Table.Th>)}</Table.Tr></Table.Thead>
          <Table.Tbody>{labels.map((l) => <Table.Tr key={l}><Table.Td><Text size="sm">{l}</Text></Table.Td>{dates.map((x) => <Table.Td key={x} ta="center"><Text size="xs">{cell(l, x) ? fmtMin(cell(l, x)) : ''}</Text></Table.Td>)}</Table.Tr>)}</Table.Tbody></Table></Paper>
        {d.estimateVsActual.length > 0 && <Paper withBorder p="md"><Text fw={600} mb="xs">Estimated vs actual</Text>{d.estimateVsActual.map((t: any) => <Group key={t.id} justify="space-between"><Text size="sm">{t.title}</Text><Text size="sm" c={t.actualMinutes > t.estimateMinutes ? 'orange' : undefined}>{fmtMin(t.actualMinutes)} / {fmtMin(t.estimateMinutes)}</Text></Group>)}</Paper>}
      </>}
    </Stack>
  );
}

function Categories() {
  const { base } = useBase(); const qc = useQueryClient(); const cats = useList<any[]>('time-cats', '/time/categories');
  const [name, setName] = useState(''); const [color, setColor] = useState('#4F46E5');
  const refresh = () => qc.invalidateQueries({ queryKey: ['time-cats'] });
  const patch = async (id: string, body: any) => { await api(`${base}/time/categories/${id}`, 'PATCH', body); refresh(); };
  return (
    <Stack>
      <Group align="flex-end"><TextInput label="New category" value={name} onChange={(e) => setName(e.currentTarget.value)} /><ColorInput label="Colour" value={color} onChange={setColor} /><Button disabled={!name.trim()} onClick={async () => { try { await api(`${base}/time/categories`, 'POST', { name, color }); setName(''); refresh(); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } }}>Add</Button></Group>
      {(cats.data ?? []).map((c) => <Paper key={c.id} withBorder p="xs"><Group justify="space-between"><Group gap="xs"><div style={{ width: 12, height: 12, borderRadius: 6, background: c.color }} /><Text size="sm">{c.name}</Text></Group>
        <Group gap="xs"><Select size="xs" w={140} data={[{ value: 'null', label: 'Neutral' }, { value: 'true', label: 'Productive' }, { value: 'false', label: 'Unproductive' }]} value={String(c.productive)} allowDeselect={false} onChange={(v) => patch(c.id, { productive: v === 'null' ? null : v })} />
          <Switch size="xs" label="Billable" checked={c.billableDefault} onChange={(e) => patch(c.id, { billableDefault: e.currentTarget.checked })} />
          <NumberInput size="xs" w={130} min={0} placeholder="Weekly budget" suffix=" min/wk" value={c.weeklyBudgetMinutes ?? ''} onChange={(v) => v !== c.weeklyBudgetMinutes && patch(c.id, { weeklyBudgetMinutes: v === '' ? null : v })} />
          <ActionIcon variant="subtle" color="red" aria-label="Delete category" onClick={async () => { await api(`${base}/time/categories/${c.id}`, 'DELETE'); refresh(); }}><IconTrash size={14} /></ActionIcon></Group></Group></Paper>)}
    </Stack>
  );
}
