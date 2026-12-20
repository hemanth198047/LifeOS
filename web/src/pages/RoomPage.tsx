import { useEffect, useRef, useState } from 'react';
import { ActionIcon, Alert, Badge, Button, Card, Checkbox, Group, Menu, Select, Stack, Tabs, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconTrash, IconFlag } from '@tabler/icons-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { useCompanionContext, emitCompanionEvent, noteAnswer } from '../companionBus';

type Member = { user_id: string; name: string; role: string; status: string; is_me: boolean };
type Room = { id: string; name: string; kind: string; topic?: string; objective?: string; silent: boolean; ai_enabled: boolean; starts_at?: string; status: string; my_role: string; my_status: string; join_code?: string; members: Member[]; timer?: { kind: string; seconds_left: number; running: boolean }; turns_on: boolean; current_speaker?: string; current_speaker_is_me?: boolean; message?: string };
type Msg = { id: string; kind: string; body: string; author: string; user_id: string | null; at: string };
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });
const AI = [['introduce', 'Introduce the topic'], ['objectives', 'Suggest goals'], ['discussion_questions', 'Discussion questions'], ['hint', 'Give a hint'], ['explain', 'Explain the hard part'], ['exercise', 'Group exercise'], ['clarify', 'Clear up a disagreement'], ['unresolved', 'Unanswered questions'], ['summarise', 'Summarise the session'], ['followup', 'Follow-up revision']];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function RoomPage() {
  const { id } = useParams(); useCompanionContext({ screen: 'room', entity_type: 'room', entity_id: id }); const qc = useQueryClient(); const nav = useNavigate(); const { current } = useWorkspaces(); const ws = current?.id;
  const room = useQuery({ queryKey: ['room', id], queryFn: () => api<Room>(`/me/rooms/${id}`), refetchInterval: (q) => (document.hidden ? false : q.state.data?.my_status === 'pending' ? 5000 : 4000), retry: false });
  const r = room.data; const live = r && r.my_status !== 'pending';
  const msgs = useQuery({ queryKey: ['room-msgs', id], enabled: !!live, queryFn: () => api<{ messages: Msg[] }>(`/me/rooms/${id}/messages`), refetchInterval: () => (document.hidden ? false : 3000) });
  const notes = useQuery({ queryKey: ['room-notes', id], enabled: !!live, queryFn: () => api<{ body: string; version: number }>(`/me/rooms/${id}/notes`) });
  const cards = useQuery({ queryKey: ['room-cards', id], enabled: !!live, queryFn: () => api<{ id: string; text: string; color: string; author: string }[]>(`/me/rooms/${id}/cards`), refetchInterval: () => (document.hidden ? false : 5000) });
  const goals = useQuery({ queryKey: ['room-goals', id], enabled: !!live, queryFn: () => api<{ id: string; text: string; done: boolean }[]>(`/me/rooms/${id}/goals`), refetchInterval: () => (document.hidden ? false : 8000) });
  const links = useQuery({ queryKey: ['room-links', id], enabled: !!live, queryFn: () => api<{ id: string; title: string; url: string }[]>(`/me/rooms/${id}/resources`) });
  const part = useQuery({ queryKey: ['room-part', id], enabled: !!live, queryFn: () => api<{ members: number; not_yet_spoken: number }>(`/me/rooms/${id}/participation`), refetchInterval: () => (document.hidden ? false : 10000) });
  const mod = r?.my_role === 'owner' || r?.my_role === 'moderator';
  const reports = useQuery({ queryKey: ['room-reports', id], enabled: !!live && mod, queryFn: () => api<{ id: string; reason: string; target?: string; detail?: string }[]>(`/me/rooms/${id}/reports`) });
  const inv = (k: string) => qc.invalidateQueries({ queryKey: [k, id] });
  const [text, setText] = useState(''); const [asQ, setAsQ] = useState(false); const [support, setSupport] = useState<string | null>(null); const endRef = useRef<HTMLDivElement>(null);
  const send = useMutation({ mutationFn: () => api<{ support?: string }>(`/me/rooms/${id}/messages`, 'POST', { body: text, kind: asQ ? 'question' : 'user' }), onSuccess: (d) => { setText(''); setAsQ(false); if (d.support) setSupport(d.support); inv('room-msgs'); inv('room-part'); }, onError: err });
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [msgs.data?.messages.length]);
  const delMsg = useMutation({ mutationFn: (m: string) => api(`/me/rooms/${id}/messages/${m}`, 'DELETE'), onSuccess: () => inv('room-msgs'), onError: err });
  const [aiOut, setAiOut] = useState<string | null>(null);
  const ask = useMutation({ mutationFn: (action: string) => api<{ ok: boolean; text?: string; error?: string; note?: string }>(`/me/rooms/${id}/ai`, 'POST', { action, workspace_id: ws }), onSuccess: (d) => { setAiOut(d.ok ? (d.note ?? null) : (d.error ?? 'The AI is not available')); inv('room-msgs'); }, onError: err });
  const priv = useMutation({ mutationFn: () => api<{ text: string }>(`/me/rooms/${id}/ai/private`, 'POST', { workspace_id: ws }), onError: err });
  const [nv, setNv] = useState<string | null>(null); const noteText = nv ?? notes.data?.body ?? '';
  const saveNotes = useMutation({ mutationFn: () => api(`/me/rooms/${id}/notes`, 'PUT', { body: noteText, expected_version: notes.data?.version }), onSuccess: () => { setNv(null); inv('room-notes'); notifications.show({ message: 'Notes saved' }); }, onError: (e) => { err(e); inv('room-notes'); } });
  const [card, setCard] = useState(''); const [color, setColor] = useState<string | null>('yellow');
  const addCard = useMutation({ mutationFn: () => api(`/me/rooms/${id}/cards`, 'POST', { text: card, color }), onSuccess: () => { setCard(''); inv('room-cards'); }, onError: err });
  const delCard = useMutation({ mutationFn: (c: string) => api(`/me/rooms/${id}/cards/${c}`, 'DELETE'), onSuccess: () => inv('room-cards'), onError: err });
  const [goal, setGoal] = useState('');
  const addGoal = useMutation({ mutationFn: () => api(`/me/rooms/${id}/goals`, 'POST', { text: goal }), onSuccess: () => { setGoal(''); inv('room-goals'); }, onError: err });
  const toggleGoal = useMutation({ mutationFn: (g: { id: string; done: boolean }) => api(`/me/rooms/${id}/goals/${g.id}`, 'PATCH', { done: !g.done }), onSuccess: () => inv('room-goals'), onError: err });
  const [lt, setLt] = useState(''); const [lu, setLu] = useState('');
  const addLink = useMutation({ mutationFn: () => api(`/me/rooms/${id}/resources`, 'POST', { title: lt, url: lu }), onSuccess: () => { setLt(''); setLu(''); inv('room-links'); }, onError: err });
  const doMember = useMutation({ mutationFn: (v: { uid: string; action: string }) => api(`/me/rooms/${id}/members/${v.uid}`, 'POST', { action: v.action }), onSuccess: () => inv('room'), onError: err });
  const timer = useMutation({ mutationFn: (b: Record<string, unknown>) => api(`/me/rooms/${id}/timer`, 'POST', b), onSuccess: () => inv('room'), onError: err });
  const turns = useMutation({ mutationFn: (action: string) => api(`/me/rooms/${id}/turns`, 'POST', { action }), onSuccess: () => inv('room'), onError: err });
  const patchRoom = useMutation({ mutationFn: (b: Record<string, unknown>) => api(`/me/rooms/${id}`, 'PATCH', b), onSuccess: () => inv('room'), onError: err });
  const toCal = useMutation({ mutationFn: () => api<{ note: string }>(`/workspaces/${ws}/rooms/${id}/calendar`, 'POST'), onSuccess: (d) => notifications.show({ message: d.note }), onError: err });
  const leave = useMutation({ mutationFn: () => api(`/me/rooms/${id}/leave`, 'POST'), onSuccess: () => { qc.invalidateQueries({ queryKey: ['rooms'] }); nav('/rooms'); }, onError: err });
  const [rep, setRep] = useState<{ uid?: string; mid?: string } | null>(null); const [reason, setReason] = useState<string | null>('bullying');
  const report = useMutation({ mutationFn: () => api<{ message: string }>(`/me/rooms/${id}/reports`, 'POST', { reason, target_user_id: rep?.uid, message_id: rep?.mid }), onSuccess: (d) => { setRep(null); notifications.show({ message: d.message }); inv('room-reports'); }, onError: err });
  const block = useMutation({ mutationFn: (uid: string) => api('/me/blocks', 'POST', { user_id: uid }), onSuccess: () => { notifications.show({ message: 'Blocked' }); inv('room'); inv('room-msgs'); }, onError: err });
  const [, tick] = useState(0); useEffect(() => { if (!r?.timer?.running) return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [r?.timer?.running]);

  if (room.isError) return <Alert color="red">This room does not exist, or you are not in it. <Link to="/rooms">Back to rooms</Link></Alert>;
  if (!r) return null;
  if (r.my_status === 'pending') return <Stack><Title order={2}>{r.name}</Title><Alert color="blue">{r.message}</Alert><Text component={Link} to="/rooms" td="underline">Back to rooms</Text></Stack>;
  const closed = r.status === 'closed'; const muted = r.my_status === 'muted';
  return (
    <Stack maw={1000}>
      <Group justify="space-between"><div><Title order={2}>{r.name}</Title><Text c="dimmed" size="sm">{[r.topic, r.objective].filter(Boolean).join(' · ')}</Text></div>
        <Group gap={6}>{r.silent && <Badge variant="default">silent</Badge>}{closed && <Badge variant="default">closed</Badge>}{muted && <Badge variant="default">you are muted</Badge>}{r.starts_at && <Button size="xs" variant="default" onClick={() => toCal.mutate()}>Add to my calendar</Button>}<Button size="xs" variant="default" onClick={() => leave.mutate()} disabled={r.my_role === 'owner'}>Leave</Button></Group></Group>
      {mod && r.join_code && <Card withBorder><Group justify="space-between"><Text size="sm">Invite code: <b>{r.join_code}</b>. Share it only with people you trust. Link: {window.location.origin}/rooms?code={r.join_code}</Text><Button size="xs" variant="default" onClick={() => patchRoom.mutate({ new_code: true })}>New code</Button></Group></Card>}
      {r.timer && <Card withBorder><Group justify="space-between"><Text>{r.timer.kind === 'focus' ? 'Focus time' : 'Break'}: <b aria-live="off">{r.timer.running ? mmss(Math.max(0, r.timer.seconds_left - 0)) : 'finished'}</b></Text>{mod && <Button size="xs" variant="default" onClick={() => timer.mutate({ stop: true })}>Stop timer</Button>}</Group></Card>}
      {mod && <Group gap="xs">{[['focus', 25, 'Start 25 min focus'], ['break', 5, 'Start 5 min break']].map(([k, m, l]) => <Button key={String(k)} size="xs" variant="light" onClick={() => timer.mutate({ minutes: m, kind: k })}>{String(l)}</Button>)}
        <Button size="xs" variant="light" onClick={() => turns.mutate(r.turns_on ? 'stop' : 'start')}>{r.turns_on ? 'Stop turns' : 'Start turn-taking'}</Button>{r.turns_on && <Button size="xs" variant="light" onClick={() => turns.mutate('next')}>Next speaker</Button>}
        <Button size="xs" variant="light" onClick={() => patchRoom.mutate({ silent: !r.silent })}>{r.silent ? 'Turn silent mode off' : 'Turn silent mode on'}</Button>{r.my_role === 'owner' && <Button size="xs" variant="light" color="gray" onClick={() => patchRoom.mutate({ status: closed ? 'open' : 'closed' })}>{closed ? 'Reopen room' : 'Close room'}</Button>}</Group>}
      {r.turns_on && r.current_speaker && <Alert color="blue" aria-live="polite">{r.current_speaker_is_me ? 'It is your turn to share. You can also pass.' : `It is ${r.current_speaker}'s turn to share.`}</Alert>}
      {part.data && part.data.not_yet_spoken > 0 && !r.silent && <Text size="xs" c="dimmed">{part.data.not_yet_spoken} of {part.data.members} have not spoken yet. Quiet is fine, and listening counts.</Text>}
      <Tabs defaultValue="chat">
        <Tabs.List><Tabs.Tab value="chat">Chat</Tabs.Tab><Tabs.Tab value="notes">Notes</Tabs.Tab><Tabs.Tab value="board">Board</Tabs.Tab><Tabs.Tab value="plan">Goals and links</Tabs.Tab><Tabs.Tab value="people">People</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="chat" pt="md"><Stack>
          {support && <Alert color="red" title="You matter" withCloseButton onClose={() => setSupport(null)}><Text style={{ whiteSpace: 'pre-wrap' }}>{support}</Text></Alert>}
          <Card withBorder style={{ maxHeight: 360, overflowY: 'auto' }} role="log" aria-label="Chat messages"><Stack gap={6}>
            {msgs.data?.messages.length === 0 && <Text c="dimmed" size="sm">No messages yet.</Text>}
            {msgs.data?.messages.map((m) => (
              <Group key={m.id} gap={6} wrap="nowrap" align="flex-start" justify="space-between"><Text size="sm" c={m.kind === 'system' ? 'dimmed' : undefined} fs={m.kind === 'system' ? 'italic' : undefined}>
                <b>{m.author}{m.kind === 'ai' ? ' (AI)' : ''}:</b> {m.kind === 'question' ? '(question) ' : ''}<span style={{ whiteSpace: 'pre-wrap' }}>{m.body}</span></Text>
                {m.kind !== 'system' && <Group gap={2} wrap="nowrap">{m.user_id && <ActionIcon size="sm" variant="subtle" aria-label={`Report message from ${m.author}`} onClick={() => setRep({ uid: m.user_id!, mid: m.id })}><IconFlag size={14} /></ActionIcon>}{mod && <ActionIcon size="sm" variant="subtle" color="red" aria-label={`Remove message from ${m.author}`} onClick={() => delMsg.mutate(m.id)}><IconTrash size={14} /></ActionIcon>}</Group>}</Group>))}
            <div ref={endRef} /></Stack></Card>
          {r.silent && !mod ? <Alert color="gray">Silent room: chat is off. Use the notes and board.</Alert> : <form onSubmit={(e) => { e.preventDefault(); if (text.trim() && !closed) send.mutate(); }}><Stack gap="xs"><Textarea aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.currentTarget.value)} maxLength={1000} autosize minRows={1} maxRows={4} disabled={closed || muted} />
            <Group justify="space-between"><Checkbox label="This is a question" checked={asQ} onChange={(e) => setAsQ(e.currentTarget.checked)} /><Button type="submit" loading={send.isPending} disabled={!text.trim() || closed || muted}>Send</Button></Group></Stack></form>}
          {r.ai_enabled && !r.silent && !closed && <Group gap="xs"><Menu><Menu.Target><Button size="xs" variant="light" loading={ask.isPending}>Ask the AI helper</Button></Menu.Target><Menu.Dropdown>{AI.map(([a, l]) => <Menu.Item key={a} onClick={() => ask.mutate(a)}>{l}</Menu.Item>)}</Menu.Dropdown></Menu>
            <Button size="xs" variant="subtle" loading={priv.isPending} onClick={() => priv.mutate()}>Private practice idea (only you see it)</Button></Group>}
          {aiOut && <Text size="xs" c="dimmed">{aiOut}</Text>}
          {priv.data && <Alert color="gray" title="Only you can see this" withCloseButton onClose={() => priv.reset()}>{priv.data.text}</Alert>}
        </Stack></Tabs.Panel>

        <Tabs.Panel value="notes" pt="md"><Stack><Textarea label="Shared notes" description="Everyone in the room can edit. If someone saves first, you will be told and can copy your changes across." value={noteText} onChange={(e) => setNv(e.currentTarget.value)} autosize minRows={8} maxLength={20000} disabled={closed || muted} />
          <Group><Button onClick={() => saveNotes.mutate()} loading={saveNotes.isPending} disabled={nv === null || closed || muted}>Save notes</Button>{nv !== null && notes.data && nv !== notes.data.body && <Text size="xs" c="dimmed">You have unsaved changes.</Text>}</Group></Stack></Tabs.Panel>

        <Tabs.Panel value="board" pt="md"><Stack>
          <Group align="flex-end"><TextInput label="Add a sticky note" value={card} onChange={(e) => setCard(e.currentTarget.value)} maxLength={280} style={{ flex: 1 }} disabled={closed || muted} /><Select aria-label="Colour" data={['yellow', 'blue', 'green', 'pink']} value={color} onChange={setColor} allowDeselect={false} w={110} /><Button disabled={!card.trim() || closed || muted} onClick={() => addCard.mutate()}>Add</Button></Group>
          <Group align="stretch">{cards.data?.map((c) => <Card key={c.id} withBorder w={200} style={{ background: `var(--mantine-color-${c.color === 'yellow' ? 'yellow' : c.color}-0)`, color: '#1a1b1e' }}><Text size="sm">{c.text}</Text><Group justify="space-between" mt={6}><Text size="xs" c="dark.4">{c.author}</Text><ActionIcon size="sm" variant="subtle" color="dark" aria-label={`Remove note: ${c.text.slice(0, 30)}`} onClick={() => delCard.mutate(c.id)}><IconTrash size={14} /></ActionIcon></Group></Card>)}</Group>
          {cards.data?.length === 0 && <Text c="dimmed" size="sm">The board is empty.</Text>}</Stack></Tabs.Panel>

        <Tabs.Panel value="plan" pt="md"><Stack>
          <Card withBorder><Stack gap="xs"><Title order={4}>Group goals</Title>{goals.data?.map((g) => <Checkbox key={g.id} label={g.text} checked={g.done} onChange={() => toggleGoal.mutate(g)} />)}
            <Group align="flex-end"><TextInput aria-label="New goal" placeholder="Add a goal" value={goal} onChange={(e) => setGoal(e.currentTarget.value)} maxLength={200} style={{ flex: 1 }} /><Button disabled={!goal.trim()} onClick={() => addGoal.mutate()}>Add goal</Button></Group></Stack></Card>
          <Card withBorder><Stack gap="xs"><Title order={4}>Shared links</Title>{links.data?.map((l) => <Text key={l.id} size="sm"><a href={l.url} target="_blank" rel="noopener noreferrer">{l.title}</a></Text>)}
            <Group align="flex-end"><TextInput aria-label="Link title" placeholder="Title" value={lt} onChange={(e) => setLt(e.currentTarget.value)} /><TextInput aria-label="Link address" placeholder="https://" value={lu} onChange={(e) => setLu(e.currentTarget.value)} style={{ flex: 1 }} /><Button disabled={!lt || !lu} onClick={() => addLink.mutate()}>Share link</Button></Group>
            <Text size="xs" c="dimmed">Links are not opened by us. Only open links from people you know.</Text></Stack></Card></Stack></Tabs.Panel>

        <Tabs.Panel value="people" pt="md"><Stack>
          {r.members.map((m) => <Group key={m.user_id} justify="space-between"><Text>{m.name}{m.is_me ? ' (you)' : ''} <Badge variant="default" size="sm">{m.role}{m.status !== 'active' ? ` · ${m.status}` : ''}</Badge></Text>
            {!m.is_me && <Group gap={4}>{mod && m.role !== 'owner' && <>{m.status === 'pending' && <Button size="xs" onClick={() => doMember.mutate({ uid: m.user_id, action: 'approve' })}>Approve</Button>}{m.status === 'muted' ? <Button size="xs" variant="default" onClick={() => doMember.mutate({ uid: m.user_id, action: 'unmute' })}>Unmute {m.name}</Button> : m.status === 'active' && <Button size="xs" variant="default" onClick={() => doMember.mutate({ uid: m.user_id, action: 'mute' })}>Mute {m.name}</Button>}
              {r.my_role === 'owner' && m.status === 'active' && <Button size="xs" variant="default" onClick={() => doMember.mutate({ uid: m.user_id, action: m.role === 'moderator' ? 'demote' : 'promote' })}>{m.role === 'moderator' ? `Make ${m.name} a member` : `Make ${m.name} a moderator`}</Button>}<Button size="xs" color="red" variant="light" onClick={() => doMember.mutate({ uid: m.user_id, action: 'remove' })}>Remove {m.name}</Button></>}
              <Button size="xs" variant="subtle" onClick={() => setRep({ uid: m.user_id })}>Report {m.name}</Button><Button size="xs" variant="subtle" color="red" onClick={() => block.mutate(m.user_id)}>Block {m.name}</Button></Group>}</Group>)}
          {mod && <Card withBorder><Stack gap="xs"><Title order={4}>Reports</Title>{reports.data?.length === 0 && <Text size="sm" c="dimmed">No reports.</Text>}{reports.data?.map((x) => <Text key={x.id} size="sm">{x.reason}{x.target ? ` about ${x.target}` : ''}{x.detail ? `: ${x.detail}` : ''}</Text>)}</Stack></Card>}
          {rep && <Card withBorder><Stack gap="xs"><Title order={4}>Report a problem</Title><Select label="What happened?" data={[['bullying', 'Bullying or meanness'], ['unsafe', 'Something unsafe'], ['personal_info', 'Sharing personal details'], ['spam', 'Spam'], ['inappropriate', 'Not suitable'], ['other', 'Something else']].map(([value, label]) => ({ value, label }))} value={reason} onChange={setReason} allowDeselect={false} /><Group><Button onClick={() => report.mutate()} loading={report.isPending}>Send report</Button><Button variant="default" onClick={() => setRep(null)}>Cancel</Button></Group></Stack></Card>}
        </Stack></Tabs.Panel>
      </Tabs>
      {rep && <span hidden />}
    </Stack>
  );
}
