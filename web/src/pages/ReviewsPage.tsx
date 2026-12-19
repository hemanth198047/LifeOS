import { useState } from 'react';
import { Badge, Button, Group, Paper, Select, Stack, Text, TextInput, Textarea, Title, Table, Accordion } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useBase, useList, fmtMin } from '../lib/common';

const KINDS: [string, string][] = [['daily', 'Daily'], ['morning', 'Morning'], ['midday', 'Midday'], ['evening', 'Evening'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['half_yearly', 'Half-yearly'], ['annual', 'Annual'], ['goal', 'Goal review'], ['habit', 'Habit review'], ['project', 'Project retrospective'], ['financial', 'Financial review'], ['career', 'Career review'], ['life_balance', 'Life balance'], ['birthday', 'Birthday']];

export function ReviewsPage() {
  const { base, wsId } = useBase(); const qc = useQueryClient();
  const [kind, setKind] = useState<string | null>(null); const [answers, setAnswers] = useState<Record<string, string>>({}); const [q, setQ] = useState('');
  const prep = useQuery({ queryKey: ['review-prep', wsId, kind], enabled: !!kind && !!wsId, queryFn: () => api<any>(`${base}/reviews/prepare?kind=${kind}`) });
  const past = useList<any[]>('reviews', `/reviews${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const p = prep.data; const d = p?.data;
  const save = async (complete: boolean) => { try { await api(`${base}/reviews`, 'POST', { kind, periodStart: p.periodStart, periodEnd: p.periodEnd, answers, complete }); setAnswers({}); setKind(null); qc.invalidateQueries({ queryKey: ['reviews'] }); notifications.show({ message: complete ? 'Review saved' : 'Draft saved' }); } catch (e) { fail(e); } };
  const toTask = async (title: string) => { if (!title.trim()) return; try { await api(`${base}/reviews/tasks`, 'POST', { title }); notifications.show({ message: 'Task created' }); qc.invalidateQueries({ queryKey: ['tasks'] }); } catch (e) { fail(e); } };
  return (
    <Stack maw={900}>
      <Group justify="space-between"><Title order={3}>Reviews</Title><Select placeholder="Start a review…" data={KINDS.map(([v, l]) => ({ value: v, label: l }))} value={kind} onChange={(v) => { setKind(v); setAnswers({}); }} clearable w={240} aria-label="Start a review" /></Group>
      {kind && p && <Paper withBorder p="md"><Stack>
        <Text fw={600}>{KINDS.find(([v]) => v === kind)?.[1]} review · {p.periodStart}{p.periodEnd !== p.periodStart ? ` to ${p.periodEnd}` : ''}</Text>
        <Group gap="md"><Badge variant="light">{d.tasksCompleted} tasks done</Badge><Badge variant="light" color={d.overdueTasks.length ? 'red' : 'gray'}>{d.overdueTasks.length} overdue</Badge><Badge variant="light">{fmtMin(d.focusMinutes)} focus</Badge><Badge variant="light">{fmtMin(d.trackedMinutes)} tracked</Badge><Badge variant="light">{d.inboxPending} in inbox</Badge><Badge variant="light">{d.journalEntries} journal entries</Badge></Group>
        <Accordion variant="contained" multiple>
          <Accordion.Item value="done"><Accordion.Control>Completed ({d.tasksCompleted})</Accordion.Control><Accordion.Panel>{d.completedTasks.map((t: any) => <Text key={t.id} size="sm">• {t.title}</Text>)}{d.completedTasks.length === 0 && <Text size="sm" c="dimmed">Nothing recorded.</Text>}</Accordion.Panel></Accordion.Item>
          <Accordion.Item value="over"><Accordion.Control>Overdue ({d.overdueTasks.length})</Accordion.Control><Accordion.Panel>{d.overdueTasks.map((t: any) => <Text key={t.id} size="sm">• {t.title} <Text span c="dimmed">(due {t.dueDate})</Text></Text>)}</Accordion.Panel></Accordion.Item>
          <Accordion.Item value="habits"><Accordion.Control>Habits</Accordion.Control><Accordion.Panel>{d.habits.map((h: any) => <Text key={h.id} size="sm">• {h.name}: {h.loggedDays} of {d.periodDays} days</Text>)}{d.habits.length === 0 && <Text size="sm" c="dimmed">No habits.</Text>}</Accordion.Panel></Accordion.Item>
          <Accordion.Item value="goals"><Accordion.Control>Goals and projects</Accordion.Control><Accordion.Panel>{d.goals.map((g: any) => <Text key={g.id} size="sm">• Goal: {g.title}{g.targetValue ? ` (${g.currentValue ?? 0}/${g.targetValue})` : ''}</Text>)}{d.projects.map((x: any) => <Text key={x.id} size="sm">• Project: {x.name}</Text>)}</Accordion.Panel></Accordion.Item>
          {d.wellbeing.length > 0 && <Accordion.Item value="well"><Accordion.Control>Wellbeing averages</Accordion.Control><Accordion.Panel>{d.wellbeing.map((w: any) => <Text key={w.name} size="sm">• {w.name}: {w.average}</Text>)}</Accordion.Panel></Accordion.Item>}
        </Accordion>
        {p.questions.map((qn: string) => (
          <div key={qn}><Textarea label={qn} autosize minRows={2} value={answers[qn] ?? ''} onChange={(e) => setAnswers({ ...answers, [qn]: e.currentTarget.value })} />
            {(answers[qn] ?? '').trim() && <Button size="compact-xs" variant="subtle" onClick={() => toTask(answers[qn].split('\n')[0].slice(0, 200))}>Make the first line a task</Button>}</div>))}
        <Group><Button onClick={() => save(true)}>Complete review</Button><Button variant="default" onClick={() => save(false)}>Save draft</Button></Group>
      </Stack></Paper>}
      <Group><Title order={5}>Past reviews</Title><TextInput placeholder="Search reviews" size="xs" value={q} onChange={(e) => setQ(e.currentTarget.value)} aria-label="Search reviews" /></Group>
      {(past.data ?? []).length === 0 ? <Text c="dimmed">No reviews yet.</Text> :
        <Table withTableBorder><Table.Thead><Table.Tr><Table.Th>Type</Table.Th><Table.Th>Period</Table.Th><Table.Th>Status</Table.Th><Table.Th>Answers</Table.Th></Table.Tr></Table.Thead><Table.Tbody>
          {past.data!.map((r) => { const a = (() => { try { return JSON.parse(r.answers); } catch { return {}; } })(); return (
            <Table.Tr key={r.id}><Table.Td>{r.kind}</Table.Td><Table.Td>{r.periodStart}{r.periodEnd !== r.periodStart ? ` – ${r.periodEnd}` : ''}</Table.Td><Table.Td>{r.completedAt ? 'Complete' : 'Draft'}</Table.Td>
              <Table.Td>{Object.entries(a).map(([k, v]) => <Text key={k} size="xs"><b>{k}</b> {String(v)}</Text>)}</Table.Td></Table.Tr>); })}</Table.Tbody></Table>}
    </Stack>
  );
}
