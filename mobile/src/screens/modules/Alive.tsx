import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Checkbox, Chip, List, Switch, Text, TextInput } from 'react-native-paper';
import { useNavigation, useRoute } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Tabbed } from '../../components/ui';

/** ALIVE on the phone. These screens talk to the server, so they need a connection. Nothing here is stored offline. */
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 6, opacity: 0.8 }}>{children}</Text>;

/* ---------------- Study today ---------------- */
export function StudyTodayScreen() {
  const plan = useGet<{ today: any[]; tomorrow: any[] }>('/me/study-plans/today'); const nudges = useGet<{ nudges: any[] }>('/nudges'); const tips = useGet<{ tips: any[] }>('/tips'); const { act, banner } = useAct();
  const set = async (id: string, status: string) => { await act('PATCH', `/me/study-plans/items/${id}`, { status }); plan.reload(); };
  const row = (i: any) => <List.Item key={i.id} title={i.title} description={`${i.minutes} min · ${i.kind}${i.status !== 'planned' ? ' · ' + i.status : ''}`} right={() => i.status === 'planned' ? <View style={{ flexDirection: 'row' }}><Button compact onPress={() => set(i.id, 'done')} accessibilityLabel={`Mark ${i.title} done`}>Done</Button><Button compact onPress={() => set(i.id, 'skipped')} accessibilityLabel={`Skip ${i.title}`}>Skip</Button></View> : null} />;
  return (<OnlineScreen title="Study today">{banner}<Note>Needs a connection. Your plan is made on the web app or here once you have a curriculum.</Note>
    {(nudges.data?.nudges ?? []).map((n) => <Card key={n.kind} style={{ margin: 12 }}><Card.Content><Text>{n.text}</Text></Card.Content></Card>)}
    <List.Subheader>Today</List.Subheader>{plan.data?.today.length ? plan.data.today.map(row) : <Text style={{ marginHorizontal: 16 }}>Nothing planned for today.</Text>}
    {!!plan.data?.tomorrow.length && <><List.Subheader>Tomorrow</List.Subheader>{plan.data.tomorrow.map(row)}</>}
    {tips.data?.tips?.[0] && <Note>Tip: {tips.data.tips[0].text}</Note>}</OnlineScreen>);
}

/* ---------------- Insights and support ---------------- */
const KINDS: [string, string][] = [['setback', 'I had a setback'], ['overwhelmed', 'I feel overwhelmed'], ['low_motivation', 'I have no motivation'], ['exam_anxiety', 'Nervous about an exam'], ['comparison', 'Comparing myself to others'], ['goal_recovery', 'I missed a goal']];
export function InsightsScreen() {
  const o = useOnline(); const [period, setPeriod] = useState('week'); const scores = useGet<any>(`/scores?period=${period}`, [period]); const { act, banner } = useAct(); const [sup, setSup] = useState<any>(null);
  const help = async (kind: string) => setSup(await act('POST', '/resilience', { kind }));
  return (<OnlineScreen title="Insights">{banner}
    <Tabbed tabs={[{ key: 'scores', label: 'How it is going', render: () => (<View>
      <View style={{ flexDirection: 'row', gap: 8, margin: 12 }}>{[['today', 'Today'], ['week', '7 days'], ['month', '30 days']].map(([k, l]) => <Chip key={k} selected={period === k} onPress={() => setPeriod(k)}>{l}</Chip>)}</View>
      {scores.data?.mode === 'off' && <Note>{scores.data.note}</Note>}
      {scores.data?.dimensions?.map((d: any) => <Card key={d.id} style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Content><Text variant="titleSmall">{d.label}: {scores.data.mode === 'numeric' && d.score != null ? `${d.score}/100` : d.summary}</Text>
        {d.status === 'insufficient_data' && <Text variant="bodySmall">Not enough recorded activity yet. That is not a low score.</Text>}<Text variant="bodySmall" style={{ opacity: 0.8 }}>How: {d.formula}</Text></Card.Content></Card>)}
      <Note>Numbers or words only can be chosen in the web app's Insights settings. Rest days are never counted against you.</Note></View>) }, { key: 'support', label: 'When it feels hard', render: () => (<View>
      <Note>This is general guidance, not therapy. If you feel unsafe, contact a local emergency number or crisis line, or tell a trusted adult now.</Note>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, margin: 12 }}>{KINDS.map(([k, l]) => <Chip key={k} onPress={() => help(k)}>{l}</Chip>)}</View>
      {sup && <Card style={{ margin: 12 }}><Card.Content>{sup.crisis ? <Text>{sup.message}</Text> : <><Text>{sup.acknowledgement}</Text>{sup.small_steps?.map((s: string, i: number) => <Text key={i}>{i + 1}. {s}</Text>)}<Text variant="bodySmall" style={{ marginTop: 8 }}>{sup.note}</Text></>}</Card.Content></Card>}</View>) }]} /></OnlineScreen>);
}

