import React, { useMemo, useState } from 'react';
import { Alert, Share, View } from 'react-native';
import { ScrollView } from 'react-native';
import { Banner, Button, Chip, Dialog, IconButton, Menu, Portal, ProgressBar, RadioButton, SegmentedButtons, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import Slider from '@react-native-community/slider';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Empty } from '../../components/ui';
import { ExplainDialog } from '../../alive/Explain';
import { useCompanionContext, emitCompanionEvent, noteAnswer } from '../../alive/bus';

type Summary = { id: string; title: string; board?: string; grade?: string; subject?: string; builtin: boolean; topics: number; assessed: number };
type Node = { id: string; parent_id: string | null; kind: string; title: string; description?: string; position: number; mastery: number; effective: number; attempts: number; correct: number; confidence: number | null; status: string; corrected: boolean; label: string; questions: number };
type Detail = { id: string; title: string; board?: string; grade?: string; subject?: string; builtin: boolean; source: string; verified: boolean; nodes: Node[]; edges: { prereq_id: string; node_id: string }[] };
type Q = { id: string; prompt: string; choices: string[]; difficulty: number; verified: boolean };
type Next = { question?: Q; topic?: string; answered?: number; done?: boolean; topics?: { title: string; asked: number; correct: number; label: string }[]; skipped?: { title: string; reason: string }[]; note?: string };
type Result = { correct: boolean; answer: string; explanation?: string; mastery: number; label: string; next?: Next };
type Suggest = { ready: { node_id: string; title: string; label: string; reason: string }[]; review_first: { node_id: string; title: string; review_first: string[] }[] };
const STATUS = [['not_started', 'Not started'], ['learning', 'Learning'], ['practicing', 'Practising'], ['revision', 'Revising'], ['confident', 'Confident'], ['completed', 'Completed']];
const pct = (x: number) => Math.round(x * 100);

