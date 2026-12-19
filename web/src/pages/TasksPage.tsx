import { useMemo, useState } from 'react';
import { Badge, Button, Card, Checkbox, Group, Menu, Paper, ScrollArea, SegmentedControl, Select, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { DndContext, useDraggable, useDroppable, type DragEndEvent } from '@dnd-kit/core';
import { useQuery } from '@tanstack/react-query';
import { IconPlus, IconSearch } from '@tabler/icons-react';
import { api } from '../api';
import { useWorkspaces } from '../workspace';
import { useTaskActions } from '../hooks';
import { TaskRow, DueChip, todayStr } from '../components/TaskBits';
import { TaskDrawer } from '../components/TaskDrawer';
import { PRIORITY_LABEL, STATUS_LABEL, type Area, type Task } from '../lib/types';

const FILTERS = [['open', 'Open'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['unscheduled', 'Unscheduled'], ['waiting', 'Waiting for'], ['someday', 'Someday'], ['completed', 'Completed'], ['all', 'All'], ['trash', 'Trash']] as const;
const VIEWS = [['list', 'List'], ['board', 'Board'], ['matrix', 'Matrix'], ['table', 'Table'], ['tree', 'Tree']] as const;
const addDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function TasksPage() {
  const { current } = useWorkspaces();
  const actions = useTaskActions();
  const [filter, setFilter] = useState<string>('open');
  const [view, setView] = useState<string>('list');
  const [q, setQ] = useState(''); const [areaId, setAreaId] = useState<string | null>(null); const [tag, setTag] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); const [creating, setCreating] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const base = `/workspaces/${current?.id}`;
  const params = new URLSearchParams({ view: filter === 'trash' ? 'all' : filter, trash: String(filter === 'trash'), topLevel: String(view === 'list' && filter !== 'all' ? false : false) });
  if (q) params.set('q', q); if (areaId) params.set('areaId', areaId); if (tag) params.set('tag', tag);
  const tasks = useQuery({ queryKey: ['tasks', current?.id, filter, q, areaId, tag], enabled: !!current, queryFn: () => api<Task[]>(`${base}/tasks?${params}`) });
  const areas = useQuery({ queryKey: ['areas', current?.id], enabled: !!current, queryFn: () => api<Area[]>(`${base}/life-areas`) });
  const tags = useQuery({ queryKey: ['tags', current?.id], enabled: !!current, queryFn: () => api<{ name: string }[]>(`${base}/tags`) });
  const data = tasks.data ?? [];
  const inTrash = filter === 'trash';
  const openTask = (t: Task) => setOpen(t.id);
  const toggle = (t: Task) => actions.toggle.mutate(t);

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Tasks</Title>
        <Button leftSection={<IconPlus size={16} />} onClick={() => setCreating(true)}>New task</Button>
      </Group>
      <ScrollArea type="never"><SegmentedControl size="xs" value={filter} onChange={setFilter} data={FILTERS.map(([value, label]) => ({ value, label }))} /></ScrollArea>
      <Group>
        <TextInput leftSection={<IconSearch size={14} />} placeholder="Search tasks" value={q} onChange={(e) => setQ(e.currentTarget.value)} w={220} aria-label="Search tasks" />
        <Select placeholder="Any life area" clearable w={200} data={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} value={areaId} onChange={setAreaId} aria-label="Filter by life area" />
        <Select placeholder="Any tag" clearable w={150} data={(tags.data ?? []).map((t) => t.name)} value={tag} onChange={setTag} aria-label="Filter by tag" />
        <SegmentedControl size="xs" ml="auto" value={view} onChange={setView} data={VIEWS.map(([value, label]) => ({ value, label }))} />
      </Group>

      {sel.size > 0 && (
        <Paper withBorder p="xs"><Group gap="xs">
          <Text size="sm">{sel.size} selected</Text>
          <Button size="compact-sm" variant="light" onClick={() => { actions.bulk.mutate({ ids: [...sel], action: 'complete' }); setSel(new Set()); }}>Complete</Button>
          <Button size="compact-sm" variant="light" onClick={() => { actions.bulk.mutate({ ids: [...sel], action: 'postpone', value: addDays(1) }); setSel(new Set()); }}>Tomorrow</Button>
          <Menu><Menu.Target><Button size="compact-sm" variant="light">Priority</Button></Menu.Target><Menu.Dropdown>
            {PRIORITY_LABEL.map((l, i) => <Menu.Item key={l} onClick={() => { actions.bulk.mutate({ ids: [...sel], action: 'priority', value: String(i) }); setSel(new Set()); }}>{l}</Menu.Item>)}
          </Menu.Dropdown></Menu>
          <Button size="compact-sm" variant="light" color="red" onClick={() => { actions.bulk.mutate({ ids: [...sel], action: 'trash' }); setSel(new Set()); }}>Delete</Button>
          <Button size="compact-sm" variant="subtle" onClick={() => setSel(new Set())}>Clear</Button>
        </Group></Paper>
      )}

      {tasks.isLoading ? <Text c="dimmed">Loading…</Text> : data.length === 0 ? (
        <Paper withBorder p="xl" ta="center"><Text c="dimmed">{inTrash ? 'Trash is empty.' : 'Nothing here. Press “q” anywhere to capture a task in a few seconds.'}</Text></Paper>
      ) : inTrash ? (
        <Stack gap={0}>{data.map((t) => <Group key={t.id} justify="space-between" py={6}><Text>{t.title}</Text><Button size="compact-xs" variant="light" onClick={() => actions.restore.mutate(t.id)}>Restore</Button></Group>)}</Stack>
      ) : view === 'list' ? <ListView data={data} onToggle={toggle} onOpen={openTask} sel={sel} setSel={setSel} />
        : view === 'board' ? <Board data={data} onOpen={openTask} onMove={(id, status) => actions.bulk.mutate({ ids: [id], action: 'status', value: status })} />
        : view === 'matrix' ? <Matrix data={data} onOpen={openTask} />
        : view === 'table' ? <TableView data={data} onOpen={openTask} sel={sel} setSel={setSel} areas={areas.data ?? []} />
        : <Tree data={data} onToggle={toggle} onOpen={openTask} />}

      <TaskDrawer taskId={open} onClose={() => setOpen(null)} />
      {creating && <TaskDrawer taskId={null} initial={{}} onClose={() => setCreating(false)} />}
    </Stack>
  );
}

