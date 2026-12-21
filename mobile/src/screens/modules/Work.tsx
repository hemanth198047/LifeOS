import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, Chip, Dialog, IconButton, List, Portal, SegmentedButtons, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { ConfirmButton, PickField, ResourceList, Tags } from '../../components/forms';
import { OnlineStory } from '../../components/OnlineStory';
import { DateField, Empty, Stat, Tabbed, TimeField } from '../../components/ui';
import { pickText, shareText } from '../../platform/files';
import { addDays, today } from '../../core/util';
import { REMINDER_OPTIONS, REPEATS } from '../../core/tz';

const STATUS = ['todo', 'in_progress', 'waiting', 'someday', 'done', 'cancelled']; const PRIO = ['None', 'Low', 'Medium', 'High', 'Urgent'];
const FILTERS = [['open', 'Open'], ['today', 'Today'], ['upcoming', 'Upcoming'], ['overdue', 'Overdue'], ['unscheduled', 'Unscheduled'], ['waiting', 'Waiting for'], ['someday', 'Someday'], ['completed', 'Completed'], ['all', 'All'], ['trash', 'Trash']];

/** Full server-side task editor: every field the web editor has (tags, recurrence, reminders, checklist, subtasks, dependencies, comments, activity). */
export function TaskServerPanel({ id }: { id: string }) {
  const q = useGet<any>(`/tasks/${id}`); const cands = useGet<any[]>('/tasks?view=open'); const areas = useGet<any[]>('/life-areas'); const { act, banner } = useAct(); const d = q.data; const [f, setF] = useState<any>({}); const [item, setItem] = useState(''); const [subs, setSubs] = useState(''); const [comment, setComment] = useState('');
  if (!d) return <Text style={{ margin: 12 }}>Loading server details…</Text>;
  const cur = { ...d, ...f }; const set = (k: string, v: any) => setF({ ...f, [k]: v });
  const payload = () => ({ title: cur.title, description: cur.description || null, status: cur.status, priority: Number(cur.priority ?? 0), lifeAreaId: cur.lifeAreaId || null, parentId: d.parentId ?? null, dueDate: cur.dueDate || null, dueTime: cur.dueTime ? String(cur.dueTime).slice(0, 5) : null, dueTz: cur.dueDate ? Intl.DateTimeFormat().resolvedOptions().timeZone : null, startDate: cur.startDate || null, deadline: cur.deadline || null,
    estimateMinutes: cur.estimateMinutes === '' || cur.estimateMinutes == null ? null : Number(cur.estimateMinutes), actualMinutes: Number(cur.actualMinutes) || 0, energy: cur.energy || null, importance: cur.importance ? Number(cur.importance) : null, urgency: cur.urgency ? Number(cur.urgency) : null, difficulty: cur.difficulty ? Number(cur.difficulty) : null, value: cur.value ? Number(cur.value) : null,
    recurrenceRrule: cur.recurrenceRrule || null, recurrenceMode: cur.recurrenceMode ?? 'calendar', recurrenceUntil: cur.recurrenceUntil || null, waitingFor: cur.waitingFor || null, delegatedTo: cur.delegatedTo || null, tags: cur.tags ?? [], reminders: (cur.reminders ?? []).map(Number), customFields: d.customFields ? JSON.parse(d.customFields) : {} });
  const save = async () => { if (await act('PUT', `/tasks/${id}`, payload(), 'Saved to server')) { setF({}); q.reload(); } };
  const sub = async (m: string, p: string, b?: any) => { const r = await act(m, `/tasks/${id}${p}`, b); if (r) q.reload(); return r; };
  const lvl = (k: string, l: string) => <View style={{ marginVertical: 2 }}><Text variant="labelSmall">{l}</Text><View style={{ flexDirection: 'row', gap: 4 }}>{[1, 2, 3, 4, 5].map((n) => <Chip key={n} compact selected={Number(cur[k]) === n} onPress={() => set(k, Number(cur[k]) === n ? null : n)}>{n}</Chip>)}</View></View>;
  return (<Card style={{ marginTop: 16 }}><Card.Title title="Server details" subtitle="Every field from the web editor (needs a connection)" /><Card.Content>{banner}
    <PickField label="Status" clearable={false} value={cur.status} onChange={(v) => set('status', v)} options={STATUS.map((s) => ({ value: s, label: s.replace('_', ' ') }))} />
    <PickField label="Life area" value={cur.lifeAreaId} onChange={(v) => set('lifeAreaId', v)} options={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} />
    <DateField label="Start" value={cur.startDate} onChange={(v) => set('startDate', v)} /><DateField label="Hard deadline" value={cur.deadline} onChange={(v) => set('deadline', v)} />
    <PickField label="Energy" value={cur.energy} onChange={(v) => set('energy', v)} options={['low', 'medium', 'high'].map((e) => ({ value: e, label: e }))} />
    {lvl('importance', 'Importance (1-5)')}{lvl('urgency', 'Urgency (1-5)')}{lvl('difficulty', 'Difficulty (1-5)')}{lvl('value', 'Value (1-5)')}
    <TextInput label="Actual minutes" keyboardType="number-pad" value={String(cur.actualMinutes ?? 0)} onChangeText={(v) => set('actualMinutes', v.replace(/\D/g, ''))} />
    <TextInput label="Waiting for" value={cur.waitingFor ?? ''} onChangeText={(v) => set('waitingFor', v)} /><TextInput label="Delegated to" value={cur.delegatedTo ?? ''} onChangeText={(v) => set('delegatedTo', v)} />
    <PickField label="Repeat" clearable={false} value={cur.recurrenceRrule ?? ''} onChange={(v) => set('recurrenceRrule', v ?? '')} options={REPEATS.map((r) => ({ value: r.value, label: r.label }))} />
    {cur.recurrenceRrule ? <><PickField label="Repeat mode" clearable={false} value={cur.recurrenceMode ?? 'calendar'} onChange={(v) => set('recurrenceMode', v)} options={[{ value: 'calendar', label: 'On the calendar schedule' }, { value: 'completion', label: 'From completion date' }]} /><DateField label="Repeat until" value={cur.recurrenceUntil} onChange={(v) => set('recurrenceUntil', v)} /></> : null}
    <Tags label="Tags" value={cur.tags ?? []} onChange={(v) => set('tags', v)} />
    <Text variant="labelLarge" style={{ marginTop: 6 }}>Reminders</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{REMINDER_OPTIONS.map((r) => { const on = (cur.reminders ?? []).map(String).includes(r.value); return <Chip key={r.value} selected={on} onPress={() => set('reminders', on ? (cur.reminders ?? []).filter((x: any) => String(x) !== r.value) : [...(cur.reminders ?? []), Number(r.value)])}>{r.label}</Chip>; })}</View>
    <Button mode="contained" onPress={save}>Save server details</Button>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
      {d.status !== 'done' ? <Button mode="outlined" onPress={async () => { await act('POST', `/tasks/${id}/complete`, undefined, d.recurrenceRrule ? 'Done: next occurrence scheduled' : 'Completed'); q.reload(); }}>Complete (repeat-aware)</Button> : <Button mode="outlined" onPress={async () => { await act('POST', `/tasks/${id}/reopen`); q.reload(); }}>Reopen</Button>}
      {d.recurrenceRrule ? <Button mode="outlined" onPress={async () => { await act('POST', `/tasks/${id}/skip`, undefined, 'Occurrence skipped'); q.reload(); }}>Skip occurrence</Button> : null}
      <Button mode="outlined" onPress={async () => { await act('POST', `/tasks/${id}/postpone`, { date: addDays(today(), 1) }, 'Moved to tomorrow'); q.reload(); }}>Postpone to tomorrow</Button>
      <Button mode="outlined" onPress={async () => { await act('POST', `/tasks/${id}/duplicate`, undefined, 'Duplicated'); }}>Duplicate</Button>
      <Button mode="outlined" onPress={async () => { await act('POST', '/task-templates', { name: cur.title, fromTaskId: id }, 'Saved as template'); }}>Save as template</Button></View>
    <Text variant="titleSmall">Checklist</Text>{d.checklist.map((i: any) => <List.Item key={i.id} title={i.text} left={() => <Checkbox status={i.done ? 'checked' : 'unchecked'} onPress={() => sub('PUT', `/checklist/${i.id}`, { done: !i.done })} />} right={() => <IconButton icon="delete" onPress={() => sub('DELETE', `/checklist/${i.id}`)} />} />)}
    <TextInput label="Add checklist item" value={item} onChangeText={setItem} onSubmitEditing={async () => { if (item.trim() && await sub('POST', '/checklist', { text: item })) setItem(''); }} />
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Subtasks</Text>{d.subtasks.map((s: any) => <List.Item key={s.id} title={s.title} description={s.status} />)}
    <TextInput label="Split into subtasks (one per line)" multiline value={subs} onChangeText={setSubs} /><Button disabled={!subs.trim()} onPress={async () => { if (await sub('POST', '/split', { titles: subs.split('\n').filter((s) => s.trim()) })) setSubs(''); }}>Add subtasks</Button>
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Blocked by</Text>{d.blockedBy.map((b: any) => <List.Item key={b.id} title={b.title} titleStyle={b.status === 'done' ? { textDecorationLine: 'line-through' } : undefined} right={() => <IconButton icon="close" onPress={() => sub('DELETE', `/dependencies/${b.id}`)} />} />)}
    <PickField label="Add a task this depends on" value={null} onChange={(v) => v && sub('POST', '/dependencies', { blockedByTaskId: v })} options={(cands.data ?? []).filter((c) => c.id !== id && !d.blockedBy.some((b: any) => b.id === c.id)).map((c) => ({ value: c.id, label: c.title }))} />
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Comments</Text>{d.comments.map((c: any) => <List.Item key={c.id} title={c.body} description={`${c.author} · ${new Date(c.createdAt).toLocaleString()}`} />)}
    <TextInput label="Add a comment" multiline value={comment} onChangeText={setComment} /><Button disabled={!comment.trim()} onPress={async () => { if (await sub('POST', '/comments', { text: comment })) setComment(''); }}>Post</Button>
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Activity</Text>{d.activity.map((a: any, i: number) => <Text key={i} variant="bodySmall">{new Date(a.createdAt).toLocaleString()} · {String(a.action).replace(/_/g, ' ')}{a.detail ? ` — ${a.detail}` : ''}</Text>)}
  </Card.Content></Card>);
}

