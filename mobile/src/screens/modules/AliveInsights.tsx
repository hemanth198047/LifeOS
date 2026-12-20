import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, IconButton, ProgressBar, SegmentedButtons, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import Svg, { Circle, G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { OnlineScreen, useAct, useGet } from '../../online';
import { DateField, Tabbed } from '../../components/ui';

type Dim = { id: string; label: string; status: string; score?: number | null; previous?: number | null; change?: number | null; summary: string; formula: string; why: string };
type Scores = { mode: string; note: string; dimensions?: Dim[]; from?: string; to?: string };
type Prefs = { mode: string; tips_frequency: string; tip_categories: string[]; nudges_enabled: boolean; all_categories: string[] };
type Support = { crisis?: boolean; message?: string; acknowledgement?: string; small_steps?: string[]; reflection_prompts?: string[]; support?: string; strengths?: string[]; note?: string };
const KINDS: [string, string][] = [['setback', 'I had a setback'], ['overwhelmed', 'I feel overwhelmed'], ['low_motivation', 'I have no motivation'], ['exam_anxiety', 'I am nervous about an exam'], ['comparison', 'I am comparing myself to others'], ['goal_recovery', 'I missed a goal'], ['other', 'Something else']];
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 6, opacity: 0.8 }}>{children}</Text>;
const H = ({ children }: { children: React.ReactNode }) => <Text variant="titleSmall" style={{ marginTop: 6 }}>{children}</Text>;
const Wrap = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingVertical: 6 }}>{children}</View>;