function ListView({ data, onToggle, onOpen, sel, setSel }: { data: Task[]; onToggle: (t: Task) => void; onOpen: (t: Task) => void; sel: Set<string>; setSel: (s: Set<string>) => void }) {
  const t = todayStr(), tm = addDays(1);
  const groups = useMemo(() => {
    const g = new Map<string, Task[]>();
    for (const x of data) { const k = !x.dueDate ? 'No date' : x.dueDate < t ? 'Overdue' : x.dueDate === t ? 'Today' : x.dueDate === tm ? 'Tomorrow' : x.dueDate; g.set(k, [...(g.get(k) ?? []), x]); }
    return [...g.entries()];
  }, [data, t, tm]);
  return <Stack gap="md">{groups.map(([label, items]) => (
    <div key={label}><Text fw={600} size="sm" c={label === 'Overdue' ? 'red' : undefined} mb={4}>{label} <Text span c="dimmed" size="xs">{items.length}</Text></Text>
      {items.map((x) => <TaskRow key={x.id} task={x} onToggle={onToggle} onOpen={onOpen} selected={sel.has(x.id)} onSelect={(task, v) => { const n = new Set(sel); v ? n.add(task.id) : n.delete(task.id); setSel(n); }} />)}</div>))}</Stack>;
}

function Card1({ t, onOpen }: { t: Task; onOpen: (t: Task) => void }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({ id: t.id });
  return (
    <Card ref={setNodeRef} withBorder p="xs" radius="sm" style={{ transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, cursor: 'grab', touchAction: 'none' }} {...listeners} {...attributes} onDoubleClick={() => onOpen(t)}>
      <Text size="sm" lineClamp={2}>{t.title}</Text><Group gap={6} mt={4}><DueChip task={t} /></Group>
    </Card>
  );
}
function Column({ status, items, onOpen }: { status: string; items: Task[]; onOpen: (t: Task) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <Paper ref={setNodeRef} p="xs" bg={isOver ? 'indigo.0' : 'gray.0'} style={{ minHeight: 160 }}>
      <Group justify="space-between" mb="xs"><Text fw={600} size="sm">{STATUS_LABEL[status]}</Text><Badge variant="light" color="gray">{items.length}</Badge></Group>
      <Stack gap="xs">{items.map((t) => <Card1 key={t.id} t={t} onOpen={onOpen} />)}</Stack>
    </Paper>
  );
}
function Board({ data, onOpen, onMove }: { data: Task[]; onOpen: (t: Task) => void; onMove: (id: string, status: string) => void }) {
  const cols = ['todo', 'in_progress', 'waiting', 'someday', 'done'];
  const end = (e: DragEndEvent) => { const to = e.over?.id as string | undefined; const t = data.find((x) => x.id === e.active.id); if (to && t && t.status !== to) onMove(t.id, to); };
  return (<><Text size="xs" c="dimmed">Drag cards between columns to change status; double-click a card to open it.</Text>
    <DndContext onDragEnd={end}><SimpleGrid cols={{ base: 1, sm: 3, lg: 5 }}>{cols.map((c) => <Column key={c} status={c} items={data.filter((t) => t.status === c)} onOpen={onOpen} />)}</SimpleGrid></DndContext></>);
}

