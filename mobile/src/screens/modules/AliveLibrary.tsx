import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Checkbox, Chip, Dialog, IconButton, Portal, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Tabbed } from '../../components/ui';

type Hit = { title: string; creator?: string; source: string; resource_type: string; url: string; description?: string; language?: string; published?: string; access: string; access_label: string; license?: string; difficulty?: string; curated: boolean; why: string; score: number };
type SearchRes = { recommended: Hit[]; groups: Record<string, Hit[]>; total: number; sources: { source: string; status: string; count?: number; message?: string }[]; hidden_paid_or_unknown: number; note: string };
type Item = { id: string; title: string; creator?: string; url: string; resource_type: string; access: string; list_kind: string; status: string; rating?: number | null; notes?: string | null; tags: string[]; favourite: boolean; verification: string; verify_note?: string; description?: string; difficulty?: string; review_on?: string | null };
const LISTS: [string, string][] = [['reading', 'Reading'], ['watch', 'Watch'], ['listen', 'Listen'], ['course', 'Courses'], ['reference', 'Reference']];
const STATUS: [string, string][] = [['saved', 'Not started'], ['in_progress', 'In progress'], ['done', 'Done']];
const TYPES = ['article', 'paper', 'book', 'video', 'course', 'interactive', 'notes', 'other'];
const AI: [string, string][] = [['order', 'Reading order'], ['checklist', 'Checklist'], ['plan', 'Learning plan (AI)'], ['compare', 'Compare (AI)'], ['questions', 'Revision questions (AI)'], ['why', 'Why these (AI)'], ['prerequisites', 'Prerequisites (AI)']];
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>{children}</View>;
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 4, opacity: 0.85 }}>{children}</Text>;

function HitCard({ h, saved, onSave }: { h: Hit; saved: boolean; onSave: (h: Hit) => void }) {
  return <Card style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Content style={{ gap: 4 }}>
    <Text variant="titleSmall" style={{ textDecorationLine: 'underline' }} accessibilityRole="link" accessibilityHint="Opens in your browser" onPress={() => Linking.openURL(h.url)}>{h.title}</Text>
    <Text variant="bodySmall">{[h.creator, h.published, h.resource_type, h.language].filter(Boolean).join(' · ')}</Text>
    {h.description ? <Text numberOfLines={3}>{h.description}</Text> : null}
    <Wrap><Chip compact>{h.access_label}</Chip>{h.license ? <Chip compact>{h.license}</Chip> : null}{h.curated ? <Chip compact>Curated</Chip> : null}<Chip compact>{h.source}</Chip></Wrap>
    <Text variant="bodySmall">Why this: {h.why || 'matched your words'}. Link not yet checked.</Text>
    <Button compact mode="outlined" disabled={saved} onPress={() => onSave(h)} accessibilityLabel={`Save ${h.title} to my library`}>{saved ? 'Saved' : 'Save'}</Button></Card.Content></Card>;
}

