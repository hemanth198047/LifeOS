import { useState } from 'react';
import { Badge, Button, Group, Paper, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';

const WHERE: Record<string, string> = { note: '/notes?id=', project: '/projects', routine: '/routines', habit: '/habits', goal: '/goals' };
export function TemplatesPage() {
  const { base } = useBase(); const nav = useNavigate(); const qc = useQueryClient(); const [kind, setKind] = useState('all');
  const q = useList<any[]>('templates', `/templates${kind === 'all' ? '' : `?kind=${kind}`}`);
  return (
    <Stack>
      <Title order={3}>Templates</Title>
      <SegmentedControl value={kind} onChange={setKind} data={['all', 'note', 'project', 'routine', 'habit', 'goal', 'journal']} w="fit-content" />
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>{(q.data ?? []).map((t) => (
        <Paper key={t.id} withBorder p="md"><Group justify="space-between"><Text fw={600}>{t.name}</Text><Badge size="xs" variant="light">{t.kind}</Badge></Group><Text size="sm" c="dimmed" mb="sm">{t.description}</Text>
          <Group gap="xs"><Button size="xs" onClick={async () => { try { const r = await api(`${base}/templates/use?id=${encodeURIComponent(t.id)}`, 'POST'); qc.invalidateQueries(); if (r.id && WHERE[r.kind]) nav(`${WHERE[r.kind]}${r.kind === 'note' ? r.id : ''}`); else if (r.kind === 'journal') nav('/journal'); else notifications.show({ message: 'Created' }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } }}>Use</Button>
            {!t.builtin && <Button size="xs" variant="subtle" color="red" onClick={async () => { await api(`${base}/templates/${t.id}`, 'DELETE'); qc.invalidateQueries({ queryKey: ['templates'] }); }}>Delete</Button>}</Group></Paper>))}</SimpleGrid>
    </Stack>
  );
}
