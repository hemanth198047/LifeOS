import React, { useEffect, useRef, useState } from 'react';
import { voiceKind } from '../../alive/voiceGender';
import { ScrollView, View } from 'react-native';
import { Banner, Button, Chip, HelperText, SegmentedButtons, Snackbar, Switch, Text, TextInput } from 'react-native-paper';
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
import { fetchClone } from '../../alive/ownVoice';

type Role = { id: string; label: string; blurb: string };
type Profile = { voice_source?: string; name: string; avatar: AvatarKind; look?: Look; personality: string[]; role: string; proactivity: string; greeting_frequency: string; spoken_greeting: boolean; quiet_start: string; quiet_end: string; tts_enabled: boolean; tts_voice: string | null; tts_rate: number; tts_pitch: number; stt_enabled: boolean; sees_context: boolean; voice_input_allowed: boolean; roles: Role[]; traits: string[] };
type Msg = { role: 'user' | 'assistant'; content: string; meta?: string };

export function CompanionScreen({ route }: any) {
  const o = useOnline(); const nav = useNavigation<any>(); const { motion } = useExperience(); const prof = useGet<Profile>('/me/companion'); const ai = useGet<any>('/me/ai'); const { act, banner, msg, setMsg } = useAct(); const sp = useSpeaker();
  const [tab, setTab] = useState(route?.params?.tab === 'settings' ? 'settings' : 'chat'); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [role, setRole] = useState<string | null>(null); const [name, setName] = useState<string | null>(null);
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}><CompanionAvatar look={p.look} kind={p.avatar} state={state} viseme={state === 'speaking' ? sp.viseme : undefined} size={64} label={`${p.name}, AI companion`} /><View style={{ flex: 1 }}><Text variant="titleMedium">{p.name}</Text><Text variant="bodySmall">Your AI companion. I'm an AI, not a person.</Text></View></View>
        <SegmentedButtons style={{ marginHorizontal: 12 }} value={tab} onValueChange={setTab} buttons={[{ value: 'chat', label: 'Chat' }, { value: 'settings', label: 'Settings' }]} />
        {banner}
        {askName && p.name === 'Lumi' && <Card style={{ marginHorizontal: 12, marginBottom: 8 }}><View style={{ padding: 12, gap: 6 }}>
          <Text variant="titleSmall">Give your companion a name</Text>
          <Text variant="bodySmall">Pick any name you like. It is only a name: your companion is always an AI. You can change it any time in Settings.</Text>
          <TextInput mode="outlined" dense label="Name" maxLength={24} value={nameDraft} onChangeText={setNameDraft} placeholder="For example Nova" error={!!nameDraft && !nameOk} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{['Sage', 'Nova', 'Aria', 'Milo', 'Zara', 'Kiran', 'Sunny', 'Ivy'].map((n) => <Chip key={n} compact onPress={() => setNameDraft(n)}>{n}</Chip>)}</View>
          <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" disabled={!nameOk} onPress={() => finishName(nameDraft)}>Save name</Button><Button onPress={() => finishName()}>Keep {p.name}</Button></View></View></Card>}
        {tab === 'chat' ? <View style={{ flex: 1 }}>
          {ai.data && !ai.data.enabled && <Banner visible actions={[{ label: 'AI settings', onPress: () => nav.navigate('AiSettings') }]}>Turn AI on and connect a provider (free ones work) to chat with {p.name}. Greetings work without AI.</Banner>}
          <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, padding: 10 }}>{p.roles.map((r) => <Chip key={r.id} selected={activeRole === r.id} onPress={() => setRole(r.id)}>{r.label}</Chip>)}</ScrollView>
          <Text variant="bodySmall" style={{ marginHorizontal: 12 }}>{p.roles.find((r) => r.id === activeRole)?.blurb}. Messages are sent to your chosen AI provider and are not stored by Livoriyo.</Text>
          <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }} accessibilityLiveRegion="polite">
            {msgs.length === 0 && <Text>Say hello, ask a question, or pick a topic to study together.</Text>}
            {msgs.map((m, i) => <Card key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%' }}><Card.Content><Text selectable>{m.content}</Text>{m.meta ? <Text variant="labelSmall" style={{ opacity: 0.7 }}>{m.meta}</Text> : null}</Card.Content></Card>)}
            {busy && <Text>{p.name} is thinking…</Text>}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 8 }}>
            <TextInput style={{ flex: 1 }} mode="outlined" dense multiline maxLength={2000} placeholder={`Message ${p.name}`} accessibilityLabel={`Message ${p.name}`} value={text} onChangeText={setText} />
            <Button mode="contained" onPress={send} disabled={busy || !text.trim()}>Send</Button>{sp.speaking && <Button onPress={sp.stop}>Stop voice</Button>}
          </View>
          <Text variant="bodySmall" style={{ marginHorizontal: 12 }}>Tip: use your keyboard's microphone key to speak your message. If you ever feel unsafe or very low, please talk to a trusted adult or a helpline.</Text>
        </View> : <ScrollView contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 96 }} keyboardShouldPersistTaps="handled">
          <Card><Card.Title title="You and your companion" /><Card.Content style={{ gap: 8 }}>
            <TextInput mode="outlined" label="Name" maxLength={24} value={name ?? p.name} onChangeText={setName} onEndEditing={() => name !== null && name.trim() && name !== p.name && save({ name: name.trim() })} />
            <Text variant="titleSmall">Look</Text><AvatarPicker avatar={p.avatar} look={p.look} onSave={(b) => save(b as any)} />
            <Text variant="titleSmall">Personality (up to 4)</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{p.traits.map((t) => <Chip key={t} selected={p.personality.includes(t)} onPress={() => save({ personality: (p.personality.includes(t) ? p.personality.filter((x) => x !== t) : [...p.personality, t]).slice(0, 4) })}>{t}</Chip>)}</View>
            <Text variant="titleSmall">Default role</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{p.roles.map((r) => <Chip key={r.id} selected={p.role === r.id} onPress={() => save({ role: r.id })}>{r.label}</Chip>)}</View>
          </Card.Content></Card>
          <Card><Card.Title title="Voice" /><Card.Content style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={p.tts_enabled} onValueChange={(v) => save({ tts_enabled: v })} accessibilityLabel="Speak replies aloud" /><Text style={{ flex: 1 }}>Speak replies aloud</Text></View>
            <Text variant="titleSmall">Voice</Text><ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 6 }}><Chip selected={!p.tts_voice} onPress={() => save({ tts_voice: null })}>Phone default</Chip>{voices.slice(0, 40).map((v) => <Chip key={v.identifier} selected={p.tts_voice === v.identifier} onPress={() => save({ tts_voice: v.identifier })}>{v.name} ({v.language})</Chip>)}</ScrollView>
            <Text>Speed ({p.tts_rate.toFixed(1)}x)</Text><Slider minimumValue={0.5} maximumValue={2} step={0.1} value={p.tts_rate} onSlidingComplete={(v) => save({ tts_rate: v })} accessibilityLabel="Voice speed" />
            <Text>Pitch ({p.tts_pitch.toFixed(1)})</Text><Slider minimumValue={0} maximumValue={2} step={0.1} value={p.tts_pitch} onSlidingComplete={(v) => save({ tts_pitch: v })} accessibilityLabel="Voice pitch" />
            <Text variant="titleSmall">Voice type</Text><Text variant="bodySmall">Your companion looks {voiceKind(p)}. The voice follows the picture unless you choose otherwise.</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{([['auto', 'Match my companion'], ['feminine', 'Feminine'], ['masculine', 'Masculine'], ['neutral', 'Device default']] as const).map(([v, l]) => <Chip key={v} selected={(p.look?.voice ?? 'auto') === v} onPress={() => save({ look: { ...DEFAULT_LOOK, ...(p.look ?? {}), voice: v } } as any)}>{l}</Chip>)}</View>
            <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="outlined" onPress={() => sp.speak(`Hi, I'm ${p.name}. This is how I sound.`, vo)}>Test voice</Button>{sp.speaking && <Button onPress={sp.stop}>Stop</Button>}</View>
            <OwnVoice onChanged={() => prof.reload?.()} onTest={() => sp.speak('Hi, this is my voice, but I am still an AI.', { ...vo, clone: (t: string) => fetchClone(o.session, t) })} />
            <HelperText type="info" visible>Speaking to {p.name}: use your keyboard's microphone key (dictation). Built-in push-to-talk needs a native speech module that Expo Go does not include.</HelperText>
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