/** Eisenhower rule: important = importance>=4 (or priority>=3 if unset); urgent = urgency>=4 (or due by tomorrow if unset). */
function Matrix({ data, onOpen }: { data: Task[]; onOpen: (t: Task) => void }) {
  const tm = addDays(1);
  const quad = (t: Task) => { const imp = t.importance != null ? t.importance >= 4 : t.priority >= 3; const urg = t.urgency != null ? t.urgency >= 4 : !!t.dueDate && t.dueDate <= tm; return `${imp ? 'I' : 'n'}${urg ? 'U' : 'n'}`; };
  const cells = [['IU', 'Do first', 'Important & urgent', 'red'], ['In', 'Schedule', 'Important, not urgent', 'indigo'], ['nU', 'Delegate', 'Urgent, not important', 'orange'], ['nn', 'Eliminate / later', 'Neither', 'gray']] as const;
  return <SimpleGrid cols={{ base: 1, sm: 2 }}>{cells.map(([k, title, sub, color]) => (
    <Paper key={k} withBorder p="sm"><Group justify="space-between"><div><Text fw={600}>{title}</Text><Text size="xs" c="dimmed">{sub}</Text></div><Badge color={color} variant="light">{data.filter((t) => quad(t) === k).length}</Badge></Group>
      <Stack gap={4} mt="xs">{data.filter((t) => quad(t) === k).map((t) => <Text key={t.id} size="sm" style={{ cursor: 'pointer' }} onClick={() => onOpen(t)}>• {t.title}</Text>)}</Stack></Paper>))}</SimpleGrid>;
}

function TableView({ data, onOpen, sel, setSel, areas }: { data: Task[]; onOpen: (t: Task) => void; sel: Set<string>; setSel: (s: Set<string>) => void; areas: Area[] }) {
  const area = (id: string | null) => areas.find((a) => a.id === id)?.name ?? '';
  return (
    <Table highlightOnHover stickyHeader><Table.Thead><Table.Tr>
      <Table.Th w={30}><Checkbox size="xs" aria-label="Select all" checked={sel.size === data.length} onChange={(e) => setSel(e.currentTarget.checked ? new Set(data.map((t) => t.id)) : new Set())} /></Table.Th>
      <Table.Th>Title</Table.Th><Table.Th>Status</Table.Th><Table.Th>Priority</Table.Th><Table.Th>Due</Table.Th><Table.Th>Area</Table.Th><Table.Th>Est.</Table.Th><Table.Th>Tags</Table.Th></Table.Tr></Table.Thead>
      <Table.Tbody>{data.map((t) => (
        <Table.Tr key={t.id}>
          <Table.Td><Checkbox size="xs" aria-label={`Select ${t.title}`} checked={sel.has(t.id)} onChange={(e) => { const n = new Set(sel); e.currentTarget.checked ? n.add(t.id) : n.delete(t.id); setSel(n); }} /></Table.Td>
          <Table.Td><Text style={{ cursor: 'pointer' }} onClick={() => onOpen(t)}>{t.title}</Text></Table.Td>
          <Table.Td>{STATUS_LABEL[t.status]}</Table.Td><Table.Td>{PRIORITY_LABEL[t.priority]}</Table.Td><Table.Td>{t.dueDate ?? ''}</Table.Td><Table.Td>{area(t.lifeAreaId)}</Table.Td>
          <Table.Td>{t.estimateMinutes ? `${t.estimateMinutes}m` : ''}</Table.Td><Table.Td>{t.tags.map((g) => `#${g}`).join(' ')}</Table.Td>
        </Table.Tr>))}</Table.Tbody></Table>
  );
}

function Tree({ data, onToggle, onOpen }: { data: Task[]; onToggle: (t: Task) => void; onOpen: (t: Task) => void }) {
  const byParent = useMemo(() => { const m = new Map<string | null, Task[]>(); const ids = new Set(data.map((t) => t.id));
    for (const t of data) { const p = t.parentId && ids.has(t.parentId) ? t.parentId : null; m.set(p, [...(m.get(p) ?? []), t]); } return m; }, [data]);
  const render = (parent: string | null, depth: number): React.ReactNode => (byParent.get(parent) ?? []).map((t) => (
    <div key={t.id} style={{ marginLeft: depth * 24 }}><TaskRow task={t} onToggle={onToggle} onOpen={onOpen} />{render(t.id, depth + 1)}</div>));
  return <div>{render(null, 0)}</div>;
}
