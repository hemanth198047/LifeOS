import { fetchClone } from './voiceClone';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { voiceKind } from './voiceGender';
import { ScrollView, View } from 'react-native';
import { Chip, IconButton, Surface, Switch, Text, TextInput } from '../ui/paper';
import { useOnline } from '../online';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardPad } from '../ui/keyboard';
import { useExperience } from '../experience';
import { CompanionAvatar, type AvatarKind } from './parts';
import { useSpeaker } from './voice';
import type { Look } from './personAvatar';
import { useListener } from './listen';
import { currentPageContext, currentRoute, minutesInSession, onCompanionEvent, recentEvents, resetSessionClock, emitCompanionEvent } from './bus';

type Profile = { voice_source?: string; name: string; avatar: AvatarKind; look?: Look; role: string; proactivity: string; tts_enabled: boolean; tts_voice: string | null; tts_rate: number; tts_pitch: number; stt_enabled: boolean; voice_input_allowed: boolean; sees_context: boolean };
type Msg = { role: 'user' | 'assistant'; content: string };

/** The companion on every screen (same behaviour as the web dock). Always says it is an AI; the microphone starts only when the user turns it on and is shown while it is on. */
export function CompanionDock({ route, onOpenFull }: { route?: string; onOpenFull?: () => void }) {
  const o = useOnline(); const { prefs, motion } = useExperience(); const [p, setP] = useState<Profile | null>(null);
  const [open, setOpen] = useState(false); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [hands, setHands] = useState(false);
  const [caption, setCaption] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const handsRef = useRef(false); handsRef.current = hands; const msgsRef = useRef<Msg[]>([]); msgsRef.current = msgs; const noSpeech = useRef(0); const scroll = useRef<any>(null);
  const sp = useSpeaker(); const inset = useSafeAreaInsets(); const pad = useKeyboardPad();
  useEffect(() => { if (!o.ready) return; let live = true; o.send<Profile>('GET', '/me/companion').then((r) => { if (live) setP(r); }).catch(() => undefined); return () => { live = false; }; }, [o.ready, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const vo = { voice: p?.tts_voice, rate: p?.tts_rate, pitch: p?.tts_pitch, gender: voiceKind(p), clone: p?.voice_source === 'cloned' ? (t: string) => fetchClone(o.session, t) : undefined, lipSync: motion !== 'off' };
  const ctx = useCallback((mode: 'voice' | 'text') => { const c = currentPageContext(); return { screen: c.screen, entity_type: c.entity_type, entity_id: c.entity_id, recent_events: recentEvents(), mode }; }, []);

  const send = useCallback(async (raw: string) => {
    const q = raw.trim(); if (!q || !p) return; setErr(null); setText(''); setOpen(true); const history = msgsRef.current.slice(-8); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true); sp.stop();
    const spoken = handsRef.current || p.tts_enabled;
    try {
      const r = await o.send<any>('POST', '/companion/chat', { message: q, history, context: ctx(spoken ? 'voice' : 'text') }); const a = r.ok ? r.answer : (r.error ?? 'I could not answer just now.');
      setMsgs((m) => [...m, { role: 'assistant', content: a }]); setCaption(a); if (r.ok && spoken) sp.speak(a, vo);
    } catch (e: any) { setErr(e?.message ?? 'Something went wrong. You can try again or type instead.'); setHands(false); } finally { setBusy(false); }
  }, [p, o, ctx, sp, vo]);

  const ls = useListener((t) => { noSpeech.current = 0; void send(t); });
  const canTalk = !!p && p.stt_enabled && p.voice_input_allowed && ls.supported;
  useEffect(() => { if (ls.error?.includes('did not hear')) { noSpeech.current++; if (noSpeech.current >= 3) { setHands(false); noSpeech.current = 0; setErr('I stopped listening because I did not hear anything. Turn hands-free back on when you are ready.'); } } else if (ls.error) setHands(false); }, [ls.error]);
  const startRef = useRef(ls.start); startRef.current = ls.start;
  // listen -> think -> speak -> listen again; never listens while speaking or waiting for a reply
  useEffect(() => { if (!hands || !canTalk || ls.listening || sp.speaking || busy) return; const t = setTimeout(() => { if (handsRef.current) void startRef.current(); }, 700); return () => clearTimeout(t); }, [hands, canTalk, ls.listening, sp.speaking, busy]);
  useEffect(() => { if (!hands) ls.stop(); }, [hands]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!o.ready || !p || prefs.focus_mode) return;
    return onCompanionEvent(async (kind, c) => { try { const r = await o.send<any>('POST', '/companion/event', { kind, context: { screen: c.screen, entity_type: c.entity_type, entity_id: c.entity_id } }); if (r.speak && r.text) { setCaption(r.text); setMsgs((m) => [...m, { role: 'assistant', content: r.text }]); if (p.tts_enabled && !ls.listening) sp.speak(r.text, { ...vo, polite: true }); } } catch { /* a missed nudge is fine */ } });
  }, [o, p, prefs.focus_mode, ls.listening]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { resetSessionClock(); const t = setInterval(() => { if (minutesInSession() >= 45) { resetSessionClock(); emitCompanionEvent('long_session'); } }, 60_000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!caption) return; const t = setTimeout(() => setCaption(null), 12_000); return () => clearTimeout(t); }, [caption]);
  useEffect(() => { scroll.current?.scrollToEnd?.({ animated: false }); }, [msgs, busy]);

  if (!o.ready || !p || prefs.focus_mode || ['Companion', 'CompanionStudio', 'Today', 'Buddy', 'Spaces', 'NeedsAttention'].includes(String(route ?? currentRoute()))) return null;   // Today has its own companion card
  if (pad && !open) return null;   // never float over the box being typed in
  const onTab = ['Tasks', 'Play'].includes(String(route));
  const state = ls.listening ? 'listening' : sp.speaking ? 'speaking' : busy ? 'thinking' : 'idle';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: pad ? 8 : (onTab ? 136 : 16 + inset.bottom), alignItems: 'flex-end', paddingHorizontal: 12 }}>
      {open ? (
        <Surface elevation={4} style={{ width: '100%', maxWidth: 420, borderRadius: 16, padding: 10, maxHeight: 420 }} accessibilityLabel={`${p.name}, your AI companion`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <CompanionAvatar look={p.look} kind={p.avatar} state={state} viseme={state === 'speaking' ? sp.viseme : undefined} size={40} label={p.name} />
            <View style={{ flex: 1 }}><Text variant="titleSmall">{p.name}</Text><Chip compact style={{ alignSelf: 'flex-start' }} textStyle={{ fontSize: 11 }}>AI companion</Chip></View>
            {sp.speaking && <IconButton icon="stop" accessibilityLabel="Stop talking and listen" onPress={() => { sp.stop(); if (canTalk) void ls.start(); }} />}
            <IconButton icon="close" accessibilityLabel="Close companion" onPress={() => { sp.stop(); setHands(false); setOpen(false); }} />
          </View>
          <ScrollView ref={scroll} style={{ maxHeight: 180, marginVertical: 6 }} accessibilityLiveRegion="polite">
            {msgs.length === 0 && <Text variant="bodySmall">Hi, I'm {p.name}, an AI. {p.sees_context ? 'I can see which screen you are on, so just ask about what you are doing.' : 'Ask me anything.'}</Text>}
            {msgs.slice(-6).map((m, i) => <Text key={i} variant="bodyMedium" style={{ textAlign: m.role === 'user' ? 'right' : 'left', opacity: m.role === 'user' ? 0.7 : 1, marginBottom: 4 }}>{m.content}</Text>)}
            {busy && <Text variant="bodySmall">Thinking…</Text>}
          </ScrollView>
          {ls.listening && <Chip icon="microphone" selected style={{ alignSelf: 'flex-start' }} accessibilityLabel="Microphone on, listening">Microphone on · listening</Chip>}
          {!!ls.interim && <Text variant="bodySmall">{ls.interim}</Text>}
          {!!(err ?? ls.error) && <Text variant="bodySmall" accessibilityRole="alert" style={{ color: '#b91c1c' }}>{err ?? ls.error}</Text>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <TextInput style={{ flex: 1 }} mode="outlined" dense placeholder="Type to talk" accessibilityLabel="Message to your companion" value={text} onChangeText={setText} onSubmitEditing={() => void send(text)} returnKeyType="send" />
            {canTalk && <IconButton icon={ls.listening ? 'microphone-off' : 'microphone'} mode={ls.listening ? 'contained' : 'outlined'} accessibilityLabel={ls.listening ? 'Stop listening' : 'Speak'} onPress={() => (ls.listening ? ls.stop() : (sp.stop(), void ls.start()))} />}
            <IconButton icon="send" mode="contained" accessibilityLabel="Send" disabled={!text.trim() || busy} onPress={() => void send(text)} />
          </View>
          {canTalk ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}><Switch value={hands} onValueChange={(v) => { setHands(v); noSpeech.current = 0; setErr(null); }} accessibilityLabel="Hands-free conversation" /><Text variant="bodySmall" style={{ flex: 1 }}>Hands-free conversation (microphone stays on between replies until you turn this off)</Text></View>
            : <Text variant="bodySmall" style={{ marginTop: 4 }}>{!p.voice_input_allowed ? 'Voice input is off for this account.' : !p.stt_enabled ? 'Turn on the microphone in Companion settings to talk out loud.' : 'Talking out loud needs the full Livoriyo app. Here, use your keyboard\'s microphone key.'}</Text>}
        </Surface>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }} pointerEvents="box-none">
          {caption && <Surface elevation={3} style={{ borderRadius: 12, padding: 8, maxWidth: 240 }} accessibilityLiveRegion="polite"><Text variant="bodySmall">{caption}</Text></Surface>}
          <Surface elevation={4} style={{ borderRadius: 32 }}><IconButton size={34} icon={() => <CompanionAvatar look={p.look} kind={p.avatar} state={state} viseme={state === 'speaking' ? sp.viseme : undefined} size={44} label={p.name} />} accessibilityLabel={`Open ${p.name}, your AI companion`} accessibilityHint="Press and hold for a quick chat" onPress={() => (onOpenFull ? onOpenFull() : setOpen(true))} onLongPress={() => setOpen(true)} style={{ margin: 6, width: 52, height: 52 }} /></Surface>
        </View>
      )}
    </View>
  );
}
