import { ActionIcon, Badge, Button, Group, Indicator, Popover, ScrollArea, Stack, Text } from '@mantine/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IconBell } from '@tabler/icons-react';
import { api } from '../api';

type N = { id: string; kind: string; title: string; body?: string; fireAt: string; readAt: string | null };

/** In-app reminder inbox. Polls every 30 s; mark read or snooze 10 min / 1 h. */
export function NotificationBell() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], refetchInterval: 30_000, queryFn: () => api<{ items: N[]; unread: number }>('/me/notifications') });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const act = async (path: string) => { await api(`/me/notifications${path}`, 'POST'); refresh(); };
  const unread = q.data?.unread ?? 0;
  return (
    <Popover width={340} position="bottom-end" withArrow shadow="md">
      <Popover.Target>
        <ActionIcon variant="subtle" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Indicator label={unread} disabled={unread === 0} size={16} color="red" inline><IconBell size={20} /></Indicator></ActionIcon>
      </Popover.Target>
      <Popover.Dropdown>
        <Group justify="space-between" mb="xs"><Text fw={600} size="sm">Reminders</Text>{unread > 0 && <Button size="compact-xs" variant="subtle" onClick={() => act('/read-all')}>Mark all read</Button>}</Group>
        <ScrollArea.Autosize mah={360}>
          <Stack gap="xs">
            {(q.data?.items ?? []).length === 0 && <Text size="sm" c="dimmed">You're all caught up.</Text>}
            {q.data?.items.map((n) => (
              <div key={n.id} style={{ opacity: n.readAt ? 0.55 : 1 }}>
                <Group justify="space-between" wrap="nowrap"><Text size="sm" fw={500}>{n.title}</Text><Badge size="xs" variant="light">{n.kind === 'event_reminder' ? 'Event' : 'Task'}</Badge></Group>
                <Text size="xs" c="dimmed">{n.body} · {new Date(n.fireAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</Text>
                {!n.readAt && <Group gap={4} mt={2}><Button size="compact-xs" variant="light" onClick={() => act(`/${n.id}/read`)}>Done</Button>
                  <Button size="compact-xs" variant="subtle" onClick={() => act(`/${n.id}/snooze?minutes=10`)}>Snooze 10m</Button><Button size="compact-xs" variant="subtle" onClick={() => act(`/${n.id}/snooze?minutes=60`)}>1h</Button></Group>}
              </div>))}
          </Stack>
        </ScrollArea.Autosize>
      </Popover.Dropdown>
    </Popover>
  );
}
