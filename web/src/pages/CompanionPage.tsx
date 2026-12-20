import { useEffect, useRef, useState } from 'react';
import { voiceKind, voiceGender } from '../voiceGender';
import { DEFAULT_LOOK } from '../components/personAvatar';
import { Alert, Anchor, Badge, Button, Card, Chip, Group, Paper, ScrollArea, Select, Slider, Stack, Switch, Tabs, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { NameCompanion, needsName } from '../components/NameCompanion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import type { Look } from '../components/personAvatar';
import { AvatarPicker } from '../components/AvatarPicker';
import { CompanionAvatar, type AvatarKind, type AvatarState } from '../components/CompanionAvatar';
import { OwnVoice } from '../components/OwnVoice';
import { ttsSupported, useListener, useSpeaker, useVoices } from '../voice';
import { effectiveMotion, useExperience } from '../experience';
import { IconMicrophone, IconPlayerStop } from '@tabler/icons-react';

type Role = { id: string; label: string; blurb: string };
type Profile = { name: string; avatar: AvatarKind; look?: Look; voice_source?: string; personality: string[]; role: string; proactivity: string; greeting_frequency: string; spoken_greeting: boolean; quiet_start: string; quiet_end: string; tts_enabled: boolean; tts_voice: string | null; tts_rate: number; tts_pitch: number; stt_enabled: boolean; sees_context: boolean; conversation_mode: boolean; voice_input_allowed: boolean; roles: Role[]; traits: string[] };
type Msg = { role: 'user' | 'assistant'; content: string; meta?: string };

export function CompanionPage() {
  const { current } = useWorkspaces(); const qc = useQueryClient();
  const prof = useQuery({ queryKey: ['companion', 'profile'], queryFn: () => api<Profile>('/me/companion') });
  const ai = useQuery({ queryKey: ['ai', 'settings'], queryFn: () => api<any>('/me/ai') });
  const save = useMutation({ mutationFn: (b: Partial<Profile>) => api<Profile>('/me/companion', 'PUT', b), onSuccess: (d) => { qc.setQueryData(['companion', 'profile'], d); qc.invalidateQueries({ queryKey: ['companion', 'greeting'] }); }, onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const { prefs } = useExperience(); const sp = useSpeaker(); const voices = useVoices();
  const p = prof.data; const [nameDone, setNameDone] = useState(false); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [role, setRole] = useState<string | null>(null); const [name, setName] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);
  const activeRole = role ?? p?.role ?? 'teacher'; const speakOpts = { voice: p?.tts_voice, rate: p?.tts_rate, pitch: p?.tts_pitch, gender: voiceKind(p), cloned: p?.voice_source === 'cloned', lipSync: effectiveMotion(prefs) !== 'off' };

  const send = async (spoken?: string) => {
    const q = (spoken ?? text).trim(); if (!q || !current || busy) return; setText(''); sp.stop(); const history = msgs.filter((m) => !m.meta).slice(-8).map(({ role, content }) => ({ role, content })); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true);
    try {
      const r = await api<any>(`/workspaces/${current.id}/companion/chat`, 'POST', { message: q, role: activeRole, history });
      if (r.ok && p?.tts_enabled) sp.speak(r.answer, speakOpts);
      setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, meta: r.crisis ? 'built-in safety reply' : `${r.provider}${r.paid ? ' · paid' : ''}` } : { role: 'assistant', content: r.error, meta: 'unavailable' }]);
    } catch (e) { setMsgs((m) => [...m, { role: 'assistant', content: (e as ApiError).message, meta: 'unavailable' }]); } finally { setBusy(false); }
  };
  const mic = useListener((t) => send(t));
  const state: AvatarState = busy ? 'thinking' : mic.listening ? 'listening' : sp.speaking ? 'speaking' : 'idle';
  if (!p) return <Text c="dimmed">Loading…</Text>;
  const micOn = p.stt_enabled && p.voice_input_allowed && mic.supported;
  return (
    <Stack maw={860}>
      <Group><CompanionAvatar look={p.look} kind={p.avatar} state={state} viseme={state === 'speaking' && speakOpts.lipSync ? sp.viseme : undefined} size={72} label={`${p.name}, AI companion`} /><div><Title order={2}>{p.name}</Title><Text c="dimmed">Your AI companion. I'm an AI, not a person.</Text></div></Group>
      {needsName(p.name) && !nameDone && <NameCompanion name={p.name} onSave={(n) => save.mutate({ name: n })} onDone={() => setNameDone(true)} />}
      <Tabs defaultValue="chat">
        <Tabs.List><Tabs.Tab value="chat">Chat</Tabs.Tab><Tabs.Tab value="settings">Settings</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="chat" pt="md"><Stack>
          {ai.data && !ai.data.enabled && <Alert color="blue" title="AI is off">Turn AI on and connect a provider (free ones work) in <Anchor component={Link} to="/settings/ai" c="light-dark(var(--mantine-color-blue-9), var(--mantine-color-blue-1))" underline="always">AI settings</Anchor> to chat with {p.name}. Greetings work without AI.</Alert>}
          <Group gap="xs" align="center"><Text size="sm" fw={500}>Role:</Text>
            <Chip.Group multiple={false} value={activeRole} onChange={(v) => setRole(v as string)}><Group gap={6}>{p.roles.map((r) => <Chip key={r.id} value={r.id} size="xs" title={r.blurb}>{r.label}</Chip>)}</Group></Chip.Group></Group>
          <Text size="xs" c="dimmed">{p.roles.find((r) => r.id === activeRole)?.blurb}. Messages are sent to your chosen AI provider and are not stored by Livoriyo. The microphone is only on while you press Talk.</Text>
          <Paper withBorder p="sm" h={380}><ScrollArea h="100%" type="auto"><Stack gap="xs" aria-live="polite">
            {msgs.length === 0 && <Text c="dimmed" size="sm">Say hello, ask a question, or pick a topic to study together.</Text>}
            {msgs.map((m, i) => (<Group key={i} justify={m.role === 'user' ? 'flex-end' : 'flex-start'}><Card padding="xs" radius="md" withBorder={m.role !== 'user'} bg={m.role === 'user' ? 'var(--mantine-primary-color-light)' : undefined} maw="85%"><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{m.content}</Text>{m.meta && <Text size="xs" c="dimmed" mt={2}>{m.meta}</Text>}</Card></Group>))}
            {busy && <Text size="sm" c="dimmed">{p.name} is thinking…</Text>}<div ref={end} />
          </Stack></ScrollArea></Paper>
          <Group align="flex-end" wrap="nowrap"><Textarea style={{ flex: 1 }} aria-label={`Message ${p.name}`} placeholder={`Message ${p.name}`} autosize minRows={1} maxRows={4} value={text} maxLength={2000} onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} /><Button onClick={() => send()} loading={busy}>Send</Button>
            {micOn && <Button variant={mic.listening ? 'filled' : 'default'} color={mic.listening ? 'red' : undefined} aria-pressed={mic.listening} leftSection={<IconMicrophone size={16} />} onClick={() => (mic.listening ? mic.stop() : mic.start())}>{mic.listening ? 'Stop' : 'Talk'}</Button>}
            {sp.speaking && <Button variant="default" leftSection={<IconPlayerStop size={16} />} onClick={sp.stop}>Stop voice</Button>}</Group>
          <Text size="xs" role="status" aria-live="polite" c={mic.listening ? 'red' : 'dimmed'}>{mic.listening ? `Listening… ${mic.interim}` : mic.error ?? (sp.speaking ? `${p.name} is speaking` : '')}</Text>
          <Text size="xs" c="dimmed">If you ever feel unsafe or very low, please talk to a trusted adult or a helpline. {p.name} can point you to one, but cannot replace a person.</Text>
        </Stack></Tabs.Panel>
        <Tabs.Panel value="settings" pt="md"><Stack>
          <Card withBorder><Stack gap="sm">
            <TextInput label="Name" maxLength={24} value={name ?? p.name} onChange={(e) => setName(e.currentTarget.value)} onBlur={() => name !== null && name.trim() && name !== p.name && save.mutate({ name: name.trim() })} />
            <AvatarPicker avatar={p.avatar} look={p.look} onSave={(b) => save.mutate(b as any)} />
            <div><Text size="sm" fw={500} mb={4}>Personality (up to 4)</Text><Chip.Group multiple value={p.personality} onChange={(v) => save.mutate({ personality: v.slice(0, 4) })}><Group gap={6}>{p.traits.map((t) => <Chip key={t} value={t} size="xs">{t}</Chip>)}</Group></Chip.Group></div>
            <Select label="Default role" allowDeselect={false} value={p.role} data={p.roles.map((r) => ({ value: r.id, label: `${r.label} — ${r.blurb}` }))} onChange={(v) => v && save.mutate({ role: v })} />
          </Stack></Card>
          <Card withBorder><Stack gap="sm"><Title order={5}>Voice</Title>
            {!ttsSupported() && <Alert color="yellow">This browser cannot speak aloud. Text chat still works.</Alert>}
            <Switch label="Speak replies aloud" checked={p.tts_enabled} disabled={!ttsSupported()} onChange={(e) => save.mutate({ tts_enabled: e.currentTarget.checked })} />
            <Select label="Voice type" description={`Your companion looks ${voiceKind(p) === 'neutral' ? 'neutral, so the device default voice is used' : voiceKind(p)}. The voice follows the picture unless you choose otherwise.`} allowDeselect={false} value={p.look?.voice ?? 'auto'} data={[{ value: 'auto', label: 'Match my companion (recommended)' }, { value: 'feminine', label: 'Feminine voice' }, { value: 'masculine', label: 'Masculine voice' }, { value: 'neutral', label: 'Device default voice' }]} onChange={(v) => v && save.mutate({ look: { ...DEFAULT_LOOK, ...(p.look ?? {}), voice: v } } as any)} />
            {p.tts_voice && ((k) => k !== 'neutral' && voiceGender(p.tts_voice!) !== '?' && voiceGender(p.tts_voice!) !== (k === 'feminine' ? 'f' : 'm'))(voiceKind(p)) && <Alert color="orange" title="This voice does not match your companion">You picked "{p.tts_voice}", which sounds {voiceGender(p.tts_voice) === 'f' ? 'female' : 'male'}, but your companion looks {voiceKind(p)}. <Anchor component="button" type="button" onClick={() => save.mutate({ tts_voice: null })}>Use a matching voice instead</Anchor></Alert>}
            <Select label="Voice" placeholder="Browser default" clearable searchable value={p.tts_voice} onChange={(v) => save.mutate({ tts_voice: v })} data={[...voices].sort((a, b) => Number(b.localService) - Number(a.localService)).map((v) => ({ value: v.name, label: `${v.name} (${v.lang})${voiceGender(v.name) === 'f' ? ' · female' : voiceGender(v.name) === 'm' ? ' · male' : ''}${v.localService ? ' · on this device (smoothest)' : ' · online (can break up)'}` }))} description="If the voice breaks up or skips words, pick one marked 'on this device'. Online voices stream over the internet." nothingFoundMessage="No voices found" />
            <Stack gap={2}><Text size="sm" fw={500}>Speed ({p.tts_rate.toFixed(1)}x)</Text><Slider min={0.5} max={2} step={0.1} defaultValue={p.tts_rate} onChangeEnd={(v) => save.mutate({ tts_rate: v })} thumbLabel="Voice speed" label={null} /></Stack>
            <Stack gap={2}><Text size="sm" fw={500}>Pitch ({p.tts_pitch.toFixed(1)}) <Text span size="xs" c="dimmed">(not every voice supports it)</Text></Text><Slider min={0} max={2} step={0.1} defaultValue={p.tts_pitch} onChangeEnd={(v) => save.mutate({ tts_pitch: v })} thumbLabel="Voice pitch" label={null} /></Stack>
            <Group><Button size="xs" variant="light" disabled={!ttsSupported()} onClick={() => sp.speak(`Hi, I'm ${p.name}. This is how I sound.`, speakOpts)}>Test voice</Button>{sp.speaking && <Button size="xs" variant="subtle" onClick={sp.stop}>Stop</Button>}</Group>
            <OwnVoice p={p} onChanged={() => qc.invalidateQueries({ queryKey: ['companion', 'profile'] })} onTest={() => sp.speak(`Hi, this is my voice, but I am still an AI.`, { ...speakOpts, cloned: true })} />
            <Switch label="Talk to me with the microphone (push to talk)" checked={p.stt_enabled && p.voice_input_allowed} disabled={!p.voice_input_allowed || !mic.supported} onChange={(e) => save.mutate({ stt_enabled: e.currentTarget.checked })}
              description={!p.voice_input_allowed ? 'Off for safe-mode accounts until a guardian can approve it.' : !mic.supported ? 'Not available in this browser.' : 'Many browsers send what you say to their speech service (for example Google for Chrome) to turn it into text. Nothing is recorded by Livoriyo, and the microphone is only on while you press Talk.'} />
          </Stack></Card>
          <Card withBorder><Stack gap="sm"><Title order={5}>Greetings</Title>
            <Select label="How often" allowDeselect={false} value={p.greeting_frequency} data={[{ value: 'daily', label: 'Once a day' }, { value: 'every_visit', label: 'Every visit' }, { value: 'off', label: 'Never' }]} onChange={(v) => v && save.mutate({ greeting_frequency: v })} />
            <Select label="Proactive messages" description="Off also turns off greetings." allowDeselect={false} value={p.proactivity} data={[{ value: 'off', label: 'Off' }, { value: 'gentle', label: 'Gentle' }, { value: 'active', label: 'Active' }]} onChange={(v) => v && save.mutate({ proactivity: v })} />
            <Group grow><TextInput label="Quiet hours start" type="time" value={p.quiet_start} onChange={(e) => e.currentTarget.value && save.mutate({ quiet_start: e.currentTarget.value })} /><TextInput label="Quiet hours end" type="time" value={p.quiet_end} onChange={(e) => e.currentTarget.value && save.mutate({ quiet_end: e.currentTarget.value })} /></Group>
            <Switch label="Let my companion see which screen I am on" description="So it can talk about what you are doing, such as the topic or game you have open. It never sees what you type elsewhere. Your companion is an AI." checked={p.sees_context} onChange={(e) => save.mutate({ sees_context: e.currentTarget.checked })} />
            <Switch label="Speak greetings aloud" description="Needs 'Speak replies aloud' support in your browser. Never plays during quiet hours, and some browsers only allow speech after you click." checked={p.spoken_greeting} onChange={(e) => save.mutate({ spoken_greeting: e.currentTarget.checked })} />
            <Badge variant="light" color="gray" w="fit-content">{p.name} is always labelled as an AI</Badge>
          </Stack></Card>
        </Stack></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