/** Server task views: filters, board, matrix, tags, trash, bulk, templates. */
export function TasksPlusScreen() {
  const nav = useNavigation<any>(); const [filter, setFilter] = useState('open'); const [view, setView] = useState('list'); const [qq, setQq] = useState(''); const [tag, setTag] = useState<string | null>(null); const [area, setArea] = useState<string | null>(null); const [sel, setSel] = useState<Set<string>>(new Set()); const { act, banner } = useAct();
  const params = new URLSearchParams({ view: filter === 'trash' ? 'all' : filter, trash: String(filter === 'trash'), ...(qq ? { q: qq } : {}), ...(tag ? { tag } : {}), ...(area ? { areaId: area } : {}) }).toString();
  const list = useGet<any[]>(`/tasks?${params}`, [params]); const tags = useGet<any[]>('/tags'); const areas = useGet<any[]>('/life-areas'); const tmpl = useGet<any[]>('/task-templates'); const rows = list.data ?? [];
  const toggle = (id: string) => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };
  const bulk = async (action: string, value?: string) => { const r = await act('POST', '/tasks/bulk', { ids: [...sel], action, value }, `${sel.size} updated`); if (r) { setSel(new Set()); list.reload(); } };
  const row = (t: any) => <List.Item key={t.id} title={t.title} description={[t.dueDate, `P${t.priority}`, ...(t.tags ?? []).map((x: string) => '#' + x)].filter(Boolean).join(' · ')} titleStyle={t.status === 'done' ? { textDecorationLine: 'line-through' } : undefined}
    onPress={() => (sel.size ? toggle(t.id) : filter === 'trash' ? undefined : nav.navigate('TaskEdit', { id: t.id }))} onLongPress={() => toggle(t.id)} left={() => <Checkbox status={sel.has(t.id) ? 'checked' : 'unchecked'} onPress={() => toggle(t.id)} />}
    right={() => filter === 'trash' ? <View style={{ flexDirection: 'row' }}><Button compact onPress={async () => { await act('POST', `/tasks/${t.id}/restore`); list.reload(); }}>Restore</Button><Button compact onPress={async () => { await act('DELETE', `/tasks/${t.id}/purge`); list.reload(); }}>Purge</Button></View> : null} />;
  const col = (title: string, xs: any[]) => <View key={title}><List.Subheader>{title} ({xs.length})</List.Subheader>{xs.map(row)}</View>;
  return (<OnlineScreen title="Tasks (all views)">{banner}
    <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, padding: 12 }}>{FILTERS.map(([v, l]) => <Chip key={v} selected={filter === v} onPress={() => { setFilter(v); setSel(new Set()); }}>{l}</Chip>)}</ScrollView>
    <View style={{ paddingHorizontal: 12, gap: 6 }}><SegmentedButtons value={view} onValueChange={setView} buttons={[{ value: 'list', label: 'List' }, { value: 'board', label: 'Board' }, { value: 'matrix', label: 'Matrix' }, { value: 'table', label: 'Table' }]} />
      <TextInput label="Search" value={qq} onChangeText={setQq} /><PickField label="Tag" value={tag} onChange={setTag} options={(tags.data ?? []).map((t) => ({ value: t.name, label: `#${t.name}` }))} /><PickField label="Life area" value={area} onChange={setArea} options={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} /></View>
    {sel.size > 0 && <Stat><Text>{sel.size} selected</Text><ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingVertical: 6 }}><Button compact mode="outlined" onPress={() => bulk('complete')}>Complete</Button><Button compact mode="outlined" onPress={() => bulk('postpone', addDays(today(), 1))}>Tomorrow</Button>{[1, 2, 3, 4].map((p) => <Button key={p} compact mode="outlined" onPress={() => bulk('priority', String(p))}>P{p}</Button>)}<Button compact mode="outlined" onPress={() => bulk('status', 'waiting')}>Waiting</Button><Button compact mode="outlined" onPress={() => bulk('trash')}>Trash</Button><Button compact onPress={() => setSel(new Set())}>Clear</Button></ScrollView></Stat>}
    {rows.length === 0 ? <Empty text="No tasks here." /> :
      view === 'board' ? ['todo', 'in_progress', 'waiting', 'someday', 'done'].map((s) => col(s.replace('_', ' '), rows.filter((t) => t.status === s))) :
      view === 'matrix' ? [['Do first (important, urgent)', (t: any) => t.importance >= 4 && t.urgency >= 4], ['Schedule (important)', (t: any) => t.importance >= 4 && !(t.urgency >= 4)], ['Delegate (urgent)', (t: any) => !(t.importance >= 4) && t.urgency >= 4], ['Eliminate / later', (t: any) => !(t.importance >= 4) && !(t.urgency >= 4)]].map(([l, fn]: any) => col(l, rows.filter(fn))) :
      view === 'table' ? rows.map((t) => <List.Item key={t.id} title={t.title} description={`${t.status} · P${t.priority} · due ${t.dueDate ?? '–'} · est ${t.estimateMinutes ?? '–'}m · area ${(areas.data ?? []).find((a) => a.id === t.lifeAreaId)?.name ?? '–'}`} onPress={() => nav.navigate('TaskEdit', { id: t.id })} />) : rows.map(row)}
    <Text variant="titleSmall" style={{ margin: 12 }}>Task templates</Text>{(tmpl.data ?? []).map((t) => <List.Item key={t.id} title={t.name} right={() => <Button compact onPress={async () => { await act('POST', `/task-templates/${t.id}/instantiate`, undefined, 'Task created from template'); list.reload(); }}>Use</Button>} />)}
    {(tmpl.data ?? []).length === 0 && <Text style={{ marginHorizontal: 12 }}>Save any task as a template from its server details.</Text>}
    <Text variant="titleSmall" style={{ margin: 12 }}>Tags</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12 }}>{(tags.data ?? []).map((t) => <Chip key={t.id} onClose={async () => { await act('DELETE', `/tags/${t.id}`); tags.reload(); }}>#{t.name}</Chip>)}</View>
  </OnlineScreen>);
}

