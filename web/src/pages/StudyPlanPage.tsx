import { useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Chip, Group, List, Modal, NumberInput, Select, SimpleGrid, Stack, Table, Text, TextInput, Title, ActionIcon, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useWorkspaces } from '../workspace';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useCompanionContext, emitCompanionEvent, noteAnswer } from '../companionBus';

type Scenario = { id: string; label: string; blurb: string };
type Cur = { id: string; title: string };
type Summary = { id: string; title: string; scenario: string; start_date: string; end_date: string; exam_date?: string; version: number; coverage: number | null; done: number; total: number };
type Item = { id: string; title: string; item_date: string; minutes: number; kind: string; status: string };
type Detail = { id: string; title: string; scenario: string; start_date: string; end_date: string; exam_date?: string; version: number; coverage: number | null; items: Item[]; roadmap: { week_start: string; minutes: number; sessions: number; topics: string[] }[]; roadmap_note?: string; progress: { done: number; total: number }; warning?: string };
type Proposal = { applied: boolean; explanation: string[]; kept: number; removed: number; added: number; minutes_before: number; minutes_after: number; unscheduled_topics: string[]; warning?: string; note?: string; version?: number };
const HORIZONS = [['tomorrow', 'Tomorrow'], ['three_days', 'Next 3 days'], ['week', 'Next week'], ['two_weeks', 'Next 2 weeks'], ['month', 'Next month'], ['quarter', 'Next quarter'], ['half_year', 'Next 6 months'], ['year', 'Next year'], ['multi_year', 'Next 2 years'], ['custom', 'Custom dates']].map(([value, label]) => ({ value, label }));
const DAYS = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['7', 'Sun']];
const REASONS = [['missed', 'I missed some sessions'], ['lighter', 'I want a lighter schedule'], ['more_time', 'I have more time'], ['unavailable', 'I am unavailable on some days'], ['exam_moved', 'My exam date changed'], ['early_mastery', 'I learned something faster than planned'], ['extra_revision', 'I want more revision']].map(([value, label]) => ({ value, label }));
const KIND: Record<string, string> = { learn: 'Learn', practice: 'Practise', revise: 'Revise', mock: 'Mock test' };
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });
const nice = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function StudyPlanPage() {
  useCompanionContext({ screen: 'study_plan' });
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ['study-plans'], queryFn: () => api<Summary[]>('/me/study-plans') });
  const curricula = useQuery({ queryKey: ['curricula'], queryFn: () => api<Cur[]>('/me/curricula') });
  const scen = useQuery({ queryKey: ['study-scenarios'], queryFn: () => api<Scenario[]>('/me/study-plans/scenarios'), staleTime: Infinity });
  const [sel, setSel] = useState<string | null>(null); const id = sel ?? plans.data?.[0]?.id ?? null;
  const detail = useQuery({ queryKey: ['study-plan', id], enabled: !!id, queryFn: () => api<Detail>(`/me/study-plans/${id}`) });
  const [creating, setCreating] = useState(false);
  const [f, setF] = useState({ curriculumId: '', scenario: 'balanced', horizon: 'month', weekdayMinutes: 90 as number | string, weekendMinutes: 120 as number | string, restDays: ['7'], examDate: '', startDate: '', endDate: '', customFactor: 70 as number | string });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['study-plans'] }); qc.invalidateQueries({ queryKey: ['study-plan'] }); qc.invalidateQueries({ queryKey: ['study-today'] }); };
  const create = useMutation({ mutationFn: () => api<{ id: string; warning?: string }>('/me/study-plans', 'POST', { curriculumId: f.curriculumId || curricula.data?.[0]?.id, scenario: f.scenario, horizon: f.horizon, weekdayMinutes: Number(f.weekdayMinutes), weekendMinutes: Number(f.weekendMinutes), restDays: f.restDays.map(Number), examDate: f.examDate || undefined, startDate: f.startDate || undefined, endDate: f.endDate || undefined, customFactor: Number(f.customFactor) / 100 }), onSuccess: (d) => { refresh(); setSel(d.id); setCreating(false); notifications.show({ message: d.warning ?? 'Plan created. You can edit any session.' }); }, onError: err });
  const mark = useMutation({ mutationFn: (b: { id: string; status: string }) => api(`/me/study-plans/items/${b.id}`, 'PATCH', { status: b.status }), onSuccess: (_d, b) => { refresh(); if (b.status === 'done') emitCompanionEvent('plan_item_done', { screen: 'study_plan' }); }, onError: err });
  const { current } = useWorkspaces(); const wsId = current?.id;
  const toCal = useMutation({ mutationFn: () => api<{ created: number; skipped: number; note: string }>(`/workspaces/${wsId}/study-plans/${id}/calendar`, 'POST', { days: 14 }), onSuccess: (d) => notifications.show({ message: `${d.created} study sessions added to your Study calendar${d.skipped ? ` (${d.skipped} were already there)` : ''}.` }), onError: err });
  const logTime = useMutation({ mutationFn: (item: string) => api<{ note: string }>(`/workspaces/${wsId}/study-plans/items/${item}/log-time`, 'POST'), onSuccess: (d) => notifications.show({ message: d.note }), onError: err });
  const del = useMutation({ mutationFn: () => api(`/me/study-plans/${id}`, 'DELETE'), onSuccess: () => { setSel(null); refresh(); }, onError: err });
  const [rp, setRp] = useState(false); const [reason, setReason] = useState<string | null>('missed'); const [blocked, setBlocked] = useState(''); const [newExam, setNewExam] = useState(''); const [prop, setProp] = useState<Proposal | null>(null);
  const replan = useMutation({ mutationFn: (apply: boolean) => api<Proposal>(`/me/study-plans/${id}/replan`, 'POST', { reason, apply, blockedDates: blocked.split(/[ ,]+/).filter(Boolean), examDate: newExam || undefined }), onSuccess: (p) => { setProp(p); if (p.applied) { refresh(); notifications.show({ message: `Plan updated to version ${p.version}` }); setRp(false); setProp(null); } }, onError: err });
  const versions = useQuery({ queryKey: ['study-versions', id, detail.data?.version], enabled: !!id, queryFn: () => api<{ version: number; reason: string; summary: string }[]>(`/me/study-plans/${id}/versions`) });
  const d = detail.data;
  const byDay = new Map<string, Item[]>(); (d?.items ?? []).forEach((i) => byDay.set(i.item_date, [...(byDay.get(i.item_date) ?? []), i]));

  return (
    <Stack maw={960}>
      <Title order={2}>Study plan</Title>
      <Text c="dimmed">A realistic plan for a curriculum. It never uses every free minute, keeps rest days, and puts revision on a spaced schedule. Later weeks are a flexible roadmap, not a promise. You can edit anything.</Text>
      <Group align="flex-end">
        <Select label="Plan" style={{ flex: 1, minWidth: 220 }} data={(plans.data ?? []).map((p) => ({ value: p.id, label: p.title }))} value={id} onChange={setSel} allowDeselect={false} placeholder="No plan yet" />
        <Button variant="light" onClick={() => setCreating((x) => !x)}>{creating ? 'Cancel' : 'New plan'}</Button>
      </Group>

      {creating && (
        <Card withBorder><Stack>
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <Select label="Curriculum" data={(curricula.data ?? []).map((c) => ({ value: c.id, label: c.title }))} value={f.curriculumId || curricula.data?.[0]?.id || null} onChange={(v) => setF({ ...f, curriculumId: v ?? '' })} allowDeselect={false} />
            <Select label="How far ahead" data={HORIZONS} value={f.horizon} onChange={(v) => setF({ ...f, horizon: v ?? 'month' })} allowDeselect={false} />
            <Select label="Pace" data={(scen.data ?? []).map((s) => ({ value: s.id, label: s.label }))} value={f.scenario} onChange={(v) => setF({ ...f, scenario: v ?? 'balanced' })} allowDeselect={false} description={scen.data?.find((s) => s.id === f.scenario)?.blurb} />
            {f.scenario === 'custom' && <NumberInput label="Share of your study time to plan (%)" min={20} max={90} value={f.customFactor} onChange={(v) => setF({ ...f, customFactor: v })} />}
            <NumberInput label="Study minutes on a weekday" min={15} max={480} value={f.weekdayMinutes} onChange={(v) => setF({ ...f, weekdayMinutes: v })} />
            <NumberInput label="Study minutes on a weekend day" min={0} max={480} value={f.weekendMinutes} onChange={(v) => setF({ ...f, weekendMinutes: v })} />
            <TextInput label="Exam date (optional)" type="date" value={f.examDate} onChange={(e) => setF({ ...f, examDate: e.currentTarget.value })} />
            <TextInput label="Start date (optional)" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.currentTarget.value })} />
            {f.horizon === 'custom' && <TextInput label="End date" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.currentTarget.value })} />}
          </SimpleGrid>
          <div><Text size="sm" fw={500} mb={4}>Rest days</Text><Chip.Group multiple value={f.restDays} onChange={(v) => setF({ ...f, restDays: v })}><Group gap="xs">{DAYS.map(([v, l]) => <Chip key={v} value={v}>{l}</Chip>)}</Group></Chip.Group></div>
          <Group><Button loading={create.isPending} onClick={() => create.mutate()}>Create plan</Button></Group>
        </Stack></Card>
      )}

      {d && (
        <>
          <Group justify="space-between" align="flex-start">
            <Group gap="xs"><Badge variant="default">{scen.data?.find((s) => s.id === d.scenario)?.label ?? d.scenario}</Badge><Badge variant="default">version {d.version}</Badge><Text size="sm">{nice(d.start_date)} to {nice(d.end_date)}{d.exam_date ? `, exam ${nice(d.exam_date)}` : ''}</Text></Group>
            <Group gap="xs"><Button size="xs" onClick={() => { setProp(null); setRp(true); }}>Things changed</Button><Button size="xs" variant="light" loading={toCal.isPending} onClick={() => toCal.mutate()}>Add next 14 days to my calendar</Button>
              <Tooltip label="Delete this plan"><ActionIcon color="red" variant="subtle" aria-label="Delete plan" onClick={() => { if (confirm('Delete this plan?')) del.mutate(); }}><IconTrash size={18} /></ActionIcon></Tooltip></Group>
          </Group>
          {d.coverage !== null && d.coverage < 1 && <Alert color="gray" title="This pace does not fit every topic">About {Math.round(d.coverage * 100)}% of the topics that need learning are scheduled. Raise your daily minutes, move the end date, or use "Things changed". Nothing was squeezed in.</Alert>}
          <Text size="sm">Progress: {d.progress.done} of {d.progress.total} planned minutes done.</Text>

          <Stack gap="xs" aria-label="Next two weeks">
            {[...byDay.entries()].map(([day, its]) => (
              <Card key={day} withBorder padding="sm"><Group align="flex-start" wrap="nowrap">
                <Text fw={600} w={92} style={{ flexShrink: 0 }}>{nice(day)}</Text>
                <Stack gap={4} style={{ flex: 1 }}>{its.map((i) => <Group key={i.id} justify="space-between" wrap="nowrap"><Checkbox checked={i.status === 'done'} indeterminate={i.status === 'skipped'} disabled={i.status === 'missed'} onChange={(e) => mark.mutate({ id: i.id, status: e.currentTarget.checked ? 'done' : 'planned' })} label={<Text span>{KIND[i.kind] ?? i.kind}: {i.title} <Text span size="sm" c="dimmed">({i.minutes} min)</Text></Text>} />
                  {i.status === 'planned' && <Button size="compact-xs" variant="subtle" color="gray" onClick={() => mark.mutate({ id: i.id, status: 'skipped' })}>Skip</Button>}{i.status === 'done' && <Button size="compact-xs" variant="subtle" color="gray" onClick={() => logTime.mutate(i.id)} aria-label={`Log time for ${i.title}`}>Log time</Button>}{i.status === 'skipped' && <Badge variant="default">skipped</Badge>}{i.status === 'missed' && <Badge variant="default">missed</Badge>}</Group>)}</Stack>
              </Group></Card>
            ))}
            {byDay.size === 0 && <Text c="dimmed">No sessions in the next two weeks. Rest days and blocked days stay empty on purpose.</Text>}
          </Stack>

          {d.roadmap.length > 0 && (
            <Card withBorder><Stack gap="xs"><Title order={4}>Roadmap</Title><Text size="sm" c="dimmed">{d.roadmap_note}</Text>
              <Table.ScrollContainer minWidth={420}><Table><Table.Thead><Table.Tr><Table.Th>Week of</Table.Th><Table.Th>Minutes</Table.Th><Table.Th>Focus</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{d.roadmap.slice(0, 26).map((w) => <Table.Tr key={w.week_start}><Table.Td>{nice(w.week_start)}</Table.Td><Table.Td>{w.minutes}</Table.Td><Table.Td>{w.topics.join(', ')}</Table.Td></Table.Tr>)}</Table.Tbody></Table></Table.ScrollContainer>
            </Stack></Card>
          )}
          {(versions.data ?? []).length > 1 && <Card withBorder><Stack gap={4}><Title order={4}>Plan history</Title>{versions.data!.map((v) => <Text key={v.version} size="sm">Version {v.version}: {v.summary}</Text>)}</Stack></Card>}
        </>
      )}
      {!d && !creating && <Alert color="gray">Create a plan from a curriculum. Add one on the Curriculum page first if you have not.</Alert>}

      <Modal opened={rp} onClose={() => setRp(false)} title="Things changed" size="lg" closeButtonProps={{ 'aria-label': 'Close dialog' }}>
        <Stack>
          <Select label="What changed?" data={REASONS} value={reason} onChange={setReason} allowDeselect={false} />
          {reason === 'unavailable' && <TextInput label="Days you are unavailable" description="Dates like 2027-01-05, separated by commas" value={blocked} onChange={(e) => setBlocked(e.currentTarget.value)} />}
          {reason === 'exam_moved' && <TextInput label="New exam date" type="date" value={newExam} onChange={(e) => setNewExam(e.currentTarget.value)} />}
          <Button loading={replan.isPending && !prop} onClick={() => replan.mutate(false)}>Show me the changes</Button>
          {prop && (
            <Stack aria-live="polite">
              <Alert color="blue" title="Proposed change (nothing has changed yet)"><List size="sm">{prop.explanation.map((x) => <List.Item key={x}>{x}</List.Item>)}</List></Alert>
              <Text size="sm">{prop.kept} sessions stay, {prop.removed} move or go, {prop.added} are new. Planned minutes: {prop.minutes_before} to {prop.minutes_after}.</Text>
              {prop.warning && <Alert color="gray">{prop.warning} {prop.unscheduled_topics.length > 0 && `Not scheduled: ${prop.unscheduled_topics.join(', ')}.`}</Alert>}
              <Group><Button loading={replan.isPending} onClick={() => replan.mutate(true)}>Use this plan</Button><Button variant="subtle" color="gray" onClick={() => setRp(false)}>Keep my current plan</Button></Group>
            </Stack>
          )}
        </Stack>
      </Modal>
    </Stack>
  );
}
