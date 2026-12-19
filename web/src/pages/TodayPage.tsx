import { useEffect, useState } from 'react';
import { Badge, Group, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { api, auth } from '../api';
import { useWorkspaces } from '../workspace';

function greeting(d: Date) { const h = d.getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

/** Command Center v0: greeting, live clock in the user's time zone, life areas. Widgets arrive with tasks/calendar (B2-B3). */
export function TodayPage() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const { current } = useWorkspaces();
  const user = auth.user!;
  const tz = user.timezone;
  const areas = useQuery({ queryKey: ['areas', current?.id], enabled: !!current, queryFn: () => api<any[]>(`/workspaces/${current!.id}/life-areas`) });
  return (
    <Stack gap="xs">
      <Title order={2}>{greeting(now)}, {user.display_name.split(' ')[0]}</Title>
      <Text c="dimmed">{now.toLocaleDateString(user.locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: tz })} · {now.toLocaleTimeString(user.locale, { hour: '2-digit', minute: '2-digit', timeZone: tz })} ({tz})</Text>
      <Title order={4} mt="lg">Your life areas in {current?.name}</Title>
      <Group gap="xs">{(areas.data ?? []).map((a) => <Badge key={a.id} variant="light" color="gray" styles={{ root: { borderLeft: `4px solid ${a.color}` } }}>{a.name}</Badge>)}</Group>
    </Stack>
  );
}
