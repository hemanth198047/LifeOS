import { useState } from 'react';
import { Accordion, ActionIcon, Badge, Button, Group, Modal, NumberInput, Paper, Select, Stack, Switch, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconCheck, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';
import { StoryButton } from '../components/StoryPanel';

const TEMPLATES = [
  { name: 'Drink water', measure: 'count', target: 8, unit: 'glasses', period: 'day' }, { name: 'Walk', measure: 'duration', target: 30, unit: 'min', period: 'day' },
  { name: 'Read', measure: 'duration', target: 20, unit: 'min', period: 'day' }, { name: 'Meditate', measure: 'duration', target: 10, unit: 'min', period: 'day' },
  { name: 'Workout', measure: 'binary', target: 1, period: 'week', timesPerPeriod: 3 }, { name: 'Journal', measure: 'binary', target: 1, period: 'day' },
  { name: 'Limit social media', measure: 'duration', target: 30, unit: 'min', period: 'day', direction: 'reduce' }, { name: 'Weekly review', measure: 'binary', target: 1, period: 'week', timesPerPeriod: 1 },
];

function Heatmap({ id }: { id: string }) {
  const h = useList<any>('habit-history', `/habits/${id}/history?days=182`);
  if (!h.data) return <Text size="xs">Loading…</Text>;
  const days: any[] = h.data.days; const pad = (dayjs(days[0].date).day() + 6) % 7;
  const cells = [...Array(pad).fill(null), ...days];
  return (<Stack gap={4}>
    <div style={{ display: 'grid', gridAutoFlow: 'column', gridTemplateRows: 'repeat(7, 12px)', gap: 2, overflowX: 'auto', paddingBottom: 4 }} role="img" aria-label="Completion heatmap, last 26 weeks">
      {cells.map((c, i) => c ? <Tooltip key={i} label={`${c.date}: ${c.value}`}><div style={{ width: 12, height: 12, borderRadius: 2, background: c.met ? 'var(--mantine-color-teal-6)' : Number(c.value) > 0 ? 'var(--mantine-color-teal-2)' : 'var(--mantine-color-gray-2)' }} /></Tooltip> : <div key={i} style={{ width: 12, height: 12 }} />)}
    </div>
    {h.data.notes.slice(0, 3).map((n: any) => <Text key={n.logDate} size="xs" c="dimmed">{n.logDate}: {n.note}</Text>)}</Stack>);
}

export function HabitsPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const q = useList<any[]>('habits', '/habits'); const corr = useList<any[]>('habit-corr', '/habits/correlations'); const pauses = useList<any[]>('habit-pauses', '/habits/pauses');
  const [adding, setAdding] = useState(false); const [f, setF] = useState<any>({ name: '', measure: 'binary', target: 1, period: 'day', timesPerPeriod: 1, direction: 'build', unit: '' });
  const [vac, setVac] = useState<[string | null, string | null]>([null, null]); const [showVac, setShowVac] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['habits'] }); qc.invalidateQueries({ queryKey: ['habit-history'] }); qc.invalidateQueries({ queryKey: ['habit-corr'] }); qc.invalidateQueries({ queryKey: ['habit-pauses'] }); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const log = async (h: any, value: number) => { try { const r = await api<any>(`${base}/habits/${h.id}/log`, 'PUT', { value }); refresh(); if (r.stats.milestone) notifications.show({ title: 'Milestone', message: r.stats.message }); } catch (e) { fail(e); } };
  const unlog = async (h: any) => { await api(`${base}/habits/${h.id}/log?date=${dayjs().format('YYYY-MM-DD')}`, 'DELETE'); refresh(); };
  const habits = q.data ?? []; const groups = [...new Set(habits.map((h) => h.grp ?? ''))];
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Habits</Title><Group><Button size="xs" variant="default" onClick={() => setShowVac(true)}>Rest / vacation days</Button><Button size="xs" onClick={() => setAdding(true)}>New habit</Button></Group></Group>
      {habits.length === 0 && <Text c="dimmed">No habits yet. Pick a template to start small.</Text>}
      {groups.map((g) => <Stack key={g} gap="xs">{g && <Text size="xs" fw={700} c="dimmed" tt="uppercase">{g}</Text>}
        {habits.filter((h) => (h.grp ?? '') === g).map((h) => (
          <Paper key={h.id} withBorder p="sm">
            <Group justify="space-between" wrap="nowrap">
              <Group wrap="nowrap" style={{ flex: 1 }}>
                {h.measure === 'binary' ? <ActionIcon size="lg" radius="xl" variant={h.todayMet ? 'filled' : 'default'} color="teal" aria-label={h.todayMet ? `Undo ${h.name}` : `Complete ${h.name}`} onClick={() => (h.todayMet || h.todayValue != null ? unlog(h) : log(h, 1))}><IconCheck size={18} /></ActionIcon>
                  : <NumberInput w={90} size="xs" min={0} suffix={h.unit ? ` ${h.unit}` : ''} value={h.todayValue ?? ''} placeholder={`/${h.target}`} onChange={() => undefined} onBlur={(e) => e.currentTarget.value !== '' && log(h, Number(e.currentTarget.value.replace(/[^0-9.]/g, '')))} />}
                <div><Text fw={500}>{h.name} {h.direction === 'reduce' && <Badge size="xs" color="grape" variant="light">reduce</Badge>} {h.pausedToday && <Badge size="xs" color="gray">paused</Badge>}</Text>
                  <Text size="xs" c="dimmed">{h.stats.message}{h.period !== 'day' ? ` · ${h.timesPerPeriod}× per ${h.period}` : ''}</Text></div></Group>
              <Group gap="xs"><StoryButton type="habit" id={h.id} />{h.stats.ratePct != null && <Badge variant="light">{h.stats.ratePct}%</Badge>}
                <ActionIcon variant="subtle" color="gray" aria-label="Archive habit" onClick={async () => { await api(`${base}/habits/${h.id}/archive`, 'POST'); refresh(); }}><IconTrash size={14} /></ActionIcon></Group>
            </Group>
            {h.stats.suggestion && <Text size="xs" c="dimmed" mt={4}>💡 {h.stats.suggestion}</Text>}
            <Accordion variant="unstyled" mt={4}><Accordion.Item value="h"><Accordion.Control p={0} style={{ height: 24 }}><Text size="xs" c="dimmed">History</Text></Accordion.Control><Accordion.Panel><Heatmap id={h.id} /></Accordion.Panel></Accordion.Item></Accordion>
          </Paper>))}</Stack>)}
      {(corr.data?.length ?? 0) > 0 && <Paper withBorder p="sm"><Text fw={600} size="sm" mb={4}>Patterns (association only)</Text>{corr.data!.map((c, i) => <Text size="sm" key={i}>{c.a} & {c.b}: {c.text}</Text>)}</Paper>}
      <Modal opened={adding} onClose={() => setAdding(false)} title="New habit" size="lg"><Stack>
        <Group gap="xs">{TEMPLATES.map((t) => <Badge key={t.name} variant="outline" style={{ cursor: 'pointer' }} onClick={() => setF({ ...f, timesPerPeriod: 1, direction: 'build', unit: '', ...t })}>{t.name}</Badge>)}</Group>
        <TextInput label="Name" data-autofocus value={f.name} onChange={(e) => setF({ ...f, name: e.currentTarget.value })} />
        <Group grow><Select label="Type" data={[{ value: 'binary', label: 'Done / not done' }, { value: 'count', label: 'Count' }, { value: 'duration', label: 'Duration (min)' }]} value={f.measure} allowDeselect={false} onChange={(v) => setF({ ...f, measure: v })} />
          <NumberInput label={f.direction === 'reduce' ? 'Daily maximum' : 'Target'} min={0} value={f.target} onChange={(v) => setF({ ...f, target: v })} /><TextInput label="Unit" value={f.unit ?? ''} onChange={(e) => setF({ ...f, unit: e.currentTarget.value })} /></Group>
        <Group grow><Select label="Repeats" data={[{ value: 'day', label: 'Every day' }, { value: 'week', label: 'Per week' }, { value: 'month', label: 'Per month' }]} value={f.period} allowDeselect={false} onChange={(v) => setF({ ...f, period: v })} />
          {f.period !== 'day' && <NumberInput label="Times per period" min={1} max={31} value={f.timesPerPeriod} onChange={(v) => setF({ ...f, timesPerPeriod: v })} />}</Group>
        <Switch label="I want to reduce this" checked={f.direction === 'reduce'} onChange={(e) => setF({ ...f, direction: e.currentTarget.checked ? 'reduce' : 'build' })} />
        <Button disabled={!f.name.trim()} onClick={async () => { try { await api(`${base}/habits`, 'POST', { ...f, unit: f.unit || undefined }); setAdding(false); setF({ ...f, name: '' }); refresh(); } catch (e) { fail(e); } }}>Create</Button></Stack></Modal>
      <Modal opened={showVac} onClose={() => setShowVac(false)} title="Rest days & vacation"><Stack>
        <Text size="sm" c="dimmed">Paused days don't count against any habit or break a streak.</Text>
        <Group grow><DateInput label="From" value={vac[0]} onChange={(v) => setVac([v ? dayjs(v).format('YYYY-MM-DD') : null, vac[1]])} /><DateInput label="To" value={vac[1]} onChange={(v) => setVac([vac[0], v ? dayjs(v).format('YYYY-MM-DD') : null])} /></Group>
        <Button disabled={!vac[0] || !vac[1]} onClick={async () => { try { await api(`${base}/habits/pauses`, 'POST', { fromDate: vac[0], toDate: vac[1], reason: 'vacation' }); setVac([null, null]); refresh(); } catch (e) { fail(e); } }}>Pause all habits for these days</Button>
        {(pauses.data ?? []).map((p) => <Group key={p.id} justify="space-between"><Text size="sm">{p.fromDate} → {p.toDate}{p.habitId ? '' : ' (all habits)'}</Text><ActionIcon size="sm" variant="subtle" color="red" onClick={async () => { await api(`${base}/habits/pauses/${p.id}`, 'DELETE'); refresh(); }}><IconTrash size={14} /></ActionIcon></Group>)}</Stack></Modal>
    </Stack>
  );
}
