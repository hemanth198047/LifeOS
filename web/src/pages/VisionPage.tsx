import { useState } from 'react';
import { ActionIcon, Badge, Button, Group, Menu, Modal, Paper, Select, SimpleGrid, Stack, Tabs, Text, TextInput, Textarea, Title } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { IconDots } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';
import { StoryButton } from '../components/StoryPanel';

const GROUPS: Record<string, { label: string; kinds: [string, string][] }> = {
  core: { label: 'Vision & values', kinds: [['vision', 'Vision statement'], ['mission', 'Mission'], ['purpose', 'Life purpose'], ['value', 'Personal value']] },
  dreams: { label: 'Dreams', kinds: [['dream', 'Dream'], ['bucket', 'Bucket list'], ['travel', 'Travel dream'], ['skill', 'Skill to master'], ['book', 'Book to read'], ['experience', 'Experience'], ['milestone', 'Life milestone']] },
  inspire: { label: 'Inspiration', kinds: [['quote', 'Quote']] },
  letters: { label: 'Legacy & letters', kinds: [['legacy', 'Legacy'], ['letter', 'Letter to future self']] },
};

export function VisionPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const q = useList<any[]>('vision', '/vision'); const items = q.data ?? [];
  const [group, setGroup] = useState('core'); const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ kind: 'dream', title: '', body: '', imageUrl: '', deliverOn: null as string | null });
  const refresh = () => qc.invalidateQueries({ queryKey: ['vision'] });
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const kinds = GROUPS[group].kinds.map(([v]) => v); const shown = items.filter((i) => kinds.includes(i.kind));
  const label = (k: string) => Object.values(GROUPS).flatMap((g) => g.kinds).find(([v]) => v === k)?.[1] ?? k;
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Vision & life planning</Title><Button size="xs" onClick={() => { setF({ ...f, kind: GROUPS[group].kinds[0][0] }); setAdding(true); }}>Add</Button></Group>
      <Tabs value={group} onChange={(v) => setGroup(v ?? 'core')}><Tabs.List>{Object.entries(GROUPS).map(([k, g]) => <Tabs.Tab key={k} value={k}>{g.label}</Tabs.Tab>)}</Tabs.List></Tabs>
      {shown.length === 0 && <Text c="dimmed">Nothing here yet.</Text>}
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }}>
        {shown.map((i) => (
          <Paper key={i.id} withBorder p="md" style={{ opacity: i.doneAt ? 0.6 : 1 }}>
            {i.imageUrl && <img src={i.imageUrl} alt="" referrerPolicy="no-referrer" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 6, marginBottom: 8 }} />}
            <Group justify="space-between" wrap="nowrap"><Text fw={600} td={i.doneAt ? 'line-through' : undefined}>{i.title}</Text>
              <Group gap={2} wrap="nowrap"><StoryButton type="vision" id={i.id} /><Menu position="bottom-end"><Menu.Target><ActionIcon variant="subtle" aria-label="Item actions"><IconDots size={16} /></ActionIcon></Menu.Target><Menu.Dropdown>
                <Menu.Item onClick={async () => { await api(`${base}/vision/${i.id}`, 'PATCH', { done: !i.doneAt }); refresh(); }}>{i.doneAt ? 'Mark not done' : 'Mark done'}</Menu.Item>
                {['goal', 'habit', 'task'].map((t) => <Menu.Item key={t} onClick={async () => { try { await api(`${base}/vision/${i.id}/convert?to=${t}`, 'POST'); refresh(); notifications.show({ message: `Created a ${t} from this` }); } catch (e) { fail(e); } }}>Turn into a {t}</Menu.Item>)}
                <Menu.Item color="red" onClick={async () => { await api(`${base}/vision/${i.id}`, 'DELETE'); refresh(); }}>Delete</Menu.Item></Menu.Dropdown></Menu></Group></Group>
            <Badge size="xs" variant="light" mb={4}>{label(i.kind)}</Badge>{i.convertedTo && <Badge size="xs" color="teal" ml={4}>→ {i.convertedTo.split(':')[0]}</Badge>}
            {i.body && !(i.deliverOn && dayjs(i.deliverOn).isAfter(dayjs())) && <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{i.body}</Text>}
            {i.deliverOn && <Text size="xs" c="dimmed" mt={4}>Open on {dayjs(i.deliverOn).format('MMM D, YYYY')}{dayjs(i.deliverOn).isAfter(dayjs()) ? ' (hidden until then; stored as plain text, not encrypted)' : ''}</Text>}
          </Paper>))}
      </SimpleGrid>
      <Modal opened={adding} onClose={() => setAdding(false)} title="Add to your vision"><Stack>
        <Select label="Type" data={Object.values(GROUPS).flatMap((g) => g.kinds).map(([value, label]) => ({ value, label }))} value={f.kind} onChange={(v) => setF({ ...f, kind: v ?? 'dream' })} allowDeselect={false} />
        <TextInput label="Title" data-autofocus value={f.title} onChange={(e) => setF({ ...f, title: e.currentTarget.value })} />
        <Textarea label="Details" autosize minRows={3} value={f.body} onChange={(e) => setF({ ...f, body: e.currentTarget.value })} />
        <TextInput label="Image link (optional, https)" value={f.imageUrl} onChange={(e) => setF({ ...f, imageUrl: e.currentTarget.value })} />
        {f.kind === 'letter' && <DateInput label="Deliver on" value={f.deliverOn} onChange={(v) => setF({ ...f, deliverOn: v ? dayjs(v).format('YYYY-MM-DD') : null })} />}
        <Button disabled={!f.title.trim()} onClick={async () => { try { await api(`${base}/vision`, 'POST', { ...f, imageUrl: f.imageUrl || undefined, deliverOn: f.deliverOn ?? undefined }); setAdding(false); setF({ ...f, title: '', body: '', imageUrl: '' }); refresh(); } catch (e) { fail(e); } }}>Save</Button></Stack></Modal>
    </Stack>
  );
}
