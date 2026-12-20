import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Checkbox, Chip, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { OnlineScreen, useAct, useGet } from '../../online';
import { Tabbed } from '../../components/ui';

type Disclosure = { version: string; guardian_can_see: string[]; guardian_never_sees: string[]; guardian_can_set: string[]; fixed_rules: string[]; teen_note: string };
type Overview = { age_group: string; disclosure: Disclosure; as_child: { guardians: { id: string; name: string; share_progress: boolean; share_plan: boolean; share_games: boolean }[]; limits: Record<string, any> & { linked: boolean }; can_unlink: boolean; log: { action: string; detail?: string; created_at: string }[] }; as_guardian: { children: { id: string; name: string; age_group: string; link_id: string }[] } };
type Settings = { ai_allowed: boolean; ai_daily_requests: number | null; games_allowed: boolean; games_daily_minutes: number | null; rooms_allowed: boolean; contacts_only: boolean; links_allowed: boolean; resource_search_allowed: boolean; weekly_summary: boolean };
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 4, opacity: 0.85 }}>{children}</Text>;
const List = ({ title, items }: { title: string; items: string[] }) => <View style={{ gap: 2 }}><Text variant="titleSmall" style={{ marginTop: 6 }}>{title}</Text>{items.map((x) => <Text key={x}>• {x}</Text>)}</View>;
const Sw = ({ label, v, set }: { label: string; v: boolean; set: (b: boolean) => void }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={v} onValueChange={set} accessibilityLabel={label} /><Text style={{ flex: 1 }}>{label}</Text></View>;

function ChildPanel({ child }: { child: { id: string; name: string; age_group: string } }) {
  const { act, banner } = useAct(); const s = useGet<Settings>(`/me/guardian/children/${child.id}/settings`); const sum = useGet<any>(`/me/guardian/children/${child.id}/summary`); const contacts = useGet<{ id: string; name: string }[]>(`/me/guardian/children/${child.id}/contacts`); const [code, setCode] = useState('');
  const save = async (b: Partial<Settings>) => { const r = await act<Settings>('PUT', `/me/guardian/children/${child.id}/settings`, b); if (r) s.setData(r); };
  const v = s.data; if (!v) return <View>{banner}</View>; const sm = sum.data;
  const num = (k: 'ai_daily_requests' | 'games_daily_minutes', label: string, lo: number, hi: number) => <TextInput mode="outlined" dense label={label} keyboardType="number-pad" defaultValue={v[k] == null ? '' : String(v[k])} onEndEditing={(e) => { const t = e.nativeEvent.text.trim(); save({ [k]: t === '' ? null : Math.max(lo, Math.min(hi, parseInt(t, 10) || lo)) } as any); }} />;
  return <View style={{ gap: 8 }}>{banner}
    <Card style={{ marginHorizontal: 12 }}><Card.Title title="This week" /><Card.Content style={{ gap: 2 }}>{sm ? <>
      {sm.focus_minutes != null && <Text>Focus time: {String(sm.focus_minutes)} min</Text>}{sm.topics_practised != null && <Text>Topics practised: {String(sm.topics_practised)}</Text>}{sm.topics_mastered_total != null && <Text>Topics mastered so far: {String(sm.topics_mastered_total)}</Text>}
      {sm.plan_items_planned != null && <Text>Study plan: {String(sm.plan_items_done)} of {String(sm.plan_items_planned)} done</Text>}{sm.game_minutes != null && <Text>Games: {String(sm.game_minutes)} min</Text>}
      {sm.not_shared_by_child?.length > 0 && <Text variant="bodySmall">{child.name} chose not to share: {sm.not_shared_by_child.join(', ')}.</Text>}<Text variant="bodySmall">{sm.note}</Text></> : <Text>Loading…</Text>}</Card.Content></Card>
    <Card style={{ marginHorizontal: 12 }}><Card.Title title={`What ${child.name} can use`} /><Card.Content style={{ gap: 8 }}>
      <Sw label="AI helper" v={v.ai_allowed} set={(b) => save({ ai_allowed: b })} />{num('ai_daily_requests', "AI requests per day (empty for the app's normal limit)", 1, 200)}
      <Sw label="Games" v={v.games_allowed} set={(b) => save({ games_allowed: b })} />{num('games_daily_minutes', "Game minutes per day (empty for the app's normal limit)", 5, 240)}
      <Sw label="Study rooms" v={v.rooms_allowed} set={(b) => save({ rooms_allowed: b })} /><Sw label="Study rooms only with approved people" v={v.contacts_only} set={(b) => save({ contacts_only: b })} /><Sw label="Sharing links in rooms" v={v.links_allowed} set={(b) => save({ links_allowed: b })} />
      <Sw label="Searching for learning resources" v={v.resource_search_allowed} set={(b) => save({ resource_search_allowed: b })} /><Sw label="Weekly summary for me" v={v.weekly_summary} set={(b) => save({ weekly_summary: b })} />
      <Text variant="bodySmall">These only make things stricter. They cannot unlock anything the app keeps off for children, such as paid AI.</Text></Card.Content></Card>
    <Card style={{ marginHorizontal: 12 }}><Card.Title title="Approved people" /><Card.Content style={{ gap: 6 }}><Text variant="bodySmall">Ask the other person to open this screen and press "Make a code for a guardian", then type the code here. You will see their first name.</Text>
      {contacts.data?.map((c) => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text>{c.name}</Text><Button compact textColor="#B91C1C" accessibilityLabel={`Remove ${c.name} from approved people`} onPress={async () => { await act('DELETE', `/me/guardian/children/${child.id}/contacts/${c.id}`); contacts.reload(); }}>Remove</Button></View>)}
      <TextInput mode="outlined" dense label="Code from the other person" maxLength={12} autoCapitalize="characters" value={code} onChangeText={setCode} /><Button mode="contained" disabled={!code.trim()} onPress={async () => { if (await act('POST', `/me/guardian/children/${child.id}/contacts`, { code })) { setCode(''); contacts.reload(); } }}>Approve</Button></Card.Content></Card></View>;
}

export function GuardianMobileScreen() {
  const ov = useGet<Overview>('/me/guardian/overview'); const { act, banner } = useAct(); const [invite, setInvite] = useState<{ code: string; tell_the_other_person: string } | null>(null); const [ccode, setCcode] = useState<string | null>(null); const [code, setCode] = useState(''); const [ack, setAck] = useState(false); const [child, setChild] = useState<string | null>(null);
  const d = ov.data; if (!d) return <OnlineScreen title="Guardians and safety">{banner}</OnlineScreen>;
  const minor = d.age_group !== 'adult'; const kids = d.as_guardian.children; const gs = d.as_child.guardians; const g0 = gs[0]; const dis = d.disclosure; const cur = kids.find((k) => k.id === (child ?? kids[0]?.id));
  const mk = async () => { const r = await act<{ code: string; tell_the_other_person: string }>('POST', '/me/guardian/invite'); if (r) setInvite(r); };
  const mkContact = async () => { const r = await act<{ code: string }>('POST', '/me/contact-code'); if (r) setCcode(r.code); };
  const accept = async () => { if (await act('POST', '/me/guardian/accept', { code, acknowledged: ack }, 'Linked')) { setCode(''); setAck(false); ov.reload(); } };
  const unlink = (id: string, who: string) => Alert.alert('Remove link', `Remove the link to ${who}?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => { await act('DELETE', `/me/guardian/links/${id}`); ov.reload(); } }]);
  const share = async (b: Record<string, boolean>) => { await act('PUT', '/me/guardian/sharing', b); ov.reload(); };
  const tabs = [
    ...(kids.length ? [{ key: 'children', label: 'My children', render: () => <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12 }}>{kids.map((k) => <Chip key={k.id} selected={cur?.id === k.id} onPress={() => setChild(k.id)}>{k.name} ({k.age_group === 'teen' ? 'teen' : 'under 13'})</Chip>)}</View>
      {cur ? <ChildPanel key={cur.id} child={cur} /> : null}{cur ? <Button style={{ margin: 12 }} mode="outlined" onPress={() => unlink(cur.link_id, cur.name)}>Remove the link to this child</Button> : null}</View> }] : []),
    { key: 'link', label: minor ? 'My guardians' : 'Link a child', render: () => <View style={{ gap: 8 }}>
      {minor ? <Card style={{ marginHorizontal: 12 }}><Card.Title title="Your guardians" /><Card.Content style={{ gap: 6 }}>
        {gs.length === 0 ? <Text>Nobody is linked. That is fine. You can link a parent or guardian whenever you want.</Text> : null}
        {gs.map((g) => <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text>{g.name}</Text>{d.as_child.can_unlink ? <Button compact mode="outlined" accessibilityLabel={`Remove link to ${g.name}`} onPress={() => unlink(g.id, g.name)}>Remove link</Button> : <Chip compact>Ask your guardian to remove</Chip>}</View>)}
        {gs.length > 0 ? <Text>Limits now: AI {d.as_child.limits.ai_allowed ? 'on' : 'off'}{d.as_child.limits.ai_daily_requests ? ` (${d.as_child.limits.ai_daily_requests} a day)` : ''}, games {d.as_child.limits.games_allowed ? 'on' : 'off'}{d.as_child.limits.games_daily_minutes ? ` (${d.as_child.limits.games_daily_minutes} min a day)` : ''}, study rooms {d.as_child.limits.rooms_allowed ? (d.as_child.limits.contacts_only ? 'with approved people only' : 'on') : 'off'}.</Text> : null}
        {g0 && d.age_group === 'teen' ? <View style={{ gap: 2 }}><Text variant="titleSmall">What I share with my guardian</Text>
          {([['progress', 'Study progress', g0.share_progress], ['plan', 'Study plan', g0.share_plan], ['games', 'Games', g0.share_games]] as [string, string, boolean][]).map(([k, l, v]) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={v ? 'checked' : 'unchecked'} onPress={() => share({ [k]: !v })} /><Text>{l}</Text></View>)}</View> : null}
        {d.as_child.log.length > 0 ? <><Text variant="titleSmall">Recent changes</Text>{d.as_child.log.map((l, i) => <Text key={i}>• {new Date(l.created_at).toLocaleDateString()}: {l.action.replace('_', ' ')}{l.detail ? ` (${l.detail})` : ''}</Text>)}</> : null}
        <Button mode="outlined" onPress={mkContact}>Make a code for a guardian</Button>{ccode ? <Text>Code: <Text style={{ fontWeight: 'bold' }} selectable>{ccode}</Text>. Give it to the guardian of the child who wants to study with you. It lasts 3 days.</Text> : null}</Card.Content></Card>
      : <Card style={{ marginHorizontal: 12 }}><Card.Title title="Link a child's account" /><Card.Content style={{ gap: 6 }}><Text>Make an invite code and give it to the child. They enter it on their own Guardians screen, after reading what you can and cannot see.</Text>
        <Button mode="contained" onPress={mk}>Make an invite code</Button>{invite ? <Text>Code: <Text style={{ fontWeight: 'bold' }} selectable>{invite.code}</Text>. {invite.tell_the_other_person}</Text> : null}</Card.Content></Card>}
      <Card style={{ marginHorizontal: 12 }}><Card.Title title={minor ? 'Link with a code from a guardian' : 'Enter a code from a child'} /><Card.Content style={{ gap: 8 }}>
        <TextInput mode="outlined" dense label="Code" maxLength={12} autoCapitalize="characters" value={code} onChangeText={setCode} />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={ack ? 'checked' : 'unchecked'} onPress={() => setAck(!ack)} /><Text style={{ flex: 1 }}>I have read what is shared and what is not, and I agree.</Text></View>
        <Button mode="contained" disabled={!code.trim() || !ack} onPress={accept}>Link accounts</Button>
        {minor ? <Button onPress={mk}>Or make a code for my guardian</Button> : null}{minor && invite ? <Text>Code: <Text style={{ fontWeight: 'bold' }} selectable>{invite.code}</Text>. {invite.tell_the_other_person}</Text> : null}</Card.Content></Card></View> },
    { key: 'disclosure', label: 'What is shared', render: () => <Card style={{ margin: 12 }}><Card.Title title="What is shared, and what is not" /><Card.Content>
      <List title="A guardian can see" items={dis.guardian_can_see} /><List title="A guardian never sees" items={dis.guardian_never_sees} /><List title="A guardian can set" items={dis.guardian_can_set} /><List title="Always true" items={dis.fixed_rules} /><Text variant="bodySmall" style={{ marginTop: 6 }}>{dis.teen_note}</Text></Card.Content></Card> },
  ];
  return <OnlineScreen title="Guardians and safety">{banner}<Note>Optional. A parent or guardian can link to a child or teen account to set limits and see a short weekly summary. Both people see what is shared. This does not verify anyone's age or identity.</Note><Tabbed key={kids.length ? 'k' : 'n'} tabs={tabs} /></OnlineScreen>;
}
