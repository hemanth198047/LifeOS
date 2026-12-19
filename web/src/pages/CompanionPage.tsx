import { useEffect, useRef, useState } from 'react';
import { Alert, Anchor, Badge, Button, Card, Chip, Group, Paper, ScrollArea, Select, Stack, Switch, Tabs, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { CompanionAvatar, type AvatarKind, type AvatarState } from '../components/CompanionAvatar';

type Role = { id: string; label: string; blurb: string };
type Profile = { name: string; avatar: AvatarKind; personality: string[]; role: string; proactivity: string; greeting_frequency: string; spoken_greeting: boolean; quiet_start: string; quiet_end: string; roles: Role[]; traits: string[] };
type Msg = { role: 'user' | 'assistant'; content: string; meta?: string };

export function CompanionPage() {
  const { current } = useWorkspaces(); const qc = useQueryClient();
  const prof = useQuery({ queryKey: ['companion', 'profile'], queryFn: () => api<Profile>('/me/companion') });
  const ai = useQuery({ queryKey: ['ai', 'settings'], queryFn: () => api<any>('/me/ai') });
  const save = useMutation({ mutationFn: (b: Partial<Profile>) => api<Profile>('/me/companion', 'PUT', b), onSuccess: (d) => { qc.setQueryData(['companion', 'profile'], d); qc.invalidateQueries({ queryKey: ['companion', 'greeting'] }); }, onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const p = prof.data; const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [role, setRole] = useState<string | null>(null); const [name, setName] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  const activeRole = role ?? p?.role ?? 'teacher'; const state: AvatarState = busy ? 'thinking' : 'idle';

  const send = async () => {
    const q = text.trim(); if (!q || !current || busy) return; setText(''); const history = msgs.filter((m) => !m.meta).slice(-8).map(({ role, content }) => ({ role, content })); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true);
    try {
      const r = await api<any>(`/workspaces/${current.id}/companion/chat`, 'POST', { message: q, role: activeRole, history });
      setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, meta: r.crisis ? 'built-in safety reply' : `${r.provider}${r.paid ? ' · paid' : ''}` } : { role: 'assistant', content: r.error, meta: 'unavailable' }]);
    } catch (e) { setMsgs((m) => [...m, { role: 'assistant', content: (e as ApiError).message, meta: 'unavailable' }]); } finally { setBusy(false); }
  };
  if (!p) return <Text c="dimmed">Loading…</Text>;
  return (
    <Stack maw={860}>
      <Group><CompanionAvatar kind={p.avatar} state={state} size={72} label={`${p.name}, AI companion`} /><div><Title order={2}>{p.name}</Title><Text c="dimmed">Your AI companion. I'm an AI, not a person.</Text></div></Group>
      <Tabs defaultValue="chat">
        <Tabs.List><Tabs.Tab value="chat">Chat</Tabs.Tab><Tabs.Tab value="settings">Settings</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="chat" pt="md"><Stack>
          {ai.data && !ai.data.enabled && <Alert color="blue" title="AI is off">Turn AI on and connect a provider (free ones work) in <Anchor component={Link} to="/settings/ai" c="blue.9" underline="always">AI settings</Anchor> to chat with {p.name}. Greetings work without AI.</Alert>}
          <Group gap="xs" align="center"><Text size="sm" fw={500}>Role:</Text>
            <Chip.Group multiple={false} value={activeRole} onChange={(v) => setRole(v as string)}><Group gap={6}>{p.roles.map((r) => <Chip key={r.id} value={r.id} size="xs" title={r.blurb}>{r.label}</Chip>)}</Group></Chip.Group></Group>
          <Text size="xs" c="dimmed">{p.roles.find((r) => r.id === activeRole)?.blurb}. Messages are sent to your chosen AI provider and are not stored by LifeOS.</Text>
          <Paper withBorder p="sm" h={380}><ScrollArea h="100%" type="auto"><Stack gap="xs" aria-live="polite">
            {msgs.length === 0 && <Text c="dimmed" size="sm">Say hello, ask a question, or pick a topic to study together.</Text>}
            {msgs.map((m, i) => (<Group key={i} justify={m.role === 'user' ? 'flex-end' : 'flex-start'}><Card padding="xs" radius="md" withBorder={m.role !== 'user'} bg={m.role === 'user' ? 'var(--mantine-primary-color-light)' : undefined} maw="85%"><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{m.content}</Text>{m.meta && <Text size="xs" c="dimmed" mt={2}>{m.meta}</Text>}</Card></Group>))}
            {busy && <Text size="sm" c="dimmed">{p.name} is thinking…</Text>}<div ref={end} />
          </Stack></ScrollArea></Paper>
          <Group align="flex-end" wrap="nowrap"><Textarea style={{ flex: 1 }} aria-label={`Message ${p.name}`} placeholder={`Message ${p.name}`} autosize minRows={1} maxRows={4} value={text} maxLength={2000} onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} /><Button onClick={send} loading={busy}>Send</Button></Group>
          <Text size="xs" c="dimmed">If you ever feel unsafe or very low, please talk to a trusted adult or a helpline. {p.name} can point you to one, but cannot replace a person.</Text>
        </Stack></Tabs.Panel>
        <Tabs.Panel value="settings" pt="md"><Stack>
          <Card withBorder><Stack gap="sm">
            <TextInput label="Name" maxLength={24} value={name ?? p.name} onChange={(e) => setName(e.currentTarget.value)} onBlur={() => name !== null && name.trim() && name !== p.name && save.mutate({ name: name.trim() })} />
            <div><Text size="sm" fw={500} mb={4}>Look</Text><Group>{(['orb', 'star', 'leaf', 'cloud'] as AvatarKind[]).map((k) => (<Button key={k} variant={p.avatar === k ? 'light' : 'default'} onClick={() => save.mutate({ avatar: k })} aria-pressed={p.avatar === k} aria-label={`${k} look`} h="auto" p="xs"><CompanionAvatar kind={k} size={44} label={k} /></Button>))}</Group></div>
            <div><Text size="sm" fw={500} mb={4}>Personality (up to 4)</Text><Chip.Group multiple value={p.personality} onChange={(v) => save.mutate({ personality: v.slice(0, 4) })}><Group gap={6}>{p.traits.map((t) => <Chip key={t} value={t} size="xs">{t}</Chip>)}</Group></Chip.Group></div>
            <Select label="Default role" allowDeselect={false} value={p.role} data={p.roles.map((r) => ({ value: r.id, label: `${r.label} — ${r.blurb}` }))} onChange={(v) => v && save.mutate({ role: v })} />
          </Stack></Card>
          <Card withBorder><Stack gap="sm"><Title order={5}>Greetings</Title>
            <Select label="How often" allowDeselect={false} value={p.greeting_frequency} data={[{ value: 'daily', label: 'Once a day' }, { value: 'every_visit', label: 'Every visit' }, { value: 'off', label: 'Never' }]} onChange={(v) => v && save.mutate({ greeting_frequency: v })} />
            <Select label="Proactive messages" description="Off also turns off greetings." allowDeselect={false} value={p.proactivity} data={[{ value: 'off', label: 'Off' }, { value: 'gentle', label: 'Gentle' }, { value: 'active', label: 'Active' }]} onChange={(v) => v && save.mutate({ proactivity: v })} />
            <Group grow><TextInput label="Quiet hours start" type="time" value={p.quiet_start} onChange={(e) => e.currentTarget.value && save.mutate({ quiet_start: e.currentTarget.value })} /><TextInput label="Quiet hours end" type="time" value={p.quiet_end} onChange={(e) => e.currentTarget.value && save.mutate({ quiet_end: e.currentTarget.value })} /></Group>
            <Switch label="Speak greetings aloud" description="Voice arrives in the next update; your choice is saved. Never plays during quiet hours." checked={p.spoken_greeting} onChange={(e) => save.mutate({ spoken_greeting: e.currentTarget.checked })} />
            <Badge variant="light" color="gray" w="fit-content">{p.name} is always labelled as an AI</Badge>
          </Stack></Card>
        </Stack></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
