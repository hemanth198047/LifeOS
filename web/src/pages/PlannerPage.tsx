import { useEffect, useState } from 'react';
import { Accordion, ActionIcon, Alert, Badge, Button, Divider, Grid, Group, NumberInput, Paper, Select, Stack, Switch, Tabs, Text, TextInput, Textarea, Title } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconChevronLeft, IconChevronRight, IconLock, IconLockOpen, IconTrash } from '@tabler/icons-react';
import Holidays from 'date-holidays';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { browserTz } from '../lib/time';

type Prefs = Record<string, any>;
type Day = { date: string; occurrences: { eventId: string; title: string; allDay: boolean; start: string; end: string; busy: boolean; location?: string }[];
  blocks: { id: string; title: string; startAt: string; endAt: string; locked: boolean; source: string; reason?: string }[]; dueTasks: { id: string; title: string; dueTime?: string; estimateMinutes?: number }[];
  conflicts: { blockId: string; eventId: string; eventTitle: string }[]; note: { intention?: string; gratitude?: string; accomplishments?: string; reflection?: string; shutdownAt?: string } | null };
type Plan = { date: string; applied: boolean; batchId: string | null; message: string | null; placed: { taskId: string; title: string; start: string; end: string; reason: string }[]; unplaced: { taskId: string; title: string; reason: string }[] };