/** One-question-at-a-time runner for practice and the "find where to start" diagnostic, with the 3-step hint ladder. */
function Quiz({ title, load, onClose }: { title: string; load: () => Promise<{ id?: string; question?: Q; next?: Next }>; onClose: () => void }) {
  const o = useOnline(); const [state, setState] = useState<Next | null>(null); const [diagId, setDiagId] = useState<string | undefined>(); const [choice, setChoice] = useState<string | null>(null); const [res, setRes] = useState<Result | null>(null);
  const [hint, setHint] = useState<string | null>(null); const [rung, setRung] = useState(0); const [elim, setElim] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [started, setStarted] = useState(false);
  const reset = () => { setRes(null); setChoice(null); setHint(null); setRung(0); setElim(null); };
  const guard = async <T,>(f: () => Promise<T>): Promise<T | undefined> => { setBusy(true); try { return await f(); } catch (e: any) { setMsg(e?.message ?? 'Something went wrong'); } finally { setBusy(false); } };
  const start = async () => { const d = await guard(load); if (!d) return; setStarted(true); if (d.id && d.next) setDiagId(d.id); reset(); setState(d.next ?? { question: d.question, done: !d.question }); };
  React.useEffect(() => { if (!started) { setStarted(true); start(); } }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const q = state?.question;
  const getHint = async () => { const h = await guard(() => o.send<{ hint: string; eliminate?: string }>('POST', `/me/questions/${q!.id}/hint`, { rung: rung + 1 })); if (h) { emitCompanionEvent('hint_used', { screen: 'quiz' }); setRung(rung + 1); setHint(h.hint); if (h.eliminate) setElim(h.eliminate); } };
  const answer = async (c: string | null) => { const r = await guard(() => o.send<Result>('POST', `/me/questions/${q!.id}/answer`, { choice: c, diagnosticId: diagId, hints: rung })); if (r) { setRes(r); noteAnswer(state?.topic ?? 'q', r.correct, { screen: 'quiz' }); } };
  return (
    <Portal><Dialog visible onDismiss={onClose} style={{ maxHeight: '88%' }}><Dialog.Title>{title}</Dialog.Title>
      <Dialog.ScrollArea><ScrollView contentContainerStyle={{ padding: 8, gap: 10 }} accessibilityLiveRegion="polite">
        <Banner visible={!!msg} actions={[{ label: 'OK', onPress: () => setMsg(null) }]}>{msg}</Banner>
        {busy && !q && !state?.done && <Text>Getting your question…</Text>}
        {state?.done && !q && <View style={{ gap: 6 }}><Text variant="titleMedium">All done for now</Text>{state.note ? <Text>{state.note}</Text> : null}
          {(state.topics ?? []).map((t) => <View key={t.title} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{t.title}</Text><Chip compact>{t.label}</Chip></View>)}
          {(state.skipped ?? []).length > 0 && <><Text variant="titleSmall">Worth doing in this order</Text>{state.skipped!.map((s) => <Text key={s.title}>{s.title}: {s.reason}</Text>)}</>}
          {!diagId && <Text>No more questions for this topic right now.</Text>}</View>}
        {q && <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text variant="bodySmall">{state?.topic}</Text>{diagId ? <Text variant="bodySmall">Question {(state?.answered ?? 0) + 1}</Text> : null}</View>
          <Text variant="titleMedium">{q.prompt}</Text>
          <RadioButton.Group value={choice ?? ''} onValueChange={setChoice}>{q.choices.map((c) => <RadioButton.Item key={c} value={c} label={c} disabled={!!res || c === elim} />)}</RadioButton.Group>
          {hint ? <Card><Card.Content><Text variant="titleSmall">Hint {rung} of 3</Text><Text>{hint}</Text></Card.Content></Card> : null}
          {!res && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {rung < 3 && <Button mode="outlined" disabled={busy} onPress={getHint}>{rung === 0 ? 'Give me a hint' : 'Another hint'}</Button>}
            <Button mode="contained" disabled={busy || choice === null} onPress={() => answer(choice)}>Check answer</Button>
            <Button disabled={busy} onPress={() => answer(null)}>I'm not sure yet</Button></View>}
          {res && <View style={{ gap: 6 }}>
            <Card><Card.Content><Text variant="titleSmall">{res.correct ? 'That is right' : 'Not quite, and that is useful to know'}</Text><Text>{res.correct ? '' : `The answer is ${res.answer}. `}{res.explanation}</Text></Card.Content></Card>
            <Text variant="bodySmall">This topic: {res.label}</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {diagId ? <Button mode="contained" onPress={() => { setState(res.next ?? { done: true }); reset(); }}>{res.next?.question ? 'Next question' : 'See summary'}</Button> : <Button mode="contained" onPress={() => start()}>Another question</Button>}
              <Button onPress={onClose}>Stop for now</Button></View></View>}
        </View>}
      </ScrollView></Dialog.ScrollArea>
      <Dialog.Actions><Button onPress={onClose}>Close</Button></Dialog.Actions></Dialog></Portal>
  );
}

function EditMastery({ n, onSave, onClose }: { n: Node; onSave: (b: { mastery: number; confidence: number | null; status: string }) => void; onClose: () => void }) {
  const [m, setM] = useState(Math.round(n.mastery * 100)); const [c, setC] = useState<string>(n.confidence == null ? '' : String(n.confidence)); const [s, setS] = useState(n.status);
  return <Portal><Dialog visible onDismiss={onClose}><Dialog.Title>Your view of: {n.title}</Dialog.Title><Dialog.ScrollArea><ScrollView contentContainerStyle={{ padding: 8, gap: 8 }}>
    <Text variant="bodySmall">Practice results are only an estimate. If they do not match what you know, set it yourself.</Text>
    <Text>How well do you know this? ({m}%)</Text><Slider minimumValue={0} maximumValue={100} step={5} value={m} onValueChange={setM} accessibilityLabel="How well I know this" />
    <TextInput mode="outlined" label="How confident do you feel? (1 to 5)" keyboardType="number-pad" value={c} onChangeText={setC} />
    <Text>Status</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{STATUS.map(([v, l]) => <Chip key={v} selected={s === v} onPress={() => setS(v)}>{l}</Chip>)}</View>
  </ScrollView></Dialog.ScrollArea><Dialog.Actions><Button onPress={onClose}>Cancel</Button><Button mode="contained" onPress={() => onSave({ mastery: m / 100, confidence: c === '' ? null : Math.max(1, Math.min(5, parseInt(c, 10) || 1)), status: s })}>Save</Button></Dialog.Actions></Dialog></Portal>;
}

export function CurriculumScreen() {
  useCompanionContext({ screen: 'curriculum' });
  const o = useOnline(); const { act, banner } = useAct(); const list = useGet<Summary[]>('/me/curricula'); const [sel, setSel] = useState<string | null>(null); const [pick, setPick] = useState(false);
  const id = sel ?? list.data?.[0]?.id ?? null; const detail = useGet<Detail>(id ? `/me/curricula/${id}` : null); const next = useGet<Suggest>(id ? `/me/curricula/${id}/next` : null); const materials = useGet<{ id: string; kind: string; title: string; body: string }[]>('/me/materials');
  const [run, setRun] = useState<null | { title: string; load: () => Promise<any> }>(null); const [edit, setEdit] = useState<Node | null>(null); const [exp, setExp] = useState<Node | null>(null); const [menu, setMenu] = useState<string | null>(null);
  const [creating, setCreating] = useState(false); const [form, setForm] = useState({ title: '', subject: '', grade: '', board: '', outline: '' });
  const refresh = () => { list.reload(); detail.reload(); next.reload(); };
  const d = detail.data;
  const tree = useMemo(() => {
    if (!d) return [] as { n: Node; depth: number }[];
    const kids = new Map<string | null, Node[]>(); d.nodes.forEach((n) => { const a = kids.get(n.parent_id) ?? []; a.push(n); kids.set(n.parent_id, a); });
    const out: { n: Node; depth: number }[] = []; const walk = (p: string | null, depth: number) => (kids.get(p) ?? []).sort((a, b) => a.position - b.position).forEach((n) => { out.push({ n, depth }); walk(n.id, depth + 1); }); walk(null, 0); return out;
  }, [d]);
  const title = (nid: string) => d?.nodes.find((n) => n.id === nid)?.title ?? ''; const pres = (nid: string) => (d?.edges ?? []).filter((e) => e.node_id === nid).map((e) => title(e.prereq_id));
  const create = async () => { const r = await act<Detail>('POST', '/me/curricula', form, 'Curriculum created. It is unverified: check it against your real syllabus.'); if (r?.id) { setSel(r.id); setCreating(false); setForm({ title: '', subject: '', grade: '', board: '', outline: '' }); refresh(); } };
  const copy = async () => { const r = await act<Detail>('POST', `/me/curricula/${id}/copy`, undefined, 'Copied. You can now edit your copy.'); if (r?.id) { setSel(r.id); refresh(); } };
  const del = () => Alert.alert('Delete curriculum', 'Delete this curriculum and your progress in it?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await act('DELETE', `/me/curricula/${id}`); setSel(null); refresh(); } }]);
  const gen = async (node: string, kind: string) => { setMenu(null); const r = await act<any>('POST', `/nodes/${node}/generate`, { kind, count: 4 }); if (r) { refresh(); } };
  const saveMastery = async (nid: string, b: any) => { const r = await act('PUT', `/me/mastery/${nid}`, { id: nid, ...b }, 'Saved. Your own view always counts.'); if (r) { setEdit(null); refresh(); } };
  return (
    <OnlineScreen title="Curriculum">
      {banner}
      <Text style={{ margin: 12 }}>Map a subject into topics, see how well you know each one, and get a sensible next step. Labels describe what you can do today, not how clever you are, and you can correct any of them.</Text>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, alignItems: 'center' }}>
        <Menu visible={pick} onDismiss={() => setPick(false)} anchor={<Button mode="outlined" onPress={() => setPick(true)}>{(list.data ?? []).find((c) => c.id === id)?.title ?? 'Choose curriculum'}</Button>}>{(list.data ?? []).map((c) => <Menu.Item key={c.id} title={`${c.title}${c.builtin ? ' (built-in)' : ''}`} onPress={() => { setSel(c.id); setPick(false); }} />)}</Menu>
        <Button onPress={() => setCreating((x) => !x)}>{creating ? 'Cancel' : 'New from outline'}</Button>
      </View>
      {creating && <Card style={{ margin: 12 }}><Card.Content style={{ gap: 8 }}>
        <TextInput mode="outlined" label="Title" value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} /><TextInput mode="outlined" label="Subject" value={form.subject} onChangeText={(v) => setForm({ ...form, subject: v })} />
        <TextInput mode="outlined" label="Board or system" value={form.board} onChangeText={(v) => setForm({ ...form, board: v })} /><TextInput mode="outlined" label="Grade or level" value={form.grade} onChangeText={(v) => setForm({ ...form, grade: v })} />
        <TextInput mode="outlined" label="Outline (one line per item; indent with spaces to nest)" multiline numberOfLines={8} value={form.outline} onChangeText={(v) => setForm({ ...form, outline: v })} placeholder={'Motion\n  Distance and displacement\n  Speed and velocity'} />
        <Button mode="contained" disabled={!form.title.trim()} onPress={create}>Create</Button></Card.Content></Card>}
      {d ? <>
        {!d.verified && <Banner visible>Not checked against an official syllabus. {d.builtin ? 'This starter was written by the Livoriyo authors and has not been reviewed by a teacher.' : 'Imported outlines are unverified.'} Compare it with your real syllabus.</Banner>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 12 }}>
          <Button mode="contained" icon="play" onPress={() => setRun({ title: 'Find where to start', load: () => o.send('POST', `/me/curricula/${d.id}/diagnostic`) })}>Find where to start</Button>
          <Button mode="outlined" icon="content-copy" onPress={copy}>Copy to edit</Button>
          {!d.builtin && <Button textColor="#B91C1C" icon="delete-outline" onPress={del}>Delete</Button>}
        </View>
        {next.data && (next.data.ready.length > 0 || next.data.review_first.length > 0) && <Card style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Title title="What next" /><Card.Content style={{ gap: 8 }}>
          {next.data.ready.slice(0, 3).map((r) => <View key={r.node_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ flex: 1 }}><Text variant="titleSmall">{r.title}</Text><Text variant="bodySmall">{r.reason}</Text></View><Button compact mode="outlined" onPress={() => setRun({ title: r.title, load: () => o.send('GET', `/me/nodes/${r.node_id}/practice`) })}>Practise</Button></View>)}
          {next.data.review_first.slice(0, 2).map((r) => <Text key={r.node_id}>{r.title}: review {r.review_first.join(', ')} first.</Text>)}</Card.Content></Card>}
        {tree.map(({ n, depth }) => {
          const leaf = n.questions > 0 || ['topic', 'subtopic', 'objective'].includes(n.kind); const pr = pres(n.id);
          return <Card key={n.id} style={{ marginLeft: 12 + depth * 14, marginRight: 12, marginVertical: 4 }}><Card.Content style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}><Text variant={leaf ? 'titleSmall' : 'titleMedium'}>{n.title}</Text><Chip compact>{n.kind}</Chip>{n.corrected ? <Chip compact>your view</Chip> : null}</View>
            {n.description ? <Text variant="bodySmall">{n.description}</Text> : null}
            {leaf && <View style={{ gap: 2 }}><ProgressBar progress={Math.max(0, Math.min(1, n.effective))} accessibilityLabel={`${n.title} understanding ${pct(n.effective)} percent`} /><Text variant="bodySmall">{n.label}</Text></View>}
            {pr.length > 0 && <Text variant="bodySmall">Builds on: {pr.join(', ')}</Text>}
            {leaf && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
              <Button compact icon="lightbulb-outline" onPress={() => setExp(n)}>Explain</Button>
              {n.questions > 0 && <Button compact mode="outlined" onPress={() => setRun({ title: n.title, load: () => o.send('GET', `/me/nodes/${n.id}/practice`) })}>Practise</Button>}
              {!d.builtin && <Menu visible={menu === n.id} onDismiss={() => setMenu(null)} anchor={<IconButton icon="plus" accessibilityLabel={`Add questions to ${n.title}`} onPress={() => setMenu(n.id)} />}><Menu.Item title="Add exact fraction sums" onPress={() => gen(n.id, 'arithmetic')} /><Menu.Item title="Ask AI for questions (unverified)" onPress={() => gen(n.id, 'ai')} /></Menu>}
              <IconButton icon="pencil-outline" accessibilityLabel={`Adjust ${n.title}`} onPress={() => setEdit(n)} /></View>}
          </Card.Content></Card>;
        })}
      </> : <Empty text="No curriculum yet. Create one from an outline." />}
      {(materials.data ?? []).length > 0 && <Card style={{ margin: 12 }}><Card.Title title="Saved study materials" /><Card.Content style={{ gap: 6 }}>
        {materials.data!.map((m) => <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1 }}>{m.title}</Text><IconButton icon="share-variant" accessibilityLabel={`Share ${m.title}`} onPress={() => Share.share({ title: m.title, message: `# ${m.title}\n\n${m.body}\n` })} /><IconButton icon="delete-outline" accessibilityLabel={`Delete ${m.title}`} onPress={async () => { await act('DELETE', `/me/materials/${m.id}`); materials.reload(); }} /></View>)}</Card.Content></Card>}
      {exp && <ExplainDialog nodeId={exp.id} title={exp.title} onClose={() => { setExp(null); materials.reload(); }} />}
      {run && <Quiz title={run.title} load={run.load} onClose={() => { setRun(null); refresh(); }} />}
      {edit && <EditMastery n={edit} onSave={(b) => saveMastery(edit.id, b)} onClose={() => setEdit(null)} />}
    </OnlineScreen>
  );
}