/* ---------------- Library ---------------- */
export function LibraryMobileScreen() {
  const { act, banner } = useAct(); const [q, setQ] = useState(''); const [res, setRes] = useState<any>(null); const [busy, setBusy] = useState(false); const mine = useGet<{ items: any[] }>('/me/library');
  const search = async () => { setBusy(true); setRes(await act('POST', '/me/resources/search', { query: q })); setBusy(false); };
  const save = async (h: any) => { await act('POST', '/me/library', { title: h.title, url: h.url, creator: h.creator, source: h.source, resource_type: h.resource_type, description: h.description, access: h.access, license: h.license }, 'Saved'); mine.reload(); };
  const status = async (id: string, s: string) => { await act('PATCH', `/me/library/${id}`, { status: s }); mine.reload(); };
  return (<OnlineScreen title="Library">{banner}<Tabbed tabs={[{ key: 'find', label: 'Find', render: () => (<View>
    <View style={{ margin: 12 }}><TextInput label="What do you want to learn?" value={q} onChangeText={setQ} onSubmitEditing={search} /><Button mode="contained" style={{ marginTop: 8 }} loading={busy} disabled={q.trim().length < 2} onPress={search}>Search</Button></View>
    {res?.sources?.filter((s: any) => s.status === 'unavailable').map((s: any) => <Note key={s.source}>{s.message}</Note>)}
    {res?.recommended?.map((h: any) => <Card key={h.url} style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Title title={h.title} subtitle={[h.creator, h.published].filter(Boolean).join(' · ')} /><Card.Content><Text variant="bodySmall">{h.access_label}{h.license ? ` · ${h.license}` : ''} · {h.source}</Text><Text variant="bodySmall" style={{ opacity: 0.8 }}>Why: {h.why || 'matched your words'}. Link not checked.</Text></Card.Content><Card.Actions><Button onPress={() => save(h)}>Save</Button></Card.Actions></Card>)}
    {res && res.total === 0 && <Note>Nothing found. Try simpler words.</Note>}</View>) }, { key: 'mine', label: 'My library', render: () => (<View>
    {mine.data?.items.length === 0 && <Note>Nothing saved yet.</Note>}
    {mine.data?.items.map((it) => <List.Item key={it.id} title={it.title} description={`${it.resource_type} · ${it.status.replace('_', ' ')}${it.verification === 'flagged' ? ' · link broken' : ''}`} onPress={() => status(it.id, it.status === 'done' ? 'saved' : it.status === 'saved' ? 'in_progress' : 'done')} />)}
    <Note>Tap an item to move it along: not started, in progress, done. Open links on the web app.</Note></View>) }]} /></OnlineScreen>);
}

