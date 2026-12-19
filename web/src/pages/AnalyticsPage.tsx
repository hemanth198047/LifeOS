import { useState } from 'react';
import { Group, Paper, SegmentedControl, SimpleGrid, Stack, Text, Title, Button, Progress } from '@mantine/core';
import { BarChart, DonutChart, LineChart } from '@mantine/charts';
import { saveFile, useBase, useList, fmtMin } from '../lib/common';

const COLORS = ['indigo.6', 'teal.6', 'orange.6', 'grape.6', 'cyan.6', 'pink.6', 'lime.6', 'gray.6'];
export function AnalyticsPage() {
  const { base } = useBase(); const [days, setDays] = useState('30');
  const to = new Date(); const from = new Date(Date.now() - (Number(days) - 1) * 86400000); const iso = (d: Date) => d.toISOString().slice(0, 10);
  const qs = `?from=${iso(from)}&to=${iso(to)}`; const q = useList<any>('analytics', `/analytics/summary${qs}`); const a = q.data;
  const wb = (() => { const m: Record<string, any> = {}; (a?.wellbeing ?? []).forEach((r: any) => { (m[r.logDate] ??= { date: r.logDate })[r.name] = Number(r.value); }); return Object.values(m); })();
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Analytics</Title><Group>
        <SegmentedControl value={days} onChange={setDays} data={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '365', label: 'Year' }]} />
        <Button size="xs" variant="default" onClick={() => saveFile(`${base}/analytics/export.csv${qs}`, 'analytics.csv', 'text/csv')}>Export CSV</Button></Group></Group>
      {!a ? <Text c="dimmed">Loading…</Text> : <>
        <Text size="sm" c="dimmed">What happened in this period, from your own records. It describes activity, not causes.</Text>
        <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Paper withBorder p="md"><Text fw={600}>Tasks completed per day</Text><BarChart h={200} data={a.tasksCompletedPerDay} dataKey="day" series={[{ name: 'completed', color: 'indigo.6' }]} /></Paper>
          <Paper withBorder p="md"><Text fw={600}>Focus minutes per day</Text><BarChart h={200} data={a.focusMinutesPerDay} dataKey="day" series={[{ name: 'minutes', color: 'teal.6' }]} /></Paper>
          <Paper withBorder p="md"><Text fw={600}>Time by category</Text>{a.timeByCategory.length === 0 ? <Text size="sm" c="dimmed">No tracked time.</Text> : <DonutChart mx="auto" data={a.timeByCategory.map((c: any, i: number) => ({ name: c.category, value: c.minutes, color: COLORS[i % COLORS.length] }))} />}</Paper>
          <Paper withBorder p="md"><Text fw={600}>Tasks by priority</Text><BarChart h={200} data={a.tasksByPriority.map((p: any) => ({ priority: `P${p.priority}`, total: Number(p.total), done: Number(p.done) }))} dataKey="priority" series={[{ name: 'total', color: 'gray.5' }, { name: 'done', color: 'teal.6' }]} /></Paper>
          <Paper withBorder p="md"><Text fw={600}>Habit consistency</Text><Stack gap={6} mt="xs">{a.habitConsistency.map((h: any) => <div key={h.id}><Group justify="space-between"><Text size="sm">{h.name}</Text><Text size="xs" c="dimmed">{h.loggedDays}/{a.periodDays} days</Text></Group><Progress value={(h.loggedDays / a.periodDays) * 100} /></div>)}{a.habitConsistency.length === 0 && <Text size="sm" c="dimmed">No habits yet.</Text>}</Stack></Paper>
          <Paper withBorder p="md"><Text fw={600}>Planning accuracy</Text>
            <Text size="sm">Deadlines: {a.deadlines.onTime} on time, {a.deadlines.late} late · {a.tasksOverdue} overdue now</Text>
            <Text size="sm">Estimates vs actual ({a.estimateVsActual.tasks} tasks): {fmtMin(a.estimateVsActual.estimated)} estimated, {fmtMin(a.estimateVsActual.actual)} actual</Text>
            <Text size="sm">Routine runs: {a.routineRuns}</Text></Paper>
          {wb.length > 0 && <Paper withBorder p="md" style={{ gridColumn: '1 / -1' }}><Text fw={600}>Mood, energy and stress</Text><LineChart h={200} data={wb as any} dataKey="date" connectNulls series={[{ name: 'mood', color: 'indigo.6' }, { name: 'energy', color: 'teal.6' }, { name: 'stress', color: 'red.6' }]} /></Paper>}
        </SimpleGrid></>}
    </Stack>
  );
}
