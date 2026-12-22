import { Purpose } from '../../ui/kit';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, List, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet } from '../../online';
import { OnlineStory } from '../../components/OnlineStory';
import { Empty } from '../../components/ui';
import { NudgeCard } from '../../alive/parts';

export function NotificationsScreen() {
  const q = useGet<{ items: any[]; unread: number }>('/me/notifications'); const { act, banner } = useAct(); const a = async (p: string) => { await act('POST', `/me/notifications${p}`); q.reload(); };
  return (<OnlineScreen title={`Reminders${q.data?.unread ? ` (${q.data.unread})` : ''}`} actions={undefined}>{banner}
    <NudgeCard />
    <View style={{ padding: 12 }}>{(q.data?.unread ?? 0) > 0 && <Button onPress={() => a('/read-all')}>Mark all read</Button>}</View>
    {(q.data?.items ?? []).length === 0 ? <Empty text="You're all caught up." /> : q.data!.items.map((n) => <Card key={n.id} style={{ marginHorizontal: 12, marginBottom: 8, opacity: n.readAt ? 0.55 : 1 }}><Card.Title title={n.title} subtitle={`${n.kind === 'event_reminder' ? 'Event' : 'Task'} · ${new Date(n.fireAt).toLocaleString()}`} /><Card.Content>{n.body ? <Text>{n.body}</Text> : null}</Card.Content>
      {!n.readAt && <Card.Actions><Button onPress={() => a(`/${n.id}/read`)}>Done</Button><Button onPress={() => a(`/${n.id}/snooze?minutes=10`)}>Snooze 10m</Button><Button onPress={() => a(`/${n.id}/snooze?minutes=60`)}>1h</Button></Card.Actions>}</Card>)}
  </OnlineScreen>);
}

const TYPE_ROUTE: Record<string, string> = { task: 'TaskEdit', note: 'NoteEdit', goal: 'GoalEdit', habit: 'HabitEdit' };
export function SearchScreen() {
  const nav = useNavigation<any>(); const [q, setQ] = useState(''); const hits = useGet<any[]>(q.trim().length >= 2 ? `/search?q=${encodeURIComponent(q.trim())}&limit=30` : null, [q]); const [pick, setPick] = useState<any>(null);
  return (<OnlineScreen title="Search everything"><View style={{ padding: 12 }}><TextInput label="Search tasks, notes, goals, projects, people, journal…" autoFocus value={q} onChangeText={setQ} /></View>
    {(hits.data ?? []).map((h) => <List.Item key={h.type + h.id} title={h.title} description={h.snippet ? `${h.type} · ${h.snippet}` : h.type} onPress={() => (TYPE_ROUTE[h.type] && !pick ? setPick(h) : setPick(h))} />)}
    {pick && <Card style={{ margin: 12 }}><Card.Title title={pick.title} subtitle={pick.type} /><Card.Content><OnlineStory type={pick.type} id={pick.id} /></Card.Content><Card.Actions>{TYPE_ROUTE[pick.type] ? <Button onPress={() => nav.navigate(TYPE_ROUTE[pick.type], { id: pick.id })}>Open</Button> : null}<Button onPress={() => setPick(null)}>Close</Button></Card.Actions></Card>}
    {q.trim().length >= 2 && hits.data && hits.data.length === 0 && <Empty text="Nothing found." />}
  </OnlineScreen>);
}

export function ServerInboxScreen() {
  const q = useGet<any[]>('/inbox'); const { act, banner } = useAct(); const [edit, setEdit] = useState<string | null>(null); const [title, setTitle] = useState('');
  return (<OnlineScreen title="Inbox (server)">{banner}
    <Purpose title="A holding place for things to sort" icon="inbox-arrow-down" hue="#f97316">Anything you captured on the web app, another device or a connected tool lands here first, so nothing gets lost. Turn each item into a task, or dismiss it. Your phone's own Inbox works the same way for things captured on this phone.</Purpose>
    {(q.data ?? []).length === 0 ? <Empty text="Inbox zero." /> : q.data!.map((i) => <Card key={i.id} style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Title title={i.rawText ?? i.raw_text} subtitle={`${i.kind ?? ''} · ${i.source ?? ''}`} /><Card.Content>
      {edit === i.id && <><TextInput label="Task title" value={title} onChangeText={setTitle} /><Button mode="contained" disabled={!title.trim()} onPress={async () => { if (await act('POST', `/inbox/${i.id}/convert`, { title }, 'Converted to task')) { setEdit(null); q.reload(); } }}>Create task</Button></>}</Card.Content>
      <Card.Actions><Button onPress={() => { setEdit(i.id); setTitle(i.rawText ?? i.raw_text ?? ''); }}>To task</Button><Button onPress={async () => { await act('POST', `/inbox/${i.id}/dismiss`); q.reload(); }}>Dismiss</Button></Card.Actions></Card>)}
  </OnlineScreen>);
}
