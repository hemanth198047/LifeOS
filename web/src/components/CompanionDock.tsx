import { useCallback, useEffect, useRef, useState } from 'react';
import { voiceKind } from '../voiceGender';
import { ActionIcon, Badge, Box, Group, Paper, ScrollArea, Switch, Text, TextInput, Tooltip } from '@mantine/core';
import { IconMicrophone, IconPlayerStop, IconSend, IconX } from '@tabler/icons-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NameCompanion, needsName } from './NameCompanion';
import { useLocation } from 'react-router-dom';
import { api } from '../api';
import { useExperience } from '../experience';
import { useWorkspaces } from '../workspace';
import { useListener, useSpeaker } from '../voice';
import type { Look } from './personAvatar';
import { CompanionAvatar, type AvatarKind } from './CompanionAvatar';
import { currentPageContext, minutesInSession, onCompanionEvent, recentEvents, resetSessionClock, screenForPath } from '../companionBus';

type Profile = { name: string; avatar: AvatarKind; look?: Look; voice_source?: string; role: string; proactivity: string; tts_enabled: boolean; tts_voice: string | null; tts_rate: number; tts_pitch: number; stt_enabled: boolean; voice_input_allowed: boolean; sees_context: boolean; conversation_mode: boolean };
type Msg = { role: 'user' | 'assistant'; content: string };

/**
 * The companion, on every page. Text always works. Speaking aloud follows the user's voice settings. The microphone only ever starts when the user turns it on here,
 * is visibly on while it is on, and is never open while the companion is speaking (it would hear itself). The companion always says it is an AI.
 */
