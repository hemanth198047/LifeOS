import { useState } from 'react';
import { ActionIcon, Anchor, Badge, Button, Drawer, Group, Paper, Select, Stack, Text, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IconLink, IconX } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useBase } from '../lib/common';

const FACETS: [string, string, string][] = [['who', 'Who', 'People involved'], ['what', 'What', 'The work and things'], ['when', 'When', 'Dates and timing'], ['where', 'Where', 'Places'], ['why', 'Why', 'Goals and purpose'], ['how', 'How', 'Projects, routines and methods'], ['related', 'Related', 'Everything else connected']];
const TYPE_LABEL: Record<string, string> = { task: 'Task', fin_goal: 'Savings goal', project: 'Project', goal: 'Goal', note: 'Note', event: 'Event', place: 'Place', trip: 'Trip', family_member: 'Family member', maintenance: 'Maintenance', vision: 'Vision', routine: 'Routine', habit: 'Habit', contact: 'Contact', document: 'Document', learning_item: 'Learning', career_record: 'Career', date: 'Date' };
const OPEN: Record<string, (id: string) => string> = { note: (id) => `/notes?id=${id}`, task: () => '/tasks', project: () => '/projects', goal: () => '/goals', habit: () => '/habits', fin_goal: () => '/finance', routine: () => '/routines', event: () => '/calendar', place: () => '/story?tab=places', trip: () => '/travel', family_member: () => '/family', maintenance: () => '/family', vision: () => '/vision', contact: () => '/people', document: () => '/documents', learning_item: () => '/learning', career_record: () => '/career' };

/** Who / What / When / Where / Why / How for one record, with linking. */
export function StoryView({ type, id }: { type: string; id: string }) {
  const { base, wsId } = useBase(); const qc = useQueryClient(); const nav = useNavigate();
  const q = useQuery({ queryKey: ['story', wsId, type, id], enabled: !!wsId, queryFn: () => api<any>(`${base}/story/${type}/${id}`) });
  const [find, setFind] = useState(''); const [dq] = useDebouncedValue(find, 250); const [pick, setPick] = useState<string | null>(null); const [role, setRole] = useState<string | null>(null);
  const hits = useQuery({ queryKey: ['story-find', wsId, dq], enabled: !!wsId && dq.trim().length >= 2, queryFn: () => api<any[]>(`${base}/search?q=${encodeURIComponent(dq.trim())}&limit=8`) });
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const refresh = () => qc.invalidateQueries({ queryKey: ['story'] });
  const options = (hits.data ?? []).filter((h) => h.type !== 'journal' && h.type !== 'review' && !(h.type === type && h.id === id)).map((h) => ({ value: `${h.type}|${h.id}`, label: `${TYPE_LABEL[h.type] ?? h.type}: ${h.title}` }));
  const s = q.data?.story;
  return (
    <Stack gap="sm">
      {q.isLoading && <Text c="dimmed">Loading…</Text>}{q.error && <Text c="red">{(q.error as ApiError).message}</Text>}
      {s && FACETS.map(([k, label, hint]) => (s[k].length > 0 || k !== 'related') && (
        <Paper key={k} withBorder p="sm"><Group justify="space-between"><Text fw={700}>{label}</Text><Text size="xs" c="dimmed">{hint}</Text></Group>
          {s[k].length === 0 ? <Text size="sm" c="dimmed" fs="italic">{k === 'why' ? 'Not linked yet. Why does this matter? Link a goal or vision.' : k === 'who' ? 'Nobody linked. Link a contact or family member.' : k === 'where' ? 'No place linked.' : k === 'when' ? 'No date.' : k === 'how' ? 'No project, routine or habit linked.' : 'Nothing linked.'}</Text> :
            s[k].map((x: any, i: number) => (
              <Group key={i} gap="xs" justify="space-between" wrap="nowrap"><Group gap="xs"><Badge size="xs" variant="light">{TYPE_LABEL[x.type] ?? x.type}</Badge>
                {x.type === 'date' ? <Text size="sm">{x.title}</Text> : <Anchor size="sm" onClick={() => nav(`/story?type=${x.type}&id=${x.id}`)}>{x.title}</Anchor>}
                {x.date && x.type !== 'date' && <Text size="xs" c="dimmed">{x.date}</Text>}{x.note && <Text size="xs" c="dimmed">· {x.note}</Text>}
                {OPEN[x.type] && <Anchor size="xs" c="dimmed" onClick={() => nav(OPEN[x.type](x.id))}>open</Anchor>}</Group>
                {x.linkId && <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Remove link" onClick={async () => { try { await api(`${base}/links/${x.linkId}`, 'DELETE'); refresh(); } catch (e) { fail(e); } }}><IconX size={14} /></ActionIcon>}</Group>))}
        </Paper>))}
      <Paper withBorder p="sm"><Text fw={600} size="sm" mb={4}>Link something</Text>
        <TextInput placeholder="Search tasks, people, places, goals, notes…" value={find} onChange={(e) => { setFind(e.currentTarget.value); setPick(null); }} aria-label="Find a record to link" />
        {options.length > 0 && <Select mt="xs" placeholder="Choose" data={options} value={pick} onChange={setPick} aria-label="Record to link" />}
        <Group mt="xs" align="flex-end"><Select label="It is the…" placeholder="Auto" clearable data={[{ value: 'who', label: 'Who' }, { value: 'what', label: 'What' }, { value: 'when', label: 'When' }, { value: 'where', label: 'Where' }, { value: 'why', label: 'Why' }, { value: 'how', label: 'How' }, { value: 'related', label: 'Related' }]} value={role} onChange={setRole} w={140} />
          <Button size="xs" disabled={!pick} onClick={async () => { const [tt, tid] = pick!.split('|'); try { await api(`${base}/links`, 'POST', { fromType: type, fromId: id, toType: tt, toId: tid, ...(role ? { role } : {}) }); setFind(''); setPick(null); refresh(); } catch (e) { fail(e); } }}>Link</Button></Group></Paper>
    </Stack>
  );
}

/** Button + drawer to show a record's story from anywhere. */
export function StoryButton({ type, id, label = 'Story' }: { type: string; id: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (<><Button size="compact-xs" variant="subtle" leftSection={<IconLink size={12} />} onClick={() => setOpen(true)}>{label}</Button>
    <Drawer opened={open} onClose={() => setOpen(false)} position="right" size="md" title="Story: who, what, when, where, why, how">{open && <StoryView type={type} id={id} />}</Drawer></>);
}
