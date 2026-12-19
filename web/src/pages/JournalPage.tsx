import { useState } from 'react';
import { ActionIcon, Badge, Button, Group, Modal, NumberInput, Paper, SegmentedControl, Select, Stack, Switch, Text, TextInput, Textarea, Title, Tooltip } from '@mantine/core';
import { DateInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { IconEye, IconEyeOff, IconLock, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { saveFile, today, useBase, useList } from '../lib/common';

const KINDS = ['morning', 'evening', 'gratitude', 'reflection', 'free'];
const MOODS = ['😞', '😕', '😐', '🙂', '😄'];

export function JournalPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const [q, setQ] = useState(''); const [kind, setKind] = useState<string | null>(null);
  const list = useList<any[]>('journal', `/journal?${new URLSearchParams({ ...(q ? { q } : {}), ...(kind ? { kind } : {}) })}`);
  const otd = useList<any[]>('journal-otd', '/journal/on-this-day'); const prompts = useList<string[]>('journal-prompts', '/journal/prompts');
  const [f, setF] = useState({ kind: 'reflection', title: '', body: '', mood: null as number | null, hidden: false, entryDate: null as Date | null });
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const refresh = () => qc.invalidateQueries({ queryKey: ['journal'] });
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const [pi, setPi] = useState(0);
  const save = async () => {
    if (!f.body.trim()) return;
    try { await api(`${base}/journal`, 'POST', { kind: f.kind, title: f.title || null, body: f.body, mood: f.mood, hidden: f.hidden, ...(f.entryDate ? { entryDate: f.entryDate.toISOString().slice(0, 10) } : {}) }); setF({ ...f, title: '', body: '', mood: null, hidden: false }); refresh(); } catch (e) { fail(e); }
  };
  return (
    <Stack maw={820}>
      <Group justify="space-between"><Title order={3}>Journal</Title><Group gap="xs"><Text size="xs" c="dimmed">Private to you. Never shared with other members or sent to AI.</Text>
        <Button size="xs" variant="default" onClick={() => saveFile(`${base}/journal/export.md`, 'journal.md', 'text/markdown').catch(fail)}>Export</Button></Group></Group>
      <Paper withBorder p="md"><Stack gap="xs">
        <Group grow><Select label="Type" data={KINDS} value={f.kind} onChange={(v) => setF({ ...f, kind: v ?? 'reflection' })} allowDeselect={false} />
          <DateInput label="Date" placeholder="Today" clearable maxDate={new Date()} value={f.entryDate} onChange={(d) => setF({ ...f, entryDate: d as any })} /></Group>
        <TextInput label="Title (optional)" value={f.title} onChange={(e) => setF({ ...f, title: e.currentTarget.value })} />
        <Group justify="space-between"><Text size="sm" c="dimmed">Prompt: {prompts.data?.[pi % (prompts.data?.length || 1)]}</Text><Button size="compact-xs" variant="subtle" onClick={() => setPi(pi + 1)}>Another</Button></Group>
        <Textarea autosize minRows={5} placeholder="Write freely…" value={f.body} onChange={(e) => setF({ ...f, body: e.currentTarget.value })} aria-label="Entry" />
        <Group justify="space-between"><Group gap={4}>{MOODS.map((m, i) => <ActionIcon key={m} variant={f.mood === i + 1 ? 'filled' : 'subtle'} onClick={() => setF({ ...f, mood: f.mood === i + 1 ? null : i + 1 })} aria-label={`Mood ${i + 1} of 5`}>{m}</ActionIcon>)}</Group>
          <Group><Switch label="Hide content" checked={f.hidden} onChange={(e) => setF({ ...f, hidden: e.currentTarget.checked })} /><Button onClick={save} disabled={!f.body.trim()}>Save entry</Button></Group></Group>
      </Stack></Paper>
      {(otd.data ?? []).length > 0 && <Paper withBorder p="sm"><Text fw={600} size="sm">On this day</Text>{otd.data!.map((e) => <Text key={e.id} size="sm"><b>{e.entryDate}</b> {e.body}</Text>)}</Paper>}
      <Group><TextInput placeholder="Search journal" value={q} onChange={(e) => setQ(e.currentTarget.value)} style={{ flex: 1 }} aria-label="Search journal" /><Select placeholder="All types" clearable data={KINDS} value={kind} onChange={setKind} w={150} aria-label="Filter type" /></Group>
      {(list.data ?? []).map((e) => (
        <Paper key={e.id} withBorder p="md"><Group justify="space-between" wrap="nowrap" align="flex-start"><Stack gap={2}>
          <Group gap="xs"><Text fw={600}>{e.entryDate}</Text><Badge size="xs" variant="light">{e.kind}</Badge>{e.mood && <span>{MOODS[e.mood - 1]}</span>}{e.hidden && <IconLock size={14} />}{e.title && <Text size="sm" c="dimmed">{e.title}</Text>}</Group>
          {e.hidden && !revealed[e.id] ? <Text size="sm" c="dimmed" fs="italic">Hidden entry</Text> : <Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{revealed[e.id] ?? e.body}</Text>}</Stack>
          <Group gap={2} wrap="nowrap">{e.hidden && <Tooltip label={revealed[e.id] ? 'Hide' : 'Reveal'}><ActionIcon variant="subtle" aria-label="Reveal or hide entry" onClick={async () => { if (revealed[e.id]) { const { [e.id]: _, ...rest } = revealed; setRevealed(rest); } else { const r = await api(`${base}/journal/${e.id}?reveal=true`); setRevealed({ ...revealed, [e.id]: r.body }); } }}>{revealed[e.id] ? <IconEyeOff size={16} /> : <IconEye size={16} />}</ActionIcon></Tooltip>}
            <ActionIcon variant="subtle" color="red" aria-label="Delete entry" onClick={async () => { if (confirm('Delete this entry permanently?')) { await api(`${base}/journal/${e.id}`, 'DELETE'); refresh(); } }}><IconTrash size={16} /></ActionIcon></Group></Group></Paper>))}
      {(list.data ?? []).length === 0 && <Text c="dimmed">No entries yet.</Text>}
    </Stack>
  );
}
