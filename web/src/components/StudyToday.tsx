import { Anchor, Card, Checkbox, Group, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';

type It = { id: string; title: string; minutes: number; kind: string; status: string; plan: string };
const KIND: Record<string, string> = { learn: 'Learn', practice: 'Practise', revise: 'Revise', mock: 'Mock test' };

/** Today's study sessions from the active study plans (nothing is shown when there are none). */
export function StudyToday() {
  const qc = useQueryClient(); const q = useQuery({ queryKey: ['study-today'], queryFn: () => api<{ today: It[]; tomorrow: It[] }>('/me/study-plans/today') });
  const mark = useMutation({ mutationFn: (b: { id: string; status: string }) => api(`/me/study-plans/items/${b.id}`, 'PATCH', { status: b.status }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['study-today'] }); qc.invalidateQueries({ queryKey: ['study-plan'] }); } });
  const t = q.data?.today ?? []; if (!t.length) return null;
  return (
    <Card withBorder><Stack gap="xs">
      <Group justify="space-between"><Title order={4}>Study today</Title><Anchor component={Link} to="/study-plan" size="sm">Open plan</Anchor></Group>
      {t.map((i) => <Checkbox key={i.id} checked={i.status === 'done'} onChange={(e) => mark.mutate({ id: i.id, status: e.currentTarget.checked ? 'done' : 'planned' })} label={<Text span>{KIND[i.kind] ?? i.kind}: {i.title} <Text span c="dimmed" size="sm">({i.minutes} min)</Text></Text>} />)}
      <Text size="xs" c="dimmed">Missing a session is fine. Re-plan from the plan page and nothing piles up.</Text>
    </Stack></Card>
  );
}
