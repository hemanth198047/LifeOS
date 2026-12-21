import React, { useEffect, useRef, useState } from 'react';
import { voiceKind } from '../../alive/voiceGender';
import { Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Composer } from '../../alive/Composer';
import { useTokens } from '../../ui/kit';
import { Banner, Button, Chip, HelperText, SegmentedButtons, Snackbar, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import Slider from '@react-native-community/slider';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { useExperience } from '../../experience';
import { useApp } from '../../app';
import { AvatarPicker } from '../../alive/AvatarPicker';
import { DEFAULT_LOOK, type Look } from '../../alive/personAvatar';
import { CompanionAvatar, type AvatarKind, type AvatarState } from '../../alive/parts';
import { listVoices, useSpeaker } from '../../alive/voice';
import { OwnVoice } from '../../alive/OwnVoice';
import { fetchClone } from '../../alive/voiceClone';

const ROLE_ICON: Record<string, string> = { co_student: 'account-multiple', teacher: 'school', mentor: 'compass', productivity_coach: 'rocket-launch', critical_reviewer: 'magnify-scan', executive_assistant: 'briefcase', accountability: 'handshake' };
const STARTERS: Record<string, string[]> = {
  co_student: ['Let us study fractions together', 'Quiz me on what I learned today', 'Help me understand this without giving the answer'],
  teacher: ['Explain photosynthesis simply', 'Teach me something new in 5 minutes', 'Check if I understood this topic'],
  mentor: ['Help me pick one goal for this month', 'What is my next small step?', 'I feel stuck, help me think'],
  productivity_coach: ['Plan my day around 3 priorities', 'Help me start a task I keep avoiding', 'Plan a 25 minute focus block'],
  critical_reviewer: ['Review my idea and challenge it', 'What could go wrong with my plan?', 'Give honest feedback on my draft'],
  executive_assistant: ['Summarise my day in 5 lines', 'Help me decide between two options', 'Draft a short message for me'],
  accountability: ['Check in on my commitments', 'Help me set a promise to myself', 'What did I say I would do this week?'],
};
type Role = { id: string; label: string; blurb: string };
type Profile = { voice_source?: string; name: string; avatar: AvatarKind; look?: Look; personality: string[]; role: string; proactivity: string; greeting_frequency: string; spoken_greeting: boolean; quiet_start: string; quiet_end: string; tts_enabled: boolean; tts_voice: string | null; tts_rate: number; tts_pitch: number; stt_enabled: boolean; sees_context: boolean; voice_input_allowed: boolean; roles: Role[]; traits: string[] };
type Msg = { role: 'user' | 'assistant'; content: string; meta?: string };

export function CompanionScreen({ route }: any) {
  const o = useOnline(); const k = useTokens(); const nav = useNavigation<any>(); const { motion } = useExperience(); const prof = useGet<Profile>('/me/companion'); const ai = useGet<any>('/me/ai'); const { act, banner, msg, setMsg } = useAct(); const sp = useSpeaker();
  const [tab, setTab] = useState(route?.params?.tab === 'settings' ? 'settings' : 'chat'); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState<string>(route?.params?.prompt ?? ''); const [busy, setBusy] = useState(false); const [role, setRole] = useState<string | null>(null); const [name, setName] = useState<string | null>(null);
  const [voices, setVoices] = useState<{ identifier: string; name: string; language: string }[]>([]); const scroll = useRef<any>(null);
  useEffect(() => { listVoices().then(setVoices); }, []); useEffect(() => { scroll.current?.scrollToEnd({ animated: motion !== 'off' }); }, [msgs, busy]);   // eslint-disable-line react-hooks/exhaustive-deps
  const p = prof.data; const save = async (b: Partial<Profile>) => { const before = prof.data; prof.setData((old) => ({ ...(old as Profile), ...b })); const r = await act<Profile>('PUT', '/me/companion', b, 'Saved'); if (r) prof.setData((old) => ({ ...(old as Profile), ...r })); else prof.setData(before); };   // shows the change at once; undone (with a message at the bottom) if the server says no
  const activeRole = role ?? p?.role ?? 'teacher'; const vo = { voice: p?.tts_voice, rate: p?.tts_rate, pitch: p?.tts_pitch, gender: voiceKind(p), clone: p?.voice_source === 'cloned' ? (t: string) => fetchClone(o.session, t) : undefined, lipSync: motion !== 'off' };
  const send = async () => {
    const q = text.trim(); if (!q || busy) return; setText(''); sp.stop(); const history = msgs.filter((m) => !m.meta).slice(-8).map(({ role, content }) => ({ role, content })); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true);
    try { const r = await o.send<any>('POST', '/companion/chat', { message: q, role: activeRole, history }); if (r.ok && p?.tts_enabled) sp.speak(r.answer, vo);
      setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, meta: r.crisis ? 'built-in safety reply' : `${r.provider}${r.paid ? ' · paid' : ''}` } : { role: 'assistant', content: r.error, meta: 'unavailable' }]);
    } catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: e?.message ?? 'Failed', meta: 'unavailable' }]); } finally { setBusy(false); }
  };
  const state: AvatarState = busy ? 'thinking' : sp.speaking ? 'speaking' : 'idle';
  const { store } = useApp(); const [askName, setAskName] = useState(false); const [nameDraft, setNameDraft] = useState('');
  useEffect(() => { store.kvGet('name_prompt').then((v: string | null) => setAskName(v !== 'done')).catch(() => setAskName(false)); }, [store]);
  const nameOk = nameDraft.trim().length > 0 && nameDraft.trim().length <= 24 && /^[\p{L}\p{N} '_-]+$/u.test(nameDraft.trim());
  const finishName = (n?: string) => { store.kvSet('name_prompt', 'done'); setAskName(false); if (n) save({ name: n.trim() }); };
  return (
    <OnlineScreen title={p?.name ?? 'Companion'} scroll={false}>
      {!p ? <Text style={{ margin: 16 }}>Loading…</Text> : <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><CompanionAvatar look={p.look} kind={p.avatar} state={state} viseme={state === 'speaking' ? sp.viseme : undefined} size={56} label={`${p.name}, AI companion`} /><View style={{ flex: 1 }}><Text variant="titleMedium">{tab === 'settings' ? `${p.name}'s settings` : p.name}</Text><Text variant="bodySmall">{tab === 'settings' ? 'Look, voice, greetings and privacy' : "Your AI companion. I'm an AI, not a person."}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={tab === 'settings' ? 'Back to chat' : 'Companion settings'} onPress={() => setTab(tab === 'settings' ? 'chat' : 'settings')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: k.tint(k.primary, 0.14), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={tab === 'settings' ? 'close' : 'cog-outline'} size={23} color={k.primary} /></Pressable></View>
        {banner}
        {askName && p.name === 'Lumi' && <Card style={{ marginHorizontal: 12, marginBottom: 8 }}><View style={{ padding: 12, gap: 6 }}>
          <Text variant="titleSmall">Give your companion a name</Text>
          <Text variant="bodySmall">Pick any name you like. It is only a name: your companion is always an AI. You can change it any time in Settings.</Text>
          <TextInput mode="outlined" dense label="Name" maxLength={24} value={nameDraft} onChangeText={setNameDraft} placeholder="For example Nova" error={!!nameDraft && !nameOk} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{['Sage', 'Nova', 'Aria', 'Milo', 'Zara', 'Kiran', 'Sunny', 'Ivy'].map((n) => <Chip key={n} compact onPress={() => setNameDraft(n)}>{n}</Chip>)}</View>
          <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" disabled={!nameOk} onPress={() => finishName(nameDraft)}>Save name</Button><Button onPress={() => finishName()}>Keep {p.name}</Button></View></View></Card>}
        {tab === 'chat' ? <View style={{ flex: 1 }}>
          {ai.data && !ai.data.enabled && <Banner visible actions={[{ label: 'AI settings', onPress: () => nav.navigate('AiSettings') }]}>Turn AI on and connect a provider (free ones work) to chat with {p.name}. Greetings work without AI.</Banner>}
          <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8, flexGrow: 1 }} accessibilityLiveRegion="polite" keyboardShouldPersistTaps="handled">
            {msgs.length === 0 && <View style={{ gap: 10 }}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>How should {p.name} help you right now?</Text>
              <Text style={{ color: k.muted, fontSize: 13 }}>{p.name} is one AI companion that can play different roles. Pick the one that fits what you want to do; you can change it any time.</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{p.roles.map((r) => { const on = activeRole === r.id; return (
                <Pressable key={r.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setRole(r.id)} style={{ width: '48.5%', flexGrow: 1, padding: 12, borderRadius: 18, backgroundColor: on ? k.primary : k.card, borderWidth: 1.5, borderColor: on ? k.primary : k.line, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><MaterialCommunityIcons name={(ROLE_ICON[r.id] ?? 'account-star') as any} size={19} color={on ? '#fff' : k.primary} /><Text style={{ fontWeight: '800', color: on ? '#fff' : k.ink, flex: 1 }} numberOfLines={1}>{r.label}</Text></View>
                  <Text style={{ fontSize: 12, lineHeight: 16, color: on ? 'rgba(255,255,255,0.9)' : k.muted }}>{r.blurb}</Text>
                </Pressable>); })}</View>
              <Text style={{ fontWeight: '800', color: k.ink, marginTop: 6 }}>Or start with one of these</Text>
              {(STARTERS[activeRole] ?? STARTERS.teacher).map((q) => <Pressable key={q} accessibilityRole="button" onPress={() => setText(q)} style={{ padding: 12, borderRadius: 16, backgroundColor: k.tint(k.primary, 0.1), borderWidth: 1, borderColor: k.line }}><Text style={{ color: k.ink }}>💬 {q}</Text></Pressable>)}
            </View>}
            {msgs.length > 0 && <Text variant="labelSmall" style={{ color: k.muted, textAlign: 'center' }}>{p.name} is helping as: {p.roles.find((r) => r.id === activeRole)?.label}</Text>}
            {msgs.map((m, i) => <Card key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%' }}><Card.Content><Text selectable>{m.content}</Text>{m.meta ? <Text variant="labelSmall" style={{ opacity: 0.7 }}>{m.meta}</Text> : null}</Card.Content></Card>)}
            {busy && <Text>{p.name} is thinking…</Text>}
          </ScrollView>
          <Composer value={text} onChange={setText} onSend={send} busy={busy} placeholder={`Type or speak to ${p.name}…`} />
          {sp.speaking && <Button compact onPress={sp.stop} icon="volume-off">Stop voice</Button>}
          <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 14, marginBottom: 10, alignItems: 'flex-start' }}><MaterialCommunityIcons name="shield-check-outline" size={16} color={k.muted} style={{ marginTop: 1 }} /><Text style={{ flex: 1, fontSize: 11.5, lineHeight: 16, color: k.muted }}>{p.name} is an AI. Your messages go to the AI provider you chose and are not stored by Livoriyo. If you feel unsafe or very low, please talk to a trusted adult or a helpline.</Text></View>
        </View> : <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 96 }} keyboardShouldPersistTaps="handled">
          <Card><Card.Title title="You and your companion" /><Card.Content style={{ gap: 8 }}>
            <TextInput mode="outlined" label="Name" maxLength={24} value={name ?? p.name} onChangeText={setName} onEndEditing={() => name !== null && name.trim() && name !== p.name && save({ name: name.trim() })} />
            <Text variant="titleSmall">Look</Text><AvatarPicker avatar={p.avatar} look={p.look} onSave={(b) => save(b as any)} />
            <Text variant="titleSmall">Personality (up to 4)</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{p.traits.map((t) => <Chip key={t} selected={p.personality.includes(t)} onPress={() => save({ personality: (p.personality.includes(t) ? p.personality.filter((x) => x !== t) : [...p.personality, t]).slice(0, 4) })}>{t}</Chip>)}</View>
            <Text variant="titleSmall">Default role</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{p.roles.map((r) => <Chip key={r.id} selected={p.role === r.id} onPress={() => save({ role: r.id })}>{r.label}</Chip>)}</View>
          </Card.Content></Card>
          <Card><Card.Title title="Voice" /><Card.Content style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={p.tts_enabled} onValueChange={(v) => save({ tts_enabled: v })} accessibilityLabel="Speak replies aloud" /><Text style={{ flex: 1 }}>Speak replies aloud</Text></View>
            <Text variant="titleSmall">Voice</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Chip selected={!p.tts_voice} onPress={() => save({ tts_voice: null })}>Phone default</Chip>{voices.slice(0, 40).map((v) => <Chip key={v.identifier} selected={p.tts_voice === v.identifier} onPress={() => save({ tts_voice: v.identifier })}>{v.name} ({v.language})</Chip>)}</View>
            <Text>Speed ({p.tts_rate.toFixed(1)}x)</Text><Slider minimumValue={0.5} maximumValue={2} step={0.1} value={p.tts_rate} onSlidingComplete={(v) => save({ tts_rate: v })} accessibilityLabel="Voice speed" />
            <Text>Pitch ({p.tts_pitch.toFixed(1)})</Text><Slider minimumValue={0} maximumValue={2} step={0.1} value={p.tts_pitch} onSlidingComplete={(v) => save({ tts_pitch: v })} accessibilityLabel="Voice pitch" />
            <Text variant="titleSmall">Voice type</Text><Text variant="bodySmall">Your companion looks {voiceKind(p)}. The voice follows the picture unless you choose otherwise.</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{([['auto', 'Match my companion'], ['feminine', 'Feminine'], ['masculine', 'Masculine'], ['neutral', 'Device default']] as const).map(([v, l]) => <Chip key={v} selected={(p.look?.voice ?? 'auto') === v} onPress={() => save({ look: { ...DEFAULT_LOOK, ...(p.look ?? {}), voice: v } } as any)}>{l}</Chip>)}</View>
            <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="outlined" onPress={() => sp.speak(`Hi, I'm ${p.name}. This is how I sound.`, vo)}>Test voice</Button>{sp.speaking && <Button onPress={sp.stop}>Stop</Button>}</View>
            <OwnVoice onChanged={() => prof.reload?.()} onTest={() => sp.speak('Hi, this is my voice, but I am still an AI.', { ...vo, clone: (t: string) => fetchClone(o.session, t) })} />
            <HelperText type="info" visible>The microphone button in the chat turns your speech into text using your phone's speech recognition. Nothing is sent until you press send.</HelperText>
          </Card.Content></Card>
          <Card><Card.Title title="Greetings" /><Card.Content style={{ gap: 8 }}>
            <Text variant="titleSmall">How often</Text><SegmentedButtons value={p.greeting_frequency} onValueChange={(v) => save({ greeting_frequency: v })} buttons={[{ value: 'daily', label: 'Once a day' }, { value: 'every_visit', label: 'Every visit' }, { value: 'off', label: 'Never' }]} />
            <Text variant="titleSmall">Proactive messages (off also turns off greetings)</Text><SegmentedButtons value={p.proactivity} onValueChange={(v) => save({ proactivity: v })} buttons={[{ value: 'off', label: 'Off' }, { value: 'gentle', label: 'Gentle' }, { value: 'active', label: 'Active' }]} />
            <View style={{ flexDirection: 'row', gap: 8 }}><TextInput style={{ flex: 1 }} mode="outlined" label="Quiet from (HH:MM)" defaultValue={p.quiet_start?.slice(0, 5)} onEndEditing={(e) => /^\d\d:\d\d$/.test(e.nativeEvent.text) && save({ quiet_start: e.nativeEvent.text })} /><TextInput style={{ flex: 1 }} mode="outlined" label="Quiet until (HH:MM)" defaultValue={p.quiet_end?.slice(0, 5)} onEndEditing={(e) => /^\d\d:\d\d$/.test(e.nativeEvent.text) && save({ quiet_end: e.nativeEvent.text })} /></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={p.sees_context} onValueChange={(v) => save({ sees_context: v })} accessibilityLabel="Let my companion see which screen I am on" /><Text style={{ flex: 1 }}>Let my companion see which screen I am on, so it can talk about what you are doing (topic or game you have open). Your companion is an AI.</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={p.spoken_greeting} onValueChange={(v) => save({ spoken_greeting: v })} accessibilityLabel="Speak greetings aloud" /><Text style={{ flex: 1 }}>Speak greetings aloud (never during quiet hours)</Text></View>
            <Chip icon="robot-outline">{p.name} is always labelled as an AI</Chip>
          </Card.Content></Card>
        </ScrollView>}
      </View>}
      <Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={5000} action={{ label: 'OK', onPress: () => setMsg(null) }}>{msg}</Snackbar>
    </OnlineScreen>
  );
}
