import { Anchor, Card, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useWorkspaces } from '../workspace';

/** Calm, optional suggestions and one tip. Hidden when empty, when switched off, or during quiet hours. */
export function NudgeCard() {
  const { current } = useWorkspaces(); const ws = current?.id;
  const n = useQuery({ queryKey: ['nudges', ws], enabled: !!ws, queryFn: () => api<{ nudges: { kind: string; text: string; path: string }[] }>(`/workspaces/${ws}/nudges`), staleTime: 5 * 60_000 });
  const t = useQuery({ queryKey: ['tips', ws], enabled: !!ws, queryFn: () => api<{ tips: { id: string; text: string }[] }>(`/workspaces/${ws}/tips`), staleTime: 30 * 60_000 });
  const nudges = n.data?.nudges ?? []; const tip = t.data?.tips?.[0]; if (!nudges.length && !tip) return null;
  return (
    <Card withBorder><Stack gap="xs">
      {nudges.map((x) => <Text key={x.kind} size="sm">{x.text} <Anchor component={Link} to={x.path} size="sm">Open</Anchor></Text>)}
      {tip && <Text size="sm" c="dimmed">Tip: {tip.text}</Text>}
    </Stack></Card>
  );
}
