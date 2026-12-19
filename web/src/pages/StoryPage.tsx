import { useState } from 'react';
import { Anchor, Group, Paper, Stack, Tabs, Text, TextInput, Title } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';
import { StoryView } from '../components/StoryPanel';

export function StoryPage() {
  const { base, wsId } = useBase(); const [params, setParams] = useSearchParams(); const nav = useNavigate();
  const type = params.get('type'); const id = params.get('id'); const [q, setQ] = useState(''); const [dq] = useDebouncedValue(q, 250);
  const hits = useQuery({ queryKey: ['story-explore', wsId, dq], enabled: !!wsId && dq.trim().length >= 2, queryFn: () => api<any[]>(`${base}/search?q=${encodeURIComponent(dq.trim())}&limit=8`) });
  const gaps = useList<any>('story-gaps', '/story/gaps');
  return (
    <Stack>
      <Title order={3}>Story</Title>
      <Text size="sm" c="dimmed">Every record can answer six questions: who is involved, what it is, when, where, why it matters and how it gets done. Link records together and the app tells you the story.</Text>
      <Tabs value={params.get('tab') ?? 'explore'} onChange={(v) => setParams(v === 'places' ? { tab: 'places' } : {})}><Tabs.List><Tabs.Tab value="explore">Explore</Tabs.Tab><Tabs.Tab value="places">Places</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="explore" pt="md"><Group align="flex-start" wrap="nowrap" gap="lg">
          <Stack w={320} style={{ flexShrink: 0 }}>
            <TextInput placeholder="Find a record…" aria-label="Find a record" value={q} onChange={(e) => setQ(e.currentTarget.value)} />
            {(hits.data ?? []).filter((h) => h.type !== 'journal' && h.type !== 'review').map((h) => <Anchor key={h.type + h.id} size="sm" onClick={() => setParams({ type: h.type, id: h.id })}>{h.type}: {h.title}</Anchor>)}
            {gaps.data && (gaps.data.tasksWithoutWhy.length > 0 || gaps.data.projectsWithoutWhy.length > 0) && <Paper withBorder p="sm"><Text fw={600} size="sm">Missing a "why"</Text>
              {gaps.data.projectsWithoutWhy.map((p: any) => <Anchor key={p.id} size="sm" display="block" onClick={() => setParams({ type: 'project', id: p.id })}>Project: {p.title}</Anchor>)}
              {gaps.data.tasksWithoutWhy.map((p: any) => <Anchor key={p.id} size="sm" display="block" onClick={() => setParams({ type: 'task', id: p.id })}>Task: {p.title}</Anchor>)}</Paper>}
          </Stack>
          <Stack style={{ flex: 1, minWidth: 0 }}>{type && id ? <StoryView key={type + id} type={type} id={id} /> : <Text c="dimmed">Search for a record, or open the Story of anything from its Story button.</Text>}</Stack></Group></Tabs.Panel>
        <Tabs.Panel value="places" pt="md"><ResourceTable path="/places" storyType="place" empty="Add the places that matter: home, work, venues, shops." fields={[{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['home', 'work', 'school', 'shop', 'venue', 'travel', 'health', 'outdoors', 'other'] }, { key: 'address', label: 'Address' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]}
          /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