export function InsightsScreen() {
  const [period, setPeriod] = useState('week'); const prefs = useGet<Prefs>('/me/scales'); const scores = useGet<Scores>(`/scores?period=${period}`, [period, prefs.data?.mode]); const ach = useGet<{ achievements: { id: string; name: string; progress: number; goal: number; unlocked: boolean }[]; note: string }>('/progress/learning');
  const exc = useGet<{ id: string; exc_date: string; reason: string }[]>('/me/scales/exceptions'); const { act, banner } = useAct();
  const [day, setDay] = useState<string | null>(null); const [reason, setReason] = useState('rest'); const [kind, setKind] = useState('setback'); const [text, setText] = useState(''); const [sup, setSup] = useState<Support | null>(null);
  const save = async (b: Partial<Prefs>) => { const r = await act<Prefs>('PUT', '/me/scales', b); if (r) { prefs.setData(r); scores.reload(); } };
  const addExc = async () => { const r = await act('POST', '/me/scales/exceptions', { date: day, reason }); if (r) { setDay(null); exc.reload(); scores.reload(); } };
  const delExc = async (id: string) => { await act('DELETE', `/me/scales/exceptions/${id}`); exc.reload(); scores.reload(); };
  const help = async () => { const r = await act<Support>('POST', '/resilience', { kind, situation: text }); if (r) setSup(r); };
  const p = prefs.data; const s = scores.data;
  return (
    <OnlineScreen title="Insights">{banner}
      <Note>Honest, optional feedback on how things are going. Nothing here measures intelligence or worth, rest is never penalised, and everything can be switched off.</Note>
      <Tabbed tabs={[
        { key: 'scores', label: 'How it is going', render: () => <View>
          <SegmentedButtons style={{ margin: 12 }} value={period} onValueChange={setPeriod} buttons={[{ value: 'today', label: 'Today' }, { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }]} />
          {s?.mode === 'off' && <Note>{s.note}</Note>}
          {s?.dimensions?.map((d) => <Card key={d.id} style={{ marginHorizontal: 12, marginBottom: 8 }}><Card.Content style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text variant="titleSmall">{d.label}</Text>{s.mode === 'numeric' && d.score != null ? <Text variant="titleSmall">{d.score}/100{d.change != null && d.change !== 0 ? ` (${d.change > 0 ? '+' : ''}${d.change} vs before)` : ''}</Text> : <Chip compact>{d.summary}</Chip>}</View>
            {s.mode === 'numeric' && d.score != null ? <ProgressBar progress={d.score / 100} accessibilityLabel={`${d.label} ${d.score} out of 100`} /> : null}
            {d.status === 'insufficient_data' ? <Text variant="bodySmall">Not enough recorded activity to say anything fair yet. That is not a low score.</Text> : null}
            <Text variant="bodySmall">How this is worked out: {d.formula}</Text><Text variant="bodySmall">What counted: {d.why}</Text></Card.Content></Card>)}
          {s?.dimensions ? <Note>{s.note}</Note> : null}
          <Card style={{ margin: 12 }}><Card.Title title="Achievements for learning" /><Card.Content style={{ gap: 4 }}>
            {(ach.data?.achievements ?? []).map((a) => <View key={a.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{a.name}</Text>{a.unlocked ? <Chip compact icon="check">done</Chip> : <Text variant="bodySmall">{a.progress} of {a.goal}</Text>}</View>)}<Text variant="bodySmall">{ach.data?.note}</Text></Card.Content></Card></View> },
        { key: 'support', label: 'When things feel hard', render: () => <View>
          <Note>Not therapy. This is general guidance, not medical or mental health care. If you feel unsafe or think about hurting yourself, contact a local emergency number or crisis line now, or tell a trusted adult.</Note>
          <Wrap>{KINDS.map(([k, l]) => <Chip key={k} selected={kind === k} onPress={() => setKind(k)}>{l}</Chip>)}</Wrap>
          <TextInput style={{ marginHorizontal: 12 }} mode="outlined" label="Anything you want to add (optional, not saved)" multiline maxLength={2000} value={text} onChangeText={setText} />
          <Button style={{ margin: 12, alignSelf: 'flex-start' }} mode="contained" onPress={help}>Show me small steps</Button>
          {sup?.crisis ? <Card style={{ margin: 12 }}><Card.Content><Text variant="titleSmall">You matter. Please reach out now</Text><Text>{sup.message}</Text></Card.Content></Card> : null}
          {sup?.acknowledgement ? <Card style={{ margin: 12 }}><Card.Content style={{ gap: 4 }} accessibilityLiveRegion="polite"><Text>{sup.acknowledgement}</Text>
            <H>Small steps</H>{sup.small_steps!.map((x, i) => <Text key={x}>{i + 1}. {x}</Text>)}<H>Questions to think about</H>{sup.reflection_prompts!.map((x) => <Text key={x}>• {x}</Text>)}<H>Getting support</H><Text>{sup.support}</Text><H>Your strengths</H>{sup.strengths!.map((x) => <Text key={x}>• {x}</Text>)}<Text variant="bodySmall">{sup.note}</Text></Card.Content></Card> : null}</View> },
        { key: 'settings', label: 'Settings', render: () => <View>{p && <View style={{ gap: 4 }}>
          <H>Scores (children always see words)</H><SegmentedButtons style={{ marginHorizontal: 12 }} value={p.mode} onValueChange={(v) => save({ mode: v })} buttons={[{ value: 'numeric', label: 'Numbers' }, { value: 'descriptive', label: 'Words' }, { value: 'off', label: 'Off' }]} />
          <H>Tips</H><SegmentedButtons style={{ marginHorizontal: 12 }} value={p.tips_frequency} onValueChange={(v) => save({ tips_frequency: v })} buttons={[{ value: 'off', label: 'Off' }, { value: 'low', label: 'One a day' }, { value: 'normal', label: 'A couple' }]} />
          <H>Tip topics (none selected means all)</H><Wrap>{p.all_categories.map((c) => <Chip key={c} selected={p.tip_categories.includes(c)} onPress={() => save({ tip_categories: p.tip_categories.includes(c) ? p.tip_categories.filter((x) => x !== c) : [...p.tip_categories, c] })}>{c}</Chip>)}</Wrap>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 12 }}><Switch value={p.nudges_enabled} onValueChange={(v) => save({ nudges_enabled: v })} accessibilityLabel="Gentle reminders on Today" /><Text style={{ flex: 1 }}>Show gentle reminders on Today (study sessions, revision, exam dates)</Text></View>
          <Note>Reminders and tips follow your quiet hours from the companion settings and never pressure you to open the app.</Note></View>}
          <Card style={{ margin: 12 }}><Card.Title title="Rest and exception days" /><Card.Content style={{ gap: 6 }}><Text variant="bodySmall">Mark days for rest, illness, family or travel. They are left out of every score so they never count against you.</Text>
            <DateField label="Date" value={day} onChange={setDay} /><Wrap>{['rest', 'illness', 'family', 'travel', 'other'].map((r) => <Chip key={r} selected={reason === r} onPress={() => setReason(r)}>{r}</Chip>)}</Wrap><Button mode="contained" disabled={!day} onPress={addExc}>Add</Button>
            {(exc.data ?? []).map((e) => <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1 }}>{e.exc_date}: {e.reason}</Text><IconButton icon="delete-outline" accessibilityLabel={`Remove ${e.exc_date}`} onPress={() => delExc(e.id)} /></View>)}</Card.Content></Card></View> },
      ]} />
    </OnlineScreen>
  );
}

/* ---------------- Maths pictures (drawn from the numbers typed, so they cannot show a wrong picture) ---------------- */
const NumBox = ({ label, v, set, min, max }: { label: string; v: number; set: (n: number) => void; min?: number; max?: number }) =>
  <TextInput mode="outlined" dense style={{ width: 150 }} label={label} keyboardType="numbers-and-punctuation" value={String(v)} onChangeText={(t) => set(t === '' || t === '-' ? 0 : Number(t))} accessibilityHint={min !== undefined ? `${min} to ${max}` : undefined} />;

