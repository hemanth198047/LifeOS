import { useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Group, List, NumberInput, Select, Stack, Switch, Tabs, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';

type Disclosure = { version: string; guardian_can_see: string[]; guardian_never_sees: string[]; guardian_can_set: string[]; fixed_rules: string[]; teen_note: string };
type Overview = { age_group: string; disclosure: Disclosure; as_child: { guardians: { id: string; name: string; share_progress: boolean; share_plan: boolean; share_games: boolean }[]; limits: Record<string, unknown> & { linked: boolean }; can_unlink: boolean; log: { action: string; detail?: string; created_at: string }[] }; as_guardian: { children: { id: string; name: string; age_group: string; link_id: string }[] } };
type Settings = { ai_allowed: boolean; ai_daily_requests: number | null; games_allowed: boolean; games_daily_minutes: number | null; rooms_allowed: boolean; contacts_only: boolean; links_allowed: boolean; resource_search_allowed: boolean; weekly_summary: boolean };
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });

function DisclosureBox({ d }: { d: Disclosure }) {
  return (
    <Card withBorder><Stack gap="xs"><Title order={4}>What is shared, and what is not</Title>
      <Text fw={600} size="sm">A guardian can see</Text><List size="sm">{d.guardian_can_see.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
      <Text fw={600} size="sm">A guardian never sees</Text><List size="sm">{d.guardian_never_sees.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
      <Text fw={600} size="sm">A guardian can set</Text><List size="sm">{d.guardian_can_set.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
      <Text fw={600} size="sm">Always true</Text><List size="sm">{d.fixed_rules.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
      <Text size="sm" c="dimmed">{d.teen_note}</Text></Stack></Card>
  );
}

function ChildPanel({ child }: { child: { id: string; name: string; age_group: string } }) {
  const qc = useQueryClient(); const s = useQuery({ queryKey: ['g-settings', child.id], queryFn: () => api<Settings>(`/me/guardian/children/${child.id}/settings`) });
  const sum = useQuery({ queryKey: ['g-summary', child.id], queryFn: () => api<Record<string, unknown> & { not_shared_by_child: string[]; note: string; never_shown: string[] }>(`/me/guardian/children/${child.id}/summary`) });
  const contacts = useQuery({ queryKey: ['g-contacts', child.id], queryFn: () => api<{ id: string; name: string }[]>(`/me/guardian/children/${child.id}/contacts`) });
  const save = useMutation({ mutationFn: (b: Partial<Settings>) => api<Settings>(`/me/guardian/children/${child.id}/settings`, 'PUT', b), onSuccess: (d) => qc.setQueryData(['g-settings', child.id], d), onError: err });
  const [code, setCode] = useState('');
  const add = useMutation({ mutationFn: () => api(`/me/guardian/children/${child.id}/contacts`, 'POST', { code }), onSuccess: () => { setCode(''); qc.invalidateQueries({ queryKey: ['g-contacts', child.id] }); }, onError: err });
  const rm = useMutation({ mutationFn: (c: string) => api(`/me/guardian/children/${child.id}/contacts/${c}`, 'DELETE'), onSuccess: () => qc.invalidateQueries({ queryKey: ['g-contacts', child.id] }), onError: err });
  const v = s.data; if (!v) return null; const sm = sum.data;
  const row = (k: keyof Settings, label: string) => <Switch key={k} label={label} checked={v[k] as boolean} onChange={(e) => save.mutate({ [k]: e.currentTarget.checked })} />;
  return (
    <Stack>
      <Card withBorder><Stack gap="xs"><Title order={4}>This week</Title>
        {sm && <><Group gap="lg">{sm.focus_minutes != null && <Text>Focus time: <b>{String(sm.focus_minutes)} min</b></Text>}{sm.topics_practised != null && <Text>Topics practised: <b>{String(sm.topics_practised)}</b></Text>}{sm.topics_mastered_total != null && <Text>Topics mastered so far: <b>{String(sm.topics_mastered_total)}</b></Text>}
          {sm.plan_items_planned != null && <Text>Study plan: <b>{String(sm.plan_items_done)} of {String(sm.plan_items_planned)}</b> done</Text>}{sm.game_minutes != null && <Text>Games: <b>{String(sm.game_minutes)} min</b></Text>}</Group>
          {sm.not_shared_by_child.length > 0 && <Text size="sm" c="dimmed">{child.name} chose not to share: {sm.not_shared_by_child.join(', ')}.</Text>}<Text size="xs" c="dimmed">{sm.note}</Text></>}</Stack></Card>
      <Card withBorder><Stack gap="xs"><Title order={4}>What {child.name} can use</Title>
        {row('ai_allowed', 'AI helper')}<NumberInput label="AI requests per day (empty for the app's normal limit)" min={1} max={200} value={v.ai_daily_requests ?? ''} onChange={(x) => save.mutate({ ai_daily_requests: typeof x === 'number' ? x : null })} w={320} />
        {row('games_allowed', 'Games')}<NumberInput label="Game minutes per day (empty for the app's normal limit)" min={5} max={240} value={v.games_daily_minutes ?? ''} onChange={(x) => save.mutate({ games_daily_minutes: typeof x === 'number' ? x : null })} w={320} />
        {row('rooms_allowed', 'Study rooms')}{row('contacts_only', 'Study rooms only with approved people')}{row('links_allowed', 'Sharing links in rooms')}{row('resource_search_allowed', 'Searching for learning resources')}{row('weekly_summary', 'Weekly summary for me')}
        <Text size="xs" c="dimmed">These only make things stricter. They cannot unlock anything the app keeps off for children, such as paid AI.</Text></Stack></Card>
      <Card withBorder><Stack gap="xs"><Title order={4}>Approved people</Title><Text size="sm" c="dimmed">Ask the other person to open this page and press "Make a code for a guardian", then type the code here. You will see their first name.</Text>
        {contacts.data?.map((c) => <Group key={c.id} justify="space-between"><Text>{c.name}</Text><Button size="xs" variant="subtle" color="red" onClick={() => rm.mutate(c.id)} aria-label={`Remove ${c.name} from approved people`}>Remove</Button></Group>)}
        <Group align="flex-end"><TextInput label="Code from the other person" value={code} onChange={(e) => setCode(e.currentTarget.value)} maxLength={12} /><Button disabled={!code.trim()} loading={add.isPending} onClick={() => add.mutate()}>Approve</Button></Group></Stack></Card>
    </Stack>
  );
}

export function GuardianPage() {
  const qc = useQueryClient(); const ov = useQuery({ queryKey: ['guardian'], queryFn: () => api<Overview>('/me/guardian/overview') });
  const inv = () => qc.invalidateQueries({ queryKey: ['guardian'] });
  const [invite, setInvite] = useState<{ code: string; tell_the_other_person: string } | null>(null); const [ccode, setCcode] = useState<string | null>(null);
  const mk = useMutation({ mutationFn: () => api<NonNullable<typeof invite>>('/me/guardian/invite', 'POST'), onSuccess: setInvite, onError: err });
  const mkContact = useMutation({ mutationFn: () => api<{ code: string }>('/me/contact-code', 'POST'), onSuccess: (d) => setCcode(d.code), onError: err });
  const [code, setCode] = useState(''); const [ack, setAck] = useState(false);
  const accept = useMutation({ mutationFn: () => api('/me/guardian/accept', 'POST', { code, acknowledged: ack }), onSuccess: () => { setCode(''); setAck(false); notifications.show({ message: 'Linked' }); inv(); }, onError: err });
  const unlink = useMutation({ mutationFn: (id: string) => api(`/me/guardian/links/${id}`, 'DELETE'), onSuccess: inv, onError: err });
  const share = useMutation({ mutationFn: (b: Record<string, boolean>) => api('/me/guardian/sharing', 'PUT', b), onSuccess: inv, onError: err });
  const [child, setChild] = useState<string | null>(null);
  const d = ov.data; if (!d) return null; const minor = d.age_group !== 'adult'; const kids = d.as_guardian.children; const gs = d.as_child.guardians; const g0 = gs[0];
  return (
    <Stack maw={900}>
      <Title order={2}>Guardians and safety</Title>
      <Text c="dimmed">Optional. A parent or guardian can link to a child or teen account to set limits and see a short weekly summary. Both people see what is shared. This does not verify anyone's age or identity.</Text>
      <Tabs defaultValue={kids.length ? 'children' : 'link'}>
        <Tabs.List>{kids.length > 0 && <Tabs.Tab value="children">My children</Tabs.Tab>}<Tabs.Tab value="link">{minor ? 'My guardians' : 'Link a child'}</Tabs.Tab><Tabs.Tab value="disclosure">What is shared</Tabs.Tab></Tabs.List>
        {kids.length > 0 && <Tabs.Panel value="children" pt="md"><Stack><Select label="Child" data={kids.map((k) => ({ value: k.id, label: `${k.name} (${k.age_group === 'teen' ? 'teen' : 'under 13'})` }))} value={child ?? kids[0].id} onChange={setChild} allowDeselect={false} />
          <ChildPanel key={child ?? kids[0].id} child={kids.find((k) => k.id === (child ?? kids[0].id))!} />
          <Button variant="default" onClick={() => { const l = kids.find((k) => k.id === (child ?? kids[0].id)); if (l) unlink.mutate(l.link_id); }}>Remove the link to this child</Button></Stack></Tabs.Panel>}
        <Tabs.Panel value="link" pt="md"><Stack>
          {minor && <Card withBorder><Stack gap="xs"><Title order={4}>Your guardians</Title>{gs.length === 0 && <Text size="sm">Nobody is linked. That is fine. You can link a parent or guardian whenever you want.</Text>}
            {gs.map((g) => <Group key={g.id} justify="space-between"><Text>{g.name}</Text>{d.as_child.can_unlink ? <Button size="xs" variant="default" onClick={() => unlink.mutate(g.id)} aria-label={`Remove link to ${g.name}`}>Remove link</Button> : <Badge variant="default">Ask your guardian to remove</Badge>}</Group>)}
            {gs.length > 0 && <Text size="sm">Limits now: AI {d.as_child.limits.ai_allowed ? 'on' : 'off'}{d.as_child.limits.ai_daily_requests ? ` (${d.as_child.limits.ai_daily_requests} a day)` : ''}, games {d.as_child.limits.games_allowed ? 'on' : 'off'}{d.as_child.limits.games_daily_minutes ? ` (${d.as_child.limits.games_daily_minutes} min a day)` : ''}, study rooms {d.as_child.limits.rooms_allowed ? (d.as_child.limits.contacts_only ? 'with approved people only' : 'on') : 'off'}.</Text>}
            {g0 && d.age_group === 'teen' && <Stack gap={4}><Text fw={600} size="sm">What I share with my guardian</Text><Checkbox label="Study progress" checked={g0.share_progress} onChange={(e) => share.mutate({ progress: e.currentTarget.checked })} /><Checkbox label="Study plan" checked={g0.share_plan} onChange={(e) => share.mutate({ plan: e.currentTarget.checked })} /><Checkbox label="Games" checked={g0.share_games} onChange={(e) => share.mutate({ games: e.currentTarget.checked })} /></Stack>}
            {d.as_child.log.length > 0 && <><Text fw={600} size="sm">Recent changes</Text><List size="sm">{d.as_child.log.map((l, i) => <List.Item key={i}>{new Date(l.created_at).toLocaleDateString()}: {l.action.replace('_', ' ')}{l.detail ? ` (${l.detail})` : ''}</List.Item>)}</List></>}
            <Group><Button variant="light" loading={mkContact.isPending} onClick={() => mkContact.mutate()}>Make a code for a guardian</Button></Group>{ccode && <Alert color="blue">Code: <b>{ccode}</b>. Give it to the guardian of the child who wants to study with you. It lasts 3 days.</Alert>}</Stack></Card>}
          {!minor && <Card withBorder><Stack gap="xs"><Title order={4}>Link a child's account</Title><Text size="sm">Make an invite code and give it to the child. They enter it on their own Guardians page, after reading what you can and cannot see.</Text><Group><Button loading={mk.isPending} onClick={() => mk.mutate()}>Make an invite code</Button></Group>{invite && <Alert color="blue">Code: <b>{invite.code}</b>. {invite.tell_the_other_person}</Alert>}</Stack></Card>}
          <Card withBorder><Stack gap="xs"><Title order={4}>{minor ? 'Link with a code from a guardian' : 'Enter a code from a child'}</Title>
            <TextInput label="Code" value={code} onChange={(e) => setCode(e.currentTarget.value)} maxLength={12} /><Checkbox label="I have read what is shared and what is not, and I agree." checked={ack} onChange={(e) => setAck(e.currentTarget.checked)} /><Group><Button disabled={!code.trim() || !ack} loading={accept.isPending} onClick={() => accept.mutate()}>Link accounts</Button></Group>
            {minor && <Group><Button variant="subtle" loading={mk.isPending} onClick={() => mk.mutate()}>Or make a code for my guardian</Button></Group>}{minor && invite && <Alert color="blue">Code: <b>{invite.code}</b>. {invite.tell_the_other_person}</Alert>}</Stack></Card>
        </Stack></Tabs.Panel>
        <Tabs.Panel value="disclosure" pt="md"><DisclosureBox d={d.disclosure} /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