/* ---------------- Notes plus ---------------- */
export function NotesPlusScreen() {
  const nav = useNavigation<any>(); const o = useOnline(); const [folder, setFolder] = useState<string | null>(null); const [archived, setArchived] = useState(false); const [qq, setQq] = useState(''); const [tag, setTag] = useState('');
  const qs = new URLSearchParams({ ...(folder ? { folder } : {}), ...(archived ? { archived: 'true' } : {}), ...(qq ? { q: qq } : {}), ...(tag ? { tag } : {}) }).toString(); const list = useGet<any[]>(`/notes${qs ? '?' + qs : ''}`, [qs]); const folders = useGet<any[]>('/notes/folders'); const graph = useGet<any>('/notes/graph');
  const { act, banner, setMsg } = useAct(); const [fname, setFname] = useState(''); const [open, setOpen] = useState<string | null>(null);
  return (<OnlineScreen title="Notes (folders, links, history)">{banner}
    <View style={{ padding: 12, gap: 6 }}><TextInput label="Search" value={qq} onChangeText={setQq} /><TextInput label="Tag" autoCapitalize="none" value={tag} onChangeText={setTag} />
      <PickField label="Folder" value={folder} onChange={setFolder} options={(folders.data ?? []).map((f) => ({ value: f.id, label: f.name }))} />
      <View style={{ flexDirection: 'row', gap: 8 }}><TextInput style={{ flex: 1 }} label="New folder" value={fname} onChangeText={setFname} /><Button disabled={!fname.trim()} onPress={async () => { if (await act('POST', '/notes/folders', { name: fname, parentId: folder })) { setFname(''); folders.reload(); } }}>Add</Button></View>
      {folder && <ConfirmButton label="Delete this folder" onConfirm={async () => { await act('DELETE', `/notes/folders/${folder}`); setFolder(null); folders.reload(); }} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Chip selected={archived} onPress={() => setArchived(!archived)}>Archived</Chip><Button compact mode="outlined" onPress={async () => { const r = await act('POST', '/notes/daily'); if (r) { list.reload(); setOpen(r.id); } }}>Today's daily note</Button>
        <Button compact mode="outlined" onPress={async () => { const f = await pickText(['text/markdown', 'text/plain', '*/*']); if (!f) return; const r = await act('POST', '/notes/import', { title: f.name.replace(/\.[^.]+$/, ''), body: f.text }, 'Imported'); if (r) list.reload(); }}>Import .md</Button></View></View>
    {(list.data ?? []).map((n) => <List.Item key={n.id} title={n.title} description={`${n.snippet ?? ''}`} descriptionNumberOfLines={2} left={(p) => <List.Icon {...p} icon={n.pinned ? 'pin' : 'note-text-outline'} />} onPress={() => setOpen(open === n.id ? null : n.id)} />)}
    {open && <NoteTools id={open} onClose={() => { setOpen(null); list.reload(); }} onEdit={() => nav.navigate('NoteEdit', { id: open })} />}
    {graph.data && <Stat><Text variant="titleSmall">Knowledge graph</Text><Text variant="bodySmall">{graph.data.nodes.length} notes · {graph.data.edges.length} [[links]]</Text>{[...graph.data.nodes].sort((a: any, b: any) => Number(b.degree) - Number(a.degree)).slice(0, 8).map((n: any) => <Text key={n.id}>{n.title} · {n.degree} links</Text>)}</Stat>}
  </OnlineScreen>);
}
function NoteTools({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: () => void }) {
  const o = useOnline(); const q = useGet<any>(`/notes/${id}`); const n = q.data; const { act, banner, setMsg } = useAct(); const tasks = useGet<any[]>('/tasks?view=open'); const goals = useGet<any[]>('/goals'); const projects = useGet<any[]>('/projects?archived=false');
  if (!n) return null; const link = (kind: string) => (v: string | null) => v && act('POST', `/notes/${id}/refs`, { kind, refId: v }).then(q.reload);
  return (<Card style={{ margin: 12 }}><Card.Title title={n.title} subtitle={n.tags?.map((t: string) => '#' + t).join(' ')} /><Card.Content>{banner}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Button compact mode="outlined" onPress={onEdit}>Open</Button><Button compact mode="outlined" onPress={async () => { await act('POST', `/notes/${id}/duplicate`, undefined, 'Duplicated'); }}>Duplicate</Button><Button compact mode="outlined" onPress={async () => { await act('POST', `/notes/${id}/archive?on=${!n.archivedAt}`); onClose(); }}>{n.archivedAt ? 'Unarchive' : 'Archive'}</Button>
      <Button compact mode="outlined" onPress={async () => { try { await shareText(`${n.title}.md`, await o.session.text(`${o.base}/notes/${id}/export.md`), 'text/markdown'); } catch (e: any) { setMsg(e?.message); } }}>Export .md</Button></View>
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Backlinks</Text>{n.backlinks.length === 0 ? <Text variant="bodySmall">None. Use [[Note title]] in a note to link.</Text> : n.backlinks.map((b: any) => <Text key={b.id}>← {b.title}</Text>)}
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Links</Text>{n.links.map((b: any) => <Text key={b.id}>→ {b.title}</Text>)}
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Linked work</Text>{n.refs.map((r: any) => <List.Item key={r.kind + r.ref_id} title={`${r.kind}: ${r.title}`} right={() => <IconButton icon="close" onPress={async () => { await act('DELETE', `/notes/${id}/refs/${r.kind}/${r.ref_id}`); q.reload(); }} />} />)}
    <PickField label="Link a task" value={null} onChange={link('task')} options={(tasks.data ?? []).map((t) => ({ value: t.id, label: t.title }))} /><PickField label="Link a goal" value={null} onChange={link('goal')} options={(goals.data ?? []).map((t) => ({ value: t.id, label: t.title }))} /><PickField label="Link a project" value={null} onChange={link('project')} options={(projects.data ?? []).map((t) => ({ value: t.id, label: t.name }))} />
    <Text variant="titleSmall" style={{ marginTop: 8 }}>Version history</Text>{n.versions.map((v: any) => <List.Item key={v.id} title={v.title} description={new Date(v.saved_at ?? v.savedAt).toLocaleString()} right={() => <Button compact onPress={async () => { await act('POST', `/notes/${id}/versions/${v.id}/restore`, undefined, 'Restored'); q.reload(); }}>Restore</Button>} />)}
    <Button onPress={onClose}>Close</Button></Card.Content></Card>);
}

/* ---------------- Life areas, Story ---------------- */
export function LifeAreasScreen() {
  return (<OnlineScreen title="Life areas"><Text style={{ margin: 12 }} variant="bodySmall">Areas are specific to this workspace and are never shared with your other workspaces.</Text>
    <ResourceList path="/life-areas" fields={[{ key: 'name', label: 'Name', required: true }, { key: 'color', label: 'Colour (#hex)' }, { key: 'description', label: 'Description' }]} /></OnlineScreen>);
}
export function StoryScreen() {
  const [q, setQ] = useState(''); const hits = useGet<any[]>(q.trim().length >= 2 ? `/search?q=${encodeURIComponent(q.trim())}&limit=10` : null, [q]); const gaps = useGet<any>('/story/gaps'); const [pick, setPick] = useState<{ type: string; id: string; title: string } | null>(null);
  return (<OnlineScreen title="Story">
    <Text style={{ margin: 12 }} variant="bodySmall">Every record can answer six questions: who is involved, what it is, when, where, why it matters and how it gets done. Link records together and the app tells you the story.</Text>
    <Tabbed tabs={[
      { key: 'x', label: 'Explore', render: () => <View style={{ padding: 12 }}><TextInput label="Find a record…" value={q} onChangeText={setQ} />
        {(hits.data ?? []).filter((h) => h.type !== 'journal' && h.type !== 'review').map((h) => <List.Item key={h.type + h.id} title={h.title} description={h.type} onPress={() => setPick(h)} />)}
        {gaps.data && (gaps.data.tasksWithoutWhy.length > 0 || gaps.data.projectsWithoutWhy.length > 0) && <Stat><Text variant="titleSmall">Missing a "why"</Text>{gaps.data.projectsWithoutWhy.map((p: any) => <List.Item key={p.id} title={`Project: ${p.title}`} onPress={() => setPick({ type: 'project', id: p.id, title: p.title })} />)}{gaps.data.tasksWithoutWhy.map((p: any) => <List.Item key={p.id} title={`Task: ${p.title}`} onPress={() => setPick({ type: 'task', id: p.id, title: p.title })} />)}</Stat>}
        {pick && <View key={pick.type + pick.id}><Text variant="titleMedium" style={{ marginTop: 8 }}>{pick.title}</Text><OnlineStory type={pick.type} id={pick.id} /></View>}</View> },
      { key: 'p', label: 'Places', render: () => <ResourceList path="/places" storyType="place" empty="Add the places that matter: home, work, venues, shops." fields={[{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['home', 'work', 'school', 'shop', 'venue', 'travel', 'health', 'outdoors', 'other'] }, { key: 'address', label: 'Address' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]} /> },
    ]} /></OnlineScreen>);
}
