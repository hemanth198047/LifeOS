import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, ScrollView, View } from 'react-native';
import { Banner, Button, Checkbox, Chip, IconButton, Menu, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Tabbed } from '../../components/ui';

type Room = { id: string; name: string; kind: string; topic?: string; status: string; role: string; my_status: string; members: number; silent: boolean };
type Member = { user_id: string; name: string; role: string; status: string; is_me: boolean };
type RoomD = { id: string; name: string; kind: string; topic?: string; objective?: string; silent: boolean; ai_enabled: boolean; starts_at?: string; status: string; my_role: string; my_status: string; join_code?: string; members: Member[]; timer?: { kind: string; seconds_left: number; running: boolean }; turns_on: boolean; current_speaker?: string; current_speaker_is_me?: boolean; message?: string };
type Msg = { id: string; kind: string; body: string; author: string; user_id: string | null; at: string };
export const KINDS: [string, string][] = [['group', 'Group study'], ['individual', 'Study on my own'], ['ai_costudent', 'With an AI study buddy'], ['ai_teacher', 'With an AI teacher'], ['revision', 'Guided revision'], ['exam', 'Exam preparation'], ['focus', 'Focus room'], ['discussion', 'Discussion'], ['problem', 'Problem solving']];
const AI: [string, string][] = [['introduce', 'Introduce the topic'], ['objectives', 'Suggest goals'], ['discussion_questions', 'Discussion questions'], ['hint', 'Give a hint'], ['explain', 'Explain the hard part'], ['exercise', 'Group exercise'], ['clarify', 'Clear up a disagreement'], ['unresolved', 'Unanswered questions'], ['summarise', 'Summarise the session'], ['followup', 'Follow-up revision']];
const REPORT: [string, string][] = [['bullying', 'Bullying or meanness'], ['unsafe', 'Something unsafe'], ['personal_info', 'Sharing personal details'], ['spam', 'Spam'], ['inappropriate', 'Not suitable'], ['other', 'Something else']];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 4, opacity: 0.85 }}>{children}</Text>;
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>{children}</View>;
const CARD: Record<string, string> = { yellow: '#FEF08A', blue: '#BFDBFE', green: '#BBF7D0', pink: '#FBCFE8' };

/** Polls a server path while the screen is focused and the app is in the foreground (ADR-022: polling, not sockets). */
function usePoll<T>(path: string | null, ms: number) {
  const o = useOnline(); const focused = useIsFocused(); const [data, setData] = useState<T | undefined>(); const [error, setError] = useState<string | null>(null); const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => { const s = AppState.addEventListener('change', (st) => setActive(st === 'active')); return () => s.remove(); }, []);
  const load = useCallback(async () => { if (!path || !o.ready) return; try { setData(await o.send<T>('GET', path)); setError(null); } catch (e: any) { setError(e?.message ?? 'Failed'); } }, [path, o.ready, o.base]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!focused || !active || !path) return; load(); const iv = setInterval(load, ms); return () => clearInterval(iv); }, [focused, active, path, ms, load]);
  return { data, error, reload: load };
}