const COUNTRIES = ['', ...Object.keys(new Holidays().getCountries()).sort()];
const WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/** Daily planner: day timeline, deterministic "Plan my day" with explanations and undo, morning/evening rituals, preferences. */
export function PlannerPage() {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const base = `/workspaces/${current?.id}`;
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [plan, setPlan] = useState<Plan | null>(null);
  const prefs = useQuery({ queryKey: ['prefs'], queryFn: () => api<Prefs>('/me/planning-prefs') });
  const tz = prefs.data?.timezone && prefs.data.timezone !== 'UTC' ? prefs.data.timezone : browserTz();
  const day = useQuery({ queryKey: ['planner-day', current?.id, date, tz], enabled: !!current, queryFn: () => api<Day>(`${base}/planner/day?date=${date}&tz=${encodeURIComponent(tz)}`) });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['planner-day'] }); qc.invalidateQueries({ queryKey: ['tasks'] }); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const fmt = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: tz });

  const preview = useMutation({ mutationFn: () => api<Plan>(`${base}/planner/auto?date=${date}&tz=${encodeURIComponent(tz)}`, 'POST'), onSuccess: setPlan, onError: fail });
  const apply = useMutation({
    mutationFn: () => api<Plan>(`${base}/planner/auto?date=${date}&tz=${encodeURIComponent(tz)}&apply=true`, 'POST'),
    onSuccess: (p) => { setPlan(null); refresh();
      const n = notifications.show({ title: `Planned ${p.placed.length} task${p.placed.length === 1 ? '' : 's'}`, autoClose: 10000,
        message: <Button size="compact-xs" variant="light" onClick={async () => { await api(`${base}/planner/undo/${p.batchId}`, 'POST'); refresh(); notifications.hide(n); }}>Undo plan</Button> }); },
    onError: fail });
  const lock = useMutation({ mutationFn: (b: { id: string; locked: boolean }) => api(`${base}/planner/blocks/${b.id}`, 'PATCH', { locked: !b.locked }), onSuccess: refresh, onError: fail });
  const del = useMutation({ mutationFn: (id: string) => api(`${base}/planner/blocks/${id}`, 'DELETE'), onSuccess: refresh, onError: fail });
  const saveNote = useMutation({ mutationFn: (b: Record<string, string>) => api(`${base}/planner/notes?date=${date}`, 'PUT', b), onSuccess: () => { qc.invalidateQueries({ queryKey: ['planner-day'] }); notifications.show({ message: 'Saved', autoClose: 1500 }); }, onError: fail });
  const rollover = useMutation({ mutationFn: () => api<{ moved: number }>(`${base}/planner/rollover?from=${date}&to=${dayjs(date).add(1, 'day').format('YYYY-MM-DD')}`, 'POST'), onSuccess: (r) => { refresh(); notifications.show({ message: `Moved ${r.moved} unfinished task(s) to tomorrow` }); }, onError: fail });
  const shutdown = useMutation({ mutationFn: () => api<{ completed: unknown[]; stillOpen: unknown[] }>(`${base}/planner/shutdown?date=${date}&tz=${encodeURIComponent(tz)}`, 'POST'),
    onSuccess: (r) => { refresh(); notifications.show({ title: 'Day closed', message: `${r.completed.length} completed, ${r.stillOpen.length} still open.` }); }, onError: fail });

  const [intention, setIntention] = useState(''); const [acc, setAcc] = useState(''); const [grat, setGrat] = useState(''); const [refl, setRefl] = useState('');
  useEffect(() => { const n = day.data?.note; setIntention(n?.intention ?? ''); setAcc(n?.accomplishments ?? ''); setGrat(n?.gratitude ?? ''); setRefl(n?.reflection ?? ''); setPlan(null); }, [day.data?.date, day.data?.note?.intention]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeline = [
    ...(day.data?.occurrences ?? []).filter((o) => !o.allDay).map((o) => ({ key: o.eventId + o.start, at: o.start, to: o.end, title: o.title, kind: 'event' as const, sub: o.location, id: '' , locked: false })),
    ...(day.data?.blocks ?? []).map((b) => ({ key: b.id, at: b.startAt, to: b.endAt, title: b.title, kind: 'block' as const, sub: b.reason, id: b.id, locked: b.locked })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const allDay = (day.data?.occurrences ?? []).filter((o) => o.allDay);
  const conflictBlocks = new Set((day.data?.conflicts ?? []).map((c) => c.blockId));

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3}>Daily Planner</Title>
        <Group gap="xs">
          <ActionIcon variant="default" aria-label="Previous day" onClick={() => setDate(dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'))}><IconChevronLeft size={16} /></ActionIcon>
          <DateInput w={150} valueFormat="ddd, MMM D YYYY" value={date} onChange={(v) => v && setDate(dayjs(v).format('YYYY-MM-DD'))} />
          <ActionIcon variant="default" aria-label="Next day" onClick={() => setDate(dayjs(date).add(1, 'day').format('YYYY-MM-DD'))}><IconChevronRight size={16} /></ActionIcon>
          <Button size="xs" variant="default" onClick={() => setDate(dayjs().format('YYYY-MM-DD'))}>Today</Button>
        </Group>
      </Group>
      <Grid>
        <Grid.Col span={{ base: 12, md: 7 }}>
          <Paper withBorder p="md">
            <Group justify="space-between" mb="xs"><Text fw={600}>Timeline</Text><Text size="xs" c="dimmed">{tz}</Text></Group>
            {allDay.map((o) => <Badge key={o.eventId + o.start} variant="light" mr={4} mb={4}>{o.title}</Badge>)}
            {(day.data?.conflicts.length ?? 0) > 0 && <Alert color="orange" mb="sm" title="Conflicts">{day.data!.conflicts.map((c) => c.eventTitle).join(', ')} overlap with planned blocks. Move a block or re-run Plan my day.</Alert>}
            {timeline.length === 0 && <Text size="sm" c="dimmed">Nothing scheduled. Use “Plan my day” to place your tasks around your events.</Text>}
            <Stack gap={6}>
              {timeline.map((t) => (
                <Paper key={t.key} p="xs" withBorder style={{ borderLeft: `4px solid ${t.kind === 'event' ? '#4F46E5' : conflictBlocks.has(t.id) ? '#f08c00' : '#74c0fc'}` }}>
                  <Group justify="space-between" wrap="nowrap">
                    <div><Text size="sm" fw={500}>{t.title}</Text><Text size="xs" c="dimmed">{fmt(t.at)}–{fmt(t.to)}{t.sub ? ` · ${t.sub}` : ''}</Text></div>
                    {t.kind === 'block' && <Group gap={4}>
                      <ActionIcon variant="subtle" aria-label={t.locked ? 'Unlock block' : 'Lock block'} onClick={() => lock.mutate({ id: t.id, locked: t.locked })}>{t.locked ? <IconLock size={16} /> : <IconLockOpen size={16} />}</ActionIcon>
                      <ActionIcon variant="subtle" color="red" aria-label="Remove block" onClick={() => del.mutate(t.id)}><IconTrash size={16} /></ActionIcon></Group>}
                  </Group>
                </Paper>))}
            </Stack>
            {(day.data?.dueTasks.length ?? 0) > 0 && <><Divider my="sm" label="Due this day" /><Stack gap={2}>{day.data!.dueTasks.map((t) => <Text size="sm" key={t.id}>☐ {t.title} {t.dueTime && <Text span c="dimmed" size="xs">{t.dueTime.slice(0, 5)}</Text>}</Text>)}</Stack></>}
          </Paper>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 5 }}>
          <Stack>
            <Paper withBorder p="md">
              <Text fw={600} mb="xs">Plan my day</Text>
              <Text size="xs" c="dimmed" mb="sm">Deterministic: your free time minus events, lunch and buffers; tasks ranked by priority and due date. Same inputs always give the same plan, and each placement says why.</Text>
              {!plan && <Button onClick={() => preview.mutate()} loading={preview.isPending}>Preview plan</Button>}
              {plan && <Stack gap="xs">
                {plan.message && <Alert color="gray">{plan.message}</Alert>}
                {plan.placed.map((p) => <Paper key={p.taskId} p="xs" withBorder><Text size="sm" fw={500}>{p.title}</Text><Text size="xs">{fmt(p.start)}–{fmt(p.end)}</Text><Text size="xs" c="dimmed">{p.reason}</Text></Paper>)}
                {plan.unplaced.map((p) => <Alert key={p.taskId} color="yellow" p="xs" title={p.title}>{p.reason}</Alert>)}
                {plan.placed.length === 0 && plan.unplaced.length === 0 && !plan.message && <Text size="sm" c="dimmed">No tasks to schedule — nothing is due or high priority.</Text>}
                <Group><Button onClick={() => apply.mutate()} loading={apply.isPending} disabled={plan.placed.length === 0}>Apply plan</Button><Button variant="default" onClick={() => setPlan(null)}>Discard</Button></Group>
              </Stack>}
            </Paper>
            <Paper withBorder p="md">
              <Tabs defaultValue="morning">
                <Tabs.List><Tabs.Tab value="morning">Morning</Tabs.Tab><Tabs.Tab value="evening">Evening</Tabs.Tab></Tabs.List>
                <Tabs.Panel value="morning" pt="sm"><Stack gap="xs">
                  <Textarea label="Today's intention" placeholder="What would make today a good day?" autosize minRows={2} value={intention} onChange={(e) => setIntention(e.currentTarget.value)} />
                  <Button size="xs" variant="light" onClick={() => saveNote.mutate({ intention })}>Save</Button></Stack></Tabs.Panel>
                <Tabs.Panel value="evening" pt="sm"><Stack gap="xs">
                  <Textarea label="Accomplishments" autosize minRows={2} value={acc} onChange={(e) => setAcc(e.currentTarget.value)} />
                  <Textarea label="Gratitude" autosize minRows={1} value={grat} onChange={(e) => setGrat(e.currentTarget.value)} />
                  <Textarea label="Reflection" autosize minRows={2} value={refl} onChange={(e) => setRefl(e.currentTarget.value)} />
                  <Group><Button size="xs" variant="light" onClick={() => saveNote.mutate({ accomplishments: acc, gratitude: grat, reflection: refl })}>Save</Button>
                    <Button size="xs" variant="default" onClick={() => rollover.mutate()}>Roll unfinished to tomorrow</Button>
                    <Button size="xs" onClick={() => shutdown.mutate()} disabled={!!day.data?.note?.shutdownAt}>{day.data?.note?.shutdownAt ? 'Day closed ✓' : 'Close the day'}</Button></Group>
                </Stack></Tabs.Panel>
              </Tabs>
            </Paper>
          </Stack>
        </Grid.Col>
      </Grid>
      <PrefsPanel prefs={prefs.data} onSaved={() => { qc.invalidateQueries({ queryKey: ['prefs'] }); refresh(); }} />
    </Stack>
  );
}

