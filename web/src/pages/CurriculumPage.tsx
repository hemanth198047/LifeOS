import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Group, Menu, Modal, NumberInput, Progress, Radio, Select, Stack, Text, TextInput, Textarea, Title, ActionIcon, Slider, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconCopy, IconPlayerPlay, IconTrash, IconPencil, IconArrowRight, IconBulb, IconDownload, IconPlus } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { ExplainModal, download } from '../components/ExplainModal';
import { useWorkspaces } from '../workspace';
import { useCompanionContext, emitCompanionEvent, noteAnswer } from '../companionBus';

type Summary = { id: string; title: string; board?: string; grade?: string; subject?: string; builtin: boolean; topics: number; assessed: number };
type Node = { id: string; parent_id: string | null; kind: string; title: string; description?: string; position: number; mastery: number; effective: number; attempts: number; correct: number; confidence: number | null; status: string; corrected: boolean; label: string; questions: number };
type Detail = { id: string; title: string; board?: string; grade?: string; subject?: string; builtin: boolean; source: string; verified: boolean; nodes: Node[]; edges: { prereq_id: string; node_id: string }[] };
type Q = { id: string; prompt: string; choices: string[]; difficulty: number; verified: boolean };
type Next = { question?: Q; topic?: string; answered?: number; done?: boolean; topics?: { title: string; asked: number; correct: number; label: string }[]; skipped?: { title: string; reason: string }[]; note?: string };
type Result = { correct: boolean; answer: string; explanation?: string; mastery: number; label: string; next?: Next };
type Suggest = { ready: { node_id: string; title: string; label: string; reason: string }[]; review_first: { node_id: string; title: string; review_first: string[] }[] };

const pct = (x: number) => Math.round(x * 100);
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });
const STATUS = [['not_started', 'Not started'], ['learning', 'Learning'], ['practicing', 'Practising'], ['revision', 'Revising'], ['confident', 'Confident'], ['completed', 'Completed']].map(([value, label]) => ({ value, label }));