/* ---------------- Rooms list ---------------- */
export function RoomsMobileScreen() {
  const nav = useNavigation<any>(); const { params } = useRoute<any>(); const rooms = usePoll<Room[]>('/me/rooms', 15000); const { act, banner } = useAct();
  const [name, setName] = useState(''); const [kind, setKind] = useState('group'); const [topic, setTopic] = useState(''); const [objective, setObjective] = useState(''); const [silent, setSilent] = useState(false); const [code, setCode] = useState(params?.code ?? '');
  const create = async () => { const r = await act<{ id: string }>('POST', '/me/rooms', { name, kind, topic: topic || null, objective: objective || null, silent }); if (r?.id) { rooms.reload(); nav.navigate('Room', { id: r.id }); } };
  const join = async () => { const r = await act<{ id: string; status: string; message?: string }>('POST', '/me/rooms/join', { code }, undefined); if (r?.id) { setCode(''); rooms.reload(); nav.navigate('Room', { id: r.id }); } };
  return (
    <OnlineScreen title="Study rooms">{banner}
      <Note>Private places to study alone or with people you invite. Rooms cannot be found or browsed: someone needs the invite code. Children need the owner's approval to join.</Note>
      <Card style={{ margin: 12 }}><Card.Title title="Join with a code" /><Card.Content style={{ gap: 8 }}><TextInput mode="outlined" label="Invite code" value={code} onChangeText={setCode} maxLength={20} autoCapitalize="characters" /><Button mode="contained" disabled={!code.trim()} onPress={join}>Join</Button></Card.Content></Card>
      <Card style={{ marginHorizontal: 12 }}><Card.Title title="Start a room" /><Card.Content style={{ gap: 8 }}>
        <TextInput mode="outlined" label="Room name" value={name} onChangeText={setName} maxLength={80} />
        <Text variant="titleSmall">Type</Text><Wrap>{KINDS.map(([v, l]) => <Chip key={v} selected={kind === v} onPress={() => setKind(v)}>{l}</Chip>)}</Wrap>
        <TextInput mode="outlined" label="Topic" value={topic} onChangeText={setTopic} maxLength={200} /><TextInput mode="outlined" label="What do you want to get done?" multiline value={objective} onChangeText={setObjective} maxLength={500} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={silent} onValueChange={setSilent} accessibilityLabel="Silent room" /><Text style={{ flex: 1 }}>Silent room (no chat and no AI, just a shared timer, notes and board)</Text></View>
        <Button mode="contained" disabled={!name.trim()} onPress={create}>Create room</Button></Card.Content></Card>
      <Text variant="titleMedium" style={{ margin: 12 }}>Your rooms</Text>
      {rooms.data?.length === 0 ? <Note>No rooms yet.</Note> : null}
      {rooms.data?.map((r) => <Card key={r.id} style={{ marginHorizontal: 12, marginBottom: 8 }} onPress={() => nav.navigate('Room', { id: r.id })}><Card.Content>
        <Text variant="titleSmall">{r.name}</Text><Text variant="bodySmall">{[KINDS.find(([v]) => v === r.kind)?.[1], r.topic, `${r.members} in the room`].filter(Boolean).join(' · ')}</Text>
        <Wrap>{r.status === 'closed' ? <Chip compact>closed</Chip> : null}{r.my_status === 'pending' ? <Chip compact>waiting for approval</Chip> : null}{r.silent ? <Chip compact>silent</Chip> : null}</Wrap></Card.Content></Card>)}
    </OnlineScreen>
  );
}