export function LibraryMobileScreen() {
  const o = useOnline(); const { act, banner } = useAct();
  const [q, setQ] = useState(''); const [freeOnly, setFreeOnly] = useState(true); const [res, setRes] = useState<SearchRes | null>(null); const [busy, setBusy] = useState(false); const [savedUrls, setSavedUrls] = useState<string[]>([]); const [allOpen, setAllOpen] = useState(false);
  const [list, setList] = useState<string | null>(null); const [status, setStatus] = useState<string | null>(null); const [filter, setFilter] = useState('');
  const qs = (() => { const p: string[] = []; if (list) p.push(`list=${list}`); if (status) p.push(`status=${status}`); if (filter) p.push(`q=${encodeURIComponent(filter)}`); return p.length ? `?${p.join('&')}` : ''; })();
  const items = useGet<{ items: Item[]; count: number; done: number }>(`/me/library${qs}`, [qs]);
  const [mTitle, setMTitle] = useState(''); const [mUrl, setMUrl] = useState(''); const [mType, setMType] = useState('article');
  const [sel, setSel] = useState<string[]>([]); const [ai, setAi] = useState<{ ok: boolean; text?: string; error?: string; basis: string; note?: string } | null>(null); const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Item | null>(null); const [notes, setNotes] = useState(''); const [tags, setTags] = useState('');
  const search = async () => { setBusy(true); const r = await act<SearchRes>('POST', '/me/resources/search', { query: q, free_only: freeOnly }); setBusy(false); if (r) setRes(r); };
  const save = async (h: Hit) => { const r = await act('POST', '/me/library', { title: h.title, url: h.url, creator: h.creator, source: h.source, resource_type: h.resource_type, description: h.description, language: h.language, published: h.published, access: h.access, license: h.license, difficulty: h.difficulty }, 'Saved to your library'); if (r) { setSavedUrls((s) => [...s, h.url]); items.reload(); } };
  const patch = async (id: string, b: Record<string, unknown>) => { await act('PATCH', `/me/library/${id}`, b); items.reload(); };
  const del = async (id: string) => { await act('DELETE', `/me/library/${id}`); setSel((s) => s.filter((x) => x !== id)); items.reload(); };
  const checkAll = async () => { const d = await act<{ checked: number }>('POST', '/me/library/check-all', undefined); if (d) { items.reload(); } };
  const add = async () => { const r = await act('POST', '/me/library', { title: mTitle, url: mUrl, resource_type: mType }); if (r) { setMTitle(''); setMUrl(''); items.reload(); } };
  const runAi = async (action: string) => { setAiBusy(action); const r = await act<NonNullable<typeof ai>>('POST', '/library/ai', { action, item_ids: sel }); setAiBusy(null); if (r) setAi(r); };
  const nextOf = (cur: string, arr: [string, string][]) => arr[(arr.findIndex(([v]) => v === cur) + 1) % arr.length][0];
  return (
    <OnlineScreen title="Library">{banner}
      <Note>Find free learning resources from public sources and keep the ones you want. We save links and your notes, not copies of other people's content.</Note>
      <Tabbed tabs={[
        { key: 'find', label: 'Find resources', render: () => <View style={{ gap: 6 }}>
          <View style={{ marginHorizontal: 12, gap: 8 }}>
            <TextInput mode="outlined" label="What do you want to learn?" placeholder="for example: fractions, photosynthesis, Python" value={q} onChangeText={setQ} maxLength={200} onSubmitEditing={() => q.trim().length >= 2 && search()} returnKeyType="search" />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={freeOnly} onValueChange={setFreeOnly} accessibilityLabel="Free only" /><Text style={{ flex: 1 }}>Free only</Text><Button mode="contained" loading={busy} disabled={busy || q.trim().length < 2} onPress={search}>Search</Button></View></View>
          {busy ? <Note>Asking several sources. This can take a few seconds.</Note> : null}
          {res && <>
            <View style={{ paddingHorizontal: 12 }}><Wrap>{res.sources.map((s) => <Chip key={s.source} compact icon={s.status === 'ok' ? 'check' : s.status === 'unavailable' ? 'alert-circle-outline' : 'minus-circle-outline'}>{s.source}: {s.status === 'ok' ? `${s.count} found` : s.status}</Chip>)}</Wrap></View>
            {res.sources.filter((s) => s.status === 'unavailable').map((s) => <Note key={s.source}>{s.message}</Note>)}
            {res.total === 0 ? <Note>Nothing found. Try fewer or simpler words{freeOnly ? ', or switch off "Free only"' : ''}.</Note> : null}
            {res.recommended.length > 0 && <><Text variant="titleMedium" style={{ marginHorizontal: 12 }}>Best matches</Text>{res.recommended.map((h) => <HitCard key={h.url} h={h} saved={savedUrls.includes(h.url)} onSave={save} />)}</>}
            {res.total > res.recommended.length && <><Button onPress={() => setAllOpen((x) => !x)}>{allOpen ? 'Hide' : 'Show'} all {res.total} results by how you can access them</Button>
              {allOpen && Object.entries(res.groups).map(([g, hs]) => <View key={g}><Text variant="titleSmall" style={{ marginHorizontal: 12 }}>{g} ({hs.length})</Text>{hs.map((h) => <HitCard key={g + h.url} h={h} saved={savedUrls.includes(h.url)} onSave={save} />)}</View>)}</>}
            {res.hidden_paid_or_unknown > 0 ? <Note>{res.hidden_paid_or_unknown} results hidden because they are not confirmed free. Turn off "Free only" to see them.</Note> : null}
            <Note>{res.note}</Note></>}
        </View> },
        { key: 'mine', label: `My library${items.data ? ` (${items.data.count})` : ''}`, render: () => <View style={{ gap: 6 }}>
          <View style={{ paddingHorizontal: 12, gap: 6 }}>
            <Text variant="titleSmall">List</Text><Wrap><Chip selected={!list} onPress={() => setList(null)}>All</Chip>{LISTS.map(([v, l]) => <Chip key={v} selected={list === v} onPress={() => setList(list === v ? null : v)}>{l}</Chip>)}</Wrap>
            <Text variant="titleSmall">Progress</Text><Wrap><Chip selected={!status} onPress={() => setStatus(null)}>All</Chip>{STATUS.map(([v, l]) => <Chip key={v} selected={status === v} onPress={() => setStatus(status === v ? null : v)}>{l}</Chip>)}</Wrap>
            <TextInput mode="outlined" dense label="Search my library" value={filter} onChangeText={setFilter} /><Button mode="outlined" onPress={checkAll}>Check links</Button></View>
          <Card style={{ marginHorizontal: 12 }}><Card.Title title="Add a link yourself" /><Card.Content style={{ gap: 6 }}>
            <TextInput mode="outlined" dense label="Title" value={mTitle} onChangeText={setMTitle} /><TextInput mode="outlined" dense label="Link" placeholder="https://" autoCapitalize="none" keyboardType="url" value={mUrl} onChangeText={setMUrl} />
            <Wrap>{TYPES.map((t) => <Chip key={t} selected={mType === t} onPress={() => setMType(t)}>{t}</Chip>)}</Wrap><Button mode="contained" disabled={!mTitle || !mUrl} onPress={add}>Add</Button></Card.Content></Card>
          {items.data?.items.length === 0 ? <Note>Nothing here yet. Search for a topic and press Save on anything useful.</Note> : null}
          {items.data?.items.map((it) => <Card key={it.id} style={{ marginHorizontal: 12 }}><Card.Content style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <View accessible accessibilityRole="checkbox" accessibilityLabel={`Select ${it.title} for AI help`} accessibilityState={{ checked: sel.includes(it.id) }}><Checkbox status={sel.includes(it.id) ? 'checked' : 'unchecked'} onPress={() => setSel((s) => (s.includes(it.id) ? s.filter((x) => x !== it.id) : [...s, it.id].slice(-10)))} /></View>
              <View style={{ flex: 1 }}><Text variant="titleSmall" style={{ textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => Linking.openURL(it.url)}>{it.title}</Text><Text variant="bodySmall">{[it.creator, it.resource_type].filter(Boolean).join(' · ')}</Text></View>
              <IconButton icon={it.favourite ? 'star' : 'star-outline'} accessibilityLabel={it.favourite ? `Remove ${it.title} from favourites` : `Favourite ${it.title}`} onPress={() => patch(it.id, { favourite: !it.favourite })} />
              <IconButton icon="delete-outline" accessibilityLabel={`Remove ${it.title}`} onPress={() => del(it.id)} /></View>
            <Wrap><Chip compact onPress={() => patch(it.id, { status: nextOf(it.status, STATUS) })} accessibilityLabel={`Progress for ${it.title}: ${STATUS.find(([v]) => v === it.status)?.[1]}. Tap to change`}>{STATUS.find(([v]) => v === it.status)?.[1]}</Chip>
              <Chip compact onPress={() => patch(it.id, { list_kind: nextOf(it.list_kind, LISTS) })} accessibilityLabel={`List for ${it.title}: ${LISTS.find(([v]) => v === it.list_kind)?.[1]}. Tap to change`}>{LISTS.find(([v]) => v === it.list_kind)?.[1]}</Chip>
              <Chip compact icon={it.verification === 'ok' ? 'check' : it.verification === 'flagged' ? 'link-off' : 'help-circle-outline'}>{it.verification === 'ok' ? 'link works' : it.verification === 'flagged' ? 'link broken' : 'not checked'}</Chip>
              {it.tags.map((t) => <Chip key={t} compact>{t}</Chip>)}</Wrap>
            <Wrap><Text variant="bodySmall">Rating:</Text>{[1, 2, 3, 4, 5].map((n) => <IconButton key={n} size={18} icon={(it.rating ?? 0) >= n ? 'star' : 'star-outline'} accessibilityLabel={`Rate ${it.title} ${n} of 5`} onPress={() => patch(it.id, { rating: n })} />)}<Button compact onPress={() => { setOpen(it); setNotes(it.notes ?? ''); setTags(it.tags.join(', ')); }}>Notes and tags</Button></Wrap>
            {it.verification === 'flagged' ? <Text style={{ color: '#B91C1C' }}>{it.verify_note}</Text> : null}</Card.Content></Card>)}
          {sel.length > 0 && <Card style={{ margin: 12 }}><Card.Content style={{ gap: 6 }}><Text variant="titleSmall">{sel.length} selected</Text>
            <Wrap>{AI.map(([a, l]) => <Button key={a} compact mode="outlined" loading={aiBusy === a} disabled={!!aiBusy} onPress={() => runAi(a)}>{l}</Button>)}</Wrap>
            {ai ? <View accessibilityLiveRegion="polite">{ai.ok ? <Text selectable>{ai.text}</Text> : <Text>{ai.error}</Text>}<Text variant="bodySmall">{ai.basis} {ai.note}</Text></View> : null}</Card.Content></Card>}
        </View> },
      ]} />
      <Portal><Dialog visible={!!open} onDismiss={() => setOpen(null)}><Dialog.Title>{open?.title ?? ''}</Dialog.Title><Dialog.Content style={{ gap: 8 }}>
        <TextInput mode="outlined" label="My notes" multiline numberOfLines={5} maxLength={4000} value={notes} onChangeText={setNotes} /><TextInput mode="outlined" label="Tags (comma separated, up to 12)" value={tags} onChangeText={setTags} /></Dialog.Content>
        <Dialog.Actions><Button onPress={() => setOpen(null)}>Cancel</Button><Button mode="contained" onPress={() => { if (open) patch(open.id, { notes, tags: tags.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12) }); setOpen(null); }}>Save</Button></Dialog.Actions></Dialog></Portal>
    </OnlineScreen>
  );
}