/** One-question-at-a-time runner used for both practice and the diagnostic. */
function Quiz({ title, load, diagId, onClose }: { title: string; load: () => Promise<{ question?: Q; next?: Next }>; diagId?: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [state, setState] = useState<Next | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [started, setStarted] = useState(false);
  const [hint, setHint] = useState<string | null>(null); const [rung, setRung] = useState(0); const [eliminated, setEliminated] = useState<string | null>(null);
  const getHint = useMutation({ mutationFn: () => api<{ hint: string; eliminate?: string }>(`/me/questions/${state!.question!.id}/hint`, 'POST', { rung: rung + 1 }), onSuccess: (h) => { emitCompanionEvent('hint_used', { screen: 'quiz' }); setRung(rung + 1); setHint(h.hint); if (h.eliminate) setEliminated(h.eliminate); }, onError: err });
  const start = useMutation({ mutationFn: load, onSuccess: (d) => { setStarted(true); setRes(null); setChoice(null); setHint(null); setRung(0); setEliminated(null); setState(d.next ?? { question: d.question, done: !d.question }); }, onError: (e) => { err(e); onClose(); } });
  const answer = useMutation({ mutationFn: (c: string | null) => api<Result>(`/me/questions/${state!.question!.id}/answer`, 'POST', { choice: c, diagnosticId: diagId, hints: rung }), onSuccess: (r) => { setRes(r); noteAnswer(state?.topic ?? 'q', r.correct, { screen: 'quiz' }); qc.invalidateQueries({ queryKey: ['curriculum'] }); qc.invalidateQueries({ queryKey: ['curricula'] }); qc.invalidateQueries({ queryKey: ['cur-next'] }); }, onError: err });
  if (!started && !start.isPending && !start.isError) start.mutate();
  const q = state?.question;
  return (
    <Modal opened onClose={onClose} title={title} size="lg" centered closeButtonProps={{ 'aria-label': 'Close dialog' }}>
      <Stack aria-live="polite">
        {start.isPending && <Text c="dimmed">Getting your question…</Text>}
        {state?.done && !q && (
          <Stack>
            <Title order={4}>All done for now</Title>
            {state.note && <Alert color="blue">{state.note}</Alert>}
            {(state.topics ?? []).map((t) => <Group key={t.title} justify="space-between"><Text>{t.title}</Text><Badge variant="light" color="gray">{t.label}</Badge></Group>)}
            {(state.skipped ?? []).length > 0 && <Stack gap={4}><Text fw={600}>Worth doing in this order</Text>{state.skipped!.map((s) => <Text key={s.title} size="sm">{s.title}: {s.reason}</Text>)}</Stack>}
            {!diagId && <Text c="dimmed">No more questions for this topic right now.</Text>}
            <Button onClick={onClose}>Close</Button>
          </Stack>
        )}
        {q && (
          <Stack>
            <Group justify="space-between"><Text size="sm" c="dimmed">{state?.topic}</Text>{diagId && <Text size="sm" c="dimmed">Question {(state?.answered ?? 0) + 1}</Text>}</Group>
            <Text fw={600} size="lg">{q.prompt}</Text>
            <Radio.Group value={choice ?? ''} onChange={setChoice} aria-label="Choose an answer">
              <Stack gap="xs">
                {q.choices.map((c) => <Radio key={c} value={c} label={c} disabled={!!res || c === eliminated} />)}
              </Stack>
            </Radio.Group>
            {hint && <Alert color="blue" title={`Hint ${rung} of 3`}>{hint}</Alert>}
            {!res && <Group>
              {rung < 3 && <Button variant="light" loading={getHint.isPending} onClick={() => getHint.mutate()}>{rung === 0 ? 'Give me a hint' : 'Another hint'}</Button>}
              <Button disabled={choice === null} loading={answer.isPending} onClick={() => answer.mutate(choice)}>Check answer</Button>
              <Button variant="subtle" color="gray" loading={answer.isPending} onClick={() => answer.mutate(null)}>I'm not sure yet</Button>
            </Group>}
            {res && (
              <Stack>
                <Alert color={res.correct ? 'green' : 'blue'} title={res.correct ? 'That is right' : 'Not quite, and that is useful to know'}>
                  <Text size="sm">{res.correct ? '' : `The answer is ${res.answer}. `}{res.explanation}</Text>
                </Alert>
                <Text size="sm" c="dimmed">This topic: {res.label}</Text>
                <Group>
                  {diagId ? <Button rightSection={<IconArrowRight size={16} />} onClick={() => { setState(res.next ?? { done: true }); setRes(null); setChoice(null); setHint(null); setRung(0); setEliminated(null); }}>{res.next?.question ? 'Next question' : 'See summary'}</Button>
                    : <Button rightSection={<IconArrowRight size={16} />} onClick={() => start.mutate()}>Another question</Button>}
                  <Button variant="subtle" color="gray" onClick={onClose}>Stop for now</Button>
                </Group>
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Modal>
  );
}

export function CurriculumPage() {
  useCompanionContext({ screen: 'curriculum' });
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['curricula'], queryFn: () => api<Summary[]>('/me/curricula') });
  const [sel, setSel] = useState<string | null>(null);
  const id = sel ?? list.data?.[0]?.id ?? null;
  const detail = useQuery({ queryKey: ['curriculum', id], enabled: !!id, queryFn: () => api<Detail>(`/me/curricula/${id}`) });
  const next = useQuery({ queryKey: ['cur-next', id], enabled: !!id, queryFn: () => api<Suggest>(`/me/curricula/${id}/next`) });
  const [run, setRun] = useState<null | { title: string; load: () => Promise<any>; diagId?: string }>(null);
  const [edit, setEdit] = useState<Node | null>(null);
  const [exp, setExp] = useState<Node | null>(null);
  const { current } = useWorkspaces();
  const materials = useQuery({ queryKey: ['materials'], queryFn: () => api<{ id: string; kind: string; title: string; body: string; created_at: string }[]>('/me/materials') });
  const delMat = useMutation({ mutationFn: (mid: string) => api(`/me/materials/${mid}`, 'DELETE'), onSuccess: () => qc.invalidateQueries({ queryKey: ['materials'] }), onError: err });
  const gen = useMutation({ mutationFn: (b: { node: string; kind: string }) => api<{ created: number; ok: boolean; error?: string; note?: string }>(`/workspaces/${current!.id}/nodes/${b.node}/generate`, 'POST', { kind: b.kind, count: 4 }), onSuccess: (r) => { refresh(); notifications.show({ color: r.ok ? undefined : 'red', message: r.ok ? `Added ${r.created} questions. ${r.note ?? ''}` : (r.error ?? 'Could not add questions') }); }, onError: err });
  const [form, setForm] = useState({ title: '', subject: '', grade: '', board: '', outline: '' });
  const [creating, setCreating] = useState(false);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['curricula'] }); qc.invalidateQueries({ queryKey: ['curriculum'] }); qc.invalidateQueries({ queryKey: ['cur-next'] }); };
  const create = useMutation({ mutationFn: () => api<Detail>('/me/curricula', 'POST', form), onSuccess: (d) => { refresh(); setSel(d.id); setCreating(false); setForm({ title: '', subject: '', grade: '', board: '', outline: '' }); notifications.show({ message: 'Curriculum created. It is unverified: check it against your real syllabus.' }); }, onError: err });
  const copy = useMutation({ mutationFn: () => api<Detail>(`/me/curricula/${id}/copy`, 'POST'), onSuccess: (d) => { refresh(); setSel(d.id); notifications.show({ message: 'Copied. You can now edit your copy.' }); }, onError: err });
  const del = useMutation({ mutationFn: () => api(`/me/curricula/${id}`, 'DELETE'), onSuccess: () => { setSel(null); refresh(); }, onError: err });
  const saveMastery = useMutation({ mutationFn: (b: { id: string; mastery?: number; confidence?: number | null; status?: string }) => api(`/me/mastery/${b.id}`, 'PUT', b), onSuccess: () => { refresh(); setEdit(null); notifications.show({ message: 'Saved. Your own view always counts.' }); }, onError: err });
  const d = detail.data;

  const tree = useMemo(() => {
    if (!d) return [] as { n: Node; depth: number }[];
    const kids = new Map<string | null, Node[]>(); d.nodes.forEach((n) => { const a = kids.get(n.parent_id) ?? []; a.push(n); kids.set(n.parent_id, a); });
    const out: { n: Node; depth: number }[] = []; const walk = (p: string | null, depth: number) => (kids.get(p) ?? []).sort((a, b) => a.position - b.position).forEach((n) => { out.push({ n, depth }); walk(n.id, depth + 1); });
    walk(null, 0); return out;
  }, [d]);
  const title = (nid: string) => d?.nodes.find((n) => n.id === nid)?.title ?? '';
  const pres = (nid: string) => (d?.edges ?? []).filter((e) => e.node_id === nid).map((e) => title(e.prereq_id));
  const hasQ = (n: Node) => n.questions > 0;

  return (
    <Stack maw={960}>
      <Title order={2}>Curriculum</Title>
      <Text c="dimmed">Map a subject into topics, see how well you know each one, and get a sensible next step. Labels describe what you can do today, not how clever you are, and you can correct any of them.</Text>
      <Group align="flex-end">
        <Select label="Curriculum" style={{ flex: 1, minWidth: 220 }} data={(list.data ?? []).map((c) => ({ value: c.id, label: `${c.title}${c.builtin ? ' (built-in)' : ''}` }))} value={id} onChange={setSel} allowDeselect={false} />
        <Button variant="light" onClick={() => setCreating((x) => !x)}>{creating ? 'Cancel' : 'New from outline'}</Button>
      </Group>

      {creating && (
        <Card withBorder><Stack>
          <Group grow><TextInput label="Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.currentTarget.value })} />
            <TextInput label="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.currentTarget.value })} /></Group>
          <Group grow><TextInput label="Board or system" value={form.board} onChange={(e) => setForm({ ...form, board: e.currentTarget.value })} />
            <TextInput label="Grade or level" value={form.grade} onChange={(e) => setForm({ ...form, grade: e.currentTarget.value })} /></Group>
          <Textarea label="Outline" description="One line per item. Indent with spaces to nest: units, then chapters, then topics." minRows={8} autosize value={form.outline} onChange={(e) => setForm({ ...form, outline: e.currentTarget.value })} placeholder={'Motion\n  Distance and displacement\n  Speed and velocity\nForce\n  Newton laws'} />
          <Group><Button disabled={!form.title.trim()} loading={create.isPending} onClick={() => create.mutate()}>Create</Button></Group>
        </Stack></Card>
      )}

      {d && (
        <>
          {!d.verified && <Alert color="gray" title="Not checked against an official syllabus">{d.builtin ? 'This starter was written by the Livoriyo authors and has not been reviewed by a teacher.' : 'Imported outlines are unverified.'} Treat it as a study map, and compare it with your real syllabus.</Alert>}
          <Group>
            <Button leftSection={<IconPlayerPlay size={16} />} onClick={() => setRun({ title: 'Find where to start', load: () => api(`/me/curricula/${d.id}/diagnostic`, 'POST'), diagId: undefined })} data-testid="diag">Find where to start</Button>
            <Button variant="light" leftSection={<IconCopy size={16} />} onClick={() => copy.mutate()}>Copy to edit</Button>
            {!d.builtin && <Tooltip label="Delete this curriculum and its progress"><ActionIcon color="red" variant="subtle" aria-label="Delete curriculum" onClick={() => { if (confirm('Delete this curriculum and your progress in it?')) del.mutate(); }}><IconTrash size={18} /></ActionIcon></Tooltip>}
          </Group>

          {next.data && (next.data.ready.length > 0 || next.data.review_first.length > 0) && (
            <Card withBorder><Stack gap="xs"><Title order={4}>What next</Title>
              {next.data.ready.slice(0, 3).map((r) => <Group key={r.node_id} justify="space-between"><Stack gap={0}><Text fw={500}>{r.title}</Text><Text size="sm" c="dimmed">{r.reason}</Text></Stack>
                <Button size="xs" variant="light" onClick={() => setRun({ title: r.title, load: () => api(`/me/nodes/${r.node_id}/practice`) })}>Practise</Button></Group>)}
              {next.data.review_first.slice(0, 2).map((r) => <Text key={r.node_id} size="sm">{r.title}: review {r.review_first.join(', ')} first.</Text>)}
            </Stack></Card>
          )}

          <Stack gap="xs" role="tree" aria-label="Curriculum topics">
            {tree.map(({ n, depth }) => {
              const leaf = hasQ(n) || ['topic', 'subtopic', 'objective'].includes(n.kind);
              const pr = pres(n.id);
              return (
                <Card key={n.id} withBorder padding="sm" ml={depth * 20} role="treeitem" aria-level={depth + 1}>
                  <Group justify="space-between" wrap="nowrap" align="flex-start">
                    <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                      <Group gap="xs"><Text fw={leaf ? 500 : 700}>{n.title}</Text><Badge size="xs" variant="default">{n.kind}</Badge>{n.corrected && <Badge size="xs" variant="light">your view</Badge>}</Group>
                      {n.description && <Text size="sm" c="dimmed">{n.description}</Text>}
                      {leaf && <Group gap="xs" wrap="nowrap"><Progress value={pct(n.effective)} style={{ flex: 1 }} aria-label={`${n.title} understanding`} /><Text size="sm" style={{ whiteSpace: 'nowrap' }}>{n.label}</Text></Group>}
                      {pr.length > 0 && <Text size="xs" c="dimmed">Builds on: {pr.join(', ')}</Text>}
                    </Stack>
                    {leaf && <Group gap={4} wrap="nowrap">
                      <Button size="xs" variant="subtle" leftSection={<IconBulb size={14} />} onClick={() => setExp(n)}>Explain</Button>
                      {!d.builtin && <Menu><Menu.Target><ActionIcon variant="subtle" aria-label={`Add questions to ${n.title}`}><IconPlus size={16} /></ActionIcon></Menu.Target><Menu.Dropdown><Menu.Item onClick={() => gen.mutate({ node: n.id, kind: 'arithmetic' })}>Add exact fraction sums</Menu.Item><Menu.Item onClick={() => gen.mutate({ node: n.id, kind: 'ai' })}>Ask AI for questions (unverified)</Menu.Item></Menu.Dropdown></Menu>}
                      {hasQ(n) && <Button size="xs" variant="light" onClick={() => setRun({ title: n.title, load: () => api(`/me/nodes/${n.id}/practice`) })}>Practise</Button>}
                      <ActionIcon variant="subtle" aria-label={`Adjust ${n.title}`} onClick={() => setEdit(n)}><IconPencil size={16} /></ActionIcon>
                    </Group>}
                  </Group>
                </Card>
              );
            })}
          </Stack>
        </>
      )}

      {exp && <ExplainModal nodeId={exp.id} title={exp.title} onClose={() => setExp(null)} />}
      {(materials.data ?? []).length > 0 && (
        <Card withBorder><Stack gap="xs"><Title order={4}>Saved study materials</Title>
          {materials.data!.map((m) => <Group key={m.id} justify="space-between"><Text size="sm">{m.title}</Text><Group gap={4}><ActionIcon variant="subtle" aria-label={`Download ${m.title}`} onClick={() => download(m.title, `# ${m.title}\n\n${m.body}\n`)}><IconDownload size={16} /></ActionIcon><ActionIcon variant="subtle" color="red" aria-label={`Delete ${m.title}`} onClick={() => delMat.mutate(m.id)}><IconTrash size={16} /></ActionIcon></Group></Group>)}
        </Stack></Card>
      )}

      {run && <Quiz title={run.title} load={async () => { const r = await run.load(); if (r.id && r.next) { setRun((x) => x && { ...x, diagId: r.id }); } return r; }} diagId={run.diagId} onClose={() => { setRun(null); refresh(); }} />}

      <Modal opened={!!edit} onClose={() => setEdit(null)} closeButtonProps={{ 'aria-label': 'Close dialog' }} title={edit ? `Your view of: ${edit.title}` : ''}>
        {edit && <EditMastery n={edit} busy={saveMastery.isPending} onSave={(b) => saveMastery.mutate({ id: edit.id, ...b })} />}
      </Modal>
    </Stack>
  );
}

function EditMastery({ n, onSave, busy }: { n: Node; busy: boolean; onSave: (b: { mastery: number; confidence: number | null; status: string }) => void }) {
  const [m, setM] = useState(Math.round(n.mastery * 100)); const [c, setC] = useState<number | string>(n.confidence ?? ''); const [s, setS] = useState(n.status);
  return (
    <Stack>
      <Text size="sm" c="dimmed">Practice results are only an estimate. If they do not match what you know, set it yourself.</Text>
      <div><Text size="sm" fw={500} mb={4}>How well do you know this? ({m}%)</Text><Slider value={m} onChange={setM} min={0} max={100} step={5} thumbLabel="How well I know this" /></div>
      <NumberInput label="How confident do you feel? (1 to 5)" min={1} max={5} value={c} onChange={setC} allowDecimal={false} />
      <Select label="Status" data={STATUS} value={s} onChange={(v) => setS(v ?? s)} allowDeselect={false} />
      <Button loading={busy} onClick={() => onSave({ mastery: m / 100, confidence: c === '' ? null : Number(c), status: s })}>Save</Button>
    </Stack>
  );
}