/* ---------------- One room ---------------- */
export function RoomMobileScreen() {
  const { params } = useRoute<any>(); const nav = useNavigation<any>(); const id = params.id; const o = useOnline(); const { act, banner } = useAct();
  const room = usePoll<RoomD>(`/me/rooms/${id}`, 4000); const r = room.data; const live = !!r && r.my_status !== 'pending'; const mod = r?.my_role === 'owner' || r?.my_role === 'moderator';
  const msgs = usePoll<{ messages: Msg[] }>(live ? `/me/rooms/${id}/messages` : null, 3000); const notes = useGet<{ body: string; version: number }>(live ? `/me/rooms/${id}/notes` : null);
  const cards = usePoll<{ id: string; text: string; color: string; author: string }[]>(live ? `/me/rooms/${id}/cards` : null, 5000); const goals = usePoll<{ id: string; text: string; done: boolean }[]>(live ? `/me/rooms/${id}/goals` : null, 8000);
  const links = useGet<{ id: string; title: string; url: string }[]>(live ? `/me/rooms/${id}/resources` : null); const part = usePoll<{ members: number; not_yet_spoken: number }>(live ? `/me/rooms/${id}/participation` : null, 10000);
  const reports = useGet<{ id: string; reason: string; target?: string; detail?: string }[]>(live && mod ? `/me/rooms/${id}/reports` : null);
  const [text, setText] = useState(''); const [asQ, setAsQ] = useState(false); const [support, setSupport] = useState<string | null>(null); const [aiOut, setAiOut] = useState<string | null>(null); const [priv, setPriv] = useState<string | null>(null); const [aiMenu, setAiMenu] = useState(false); const [aiBusy, setAiBusy] = useState(false);
  const [nv, setNv] = useState<string | null>(null); const [card, setCard] = useState(''); const [color, setColor] = useState('yellow'); const [goal, setGoal] = useState(''); const [lt, setLt] = useState(''); const [lu, setLu] = useState('');
  const [rep, setRep] = useState<{ uid?: string; mid?: string } | null>(null); const [reason, setReason] = useState('bullying'); const [, tick] = useState(0); const scroll = useRef<any>(null);
  useEffect(() => { if (!r?.timer?.running) return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [r?.timer?.running]);
  useEffect(() => { scroll.current?.scrollToEnd?.({ animated: false }); }, [msgs.data?.messages.length]);
  const post = async (m: string, p: string, b?: any, ok?: string) => act('POST', p, b, ok); const R = `/me/rooms/${id}`;
  const send = async () => { const d = await post('POST', `${R}/messages`, { body: text, kind: asQ ? 'question' : 'user' }); if (d) { setText(''); setAsQ(false); if (d.support) setSupport(d.support); msgs.reload(); part.reload(); } };
  const ask = async (action: string) => { setAiMenu(false); setAiBusy(true); const d = await act<any>('POST', `${R}/ai`, { action, workspace_id: o.ws }); setAiBusy(false); if (d) { setAiOut(d.ok ? (d.note ?? null) : (d.error ?? 'The AI is not available')); msgs.reload(); } };
  const doPriv = async () => { const d = await act<{ text: string }>('POST', `${R}/ai/private`, { workspace_id: o.ws }); if (d) setPriv(d.text); };
  const saveNotes = async () => { const d = await act('PUT', `${R}/notes`, { body: nv ?? notes.data?.body ?? '', expected_version: notes.data?.version }, 'Notes saved'); if (d) setNv(null); notes.reload(); };
  const member = async (uid: string, action: string) => { await act('POST', `${R}/members/${uid}`, { action }); room.reload(); };
  const timer = async (b: any) => { await act('POST', `${R}/timer`, b); room.reload(); }; const turns = async (action: string) => { await act('POST', `${R}/turns`, { action }); room.reload(); }; const patchRoom = async (b: any) => { await act('PATCH', R, b); room.reload(); };
  const toCal = async () => { await act('POST', `/rooms/${id}/calendar`); };
  const leave = () => Alert.alert('Leave room', 'Leave this room?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: async () => { if (await act('POST', `${R}/leave`)) nav.goBack(); } }]);
  const report = async () => { const d = await act<{ message: string }>('POST', `${R}/reports`, { reason, target_user_id: rep?.uid, message_id: rep?.mid }, 'Report sent'); if (d) { setRep(null); reports.reload(); } };
  const block = async (uid: string) => { await act('POST', '/me/blocks', { user_id: uid }, 'Blocked'); room.reload(); msgs.reload(); };
  if (room.error && !r) return <OnlineScreen title="Room"><Note>This room does not exist, or you are not in it.</Note><Button onPress={() => nav.goBack()}>Back to rooms</Button></OnlineScreen>;
  if (!r) return <OnlineScreen title="Room"><Note>Loading…</Note></OnlineScreen>;
  if (r.my_status === 'pending') return <OnlineScreen title={r.name}><Note>{r.message ?? 'Waiting for the owner to approve you.'}</Note><Button onPress={() => nav.goBack()}>Back to rooms</Button></OnlineScreen>;
  const closed = r.status === 'closed'; const muted = r.my_status === 'muted'; const noteText = nv ?? notes.data?.body ?? '';
  return (
    <OnlineScreen title={r.name}>{banner}
      <Note>{[r.topic, r.objective].filter(Boolean).join(' · ')}</Note>
      <View style={{ paddingHorizontal: 12 }}><Wrap>{r.silent ? <Chip compact>silent</Chip> : null}{closed ? <Chip compact>closed</Chip> : null}{muted ? <Chip compact>you are muted</Chip> : null}
        {r.starts_at ? <Button compact mode="outlined" onPress={toCal}>Add to my calendar</Button> : null}<Button compact mode="outlined" disabled={r.my_role === 'owner'} onPress={leave}>Leave</Button></Wrap></View>
      {mod && r.join_code ? <Card style={{ margin: 12 }}><Card.Content><Text>Invite code: <Text style={{ fontWeight: 'bold' }} selectable>{r.join_code}</Text>. Share it only with people you trust.</Text><Button compact onPress={() => patchRoom({ new_code: true })}>New code</Button></Card.Content></Card> : null}
      {r.timer ? <Card style={{ marginHorizontal: 12 }}><Card.Content style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text>{r.timer.kind === 'focus' ? 'Focus time' : 'Break'}: <Text style={{ fontWeight: 'bold' }}>{r.timer.running ? mmss(Math.max(0, r.timer.seconds_left)) : 'finished'}</Text></Text>{mod ? <Button compact onPress={() => timer({ stop: true })}>Stop timer</Button> : null}</Card.Content></Card> : null}
      {mod && <View style={{ padding: 12 }}><Wrap><Button compact mode="outlined" onPress={() => timer({ minutes: 25, kind: 'focus' })}>Start 25 min focus</Button><Button compact mode="outlined" onPress={() => timer({ minutes: 5, kind: 'break' })}>Start 5 min break</Button>
        <Button compact mode="outlined" onPress={() => turns(r.turns_on ? 'stop' : 'start')}>{r.turns_on ? 'Stop turns' : 'Start turn-taking'}</Button>{r.turns_on ? <Button compact mode="outlined" onPress={() => turns('next')}>Next speaker</Button> : null}
        <Button compact mode="outlined" onPress={() => patchRoom({ silent: !r.silent })}>{r.silent ? 'Turn silent mode off' : 'Turn silent mode on'}</Button>{r.my_role === 'owner' ? <Button compact mode="outlined" onPress={() => patchRoom({ status: closed ? 'open' : 'closed' })}>{closed ? 'Reopen room' : 'Close room'}</Button> : null}</Wrap></View>}
      {r.turns_on && r.current_speaker ? <Banner visible>{r.current_speaker_is_me ? 'It is your turn to share. You can also pass.' : `It is ${r.current_speaker}'s turn to share.`}</Banner> : null}
      {part.data && part.data.not_yet_spoken > 0 && !r.silent ? <Note>{part.data.not_yet_spoken} of {part.data.members} have not spoken yet. Quiet is fine, and listening counts.</Note> : null}
      <Tabbed tabs={[
        { key: 'chat', label: 'Chat', render: () => <View style={{ gap: 6 }}>
          {support ? <Card style={{ marginHorizontal: 12 }}><Card.Content><Text variant="titleSmall">You matter</Text><Text>{support}</Text><Button compact onPress={() => setSupport(null)}>Close</Button></Card.Content></Card> : null}
          <Card style={{ marginHorizontal: 12 }}><ScrollView ref={scroll} style={{ maxHeight: 340 }} nestedScrollEnabled contentContainerStyle={{ padding: 10, gap: 6 }} accessibilityLabel="Chat messages" accessibilityLiveRegion="polite">
            {msgs.data?.messages.length === 0 ? <Text variant="bodySmall">No messages yet.</Text> : null}
            {msgs.data?.messages.map((m) => <View key={m.id} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
              <Text style={{ flex: 1, fontStyle: m.kind === 'system' ? 'italic' : 'normal' }}><Text style={{ fontWeight: 'bold' }}>{m.author}{m.kind === 'ai' ? ' (AI)' : ''}: </Text>{m.kind === 'question' ? '(question) ' : ''}{m.body}</Text>
              {m.kind !== 'system' && m.user_id ? <IconButton size={16} icon="flag-outline" accessibilityLabel={`Report message from ${m.author}`} onPress={() => setRep({ uid: m.user_id!, mid: m.id })} /> : null}
              {m.kind !== 'system' && mod ? <IconButton size={16} icon="delete-outline" accessibilityLabel={`Remove message from ${m.author}`} onPress={async () => { await act('DELETE', `${R}/messages/${m.id}`); msgs.reload(); }} /> : null}</View>)}</ScrollView></Card>
          {r.silent && !mod ? <Note>Silent room: chat is off. Use the notes and board.</Note> : <View style={{ marginHorizontal: 12, gap: 6 }}>
            <TextInput mode="outlined" dense multiline label="Message" placeholder="Write a message" value={text} onChangeText={setText} maxLength={1000} disabled={closed || muted} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={asQ ? 'checked' : 'unchecked'} onPress={() => setAsQ(!asQ)} /><Text>This is a question</Text></View><Button mode="contained" disabled={!text.trim() || closed || muted} onPress={send}>Send</Button></View></View>}
          {r.ai_enabled && !r.silent && !closed ? <View style={{ marginHorizontal: 12 }}><Wrap><Menu visible={aiMenu} onDismiss={() => setAiMenu(false)} anchor={<Button compact mode="outlined" loading={aiBusy} onPress={() => setAiMenu(true)}>Ask the AI helper</Button>}>{AI.map(([a, l]) => <Menu.Item key={a} title={l} onPress={() => ask(a)} />)}</Menu>
            <Button compact onPress={doPriv}>Private practice idea (only you see it)</Button></Wrap></View> : null}
          {aiOut ? <Note>{aiOut}</Note> : null}
          {priv ? <Card style={{ marginHorizontal: 12 }}><Card.Content><Text variant="titleSmall">Only you can see this</Text><Text>{priv}</Text><Button compact onPress={() => setPriv(null)}>Close</Button></Card.Content></Card> : null}</View> },
        { key: 'notes', label: 'Notes', render: () => <View style={{ margin: 12, gap: 8 }}>
          <Text variant="bodySmall">Shared notes. Everyone in the room can edit. If someone saves first, you will be told and can copy your changes across.</Text>
          <TextInput mode="outlined" multiline numberOfLines={10} value={noteText} onChangeText={setNv} maxLength={20000} editable={!closed && !muted} accessibilityLabel="Shared notes" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Button mode="contained" disabled={nv === null || closed || muted} onPress={saveNotes}>Save notes</Button>{nv !== null && notes.data && nv !== notes.data.body ? <Text variant="bodySmall">You have unsaved changes.</Text> : null}</View></View> },
        { key: 'board', label: 'Board', render: () => <View style={{ margin: 12, gap: 8 }}>
          <TextInput mode="outlined" dense label="Add a sticky note" value={card} onChangeText={setCard} maxLength={280} disabled={closed || muted} />
          <Wrap>{Object.keys(CARD).map((c) => <Chip key={c} selected={color === c} onPress={() => setColor(c)} style={{ backgroundColor: CARD[c] }} textStyle={{ color: '#1a1b1e' }}>{c}</Chip>)}<Button mode="contained" disabled={!card.trim() || closed || muted} onPress={async () => { if (await act('POST', `${R}/cards`, { text: card, color })) { setCard(''); cards.reload(); } }}>Add</Button></Wrap>
          <Wrap>{cards.data?.map((c) => <View key={c.id} style={{ backgroundColor: CARD[c.color] ?? CARD.yellow, padding: 10, borderRadius: 6, width: 160 }}><Text style={{ color: '#1a1b1e' }}>{c.text}</Text><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text variant="labelSmall" style={{ color: '#333' }}>{c.author}</Text><IconButton size={14} icon="delete-outline" iconColor="#1a1b1e" accessibilityLabel={`Remove note: ${c.text.slice(0, 30)}`} onPress={async () => { await act('DELETE', `${R}/cards/${c.id}`); cards.reload(); }} /></View></View>)}</Wrap>
          {cards.data?.length === 0 ? <Text variant="bodySmall">The board is empty.</Text> : null}</View> },
        { key: 'plan', label: 'Goals and links', render: () => <View>
          <Card style={{ margin: 12 }}><Card.Title title="Group goals" /><Card.Content style={{ gap: 4 }}>{goals.data?.map((g) => <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={g.done ? 'checked' : 'unchecked'} onPress={async () => { await act('PATCH', `${R}/goals/${g.id}`, { done: !g.done }); goals.reload(); }} /><Text style={{ flex: 1 }}>{g.text}</Text></View>)}
            <TextInput mode="outlined" dense label="Add a goal" value={goal} onChangeText={setGoal} maxLength={200} /><Button mode="contained" disabled={!goal.trim()} onPress={async () => { if (await act('POST', `${R}/goals`, { text: goal })) { setGoal(''); goals.reload(); } }}>Add goal</Button></Card.Content></Card>
          <Card style={{ marginHorizontal: 12 }}><Card.Title title="Shared links" /><Card.Content style={{ gap: 6 }}>{links.data?.map((l) => <Text key={l.id} style={{ textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => Alert.alert('Open link?', `${l.url}\n\nLinks are not checked by us. Only open links from people you know.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Open', onPress: () => Linking.openURL(l.url) }])}>{l.title}</Text>)}
            <TextInput mode="outlined" dense label="Link title" value={lt} onChangeText={setLt} /><TextInput mode="outlined" dense label="Link address" placeholder="https://" autoCapitalize="none" keyboardType="url" value={lu} onChangeText={setLu} />
            <Button mode="contained" disabled={!lt || !lu} onPress={async () => { if (await act('POST', `${R}/resources`, { title: lt, url: lu })) { setLt(''); setLu(''); links.reload(); } }}>Share link</Button><Text variant="bodySmall">Links are not opened by us. Only open links from people you know.</Text></Card.Content></Card></View> },
        { key: 'people', label: 'People', render: () => <View style={{ margin: 12, gap: 8 }}>
          {r.members.map((m) => <Card key={m.user_id}><Card.Content style={{ gap: 4 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text variant="titleSmall">{m.name}{m.is_me ? ' (you)' : ''}</Text><Chip compact>{m.role}{m.status !== 'active' ? ` · ${m.status}` : ''}</Chip></View>
            {!m.is_me && <Wrap>{mod && m.role !== 'owner' ? <>{m.status === 'pending' ? <Button compact mode="contained" onPress={() => member(m.user_id, 'approve')}>Approve</Button> : null}
              {m.status === 'muted' ? <Button compact mode="outlined" onPress={() => member(m.user_id, 'unmute')}>Unmute {m.name}</Button> : m.status === 'active' ? <Button compact mode="outlined" onPress={() => member(m.user_id, 'mute')}>Mute {m.name}</Button> : null}
              {r.my_role === 'owner' && m.status === 'active' ? <Button compact mode="outlined" onPress={() => member(m.user_id, m.role === 'moderator' ? 'demote' : 'promote')}>{m.role === 'moderator' ? `Make ${m.name} a member` : `Make ${m.name} a moderator`}</Button> : null}
              <Button compact textColor="#B91C1C" onPress={() => Alert.alert('Remove', `Remove ${m.name} from the room?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => member(m.user_id, 'remove') }])}>Remove {m.name}</Button></> : null}
              <Button compact onPress={() => setRep({ uid: m.user_id })}>Report {m.name}</Button><Button compact textColor="#B91C1C" onPress={() => block(m.user_id)}>Block {m.name}</Button></Wrap>}</Card.Content></Card>)}
          {mod ? <Card><Card.Title title="Reports" /><Card.Content>{reports.data?.length === 0 ? <Text variant="bodySmall">No reports.</Text> : null}{reports.data?.map((x) => <Text key={x.id}>{x.reason}{x.target ? ` about ${x.target}` : ''}{x.detail ? `: ${x.detail}` : ''}</Text>)}</Card.Content></Card> : null}
        </View> },
      ]} />
      {rep ? <Card style={{ margin: 12 }}><Card.Title title="Report a problem" /><Card.Content style={{ gap: 8 }}><Text variant="titleSmall">What happened?</Text><Wrap>{REPORT.map(([v, l]) => <Chip key={v} selected={reason === v} onPress={() => setReason(v)}>{l}</Chip>)}</Wrap><Wrap><Button mode="contained" onPress={report}>Send report</Button><Button onPress={() => setRep(null)}>Cancel</Button></Wrap></Card.Content></Card> : null}
    </OnlineScreen>
  );
}