/* ---------------- Study rooms ---------------- */
export function RoomsMobileScreen() {
  const nav = useNavigation<any>(); const rooms = useGet<any[]>('/me/rooms'); const { act, banner } = useAct(); const [name, setName] = useState(''); const [code, setCode] = useState('');
  const create = async () => { const r = await act('POST', '/me/rooms', { name }); if (r?.id) { setName(''); nav.navigate('Room', { id: r.id }); } };
  const join = async () => { const r = await act('POST', '/me/rooms/join', { code }, undefined); if (r?.id) { setCode(''); nav.navigate('Room', { id: r.id }); } };
  return (<OnlineScreen title="Study rooms">{banner}<Note>Private rooms. Someone needs the invite code. Children need the owner's approval to join.</Note>
    <View style={{ margin: 12, gap: 8 }}><TextInput label="Invite code" value={code} onChangeText={setCode} autoCapitalize="characters" /><Button mode="outlined" disabled={!code.trim()} onPress={join}>Join</Button>
      <TextInput label="New room name" value={name} onChangeText={setName} /><Button mode="contained" disabled={!name.trim()} onPress={create}>Create room</Button></View>
    {rooms.data?.map((r) => <List.Item key={r.id} title={r.name} description={`${r.members} in the room${r.my_status === 'pending' ? ' · waiting for approval' : ''}${r.status === 'closed' ? ' · closed' : ''}`} onPress={() => nav.navigate('Room', { id: r.id })} />)}</OnlineScreen>);
}
export function RoomMobileScreen() {
  const { params } = useRoute<any>(); const id = params.id; const o = useOnline(); const room = useGet<any>(`/me/rooms/${id}`); const [msgs, setMsgs] = useState<any[]>([]); const [text, setText] = useState(''); const [q, setQ] = useState(false); const { act, banner } = useAct(); const live = room.data && room.data.my_status !== 'pending';
  useEffect(() => { if (!live || !o.ready) return; let stop = false; const load = async () => { try { const r = await o.send('GET', `/me/rooms/${id}/messages`); if (!stop) setMsgs(r.messages); } catch { /* keep the last list */ } }; load(); const iv = setInterval(load, 4000); return () => { stop = true; clearInterval(iv); }; }, [live, id, o.ready]);   // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => { const r = await act('POST', `/me/rooms/${id}/messages`, { body: text, kind: q ? 'question' : 'user' }); if (r) { setText(''); setQ(false); } };
  const ai = async (action: string) => { await act('POST', `/me/rooms/${id}/ai`, { action, workspace_id: o.ws }); };
  return (<OnlineScreen title={room.data?.name ?? 'Room'}>{banner}
    {room.data?.my_status === 'pending' && <Note>Waiting for the owner to approve you.</Note>}
    {live && <><Note>{[room.data.topic, room.data.objective].filter(Boolean).join(' · ')}{room.data.join_code ? `\nInvite code: ${room.data.join_code}` : ''}</Note>
      {msgs.map((m) => <Text key={m.id} style={{ marginHorizontal: 12, marginVertical: 3, fontStyle: m.kind === 'system' ? 'italic' : 'normal' }}><Text style={{ fontWeight: 'bold' }}>{m.author}{m.kind === 'ai' ? ' (AI)' : ''}: </Text>{m.kind === 'question' ? '(question) ' : ''}{m.body}</Text>)}
      {room.data.silent && room.data.my_role === 'member' ? <Note>Silent room: chat is off.</Note> : <View style={{ margin: 12, gap: 6 }}><TextInput label="Message" value={text} onChangeText={setText} multiline maxLength={1000} /><View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={q ? 'checked' : 'unchecked'} onPress={() => setQ(!q)} /><Text>This is a question</Text></View><Button mode="contained" disabled={!text.trim()} onPress={send}>Send</Button></View>}
      {room.data.ai_enabled && !room.data.silent && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, margin: 12 }}>{[['introduce', 'Introduce topic'], ['discussion_questions', 'Questions'], ['hint', 'Hint'], ['summarise', 'Summarise']].map(([a, l]) => <Chip key={a} onPress={() => ai(a)}>{l}</Chip>)}</View>}
      <Note>Notes, the board and moderation are in the web app.</Note></>}</OnlineScreen>);
}

