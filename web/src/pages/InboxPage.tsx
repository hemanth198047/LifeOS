import { useState } from 'react';
import { ActionIcon, Badge, Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconX } from '@tabler/icons-react';
import { api } from '../api';
import { useWorkspaces } from '../workspace';
import { useTaskActions } from '../hooks';
import { TaskDrawer } from '../components/TaskDrawer';
import { parseQuickAdd, describeRule } from '../lib/parse';

type Item = { id: string; kind: string; rawText: string; parsed: string | null; createdAt: string };

/** Inbox processing: each item is reviewed (interpretation shown) and turned into a task, or dismissed. */
export function InboxPage() {
  const { current } = useWorkspaces();
  const actions = useTaskActions();
  const [processing, setProcessing] = useState<Item | null>(null);
  const items = useQuery({ queryKey: ['inbox', current?.id], enabled: !!current, queryFn: () => api<Item[]>(`/workspaces/${current!.id}/inbox`) });
  const initial = processing ? (() => { const p = parseQuickAdd(processing.rawText); return { title: p.title, dueDate: p.dueDate ?? null, dueTime: p.dueTime ?? null, priority: p.priority ?? 0, tags: p.tags, recurrenceRrule: p.recurrenceRrule ?? null, estimateMinutes: p.estimateMinutes ?? null, reminders: p.reminders } as any; })() : undefined;
  return (
    <Stack>
      <Title order={2}>Inbox</Title>
      <Text c="dimmed" size="sm">Everything you captured lands here. Review each item, adjust the interpretation, and turn it into a task.</Text>
      {(items.data ?? []).length === 0 && <Paper withBorder p="xl" ta="center"><Text c="dimmed">Inbox zero. Press “q” to capture something.</Text></Paper>}
      {(items.data ?? []).map((i) => { const p = parseQuickAdd(i.rawText); return (
        <Paper key={i.id} withBorder p="sm"><Group justify="space-between" wrap="nowrap">
          <div style={{ minWidth: 0 }}>
            <Text>{i.rawText}</Text>
            <Group gap={6} mt={4}><Badge size="xs" variant="light" color="gray">{i.kind}</Badge>
              {p.dueDate && <Badge size="xs" variant="light">{p.dueDate}{p.dueTime ? ` ${p.dueTime}` : ''}</Badge>}
              {p.recurrenceRrule && <Badge size="xs" variant="light" color="teal">{describeRule(p.recurrenceRrule)}</Badge>}
              {p.tags.map((t) => <Badge key={t} size="xs" variant="outline" color="gray">#{t}</Badge>)}</Group>
          </div>
          <Group gap="xs" wrap="nowrap">
            <Button size="xs" onClick={() => setProcessing(i)}>Make task</Button>
            <ActionIcon variant="subtle" color="gray" aria-label="Dismiss" onClick={async () => { await api(`/workspaces/${current!.id}/inbox/${i.id}/dismiss`, 'POST'); actions.refresh(); }}><IconX size={16} /></ActionIcon>
          </Group>
        </Group></Paper>); })}
      {processing && <TaskDrawer taskId={null} initial={initial} inboxId={processing.id} onClose={() => setProcessing(null)} />}
    </Stack>
  );
}
