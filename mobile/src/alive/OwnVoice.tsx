import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, HelperText, Switch, Text, TextInput } from 'react-native-paper';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, createAudioPlayer } from 'expo-audio';
import { Card3D as Card } from './Card3D';
import { useOnline } from '../online';

/** Record your own voice for the companion (adults only, live recording, random consent sentence). Mirrors web/src/components/OwnVoice.tsx. See ADR-027. */
const MIN = 6, MAX = 60;
export function OwnVoice({ onTest, onChanged }: { onTest: () => void; onChanged: () => void }) {
  const o = useOnline(); const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [st, setSt] = useState<any>(null); const [consent, setConsent] = useState<{ phrase: string; token: string } | null>(null); const [agreed, setAgreed] = useState(false);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'review'>('idle'); const [secs, setSecs] = useState(0); const [uri, setUri] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [key, setKey] = useState(''); const [paidOk, setPaidOk] = useState(false);
  const t0 = useRef(0); const tick = useRef<ReturnType<typeof setInterval> | null>(null); const pl = useRef<any>(null);
  const load = () => o.send<any>('GET', '/me/companion/voice').then(setSt).catch((e) => setErr(e?.message ?? 'Failed'));
  useEffect(() => { load(); return () => { if (tick.current) clearInterval(tick.current); }; }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const after = () => { load(); onChanged(); };
  if (!st) return null;
  if (!st.allowed) return <HelperText type="info" visible>Recording your own voice is only for adult accounts. The companion uses the phone voice.</HelperText>;
  const engines: string[] = st.engines ?? [];

  async function begin() { setErr(null); try { const c = await o.send<any>('GET', '/me/companion/voice/consent'); setConsent(c); setAgreed(false); setPhase('idle'); setUri(null); } catch (e: any) { setErr(e?.message ?? 'Failed'); } }
  async function start() {
    setErr(null); const perm = await requestRecordingPermissionsAsync(); if (!perm.granted) { setErr('Microphone permission is off. Turn it on in the phone settings for Livoriyo.'); return; }
    try { await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true }); await rec.prepareToRecordAsync(); rec.record(); t0.current = Date.now(); setSecs(0); setPhase('recording');
      tick.current = setInterval(() => { const n = (Date.now() - t0.current) / 1000; setSecs(Math.floor(n)); if (n >= MAX) void stop(true); }, 250); } catch { setErr('The microphone could not start.'); }
  }
  async function stop(force = false) {
    if (!force && secs < MIN) return; if (tick.current) clearInterval(tick.current); tick.current = null;
    try { await rec.stop(); await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }); setUri(rec.uri); setPhase('review'); } catch { setErr('The recording could not be saved.'); setPhase('idle'); }
  }
  function play() { try { pl.current?.remove(); pl.current = createAudioPlayer({ uri: uri! }); pl.current.play(); } catch { /* ignore */ } }
  async function save() {
    if (!uri || !consent) return; setBusy(true); setErr(null);
    try { const b = await o.session.uploadWith('/me/companion/voice', 'audio', uri, 'voice.m4a', 'audio/mp4', { token: consent.token, seconds: String(secs) }); setConsent(null); setUri(null); setPhase('idle'); if (b?.warning) setErr(b.warning); after(); }
    catch (e: any) { setErr(e?.message ?? 'Saving failed.'); } finally { setBusy(false); }
  }
  return (
    <View style={{ gap: 8 }} accessibilityLabel="Your own voice">
      <Text variant="titleSmall">Use my own recorded voice</Text>
      <HelperText type="info" visible>Your companion is still an AI and says so. Only record your own voice. The recording is encrypted, used only for this, and you can delete it any time.</HelperText>
      {err && <HelperText type="error" visible>{err}</HelperText>}
      {st.has_sample && !consent && <View style={{ gap: 8 }}>
        <Text>Recording saved{st.seconds ? ` (${Math.round(Number(st.seconds))} s)` : ''}. Engine: {engines.length ? engines.map((e) => (e === 'self' ? 'this server' : 'paid service')).join(' + ') : 'none set up yet'}</Text>
        {!engines.length && <HelperText type="info" visible>To hear it you need a voice engine: run the self-hosted voice server (voice/README.md) or add your own paid-service key below.</HelperText>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={st.source === 'cloned'} disabled={!engines.length} onValueChange={async (v) => { try { await o.send('PUT', '/me/companion', { voice_source: v ? 'cloned' : 'builtin' }); after(); } catch (e: any) { setErr(e?.message); } }} accessibilityLabel="Speak with my recorded voice" /><Text style={{ flex: 1 }}>Speak with my recorded voice</Text></View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}><Button mode="outlined" disabled={!engines.length} onPress={onTest}>Test my voice</Button><Button mode="outlined" onPress={begin}>Record again</Button><Button textColor="#c92a2a" onPress={async () => { try { await o.send('DELETE', '/me/companion/voice'); after(); } catch (e: any) { setErr(e?.message); } }}>Delete my recording</Button></View>
        <Text variant="titleSmall">Paid service (optional)</Text>
        {st.paid_key_hint ? <View><Text>Using your key {st.paid_key_hint}. Your recording was sent to that service.</Text><Button onPress={async () => { try { await o.send('DELETE', '/me/companion/voice/paid'); after(); } catch (e: any) { setErr(e?.message); } }}>Remove and delete there</Button></View> : <View style={{ gap: 6 }}>
          <TextInput mode="outlined" label="Your own ElevenLabs API key" secureTextEntry value={key} onChangeText={setKey} autoCapitalize="none" autoCorrect={false} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={paidOk ? 'checked' : 'unchecked'} onPress={() => setPaidOk(!paidOk)} /><Text style={{ flex: 1 }} onPress={() => setPaidOk(!paidOk)}>I agree that my recording is sent to this paid service, which has its own privacy rules.</Text></View>
          <Button mode="outlined" disabled={!key || !paidOk} onPress={async () => { try { await o.send('PUT', '/me/companion/voice/paid', { api_key: key, agree_send: paidOk }); setKey(''); setPaidOk(false); after(); } catch (e: any) { setErr(e?.message); } }}>Add paid service</Button></View>}
      </View>}
      {!consent && !st.has_sample && <Button mode="contained" onPress={begin}>Record my voice</Button>}
      {consent && <Card><Card.Content style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><Checkbox status={agreed ? 'checked' : 'unchecked'} onPress={() => setAgreed(!agreed)} /><Text style={{ flex: 1 }} onPress={() => setAgreed(!agreed)}>This is my own voice and I am an adult. I agree to let Livoriyo keep and copy it for my companion.</Text></View>
        <Text>Read this aloud, then keep talking naturally (about {MIN}–{MAX} seconds in total):</Text>
        <Text variant="titleMedium" accessibilityLabel="Sentence to read">{consent.phrase}</Text>
        {phase === 'idle' && <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" disabled={!agreed} onPress={start}>Start recording</Button><Button onPress={() => setConsent(null)}>Cancel</Button></View>}
        {phase === 'recording' && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Text>Recording {secs}s</Text><Button mode="contained" disabled={secs < MIN} onPress={() => stop()}>{secs < MIN ? `Keep going (${MIN - secs}s)` : 'Stop'}</Button></View>}
        {phase === 'review' && <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}><Button mode="outlined" onPress={play}>Play it back</Button><Button mode="contained" loading={busy} onPress={save}>Save this recording</Button><Button onPress={() => { setPhase('idle'); setUri(null); }}>Record again</Button><Button onPress={() => { setConsent(null); setPhase('idle'); }}>Cancel</Button></View>}
      </Card.Content></Card>}
    </View>
  );
}
