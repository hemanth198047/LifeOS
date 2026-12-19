import { useState } from 'react';
import { VisuallyHidden, Accordion, ActionIcon, Alert, Anchor, Badge, Button, Card, Checkbox, Group, Loader, Modal, NumberInput, Select, Stack, Switch, Tabs, Text, TextInput, Textarea, Title, TagsInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconStar, IconStarFilled, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';

type Hit = { title: string; creator?: string; source: string; resource_type: string; url: string; description?: string; language?: string; published?: string; access: string; access_label: string; license?: string; difficulty?: string; curated: boolean; why: string; score: number };
type SearchRes = { recommended: Hit[]; groups: Record<string, Hit[]>; total: number; sources: { source: string; status: string; count?: number; message?: string }[]; hidden_paid_or_unknown: number; note: string };
type Item = { id: string; title: string; creator?: string; url: string; resource_type: string; access: string; list_kind: string; status: string; rating?: number | null; notes?: string | null; tags: string[]; favourite: boolean; verification: string; verify_note?: string; description?: string; difficulty?: string; review_on?: string | null };
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });
const LISTS = [['reading', 'Reading'], ['watch', 'Watch'], ['listen', 'Listen'], ['course', 'Courses'], ['reference', 'Reference']].map(([value, label]) => ({ value, label }));
const STATUS = [['saved', 'Not started'], ['in_progress', 'In progress'], ['done', 'Done']].map(([value, label]) => ({ value, label }));
const TYPES = ['article', 'paper', 'book', 'video', 'course', 'interactive', 'notes', 'other'];

function HitCard({ h, onSave, saved }: { h: Hit; onSave: (h: Hit) => void; saved: boolean }) {
  return (
    <Card withBorder><Stack gap={4}>
      <Group justify="space-between" wrap="nowrap" align="flex-start"><Anchor href={h.url} target="_blank" rel="noopener noreferrer" fw={600}>{h.title}<VisuallyHidden> (opens in a new tab)</VisuallyHidden></Anchor>
        <Button size="xs" variant="light" disabled={saved} onClick={() => onSave(h)} aria-label={`Save ${h.title} to my library`}>{saved ? 'Saved' : 'Save'}</Button></Group>
      <Text size="sm" c="dimmed">{[h.creator, h.published, h.resource_type, h.language].filter(Boolean).join(' · ')}</Text>
      {h.description && <Text size="sm" lineClamp={3}>{h.description}</Text>}
      <Group gap={6}><Badge variant="light">{h.access_label}</Badge>{h.license && <Badge variant="outline">{h.license}</Badge>}{h.curated && <Badge variant="default">Curated</Badge>}<Badge variant="default">{h.source}</Badge></Group>
      <Text size="xs" c="dimmed">Why this: {h.why || 'matched your words'}. Link not yet checked.</Text>
    </Stack></Card>
  );
}

