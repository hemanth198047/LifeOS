import { useEffect, useRef, useState } from 'react';
import { Badge, Button, Group, NumberInput, Paper, SegmentedControl, Select, SimpleGrid, Slider, Stack, Text, TextInput, Title } from '@mantine/core';
import { useFullscreenElement } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { api, ApiError } from '../api';
import { fmtMin, useBase, useList, useTaskOptions } from '../lib/common';

type Mode = 'pomodoro' | 'custom' | 'stopwatch' | 'countdown' | 'deep';
const DEFAULT_MIN: Record<Mode, number | null> = { pomodoro: 25, custom: 45, stopwatch: null, countdown: 10, deep: 90 };
const clock = (s: number) => { const a = Math.max(0, Math.floor(s)); const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), x = a % 60; return `${h ? h + ':' : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };

function beep() { try { const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain(); o.connect(g); g.connect(c.destination); g.gain.value = 0.1; o.frequency.value = 880; o.start(); o.stop(c.currentTime + 0.35); } catch { /* audio unavailable */ } }

/** Generated ambient noise (no external audio sources). Brown noise = deeper, white = brighter. */
function useAmbient() {
  const ctx = useRef<AudioContext | null>(null); const src = useRef<AudioBufferSourceNode | null>(null); const gain = useRef<GainNode | null>(null);
  const [kind, setKind] = useState<'off' | 'white' | 'brown'>('off'); const [vol, setVol] = useState(20);
  useEffect(() => {
    src.current?.stop(); src.current = null;
    if (kind === 'off') return;
    ctx.current ??= new AudioContext(); const c = ctx.current; const len = c.sampleRate * 4; const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; if (kind === 'white') d[i] = w * 0.5; else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } }
    const s = c.createBufferSource(); s.buffer = buf; s.loop = true; gain.current = c.createGain(); gain.current.gain.value = vol / 100; s.connect(gain.current).connect(c.destination); s.start(); src.current = s;
    return () => { s.stop(); };
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (gain.current) gain.current.gain.value = vol / 100; }, [vol]);
  return { kind, setKind, vol, setVol };
}

export function FocusPage() {
  const { base } = useBase(); const qc = useQueryClient();
  const cur = useList<any>('focus-current', '/focus/current'); const sessions = useList<any[]>('focus-sessions', '/focus/sessions?limit=10');
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; const report = useList<any>('focus-report', `/focus/report?days=14&tz=${encodeURIComponent(tz)}`);
  const tasks = useTaskOptions(); const amb = useAmbient(); const { ref: fsRef, toggle: toggleFs, fullscreen } = useFullscreenElement();
  const [mode, setMode] = useState<Mode>('pomodoro'); const [minutes, setMinutes] = useState<number>(25); const [task, setTask] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now()); const [rounds, setRounds] = useState(0); const [rest, setRest] = useState<{ until: number; long: boolean } | null>(null);
  const [distraction, setDistraction] = useState(''); const ending = useRef(false);
  const s = cur.data && cur.data.id ? cur.data : null;
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  const refresh = () => { ['focus-current', 'focus-sessions', 'focus-report', 'tasks'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });

  const elapsed = s ? (now - +new Date(s.startedAt)) / 1000 : 0; const planned = s?.plannedMinutes ? s.plannedMinutes * 60 : null; const shown = planned ? planned - elapsed : elapsed;
  const end = async (status: 'completed' | 'abandoned', auto = false) => {
    if (!s || ending.current) return; ending.current = true;
    try {
      const endAt = auto && planned ? new Date(+new Date(s.startedAt) + planned * 1000).toISOString() : undefined;
      const r = await api<any>(`${base}/focus/${s.id}/end`, 'POST', { status, endAt }); refresh();
      if (status === 'completed') { beep(); notifications.show({ title: 'Session complete', message: `${r.minutes} min logged.` });
        if (s.mode === 'pomodoro') { const n = rounds + 1; setRounds(n); setRest({ until: Date.now() + (n % 4 === 0 ? 15 : 5) * 60_000, long: n % 4 === 0 }); } }
    } catch (e) { fail(e); } finally { ending.current = false; }
  };
  useEffect(() => { if (s && planned && elapsed >= planned) end('completed', true); }); // auto-finish timed sessions, including after a reload

  const start = async () => { try { setRest(null); await api(`${base}/focus`, 'POST', { mode, plannedMinutes: DEFAULT_MIN[mode] === null ? undefined : minutes, taskId: task ?? undefined }); refresh(); } catch (e) { fail(e); } };
  const breakLeft = rest ? Math.max(0, (rest.until - now) / 1000) : 0;
  useEffect(() => { if (rest && breakLeft <= 0) { beep(); setRest(null); notifications.show({ message: 'Break over. Ready for the next round?' }); } }, [breakLeft, rest]);

  const days: any[] = report.data?.byDay ?? []; const maxMin = Math.max(30, ...days.map((d) => d.minutes));
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Focus</Title>{s && <Button size="xs" variant="default" onClick={toggleFs}>{fullscreen ? 'Exit full screen' : 'Full-screen focus'}</Button>}</Group>
      <div ref={fsRef} style={{ background: fullscreen ? 'var(--mantine-color-body)' : undefined, padding: fullscreen ? 48 : 0, display: fullscreen ? 'flex' : 'block', alignItems: 'center', justifyContent: 'center' }}>
        <Paper withBorder p="xl" w="100%" maw={fullscreen ? 640 : undefined}><Stack align="center" gap="md">
          {s ? <>
            <Badge size="lg" variant="light">{s.mode}{s.taskTitle ? ` · ${s.taskTitle}` : ''}</Badge>
            <Text style={{ fontSize: fullscreen ? 96 : 64, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }} aria-label="Timer">{clock(shown)}</Text>
            <Group><Button color="teal" onClick={() => end('completed')}>Finish</Button><Button variant="default" onClick={() => end('abandoned')}>Stop without saving as complete</Button></Group>
            <Group w="100%" maw={420}><TextInput style={{ flex: 1 }} placeholder="What pulled you away? (optional)" value={distraction} onChange={(e) => setDistraction(e.currentTarget.value)} />
              <Button variant="light" onClick={async () => { await api(`${base}/focus/${s.id}/interrupt`, 'POST', { note: distraction }); setDistraction(''); refresh(); }}>Log interruption ({s.interruptions})</Button></Group>
          </> : rest ? <>
            <Badge color="teal" size="lg">{rest.long ? 'Long break' : 'Short break'}</Badge><Text style={{ fontSize: 64, fontWeight: 700 }}>{clock(breakLeft)}</Text><Button variant="default" onClick={() => setRest(null)}>Skip break</Button></> : <>
            <SegmentedControl value={mode} onChange={(v) => { setMode(v as Mode); setMinutes(DEFAULT_MIN[v as Mode] ?? 0); }} data={[{ value: 'pomodoro', label: 'Pomodoro' }, { value: 'deep', label: 'Deep work' }, { value: 'custom', label: 'Custom' }, { value: 'countdown', label: 'Countdown' }, { value: 'stopwatch', label: 'Stopwatch' }]} />
            {DEFAULT_MIN[mode] !== null && <NumberInput label="Minutes" w={140} min={1} max={480} value={minutes} onChange={(v) => setMinutes(Number(v) || 1)} />}
            <Select label="Working on (optional)" w={320} clearable searchable data={tasks} value={task} onChange={setTask} />
            <Button size="lg" onClick={start}>Start</Button></>}
        </Stack></Paper>
      </div>
      <Paper withBorder p="md"><Group justify="space-between" mb="xs"><Text fw={600}>Ambient sound</Text><Text size="xs" c="dimmed">Generated in your browser. This app does not block other apps or websites.</Text></Group>
        <Group><SegmentedControl value={amb.kind} onChange={(v) => amb.setKind(v as 'off' | 'white' | 'brown')} data={[{ value: 'off', label: 'Off' }, { value: 'brown', label: 'Brown noise' }, { value: 'white', label: 'White noise' }]} />
          <Slider w={160} value={amb.vol} onChange={amb.setVol} aria-label="Volume" /></Group></Paper>
      <SimpleGrid cols={{ base: 1, md: 2 }}>
        <Paper withBorder p="md"><Text fw={600} mb="xs">Last 14 days</Text>
          <Text size="sm">{fmtMin(report.data?.totalMinutes)} focused · {report.data?.sessions ?? 0} sessions · avg {fmtMin(report.data?.avgSessionMinutes)}{report.data?.abandoned ? ` · ${report.data.abandoned} stopped early` : ''}</Text>
          <Group gap={4} align="flex-end" mt="sm" h={80}>{days.map((d) => <div key={d.day} title={`${d.day}: ${d.minutes} min`} style={{ width: 16, height: Math.max(3, (d.minutes / maxMin) * 76), background: 'var(--mantine-color-indigo-5)', borderRadius: 3 }} />)}</Group></Paper>
        <Paper withBorder p="md"><Text fw={600} mb="xs">Recent sessions</Text>
          {(sessions.data ?? []).length === 0 && <Text size="sm" c="dimmed">None yet.</Text>}
          {(sessions.data ?? []).map((x) => <Group key={x.id} justify="space-between"><Text size="sm">{dayjs(x.startedAt).format('MMM D, HH:mm')} · {x.taskTitle ?? x.mode}</Text><Group gap={4}><Text size="xs">{x.endedAt ? fmtMin(Math.round((+new Date(x.endedAt) - +new Date(x.startedAt)) / 60000)) : ''}</Text><Badge size="xs" color={x.status === 'completed' ? 'teal' : 'gray'}>{x.status}</Badge>{x.interruptions > 0 && <Badge size="xs" color="orange">{x.interruptions}✋</Badge>}</Group></Group>)}</Paper>
      </SimpleGrid>
    </Stack>
  );
}
