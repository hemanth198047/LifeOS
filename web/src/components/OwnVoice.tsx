import { Alert, Badge, Button, Checkbox, Group, PasswordInput, Stack, Switch, Text } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api, authedFetch } from '../api';
import { ensureMic } from '../voice';

/** Record your own voice so the companion can speak with it. Adults only. Live recording only (no uploads); a random sentence is read aloud as the consent. See ADR-027. */
type Status = { allowed: boolean; self_hosted_available: boolean; has_sample: boolean; seconds?: number; consent_at?: string; engines?: string[]; paid_key_hint?: string | null; paid_agreed?: boolean; source: string };
const MIN = 6, MAX = 60;

export function OwnVoice({ p, onTest, onChanged }: { p: any; onTest: () => void; onChanged: () => void }) {
  const qc = useQueryClient(); const st = useQuery({ queryKey: ['voice-own'], queryFn: () => api<Status>('/me/companion/voice') });
  const [consent, setConsent] = useState<{ phrase: string; token: string } | null>(null); const [agreed, setAgreed] = useState(false);
  const [rec, setRec] = useState<'idle' | 'recording' | 'review'>('idle'); const [secs, setSecs] = useState(0); const [blob, setBlob] = useState<Blob | null>(null); const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [key, setKey] = useState(''); const [paidOk, setPaidOk] = useState(false);
  const mr = useRef<MediaRecorder | null>(null); const chunks = useRef<Blob[]>([]); const tick = useRef<ReturnType<typeof setInterval> | null>(null); const stream = useRef<MediaStream | null>(null); const t0 = useRef(0);
  const cleanup = () => { if (tick.current) clearInterval(tick.current); tick.current = null; stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => () => { cleanup(); if (url) URL.revokeObjectURL(url); }, [url]);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['voice-own'] }); onChanged(); };
  const canRecord = typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  async function begin() {
    setErr(null); const c = await api<{ phrase: string; token: string }>('/me/companion/voice/consent').catch((e) => { setErr(e.message); return null; }); if (c) { setConsent(c); setAgreed(false); setRec('idle'); setBlob(null); setUrl(null); }
  }
  async function start() {
    setErr(null); const problem = await ensureMic(); if (problem) { setErr(problem); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); stream.current = s; chunks.current = [];
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported?.(t)); const r = new MediaRecorder(s, type ? { mimeType: type } : undefined); mr.current = r;
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => { cleanup(); const b = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }); setBlob(b); setUrl(URL.createObjectURL(b)); setRec('review'); };
      t0.current = Date.now(); setSecs(0); r.start(); setRec('recording');
      tick.current = setInterval(() => { const n = (Date.now() - t0.current) / 1000; setSecs(Math.floor(n)); if (n >= MAX) r.stop(); }, 250);
    } catch { setErr('The microphone could not start.'); cleanup(); }
  }
  const stopRec = () => { if (secs < MIN) return; mr.current?.stop(); };
  async function save() {
    if (!blob || !consent) return; setBusy(true); setErr(null);
    const f = new FormData(); f.append('audio', blob, 'voice'); f.append('token', consent.token); f.append('seconds', String(secs));
    const r = await authedFetch('/me/companion/voice', { method: 'POST', body: f }); const body = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) { setErr(body.error ?? 'Saving failed.'); return; }
    setConsent(null); setBlob(null); setUrl(null); setRec('idle'); if (body.warning) setErr(body.warning); refresh();
  }
  const remove = useMutation({ mutationFn: () => api('/me/companion/voice', 'DELETE'), onSuccess: refresh });
  const use = useMutation({ mutationFn: (on: boolean) => api('/me/companion', 'PUT', { voice_source: on ? 'cloned' : 'builtin' }), onSuccess: refresh });
  const paid = useMutation({ mutationFn: () => api('/me/companion/voice/paid', 'PUT', { api_key: key, agree_send: paidOk }), onSuccess: () => { setKey(''); setPaidOk(false); refresh(); }, onError: (e: any) => setErr(e.message) });
  const unpaid = useMutation({ mutationFn: () => api('/me/companion/voice/paid', 'DELETE'), onSuccess: refresh });

  const s = st.data; if (!s) return null;
  if (!s.allowed) return <Alert color="gray" title="Your own voice">Recording a voice is off while safe mode is on. The companion uses a built-in voice.</Alert>;
  const engines = s.engines ?? [];
  return (
    <Stack gap="xs" aria-label="Your own voice">
      <Text size="sm" fw={600}>Use my own recorded voice</Text>
      <Text size="xs" c="dimmed">Your companion is still an AI and says so. Only record your own voice. The recording is encrypted, used only for this, and you can delete it any time.</Text>
      {err && <Alert color="red" role="alert">{err}</Alert>}
      {s.has_sample && !consent && (
        <Stack gap="xs">
          <Group gap="xs"><Badge color="teal" variant="light">Recording saved{s.seconds ? ` (${Math.round(Number(s.seconds))} s)` : ''}</Badge>{engines.length ? <Badge variant="light">{engines.map((e) => (e === 'self' ? 'this server' : 'paid service')).join(' + ')}</Badge> : <Badge color="orange" variant="light">No voice engine set up</Badge>}</Group>
          {!engines.length && <Text size="xs">To hear it you need a voice engine: run the self-hosted voice server (see voice/README.md) or add your own paid-service key below.</Text>}
          <Switch label="Speak with my recorded voice" checked={s.source === 'cloned'} disabled={!engines.length || use.isPending} onChange={(e) => use.mutate(e.currentTarget.checked)} />
          <Group><Button size="xs" variant="light" onClick={onTest} disabled={!engines.length}>Test my voice</Button><Button size="xs" variant="light" onClick={begin}>Record again</Button><Button size="xs" color="red" variant="subtle" loading={remove.isPending} onClick={() => confirm('Delete your recording and every copy made from it?') && remove.mutate()}>Delete my recording</Button></Group>
          <Stack gap={4}><Text size="xs" fw={600}>Paid service (optional)</Text>
            {s.paid_key_hint ? <Group gap="xs"><Text size="xs">Using your key {s.paid_key_hint}. Your recording was sent to that service.</Text><Button size="compact-xs" variant="subtle" color="red" onClick={() => unpaid.mutate()}>Remove and delete there</Button></Group> : (
              <Stack gap={4}><PasswordInput size="xs" label="Your own ElevenLabs API key" value={key} onChange={(e) => setKey(e.currentTarget.value)} autoComplete="off" />
                <Checkbox size="xs" checked={paidOk} onChange={(e) => setPaidOk(e.currentTarget.checked)} label="I agree that my recording is sent to this paid service, which has its own privacy rules." />
                <Button size="xs" variant="light" disabled={!key || !paidOk} loading={paid.isPending} onClick={() => paid.mutate()}>Add paid service</Button></Stack>)}
          </Stack>
        </Stack>
      )}
      {!consent && !s.has_sample && <Button size="xs" w="fit-content" onClick={begin} disabled={!canRecord}>Record my voice</Button>}
      {!canRecord && <Text size="xs" c="dimmed">This browser cannot record audio.</Text>}
      {consent && (
        <Stack gap="xs" p="sm" style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 8 }}>
          <Checkbox checked={agreed} onChange={(e) => setAgreed(e.currentTarget.checked)} label="This is my own voice and I am an adult. I agree to let Livoriyo keep and copy it for my companion." />
          <Text size="sm">When you are ready, read this aloud, then keep talking naturally for a few more seconds (about {MIN}–{MAX} seconds in total):</Text>
          <Text fw={600} size="lg" aria-label="Sentence to read">{consent.phrase}</Text>
          {rec === 'idle' && <Group><Button size="xs" disabled={!agreed} onClick={start}>Start recording</Button><Button size="xs" variant="subtle" onClick={() => setConsent(null)}>Cancel</Button></Group>}
          {rec === 'recording' && <Group><Badge color="red" variant="filled">Recording {secs}s</Badge><Button size="xs" disabled={secs < MIN} onClick={stopRec}>{secs < MIN ? `Keep going (${MIN - secs}s)` : 'Stop'}</Button></Group>}
          {rec === 'review' && url && <Stack gap="xs"><audio controls src={url} aria-label="Your recording" style={{ width: '100%' }} /><Group><Button size="xs" loading={busy} onClick={save}>Save this recording</Button><Button size="xs" variant="light" onClick={() => { setRec('idle'); setBlob(null); setUrl(null); }}>Record again</Button><Button size="xs" variant="subtle" onClick={() => { setConsent(null); setRec('idle'); }}>Cancel</Button></Group></Stack>}
        </Stack>
      )}
    </Stack>
  );
}
