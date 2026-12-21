import { Purpose } from '../../ui/kit';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, List, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Field, ResourceList, PickField, fmtMin } from '../../components/forms';
import { Chips, Stat, Tabbed, Empty } from '../../components/ui';
import { pickFile, pickText, shareServerFile, shareText } from '../../platform/files';
import { today } from '../../core/util';

/* ---------- Learning ---------- */
function Review() {
  const due = useGet<any[]>('/learning/cards/due'); const [show, setShow] = useState(false); const { act, banner } = useAct(); const card = due.data?.[0];
  if (!card) return <Text style={{ margin: 16 }}>No cards are due. Add cards under Decks and cards; they return on a spaced schedule.</Text>;
  const grade = async (g: string) => { if (await act('POST', `/learning/cards/${card.id}/review`, { grade: g })) { setShow(false); due.reload(); } };
  return (<Card style={{ margin: 12 }}><Card.Content>{banner}<Text variant="labelSmall">{due.data!.length} due</Text><Text variant="headlineSmall" style={{ marginVertical: 12 }}>{card.front}</Text>
    {show ? <><Text variant="titleMedium" style={{ marginBottom: 12 }}>{card.back}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{['again', 'hard', 'good', 'easy'].map((g) => <Button key={g} mode="outlined" onPress={() => grade(g)}>{g}</Button>)}</View></> : <Button mode="contained" onPress={() => setShow(true)}>Show answer</Button>}</Card.Content></Card>);
}
const L = { items: [{ key: 'title', label: 'Title', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['book', 'article', 'video', 'podcast', 'course', 'other'] }, { key: 'author', label: 'Author' }, { key: 'status', label: 'Status', type: 'select', options: ['planned', 'in_progress', 'done', 'dropped'] }, { key: 'progress', label: 'Progress %', type: 'number' }, { key: 'examDate', label: 'Exam / deadline', type: 'date' }, { key: 'url', label: 'Link', table: false }, { key: 'highlights', label: 'Highlights', type: 'longtext', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }] as Field[],
  skills: [{ key: 'name', label: 'Skill', required: true }, { key: 'level', label: 'Level (1-5)', type: 'number' }, { key: 'targetLevel', label: 'Target (1-5)', type: 'number' }, { key: 'roadmap', label: 'Roadmap', type: 'longtext', table: false }] as Field[],
  sessions: [{ key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'minutes', label: 'Minutes', type: 'number', required: true }, { key: 'itemId', label: 'Resource', type: 'ref', refPath: '/learning/items', refLabel: 'title' }, { key: 'skillId', label: 'Skill', type: 'ref', refPath: '/learning/skills' }, { key: 'note', label: 'Note' }] as Field[],
  decks: [{ key: 'name', label: 'Deck', required: true }] as Field[],
  cards: [{ key: 'front', label: 'Front', required: true }, { key: 'back', label: 'Back', required: true }, { key: 'deckId', label: 'Deck', type: 'ref', refPath: '/learning/decks', required: true }, { key: 'dueOn', label: 'Next review', type: 'date' }] as Field[] };
