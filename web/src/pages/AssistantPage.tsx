import { useRef, useState } from 'react';
import { Alert, Anchor, Badge, Button, Checkbox, Group, Loader, Paper, ScrollArea, Stack, Text, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api';
import { useBase } from '../lib/common';

type Msg = { role: 'user' | 'assistant'; content: string; meta?: string; citations?: any[]; error?: string; fallback?: any };
const ROUTE: Record<string, string> = { task: '/tasks', goal: '/goals', project: '/projects', note: '/notes' };

export function AssistantPage() {
  const { base, wsId } = useBase();
  const status = useQuery({ queryKey: ['ai', 'status', wsId], enabled: !!wsId, queryFn: () => api<any>(`${base}/ai/status`) });
  const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [power, setPower] = useState(false); const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<any>(null); const [keep, setKeep] = useState<number[]>([]); const end = useRef<HTMLDivElement>(null);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const scroll = () => setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  const send = async () => {
    const q = text.trim(); if (!q || busy) return; setText(''); const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true);
    try { const r = await api<any>(`${base}/ai/chat`, 'POST', { message: q, history, power });
      setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, citations: r.citations, meta: `${r.provider} · ${r.model}${r.paid ? ' · paid' : ''}` } : { role: 'assistant', content: '', error: r.error, fallback: r.fallback }]); }
    catch (e) { setMsgs((m) => [...m, { role: 'assistant', content: '', error: (e as ApiError).message }]); } finally { setBusy(false); scroll(); }
  };
  const run = async (task: string, input?: string) => {
    setBusy(true);
    try { const r = await api<any>(`${base}/ai/run`, 'POST', { task, input, power });
      if (r.proposal) { setProposal(r.proposal); setKeep(r.proposal.tasks.map((_: any, i: number) => i)); }
      else setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.text, meta: r.cached ? 'cached' : `${r.provider} · ${r.model}` } : { role: 'assistant', content: '', error: r.error, fallback: r.fallback }]);
    } catch (e) { fail(e); } finally { setBusy(false); scroll(); }
  };
  const decide = async (approve: boolean) => { try { const r = await api<any>(`${base}/ai/proposals/${proposal.id}/decision`, 'POST', { decision: approve ? 'approve' : 'reject', keep: approve ? (keep.length ? keep : [-1]) : undefined }); notifications.show({ message: approve ? `${r.created.length} task(s) created` : 'Discarded' }); setProposal(null); } catch (e) { fail(e); } };
  const st = status.data;
  return (
    <Stack maw={860}>
      <Group justify="space-between"><Title order={3}>Assistant</Title><Anchor component={Link} to="/settings/ai" size="sm">AI settings</Anchor></Group>
      {st && !st.ready && <Alert color="blue" title={st.enabled ? 'No provider connected yet' : 'AI is off'}>{st.enabled ? 'Connect a free provider to start. ' : 'Turn AI on and connect a free provider (no card needed) to use the assistant. '}<Anchor component={Link} to="/settings/ai">Open AI settings</Anchor>. The rest of Livoriyo works fine without it.</Alert>}
      <Group gap="xs">
        <Button size="compact-xs" variant="light" disabled={!st?.ready || busy} onClick={() => run('plan_day')}>Plan my day</Button>
        <Button size="compact-xs" variant="light" disabled={!st?.ready || busy} onClick={() => run('weekly_summary')}>Weekly summary</Button>
        <Button size="compact-xs" variant="light" disabled={!st?.ready || busy} onClick={() => { const t = prompt('Break down which goal or task?'); if (t) run('decompose', t); }}>Break something down</Button>
        <Button size="compact-xs" variant="light" disabled={!st?.ready || busy} onClick={() => { const t = prompt('Paste text to pull action items from:'); if (t) run('extract_actions', t); }}>Find action items</Button>
      </Group>
      {proposal && <Paper withBorder p="md"><Stack gap="xs">
        <Text fw={600}>{proposal.title}</Text><Text size="xs" c="dimmed">Nothing is created until you approve. Untick what you don't want.</Text>
        {proposal.tasks.map((t: any, i: number) => <Checkbox key={i} checked={keep.includes(i)} onChange={(e) => setKeep(e.currentTarget.checked ? [...keep, i] : keep.filter((x) => x !== i))} label={<>{t.title}{t.estimateMinutes ? <Text span size="xs" c="dimmed"> · {t.estimateMinutes}m</Text> : null}{t.dueDate ? <Text span size="xs" c="dimmed"> · due {t.dueDate}</Text> : null}</>} />)}
        <Group><Button size="xs" disabled={keep.length === 0} onClick={() => decide(true)}>Create {keep.length} task(s)</Button><Button size="xs" variant="default" onClick={() => decide(false)}>Discard</Button></Group>
      </Stack></Paper>}
      <Paper withBorder p="sm"><ScrollArea h={380}><Stack gap="sm">
        {msgs.length === 0 && <Text c="dimmed" size="sm">Ask about your tasks, goals, projects or notes. Answers cite the records they came from.</Text>}
        {msgs.map((m, i) => m.error ? (
          <Alert key={i} color="yellow" title="AI is unavailable right now">{m.error}
            {m.fallback && <Stack gap={2} mt="xs"><Text size="sm" fw={500}>Meanwhile, from your tasks:</Text>{[...m.fallback.overdue.map((t: any) => `Overdue: ${t.title}`), ...m.fallback.dueToday.map((t: any) => `Today: ${t.title}`)].map((l: string, k: number) => <Text key={k} size="sm">• {l}</Text>)}</Stack>}</Alert>
        ) : (
          <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%' }}>
            <Paper p="xs" bg={m.role === 'user' ? 'var(--mantine-primary-color-light)' : 'var(--mantine-color-default-hover)'}><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{m.content}</Text></Paper>
            {m.citations && m.citations.length > 0 && <Group gap={4} mt={2}>{m.citations.map((c: any) => <Badge key={c.n} size="xs" variant="outline" component={Link} to={ROUTE[c.type] ?? '/'} style={{ cursor: 'pointer' }}>[{c.n}] {c.title.slice(0, 40)}</Badge>)}</Group>}
            {m.meta && <Text size="xs" c="dimmed">{m.meta}</Text>}
          </div>))}
        {busy && <Group gap="xs"><Loader size="xs" /><Text size="xs" c="dimmed">Thinking…</Text></Group>}
        <div ref={end} />
      </Stack></ScrollArea></Paper>
      <Textarea placeholder="Ask something…" autosize minRows={2} maxRows={6} value={text} onChange={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } }} />
      <Group justify="space-between"><Checkbox size="xs" checked={power} onChange={(e) => setPower(e.currentTarget.checked)} disabled={!st?.hasPaid} label={st?.hasPaid ? 'Full power (use my paid key first, for serious work)' : 'Full power (add a paid key in AI settings to enable)'} /><Button onClick={send} loading={busy} disabled={!st?.ready}>Send (Ctrl+Enter)</Button></Group>
    </Stack>
  );
}
