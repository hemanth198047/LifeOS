import { useState } from 'react';
import { Button, Group, Paper, SegmentedControl, SimpleGrid, Slider, Stack, Text, NumberInput, Title, Tabs, Alert } from '@mantine/core';
import { LineChart, RadarChart } from '@mantine/charts';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';

const WHEEL = ['career', 'finances', 'family', 'relationships', 'health', 'learning', 'recreation', 'growth', 'spirituality'];

export function WellbeingPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const day = useList<any[]>('wellbeing', '/wellbeing/day'); const [days, setDays] = useState('30');
  const trends = useList<any[]>('wellbeing-trends', `/wellbeing/trends?days=${days}`); const assoc = useList<any[]>('wellbeing-assoc', '/wellbeing/associations');
  const wheel = useList<any>('wellbeing-wheel', '/wellbeing/wheel');
  const [scores, setScores] = useState<Record<string, number>>(Object.fromEntries(WHEEL.map((a) => [a, 5])));
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const log = async (m: any, value: number | string) => { if (value === '' || value == null) return; try { await api(`${base}/wellbeing/logs`, 'PUT', { metricId: m.id, value }); qc.invalidateQueries({ queryKey: ['wellbeing'] }); qc.invalidateQueries({ queryKey: ['wellbeing-trends'] }); } catch (e) { fail(e); } };
  const snaps: any[] = wheel.data?.snapshots ?? []; const last = snaps[0] ? JSON.parse(snaps[0].scores) : null;
  return (
    <Stack>
      <Title order={3}>Wellbeing</Title>
      <Alert variant="light" color="gray">Optional self-tracking. These are your own numbers and observations, not medical advice or a diagnosis.</Alert>
      <Tabs defaultValue="today"><Tabs.List><Tabs.Tab value="today">Today</Tabs.Tab><Tabs.Tab value="trends">Trends</Tabs.Tab><Tabs.Tab value="wheel">Wheel of Life</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="today" pt="md"><SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
          {(day.data ?? []).map((m) => (
            <Paper key={m.id} withBorder p="md"><Text fw={600}>{m.name}{m.unit ? ` (${m.unit})` : ''}</Text>
              {Number(m.maxValue) <= 5 ? <Slider mt="md" min={Number(m.minValue)} max={Number(m.maxValue)} step={1} marks={[1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }))} defaultValue={m.value == null ? undefined : Number(m.value)} onChangeEnd={(v) => log(m, v)} aria-label={m.name} />
                : <NumberInput mt="xs" min={Number(m.minValue)} max={Number(m.maxValue)} defaultValue={m.value == null ? '' : Number(m.value)} onBlur={(e) => log(m, e.currentTarget.value)} aria-label={m.name} />}</Paper>))}
        </SimpleGrid></Tabs.Panel>
        <Tabs.Panel value="trends" pt="md"><Stack>
          <SegmentedControl value={days} onChange={setDays} data={[{ value: '14', label: '2 weeks' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} w={280} />
          {(trends.data ?? []).length === 0 && <Text c="dimmed">Log a few days to see trends.</Text>}
          <SimpleGrid cols={{ base: 1, md: 2 }}>{(trends.data ?? []).map((t) => (
            <Paper key={t.metric.id} withBorder p="md"><Group justify="space-between"><Text fw={600}>{t.metric.name}</Text><Text size="xs" c="dimmed">avg {t.average} · {t.entries} days{t.change ? ` · ${t.change}` : ''}</Text></Group>
              <LineChart h={150} data={t.points.map((p: any) => ({ date: p.logDate, value: Number(p.value) }))} dataKey="date" series={[{ name: 'value', color: 'indigo.6' }]} curveType="monotone" withDots={false} />
            </Paper>))}</SimpleGrid>
          {(assoc.data ?? []).length > 0 && <Paper withBorder p="md"><Text fw={600}>Possible patterns</Text>{assoc.data!.map((a, i) => <Text key={i} size="sm">{a.text}</Text>)}</Paper>}
        </Stack></Tabs.Panel>
        <Tabs.Panel value="wheel" pt="md"><SimpleGrid cols={{ base: 1, md: 2 }}>
          <Paper withBorder p="md"><Text fw={600} mb="sm">Rate each area (1–10)</Text>
            {WHEEL.map((a) => <div key={a}><Text size="sm" tt="capitalize">{a}: {scores[a]}</Text><Slider min={1} max={10} value={scores[a]} onChange={(v) => setScores({ ...scores, [a]: v })} mb="sm" aria-label={a} /></div>)}
            <Button onClick={async () => { try { await api(`${base}/wellbeing/wheel`, 'POST', { scores }); qc.invalidateQueries({ queryKey: ['wellbeing-wheel'] }); notifications.show({ message: 'Snapshot saved' }); } catch (e) { fail(e); } }}>Save snapshot</Button></Paper>
          <Paper withBorder p="md"><Text fw={600}>{snaps[0] ? `Latest snapshot (${snaps[0].takenOn})` : 'No snapshots yet'}</Text>
            {last && <RadarChart h={320} data={WHEEL.map((a) => ({ area: a, score: last[a] }))} dataKey="area" withPolarRadiusAxis series={[{ name: 'score', color: 'indigo.6', opacity: 0.3 }]} />}</Paper>
        </SimpleGrid></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