export function LearningScreen() {
  const rep = useGet<any>('/learning/report'); const r = rep.data; const { act } = useAct();
  return (<OnlineScreen title="Learning">
    <Purpose title="Learn and remember" icon="school-outline" hue="#3b82f6">Review flashcards that come back just before you forget them, keep a library of what you are studying, log study time and see your progress.</Purpose>
    {r && <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 14, marginTop: 10 }}>{[['🔥', String(r.streakDays), r.streakDays === 1 ? 'day streak' : 'day streak'], ['🃏', String(r.cardsDue), 'cards due']].map(([e, v, l]) => <View key={l} style={{ flex: 1, alignItems: 'center', padding: 12, borderRadius: 18, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' }}><Text style={{ fontSize: 22 }}>{e}</Text><Text style={{ fontWeight: '800', fontSize: 20, color: '#1e3a8a' }}>{v}</Text><Text style={{ color: '#475569', fontSize: 12 }}>{l}</Text></View>)}</View>}
    <Tabbed tabs={[
      { key: 'rev', label: 'Review', render: () => <Review /> },
      { key: 'lib', label: 'Library', render: () => <ResourceList path="/learning/items" storyType="learning_item" fields={L.items} rowActions={(row) => <Button compact onPress={async () => { await act('POST', `/learning/items/${row.id}/plan`, { sessions: 6, minutes: 45, everyDays: 3 }, 'Created 6 study tasks, 3 days apart'); }}>Make plan</Button>} /> },
      { key: 'sk', label: 'Skills', render: () => <ResourceList path="/learning/skills" fields={L.skills} /> },
      { key: 'log', label: 'Study log', render: () => <ResourceList path="/learning/sessions" fields={L.sessions} defaults={{ onDate: today() }} /> },
      { key: 'decks', label: 'Decks', render: () => <ResourceList path="/learning/decks" fields={L.decks} /> },
      { key: 'cards', label: 'Cards', render: () => <ResourceList path="/learning/cards" fields={L.cards} /> },
      { key: 'rep', label: 'Report', render: () => r ? <View><Stat><Text variant="titleSmall">Minutes per day (30 days)</Text>{r.perDay.map((d: any) => <Text key={d.day} variant="bodySmall">{d.day}: {d.minutes} min</Text>)}</Stat><Stat><Text variant="titleSmall">By resource</Text>{r.perItem.map((i: any) => <Text key={i.title}>{i.title}: {i.minutes} min</Text>)}<Text variant="titleSmall" style={{ marginTop: 8 }}>By skill</Text>{r.perSkill.map((i: any) => <Text key={i.name}>{i.name}: {i.minutes} min</Text>)}</Stat></View> : null },
    ]} /></OnlineScreen>);
}

/* ---------- People hub ---------- */
export function PeopleHubScreen() {
  const nav = useNavigation<any>(); const o = useOnline(); const up = useGet<any>('/people/upcoming'); const { act, banner, setMsg } = useAct(); const u = up.data;
  const chips = u ? [...u.dates.map((d: any, i: number) => ({ key: 'd' + i, label: `${d.name}: ${String(d.label).toLowerCase()} · ${d.nxt ?? ''}` })), ...u.followUps.map((f: any) => ({ key: 'f' + f.id, label: `Follow up with ${f.name}: ${f.followUp}` })), ...u.reconnect.map((r: any) => ({ key: 'r' + r.id, label: `Reconnect with ${r.name}` }))] : [];
  return (<OnlineScreen title="People hub">{banner}
    <Text style={{ margin: 12 }} variant="bodySmall">Private to you. Nothing is scraped or messaged automatically.</Text>
    <Stat><Text variant="titleSmall">Coming up</Text>{chips.length ? <Chips items={chips} /> : <Text>Nothing coming up.</Text>}</Stat>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>
      <Button mode="outlined" icon="account-multiple" onPress={() => nav.navigate('People')}>Contacts (works offline)</Button>
      <Button mode="outlined" icon="file-import" onPress={async () => { const f = await pickText(); if (f) { const r = await act('POST', '/people/import', { csv: f.text }); if (r) setMsg(`Imported ${r.imported}, skipped ${r.skipped}`); } }}>Import CSV</Button>
      <Button mode="outlined" icon="file-export" onPress={async () => { try { await shareText('contacts.csv', await o.session.text(`${o.base}/people/export.csv`), 'text/csv'); } catch (e: any) { setMsg(e?.message); } }}>Export CSV</Button></View>
    <Tabbed tabs={[
      { key: 'int', label: 'Interactions and follow-ups', render: () => <ResourceList path="/people/interactions" defaults={{ onDate: today() }} fields={[{ key: 'contactId', label: 'Person', type: 'ref', refPath: '/people/contacts', required: true }, { key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'kind', label: 'How', type: 'select', options: ['chat', 'call', 'meeting', 'message', 'email', 'gift', 'memory'] }, { key: 'note', label: 'Note', type: 'longtext' }, { key: 'followUp', label: 'Follow-up' }, { key: 'followUpDue', label: 'Follow-up due', type: 'date' }, { key: 'followUpDone', label: 'Done', type: 'bool' }]} /> },
      { key: 'dates', label: 'Important dates', render: () => <ResourceList path="/people/dates" fields={[{ key: 'label', label: 'What', required: true }, { key: 'contactId', label: 'Person', type: 'ref', refPath: '/people/contacts', required: true }, { key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'yearly', label: 'Every year', type: 'bool' }]} /> },
    ]} /></OnlineScreen>);
}

/* ---------- Career ---------- */
const common: Field[] = [{ key: 'title', label: 'Title', required: true }, { key: 'organization', label: 'Organisation' }];
const CT: Record<string, { label: string; fields: Field[] }> = {
  roadmap: { label: 'Roadmap and goals', fields: [...common, { key: 'status', label: 'Status', type: 'select', options: ['idea', 'planned', 'in_progress', 'done'] }, { key: 'dueDate', label: 'Target', type: 'date' }, { key: 'body', label: 'Details', type: 'longtext', table: false }] },
  achievement: { label: 'Accomplishments', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Impact', type: 'longtext' }] },
  application: { label: 'Applications', fields: [...common, { key: 'status', label: 'Stage', type: 'select', options: ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'] }, { key: 'onDate', label: 'Applied', type: 'date' }, { key: 'url', label: 'Link', table: false }, { key: 'body', label: 'Notes', type: 'longtext', table: false }] },
  interview: { label: 'Interview prep', fields: [...common, { key: 'onDate', label: 'Interview date', type: 'date' }, { key: 'body', label: 'Questions and stories', type: 'longtext', table: false }] },
  certification: { label: 'Certifications', fields: [...common, { key: 'status', label: 'Status', type: 'select', options: ['planned', 'in_progress', 'obtained'] }, { key: 'onDate', label: 'Obtained', type: 'date' }, { key: 'expiresOn', label: 'Expires', type: 'date' }] },
  networking: { label: 'Networking', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Notes', type: 'longtext' }] },
  review_prep: { label: 'Performance review', fields: [...common, { key: 'onDate', label: 'Review date', type: 'date' }, { key: 'body', label: 'Evidence and talking points', type: 'longtext', table: false }] },
  portfolio: { label: 'Portfolio and resume', fields: [...common, { key: 'url', label: 'Link' }, { key: 'body', label: 'Description', type: 'longtext', table: false }] },
  reflection: { label: 'Reflection', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Reflection', type: 'longtext' }] },
};
export function CareerScreen() {
  const o = useGet<any>('/career/overview').data;
  return (<OnlineScreen title="Career"><Text style={{ margin: 12 }} variant="bodySmall">Private to you. Use a separate workspace per employer or client, and keep confidential employer material out of here.</Text>
    {o && <Stat><Chips items={[{ key: 'a', label: `${o.achievementsThisYear} accomplishments this year` }, ...o.applications.map((a: any) => ({ key: a.status, label: `${a.n} ${a.status}` })), ...o.certificationsExpiring.map((c: any) => ({ key: c.id, label: `${c.title} expires ${c.expiresOn}` }))]} /></Stat>}
    <Tabbed tabs={Object.entries(CT).map(([k, t]) => ({ key: k, label: t.label, render: () => <ResourceList path="/career/records" storyType="career_record" filter={`kind=${k}`} defaults={{ kind: k }} fields={t.fields} /> }))} /></OnlineScreen>);
}

/* ---------- Travel ---------- */
function Checklist({ trip }: { trip: string }) {
  const items = useGet<any[]>(`/travel/checklist?tripId=${trip}`); const { act } = useAct(); const [t, setT] = useState(''); const add = async () => { if (t.trim() && await act('POST', '/travel/checklist', { tripId: trip, text: t })) { setT(''); items.reload(); } };
  return (<View><Button onPress={async () => { await act('POST', `/travel/trips/${trip}/seed-checklist`); items.reload(); }}>Add standard list</Button>
    {(items.data ?? []).map((i) => <List.Item key={i.id} title={`${i.text}${i.category ? ` (${i.category})` : ''}`} left={() => <Checkbox status={i.done ? 'checked' : 'unchecked'} onPress={async () => { await act('PATCH', `/travel/checklist/${i.id}`, { done: !i.done }); items.reload(); }} />} right={() => <Button compact onPress={async () => { await act('DELETE', `/travel/checklist/${i.id}`); items.reload(); }}>Remove</Button>} />)}
    <View style={{ padding: 12 }}><TextInput label="Add an item" value={t} onChangeText={setT} onSubmitEditing={add} right={<TextInput.Icon icon="plus" onPress={add} />} /></View></View>);
}
const trips: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['trip', 'event'] }, { key: 'destination', label: 'Where' }, { key: 'startDate', label: 'From', type: 'date' }, { key: 'endDate', label: 'To', type: 'date' }, { key: 'status', label: 'Status', type: 'select', options: ['planning', 'booked', 'ongoing', 'done', 'cancelled'] }, { key: 'timezone', label: 'Time zone (IANA)', table: false }, { key: 'budget', label: 'Budget', type: 'number', table: false }, { key: 'currency', label: 'Currency', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }];
function TripDetail({ trip, onBack }: { trip: any; onBack: () => void }) {
  const sum = useGet<any>(`/travel/trips/${trip.id}/summary`); const s = sum.data;
  return (<View><Button icon="arrow-left" onPress={onBack}>All trips</Button>
    <Text variant="titleLarge" style={{ marginHorizontal: 12 }}>{trip.name}</Text><Text style={{ marginHorizontal: 12 }}>{trip.kind} · {trip.startDate} → {trip.endDate} · {trip.timezone}</Text>
    {s && <Stat><Text>Budget: {s.budget ?? '–'} {s.budgetCurrency} · Planned: {s.plannedCosts} · Spent: {s.spent.map((x: any) => `${x.currency} ${x.total}`).join(', ') || '0'}</Text><Text>Checklist: {s.checklist.done}/{s.checklist.total}</Text></Stat>}
    <Tabbed tabs={[
      { key: 'items', label: 'Plan and bookings', render: () => <ResourceList path="/travel/items" filter={`tripId=${trip.id}`} defaults={{ tripId: trip.id }} fields={[{ key: 'title', label: 'What', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['flight', 'hotel', 'train', 'transport', 'place', 'booking', 'schedule', 'journal', 'other'] }, { key: 'startsAt', label: 'Starts', type: 'datetime' }, { key: 'endsAt', label: 'Ends', type: 'datetime', table: false }, { key: 'tz', label: 'Time zone (IANA)', table: false }, { key: 'reference', label: 'Booking reference', table: false }, { key: 'cost', label: 'Cost', type: 'number' }, { key: 'remindMinutes', label: 'Remind (min before)', type: 'number', table: false }, { key: 'details', label: 'Details', type: 'longtext', table: false }]} /> },
      { key: 'check', label: 'Checklist', render: () => <Checklist trip={trip.id} /> },
      { key: 'exp', label: 'Expenses', render: () => <ResourceList path="/travel/expenses" filter={`tripId=${trip.id}`} defaults={{ tripId: trip.id, spentOn: today() }} fields={[{ key: 'amount', label: 'Amount', type: 'number', required: true }, { key: 'category', label: 'Category' }, { key: 'spentOn', label: 'Date', type: 'date' }, { key: 'currency', label: 'Currency' }, { key: 'note', label: 'Note' }]} /> },
      ...(trip.kind === 'event' ? [{ key: 'guests', label: 'Guests', render: () => <ResourceList path="/travel/guests" filter={`tripId=${trip.id}`} defaults={{ tripId: trip.id }} fields={[{ key: 'name', label: 'Guest', required: true }, { key: 'rsvp', label: 'RSVP', type: 'select', options: ['invited', 'yes', 'no', 'maybe'] }, { key: 'notes', label: 'Notes' }]} /> }] : []),
    ]} /></View>);
}
export function TravelScreen() {
  const [cur, setCur] = useState<any>(null);
  return (<OnlineScreen title="Travel and events">{cur ? <TripDetail trip={cur} onBack={() => setCur(null)} /> :
    <ResourceList path="/travel/trips" storyType="trip" fields={trips} rowActions={(r) => <Button compact onPress={() => setCur(r)}>Open</Button>} empty="No trips or events yet." />}</OnlineScreen>);
}

/* ---------- Documents ---------- */
const CATS = ['identity', 'passport', 'driving', 'insurance', 'education', 'employment', 'medical', 'property', 'vehicle', 'warranty', 'receipt', 'agreement', 'tax', 'emergency', 'travel', 'financial', 'other'];
import { DateField } from '../../components/ui';
import { Dialog, Portal } from '../../ui/paper';
import { Tags } from '../../components/forms';
export function DocumentsScreen() {
  const o = useOnline(); const [q, setQ] = useState(''); const [cat, setCat] = useState<string | null>(null);
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { category: cat } : {}) }).toString(); const list = useGet<any[]>(`/documents${qs ? '?' + qs : ''}`, [qs]); const { act, banner, setMsg } = useAct(); const [edit, setEdit] = useState<any | null>(null);
  const save = async () => { const b = { title: edit.title, category: edit.category ?? 'other', expiresOn: edit.expiresOn || null, remindDaysBefore: edit.remindDaysBefore ?? 30, tags: edit.tags ?? [], notes: edit.notes ?? null }; const r = edit.id ? await act('PATCH', `/documents/${edit.id}`, b) : await act('POST', '/documents', b); if (r) { setEdit(null); list.reload(); } };
  return (<OnlineScreen title="Documents" actions={<Button onPress={() => setEdit({ category: 'other' })}>Add</Button>}>{banner}
    <Text style={{ margin: 12 }} variant="bodySmall">Private to you. Files are encrypted on the server and shared only as attachments. Reminders show just the title you give. This is not a password manager; do not store passwords here.</Text>
    <View style={{ paddingHorizontal: 12 }}><TextInput label="Search documents" value={q} onChangeText={setQ} /><PickField label="Category" value={cat} onChange={setCat} options={CATS.map((c) => ({ value: c, label: c }))} /></View>
    {(list.data ?? []).length === 0 && <Empty emoji="📄" text="No documents yet." />}
    {(list.data ?? []).map((d) => { const expired = d.expiresOn && d.expiresOn < today(); return (
      <Card key={d.id} style={{ marginHorizontal: 12, marginVertical: 6 }}><Card.Title title={d.title} subtitle={`${d.category}${d.expiresOn ? ` · ${expired ? 'Expired' : 'Expires'} ${d.expiresOn}` : ''}`} /><Card.Content>
        {d.notes ? <Text>{d.notes}</Text> : null}{(d.tags ?? []).length > 0 && <Chips items={d.tags.map((t: string) => ({ key: t, label: t }))} />}
        {d.files.map((f: any) => <List.Item key={f.id} title={`v${f.version} · ${f.originalName}`} description={`${(f.sizeBytes / 1024).toFixed(0)} KB`} left={(p) => <List.Icon {...p} icon="file" />}
          onPress={async () => { try { await shareServerFile(o.session, `${o.base}/documents/files/${f.id}`, f.originalName); } catch (e: any) { setMsg(e?.message ?? 'Download failed'); } }} onLongPress={async () => { await act('DELETE', `/documents/files/${f.id}`); list.reload(); }} />)}
        {d.files.length > 0 && <Text variant="bodySmall">Tap a file to open or share it. Long-press to delete that version.</Text>}</Card.Content>
        <Card.Actions><Button onPress={async () => { const f = await pickFile(); if (!f) return; try { await o.session.upload(`${o.base}/documents/${d.id}/files`, f.uri, f.name, f.mime); list.reload(); } catch (e: any) { setMsg(e?.message ?? 'Upload failed'); } }}>{d.files.length ? 'New version' : 'Upload file'}</Button><Button onPress={() => setEdit({ ...d })}>Edit</Button>
          <Button onPress={async () => { await act('DELETE', `/documents/${d.id}`); list.reload(); }}>Delete</Button></Card.Actions></Card>); })}
    <Portal><Dialog visible={!!edit} onDismiss={() => setEdit(null)}><Dialog.Title>{edit?.id ? 'Edit document' : 'Add document'}</Dialog.Title><Dialog.ScrollArea style={{ maxHeight: 420 }}>{edit && <View style={{ paddingVertical: 8 }}>
      <TextInput label="Title" value={edit.title ?? ''} onChangeText={(v) => setEdit({ ...edit, title: v })} />
      <PickField label="Category" clearable={false} value={edit.category} onChange={(v) => setEdit({ ...edit, category: v })} options={CATS.map((c) => ({ value: c, label: c }))} />
      <DateField label="Expiry" value={edit.expiresOn} onChange={(v) => setEdit({ ...edit, expiresOn: v })} />
      <TextInput label="Remind me (days before expiry)" keyboardType="number-pad" value={String(edit.remindDaysBefore ?? 30)} onChangeText={(v) => setEdit({ ...edit, remindDaysBefore: Number(v.replace(/\D/g, '')) })} />
      <Tags label="Tags" value={edit.tags ?? []} onChange={(t) => setEdit({ ...edit, tags: t })} /><TextInput label="Notes (avoid ID numbers)" multiline value={edit.notes ?? ''} onChangeText={(v) => setEdit({ ...edit, notes: v })} /></View>}</Dialog.ScrollArea>
      <Dialog.Actions><Button onPress={() => setEdit(null)}>Cancel</Button><Button disabled={!edit?.title?.trim()} onPress={save}>Save</Button></Dialog.Actions></Dialog></Portal>
  </OnlineScreen>);
}