/* ---------------- Guardians and safety ---------------- */
export function GuardianMobileScreen() {
  const ov = useGet<any>('/me/guardian/overview'); const { act, banner } = useAct(); const [code, setCode] = useState(''); const [ack, setAck] = useState(false); const [invite, setInvite] = useState<string | null>(null); const [sel, setSel] = useState<string | null>(null); const settings = useGet<any>(sel ? `/me/guardian/children/${sel}/settings` : null, [sel]);
  const d = ov.data; if (!d) return <OnlineScreen title="Guardians">{banner}</OnlineScreen>; const minor = d.age_group !== 'adult'; const kids = d.as_guardian.children; const dis = d.disclosure;
  const accept = async () => { if (await act('POST', '/me/guardian/accept', { code, acknowledged: ack }, 'Linked')) { setCode(''); setAck(false); ov.reload(); } };
  const mk = async () => { const r = await act('POST', '/me/guardian/invite'); if (r?.code) setInvite(r.code); };
  const tog = async (k: string, v: boolean) => { await act('PUT', `/me/guardian/children/${sel}/settings`, { [k]: v }); settings.reload(); };
  return (<OnlineScreen title="Guardians and safety">{banner}
    <Note>Optional. Linking records that both people agreed. It does not verify anyone's age or identity.</Note>
    <Card style={{ margin: 12 }}><Card.Title title="What is shared" /><Card.Content><Text variant="bodySmall">A guardian sees: {dis.guardian_can_see.join(' ')}</Text><Text variant="bodySmall" style={{ marginTop: 6 }}>A guardian never sees: {dis.guardian_never_sees.join(' ')}</Text><Text variant="bodySmall" style={{ marginTop: 6 }}>{dis.fixed_rules.join(' ')}</Text></Card.Content></Card>
    {minor && d.as_child.guardians.map((g: any) => <List.Item key={g.id} title={g.name} description={d.as_child.can_unlink ? 'You can remove this link in the web app' : 'Ask your guardian to remove the link'} />)}
    {minor && d.as_child.guardians.length > 0 && <Note>Limits now: AI {d.as_child.limits.ai_allowed ? 'on' : 'off'}, games {d.as_child.limits.games_allowed ? 'on' : 'off'}, study rooms {d.as_child.limits.rooms_allowed ? 'on' : 'off'}.</Note>}
    <View style={{ margin: 12, gap: 8 }}><TextInput label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" /><View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={ack ? 'checked' : 'unchecked'} onPress={() => setAck(!ack)} /><Text style={{ flex: 1 }}>I have read what is shared and I agree.</Text></View><Button mode="contained" disabled={!code.trim() || !ack} onPress={accept}>Link accounts</Button>
      <Button mode="outlined" onPress={mk}>{minor ? 'Make a code for my guardian' : "Make a code for a child's account"}</Button>{invite && <Text>Code: {invite}. It lasts 3 days.</Text>}</View>
    {kids.length > 0 && <><List.Subheader>My children</List.Subheader>{kids.map((k: any) => <List.Item key={k.id} title={k.name} description={k.age_group === 'teen' ? 'Teen' : 'Under 13'} onPress={() => setSel(k.id)} />)}</>}
    {sel && settings.data && <View style={{ margin: 12, gap: 4 }}>{[['ai_allowed', 'AI helper'], ['games_allowed', 'Games'], ['rooms_allowed', 'Study rooms'], ['contacts_only', 'Rooms only with approved people'], ['links_allowed', 'Sharing links'], ['resource_search_allowed', 'Resource search']].map(([k, l]) => <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text>{l}</Text><Switch value={!!settings.data[k]} onValueChange={(v) => tog(k, v)} accessibilityLabel={l} /></View>)}<Note>Daily limits, approved people and the weekly summary are in the web app.</Note></View>}
  </OnlineScreen>);
}