function PrefsPanel({ prefs, onSaved }: { prefs?: Prefs; onSaved: () => void }) {
  const [p, setP] = useState<Prefs>({});
  useEffect(() => { if (prefs) setP({ ...prefs, timezone: prefs.timezone === 'UTC' ? browserTz() : prefs.timezone }); }, [prefs]);
  const save = useMutation({
    mutationFn: () => api('/me/planning-prefs', 'PUT', { ...p, workStart: p.workStart?.slice(0, 5), workEnd: p.workEnd?.slice(0, 5), lunchStart: p.lunchStart?.slice(0, 5),
      eveningStart: p.eveningStart?.slice(0, 5) || null, quietStart: p.quietStart?.slice(0, 5) || null, quietEnd: p.quietEnd?.slice(0, 5) || null, noMeetingsAfter: p.noMeetingsAfter?.slice(0, 5) || null }),
    onSuccess: () => { onSaved(); notifications.show({ message: 'Preferences saved' }); }, onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const days: string[] = (p.workingDays ?? '').split(',').filter(Boolean);
  const set = (k: string, v: unknown) => setP((x) => ({ ...x, [k]: v }));
  const time = (k: string, label: string, clearable = false) => <TimeInput label={label} value={(p[k] ?? '').slice(0, 5)} onChange={(e) => set(k, e.currentTarget.value)} {...(clearable ? { description: 'Leave empty to disable' } : {})} />;
  return (
    <Accordion variant="contained"><Accordion.Item value="prefs"><Accordion.Control>Planning preferences</Accordion.Control><Accordion.Panel>
      <Stack>
        <Group grow>{time('workStart', 'Work starts')}{time('workEnd', 'Work ends')}{time('lunchStart', 'Lunch at')}
          <NumberInput label="Lunch (min)" min={0} max={180} value={p.lunchMinutes ?? 45} onChange={(v) => set('lunchMinutes', Number(v))} /></Group>
        <Group grow><NumberInput label="Buffer between items (min)" min={0} max={60} value={p.bufferMinutes ?? 10} onChange={(v) => set('bufferMinutes', Number(v))} />
          <NumberInput label="Longest focus block (min)" min={15} max={240} value={p.maxFocusBlockMinutes ?? 90} onChange={(v) => set('maxFocusBlockMinutes', Number(v))} />
          <NumberInput label="Default task length (min)" min={5} max={240} value={p.defaultEstimateMinutes ?? 30} onChange={(v) => set('defaultEstimateMinutes', Number(v))} /></Group>
        <Group grow>{time('eveningStart', 'Protected evening starts', true)}{time('quietStart', 'Quiet hours start', true)}{time('quietEnd', 'Quiet hours end', true)}</Group>
        <Group grow><TextInput label="Time zone" value={p.timezone ?? ''} onChange={(e) => set('timezone', e.currentTarget.value)} />
          <Select label="Country (holidays)" searchable data={COUNTRIES.map((c) => ({ value: c, label: c || 'None' }))} value={p.country ?? ''} onChange={(v) => set('country', v || null)} /></Group>
        <Group>{WEEKDAYS.map((d) => <Switch key={d} label={d} checked={days.includes(d)} onChange={(e) => set('workingDays', WEEKDAYS.filter((x) => (x === d ? e.currentTarget.checked : days.includes(x))).join(','))} />)}</Group>
        <Switch label="Place hard (high-energy) tasks in the morning" checked={!!p.hardTasksMorning} onChange={(e) => set('hardTasksMorning', e.currentTarget.checked)} />
        <Group><Button onClick={() => save.mutate()} loading={save.isPending}>Save preferences</Button></Group>
      </Stack></Accordion.Panel></Accordion.Item></Accordion>
  );
}