export function CompanionDock() {
  const { pathname } = useLocation(); const { current } = useWorkspaces(); const { prefs } = useExperience();
  const prof = useQuery({ queryKey: ['companion-profile'], queryFn: () => api<Profile>('/me/companion'), staleTime: 60_000 });
  const p = prof.data; const qc = useQueryClient(); const [nameDone, setNameDone] = useState(false);
  const saveName = (n: string) => { api('/me/companion', 'PUT', { name: n }).then(() => { qc.invalidateQueries({ queryKey: ['companion-profile'] }); qc.invalidateQueries({ queryKey: ['companion'] }); }).catch(() => { /* the name stays as it was */ }); };
  const [open, setOpen] = useState(false); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const [hands, setHands] = useState(false); const [caption, setCaption] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const gesture = useRef(false); const noSpeech = useRef(0); const handsRef = useRef(false); handsRef.current = hands; const msgsRef = useRef<Msg[]>([]); msgsRef.current = msgs;
  const speaker = useSpeaker();
  const ws = current?.id;

  useEffect(() => { const f = () => { gesture.current = true; }; window.addEventListener('pointerdown', f, { once: true }); window.addEventListener('keydown', f, { once: true }); return () => { window.removeEventListener('pointerdown', f); window.removeEventListener('keydown', f); }; }, []);

  const ctx = useCallback((mode: 'voice' | 'text') => { const pc = currentPageContext(); return { screen: pc.screen ?? screenForPath(pathname), entity_type: pc.entity_type, entity_id: pc.entity_id, recent_events: recentEvents(), mode }; }, [pathname]);
  const speakOut = useCallback((t: string, then?: () => void, polite?: boolean) => { if (!p) return; speaker.speak(t, { polite, voice: p.tts_voice, rate: p.tts_rate, pitch: p.tts_pitch, gender: voiceKind(p), cloned: p.voice_source === 'cloned' }, then); }, [p, speaker]);

  const send = useCallback(async (raw: string) => {
    const q = raw.trim(); if (!q || !ws || !p) return; setErr(null); setText(''); setOpen(true); const hist = msgsRef.current.slice(-8); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true); speaker.stop();
    const spoken = handsRef.current || p.tts_enabled;
    try {
      const r = await api<{ ok: boolean; answer?: string; error?: string }>(`/workspaces/${ws}/companion/chat`, 'POST', { message: q, history: hist, context: ctx(spoken ? 'voice' : 'text') });
      const a = r.ok ? (r.answer ?? '') : (r.error ?? 'I could not answer just now.'); setMsgs((m) => [...m, { role: 'assistant', content: a }]); setCaption(a);
      if (r.ok && spoken) speakOut(a); 
    } catch (e: any) { setErr(e?.message ?? 'Something went wrong. You can try again or type instead.'); setHands(false); }
    finally { setBusy(false); }
  }, [ws, p, ctx, speaker, speakOut]);

  const listener = useListener((t) => { noSpeech.current = 0; void send(t); });
  const canTalk = !!p && p.stt_enabled && p.voice_input_allowed && listener.supported;
  useEffect(() => { if (listener.error?.includes('did not hear')) { noSpeech.current++; if (noSpeech.current >= 3) { setHands(false); noSpeech.current = 0; setErr('I stopped listening because I did not hear anything. Turn hands-free back on when you are ready.'); } } else if (listener.error) setHands(false); }, [listener.error]);
  // The loop: listen -> think -> speak -> listen again. Never listens while speaking or waiting for a reply.
  const startRef = useRef(listener.start); startRef.current = listener.start;
  useEffect(() => {
    if (!hands || !canTalk || listener.listening || speaker.speaking || busy) return;
    const t = setTimeout(() => { if (handsRef.current) startRef.current(); }, 700); return () => clearTimeout(t);
  }, [hands, canTalk, listener.listening, speaker.speaking, busy]);
  useEffect(() => { if (!hands) listener.stop(); }, [hands]); // eslint-disable-line react-hooks/exhaustive-deps
  const interrupt = () => { speaker.stop(); if (canTalk) listener.start(); };

  // Proactive lines: the server decides whether to speak. Shown as a caption; spoken only after the user has clicked or typed somewhere (browsers block earlier speech) and never while listening.
  useEffect(() => {
    if (!ws || !p || prefs.focus_mode) return;
    return onCompanionEvent(async (kind, c) => {
      try {
        const r = await api<{ speak: boolean; text?: string }>(`/workspaces/${ws}/companion/event`, 'POST', { kind, context: { screen: c.screen ?? screenForPath(location.pathname), entity_type: c.entity_type, entity_id: c.entity_id } });
        if (r.speak && r.text) { setCaption(r.text); setMsgs((m) => [...m, { role: 'assistant', content: r.text! }]); if (gesture.current && p.tts_enabled && !listener.listening) speakOut(r.text, undefined, true); }
      } catch { /* a missed nudge is fine */ }
    });
  }, [ws, p, prefs.focus_mode, listener.listening, speakOut]);
  useEffect(() => { resetSessionClock(); const t = setInterval(() => { if (minutesInSession() >= 45) { resetSessionClock(); import('../companionBus').then((m) => m.emitCompanionEvent('long_session')); } }, 60_000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!caption) return; const t = setTimeout(() => setCaption(null), 12_000); return () => clearTimeout(t); }, [caption]);

  if (!p || !ws || prefs.focus_mode || pathname === '/companion') return null;
  const state = listener.listening ? 'listening' : speaker.speaking ? 'speaking' : busy ? 'thinking' : 'idle';
  return (
    <Box style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 300, maxWidth: 'min(380px, calc(100vw - 32px))' }} data-testid="companion-dock">
      {open ? (
        <Paper withBorder shadow="md" radius="md" p="sm" role="dialog" aria-label={`${p.name}, your AI companion`}>
          {needsName(p.name) && !nameDone && <Box mb="xs"><NameCompanion name={p.name} onSave={saveName} onDone={() => setNameDone(true)} /></Box>}
          <Group justify="space-between" wrap="nowrap" mb={4}>
            <Group gap="xs" wrap="nowrap"><CompanionAvatar look={p.look} kind={p.avatar} state={state} size={40} label={p.name} viseme={speaker.viseme} /><div><Text fw={600} size="sm">{p.name}</Text><Badge size="xs" variant="light">AI companion</Badge></div></Group>
            <Group gap={4}>{speaker.speaking && <Tooltip label="Stop talking and listen"><ActionIcon variant="light" onClick={interrupt} aria-label="Interrupt and listen"><IconPlayerStop size={16} /></ActionIcon></Tooltip>}
              <ActionIcon variant="subtle" color="gray" onClick={() => { speaker.stop(); setHands(false); setOpen(false); }} aria-label="Close companion"><IconX size={16} /></ActionIcon></Group>
          </Group>
          <ScrollArea.Autosize mah={220} type="auto"><div aria-live="polite" data-testid="dock-log">
            {msgs.length === 0 && <Text size="sm" c="dimmed">Hi, I'm {p.name}, an AI. {p.sees_context ? 'I can see which screen you are on, so just ask about what you are doing.' : 'Ask me anything.'}</Text>}
            {msgs.slice(-6).map((m, i) => <Text key={i} size="sm" ta={m.role === 'user' ? 'right' : 'left'} c={m.role === 'user' ? 'dimmed' : undefined} mb={4}>{m.content}</Text>)}
            {busy && <Text size="sm" c="dimmed">Thinking...</Text>}</div></ScrollArea.Autosize>
          {listener.listening && <Badge color="red" variant="filled" mt={4} data-testid="mic-live">Microphone on - listening</Badge>}
          {listener.interim && <Text size="xs" c="dimmed" mt={2}>{listener.interim}</Text>}
          {(err ?? listener.error) && <Text size="xs" mt={4} role="alert" style={{ color: 'light-dark(#c92a2a, #ffa8a8)' }}>{err ?? listener.error}</Text>}
          <form onSubmit={(e) => { e.preventDefault(); void send(text); }}><Group gap={4} mt="xs" wrap="nowrap">
            <TextInput style={{ flex: 1 }} size="xs" value={text} onChange={(e) => setText(e.currentTarget.value)} placeholder="Type to talk" aria-label="Message to your companion" />
            {canTalk && <Tooltip label={listener.listening ? 'Stop listening' : 'Speak once'}><ActionIcon variant={listener.listening ? 'filled' : 'light'} color={listener.listening ? 'red' : undefined} onClick={() => (listener.listening ? listener.stop() : (speaker.stop(), listener.start()))} aria-label={listener.listening ? 'Stop listening' : 'Speak'}><IconMicrophone size={16} /></ActionIcon></Tooltip>}
            <ActionIcon type="submit" variant="filled" aria-label="Send" disabled={!text.trim() || busy}><IconSend size={16} /></ActionIcon></Group></form>
          {canTalk && <Switch mt="xs" size="xs" checked={hands} onChange={(e) => { setHands(e.currentTarget.checked); noSpeech.current = 0; setErr(null); }} label="Hands-free conversation" description="Keeps the microphone on between replies until you turn this off." />}
          {!canTalk && p && <Text size="xs" c="dimmed" mt={6}>{!p.voice_input_allowed ? 'Voice input is off for this account.' : !p.stt_enabled ? 'Turn on the microphone in Companion settings to talk out loud.' : 'This browser cannot listen. You can type.'}</Text>}
        </Paper>
      ) : (
        <Group gap="xs" align="flex-end" wrap="nowrap" justify="flex-end">
          {caption && <Paper withBorder shadow="sm" radius="md" p="xs" maw={260} aria-live="polite" data-testid="dock-caption"><Text size="sm">{caption}</Text></Paper>}
          <Tooltip label={`Talk to ${p.name} (AI companion)`}><ActionIcon size={56} radius="xl" variant="light" onClick={() => setOpen(true)} aria-label={`Open ${p.name}, your AI companion`} data-testid="dock-open"><CompanionAvatar look={p.look} kind={p.avatar} state={state} size={44} label={p.name} viseme={speaker.viseme} /></ActionIcon></Tooltip>
        </Group>
      )}
    </Box>
  );
}