export function LibraryPage() {
  const qc = useQueryClient(); const { current } = useWorkspaces(); const ws = current?.id;
  const [q, setQ] = useState(''); const [freeOnly, setFreeOnly] = useState(true); const [res, setRes] = useState<SearchRes | null>(null); const [savedUrls, setSavedUrls] = useState<string[]>([]);
  const search = useMutation({ mutationFn: () => api<SearchRes>('/me/resources/search', 'POST', { query: q, free_only: freeOnly }), onSuccess: setRes, onError: err });
  const [list, setList] = useState<string | null>(null); const [status, setStatus] = useState<string | null>(null); const [filter, setFilter] = useState('');
  const items = useQuery({ queryKey: ['library', list, status, filter], queryFn: () => { const p = new URLSearchParams(); if (list) p.set('list', list); if (status) p.set('status', status); if (filter) p.set('q', filter); return api<{ items: Item[]; count: number; done: number }>(`/me/library?${p}`); } });
  const inv = () => qc.invalidateQueries({ queryKey: ['library'] });
  const save = useMutation({ mutationFn: (h: Hit) => api('/me/library', 'POST', { title: h.title, url: h.url, creator: h.creator, source: h.source, resource_type: h.resource_type, description: h.description, language: h.language, published: h.published, access: h.access, license: h.license, difficulty: h.difficulty }), onSuccess: (_d, h) => { setSavedUrls((s) => [...s, h.url]); notifications.show({ message: 'Saved to your library' }); inv(); }, onError: err });
  const patch = useMutation({ mutationFn: ({ id, ...b }: { id: string } & Record<string, unknown>) => api(`/me/library/${id}`, 'PATCH', b), onSuccess: inv, onError: err });
  const del = useMutation({ mutationFn: (id: string) => api(`/me/library/${id}`, 'DELETE'), onSuccess: inv, onError: err });
  const checkAll = useMutation({ mutationFn: () => api<{ checked: number }>('/me/library/check-all', 'POST'), onSuccess: (d) => { notifications.show({ message: `Checked ${d.checked} links` }); inv(); }, onError: err });
  const [mTitle, setMTitle] = useState(''); const [mUrl, setMUrl] = useState(''); const [mType, setMType] = useState<string | null>('article');
  const add = useMutation({ mutationFn: () => api('/me/library', 'POST', { title: mTitle, url: mUrl, resource_type: mType }), onSuccess: () => { setMTitle(''); setMUrl(''); inv(); }, onError: err });
  const [sel, setSel] = useState<string[]>([]); const [ai, setAi] = useState<{ ok: boolean; text?: string; error?: string; basis: string; note?: string } | null>(null);
  const runAi = useMutation({ mutationFn: (action: string) => api<NonNullable<typeof ai>>(`/workspaces/${ws}/library/ai`, 'POST', { action, item_ids: sel }), onSuccess: setAi, onError: err });
  const [open, setOpen] = useState<Item | null>(null); const [notes, setNotes] = useState(''); const [tags, setTags] = useState<string[]>([]);

  return (
    <Stack maw={950}>
      <Title order={2}>Library</Title>
      <Text c="dimmed">Find free learning resources from public sources and keep the ones you want. We save links and your notes, not copies of other people's content.</Text>
      <Tabs defaultValue="find">
        <Tabs.List><Tabs.Tab value="find">Find resources</Tabs.Tab><Tabs.Tab value="mine">My library{items.data ? ` (${items.data.count})` : ''}</Tabs.Tab></Tabs.List>

        <Tabs.Panel value="find" pt="md"><Stack>
          <form onSubmit={(e) => { e.preventDefault(); if (q.trim().length >= 2) search.mutate(); }}>
            <Group align="flex-end"><TextInput label="What do you want to learn?" placeholder="for example: fractions, photosynthesis, Python" value={q} onChange={(e) => setQ(e.currentTarget.value)} style={{ flex: 1 }} maxLength={200} />
              <Switch label="Free only" checked={freeOnly} onChange={(e) => setFreeOnly(e.currentTarget.checked)} /><Button type="submit" loading={search.isPending} disabled={q.trim().length < 2}>Search</Button></Group>
          </form>
          {search.isPending && <Group><Loader size="sm" /><Text size="sm">Asking several sources. This can take a few seconds.</Text></Group>}
          {res && <>
            <Group gap={6}>{res.sources.map((s) => <Badge key={s.source} color={s.status === 'unavailable' ? 'red' : s.status === 'ok' ? 'teal' : 'gray'} variant="light" title={s.message}>{s.source}: {s.status === 'ok' ? `${s.count} found` : s.status}</Badge>)}</Group>
            {res.sources.filter((s) => s.status === 'unavailable').map((s) => <Alert key={s.source} color="yellow">{s.message}</Alert>)}
            {res.total === 0 && <Alert color="blue">Nothing found. Try fewer or simpler words{freeOnly ? ', or switch off "Free only"' : ''}.</Alert>}
            {res.recommended.length > 0 && <><Title order={4}>Best matches</Title>{res.recommended.map((h) => <HitCard key={h.url} h={h} saved={savedUrls.includes(h.url)} onSave={(x) => save.mutate(x)} />)}</>}
            {res.total > res.recommended.length && <Accordion variant="contained"><Accordion.Item value="all"><Accordion.Control>All {res.total} results by how you can access them</Accordion.Control><Accordion.Panel><Stack>
              {Object.entries(res.groups).map(([g, hs]) => <div key={g}><Text fw={600} mb={4}>{g} ({hs.length})</Text><Stack gap="xs">{hs.map((h) => <HitCard key={h.url} h={h} saved={savedUrls.includes(h.url)} onSave={(x) => save.mutate(x)} />)}</Stack></div>)}</Stack></Accordion.Panel></Accordion.Item></Accordion>}
            {res.hidden_paid_or_unknown > 0 && <Text size="sm" c="dimmed">{res.hidden_paid_or_unknown} results hidden because they are not confirmed free. Turn off "Free only" to see them.</Text>}
            <Text size="xs" c="dimmed">{res.note}</Text>
          </>}
        </Stack></Tabs.Panel>

        <Tabs.Panel value="mine" pt="md"><Stack>
          <Group align="flex-end"><Select label="List" clearable data={LISTS} value={list} onChange={setList} w={150} /><Select label="Progress" clearable data={STATUS} value={status} onChange={setStatus} w={160} /><TextInput label="Search my library" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} /><Button variant="default" loading={checkAll.isPending} onClick={() => checkAll.mutate()}>Check links</Button></Group>
          <Card withBorder><Group align="flex-end"><TextInput label="Add a link yourself" placeholder="Title" value={mTitle} onChange={(e) => setMTitle(e.currentTarget.value)} /><TextInput label="Link" placeholder="https://" value={mUrl} onChange={(e) => setMUrl(e.currentTarget.value)} style={{ flex: 1 }} /><Select label="Type" data={TYPES} value={mType} onChange={setMType} allowDeselect={false} w={130} /><Button disabled={!mTitle || !mUrl} loading={add.isPending} onClick={() => add.mutate()}>Add</Button></Group></Card>
          {items.data?.items.length === 0 && <Alert color="blue">Nothing here yet. Search for a topic and press Save on anything useful.</Alert>}
          {items.data?.items.map((it) => (
            <Card key={it.id} withBorder><Stack gap={4}>
              <Group justify="space-between" wrap="nowrap" align="flex-start">
                <Group wrap="nowrap" align="flex-start"><Checkbox aria-label={`Select ${it.title} for AI help`} checked={sel.includes(it.id)} onChange={(e) => setSel((s) => e.currentTarget.checked ? [...s, it.id].slice(-10) : s.filter((x) => x !== it.id))} />
                  <div><Anchor href={it.url} target="_blank" rel="noopener noreferrer" fw={600}>{it.title}<VisuallyHidden> (opens in a new tab)</VisuallyHidden></Anchor><Text size="sm" c="dimmed">{[it.creator, it.resource_type].filter(Boolean).join(' · ')}</Text></div></Group>
                <Group gap={4} wrap="nowrap"><ActionIcon variant="subtle" aria-label={it.favourite ? `Remove ${it.title} from favourites` : `Favourite ${it.title}`} onClick={() => patch.mutate({ id: it.id, favourite: !it.favourite })}>{it.favourite ? <IconStarFilled size={18} /> : <IconStar size={18} />}</ActionIcon>
                  <ActionIcon variant="subtle" color="red" aria-label={`Remove ${it.title}`} onClick={() => del.mutate(it.id)}><IconTrash size={18} /></ActionIcon></Group>
              </Group>
              <Group gap="xs"><Select aria-label={`Progress for ${it.title}`} data={STATUS} value={it.status} onChange={(v) => v && patch.mutate({ id: it.id, status: v })} allowDeselect={false} w={150} size="xs" />
                <Select aria-label={`List for ${it.title}`} data={LISTS} value={it.list_kind} onChange={(v) => v && patch.mutate({ id: it.id, list_kind: v })} allowDeselect={false} w={130} size="xs" />
                <NumberInput aria-label={`Rating for ${it.title}, 1 to 5`} placeholder="Rate 1-5" min={1} max={5} value={it.rating ?? ''} onChange={(v) => typeof v === 'number' && patch.mutate({ id: it.id, rating: v })} w={100} size="xs" />
                <Badge variant="light" color={it.verification === 'ok' ? 'teal' : it.verification === 'flagged' ? 'red' : 'gray'} title={it.verify_note}>{it.verification === 'ok' ? 'link works' : it.verification === 'flagged' ? 'link broken' : 'not checked'}</Badge>
                {it.tags.map((t) => <Badge key={t} variant="outline">{t}</Badge>)}
                <Button size="xs" variant="subtle" onClick={() => { setOpen(it); setNotes(it.notes ?? ''); setTags(it.tags); }}>Notes and tags</Button></Group>
              {it.verification === 'flagged' && <Text size="sm" c="red">{it.verify_note}</Text>}
            </Stack></Card>
          ))}
          {sel.length > 0 && <Card withBorder><Stack gap="xs"><Text fw={600}>{sel.length} selected</Text><Group gap="xs">
            {[['order', 'Reading order'], ['checklist', 'Checklist'], ['plan', 'Learning plan (AI)'], ['compare', 'Compare (AI)'], ['questions', 'Revision questions (AI)'], ['why', 'Why these (AI)'], ['prerequisites', 'Prerequisites (AI)']].map(([a, l]) => <Button key={a} size="xs" variant="light" loading={runAi.isPending && runAi.variables === a} onClick={() => runAi.mutate(a)}>{l}</Button>)}</Group>
            {ai && <Stack gap={4} aria-live="polite">{ai.ok ? <Text style={{ whiteSpace: 'pre-wrap' }}>{ai.text}</Text> : <Alert color="yellow">{ai.error}</Alert>}<Text size="xs" c="dimmed">{ai.basis} {ai.note}</Text></Stack>}</Stack></Card>}
        </Stack></Tabs.Panel>
      </Tabs>
      <Modal opened={!!open} onClose={() => setOpen(null)} title={open?.title ?? ''}>
        <Stack><Textarea label="My notes" minRows={4} autosize maxLength={4000} value={notes} onChange={(e) => setNotes(e.currentTarget.value)} /><TagsInput label="Tags" value={tags} onChange={setTags} maxTags={12} />
          <Button onClick={() => { if (open) patch.mutate({ id: open.id, notes, tags }); setOpen(null); }}>Save</Button></Stack>
      </Modal>
    </Stack>
  );
}