function FractionBars() {
  const [a, setA] = useState(1); const [b, setB] = useState(2); const [c, setC] = useState(1); const [d, setD] = useState(3);
  const ok = (x: number, y: number) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 1 && y <= 24 && x <= y; const valid = ok(a, b) && ok(c, d); const cmp = valid ? (a * d === c * b ? 'equal to' : a * d > c * b ? 'greater than' : 'less than') : '';
  const bar = (n: number, den: number, y: number, fill: string) => <G key={y}>{Array.from({ length: den }, (_, i) => <Rect key={i} x={10 + (i * 480) / den} y={y} width={480 / den} height={36} fill={i < n ? fill : 'none'} stroke="#444" strokeWidth={1.5} />)}</G>;
  return <Card style={{ margin: 12 }}><Card.Title title="Compare fractions" /><Card.Content style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><NumBox label="Top of first" v={a} set={setA} min={0} max={24} /><NumBox label="Bottom of first" v={b} set={setB} min={1} max={24} /><NumBox label="Top of second" v={c} set={setC} min={0} max={24} /><NumBox label="Bottom of second" v={d} set={setD} min={1} max={24} /></View>
    {valid ? <><Svg viewBox="0 0 500 110" width="100%" height={110} accessibilityLabel={`Bars showing ${a} out of ${b} and ${c} out of ${d}`}>{bar(a, b, 8, '#4c6ef5')}{bar(c, d, 62, '#12b886')}</Svg>
      <Text>{a}/{b} is {cmp} {c}/{d}. Check: {a} × {d} = {a * d} and {c} × {b} = {c * b}.</Text></> : <Text style={{ color: '#B91C1C' }}>Use whole numbers: the top can be 0 to the bottom, and the bottom 1 to 24.</Text>}</Card.Content></Card>;
}
function NumberLine() {
  const [lo, setLo] = useState(0); const [hi, setHi] = useState(10); const [p, setP] = useState(7);
  const valid = Number.isFinite(lo) && Number.isFinite(hi) && Number.isInteger(lo) && Number.isInteger(hi) && hi > lo && hi - lo <= 40 && p >= lo && p <= hi; const x = (v: number) => 30 + ((v - lo) / (hi - lo)) * 440;
  return <Card style={{ margin: 12 }}><Card.Title title="Number line" /><Card.Content style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><NumBox label="Start" v={lo} set={setLo} /><NumBox label="End" v={hi} set={setHi} /><NumBox label="Mark this number" v={p} set={setP} /></View>
    {valid ? <Svg viewBox="0 0 500 80" width="100%" height={80} accessibilityLabel={`Number line from ${lo} to ${hi} with a mark at ${p}`}><Line x1={30} x2={470} y1={40} y2={40} stroke="#444" strokeWidth={2} />
      {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((v) => <G key={v}><Line x1={x(v)} x2={x(v)} y1={34} y2={46} stroke="#444" />{(hi - lo <= 20 || v % 5 === 0) ? <SvgText x={x(v)} y={66} fontSize={12} textAnchor="middle" fill="#666">{String(v)}</SvgText> : null}</G>)}<Circle cx={x(p)} cy={40} r={7} fill="#4c6ef5" /></Svg>
      : <Text style={{ color: '#B91C1C' }}>The end must be bigger than the start (at most 40 apart), and the marked number must lie between them. Use whole numbers.</Text>}</Card.Content></Card>;
}
function ArrayModel() {
  const [r, setR] = useState(3); const [c, setC] = useState(4); const valid = Number.isInteger(r) && Number.isInteger(c) && r >= 1 && c >= 1 && r <= 12 && c <= 12;
  return <Card style={{ margin: 12 }}><Card.Title title="Multiplication array" /><Card.Content style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', gap: 8 }}><NumBox label="Rows" v={r} set={setR} min={1} max={12} /><NumBox label="Columns" v={c} set={setC} min={1} max={12} /></View>
    {valid ? <><Svg viewBox={`0 0 ${c * 30 + 10} ${r * 30 + 10}`} width={Math.min(c * 30 + 10, 320)} height={Math.min(c * 30 + 10, 320) * (r * 30 + 10) / (c * 30 + 10)} accessibilityLabel={`${r} rows of ${c} dots`}>{Array.from({ length: r * c }, (_, i) => <Circle key={i} cx={20 + (i % c) * 30} cy={20 + Math.floor(i / c) * 30} r={10} fill="#fa5252" />)}</Svg><Text>{r} rows of {c} makes {r} × {c} = {r * c}.</Text></>
      : <Text style={{ color: '#B91C1C' }}>Use whole numbers from 1 to 12.</Text>}</Card.Content></Card>;
}
export function VisualsScreen() {
  const [v, setV] = useState('fractions');
  return <OnlineScreen title="Maths pictures"><Note>Type numbers and see them drawn. The pictures and the checks are worked out by the app, not by an AI, so they are always consistent.</Note>
    <SegmentedButtons style={{ marginHorizontal: 12 }} value={v} onValueChange={setV} buttons={[{ value: 'fractions', label: 'Fractions' }, { value: 'line', label: 'Number line' }, { value: 'array', label: 'Multiplication' }]} />
    {v === 'fractions' && <FractionBars />}{v === 'line' && <NumberLine />}{v === 'array' && <ArrayModel />}</OnlineScreen>;
}
