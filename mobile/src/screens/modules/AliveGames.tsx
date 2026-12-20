import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, IconButton, Menu, RadioButton, SegmentedButtons, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { useExperience } from '../../experience';
import { useCompanionContext, emitCompanionEvent } from '../../alive/bus';

type Game = { id: string; name: string; category: string; blurb: string; levels: number; vsAi: boolean; interactive: boolean; how: string };
type Custom = { id: string; type: string; title: string; source: string };
type Lib = { games: Game[]; time: { limit_minutes: number; used_minutes: number; minutes_left: number; enabled: boolean }; best: { game: string; best: number; stars: number; played: number }[]; custom: Custom[]; note: string };
type Daily = { date: string; challenges: { game: string; name: string; level: number; done: boolean; score: number; stars: number }[]; note: string };
type Session = { sessionId: string; game: string; level: number; mode: string; puzzle: any; minutes_left: number };
type Result = { score?: number; stars?: number; explanation?: string; finished?: boolean; [k: string]: any };
const COLOURS: [string, string, string][] = [['Red', '#B91C1C', '#fff'], ['Blue', '#1D4ED8', '#fff'], ['Green', '#166534', '#fff'], ['Yellow', '#FACC15', '#000'], ['Purple', '#7E22CE', '#fff'], ['Orange', '#C2410C', '#fff']];
const Row = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{children}</View>;

function ResultCard({ r, onAgain, onClose }: { r: Result; onAgain: () => void; onClose: () => void }) {
  return <Card style={{ margin: 12 }} accessibilityLiveRegion="polite"><Card.Content style={{ gap: 6 }}>
    <Text variant="titleMedium">{r.finished === false ? 'Not quite yet' : `Finished: ${r.stars ?? 0} of 3 stars`}</Text>
    {r.score !== undefined && r.finished !== false ? <Text>Score {r.score}</Text> : null}<Text>{r.explanation}</Text>
    {r.finished !== false && <Row><Button mode="contained" compact onPress={onAgain}>Play again</Button><Button compact onPress={onClose}>Back to games</Button></Row>}</Card.Content></Card>;
}

function ListGame({ s, submit, label }: { s: Session; submit: (b: any) => void; label: string }) {
  const qs: any[] = s.puzzle.questions; const [a, setA] = useState<string[]>(qs.map(() => ''));
  return <View style={{ gap: 8 }}>{qs.map((q, i) => <TextInput key={i} mode="outlined" label={`${i + 1}. ${typeof q === 'string' ? q : q.terms.join(', ') + ', ...'}`} placeholder={label} value={a[i]} onChangeText={(v) => setA(a.map((x, j) => (j === i ? v : x)))} autoCapitalize="none" />)}<Button mode="contained" onPress={() => submit({ answers: a })}>Check my answers</Button></View>;
}

function Sudoku({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const given: number[][] = s.puzzle.grid; const n = given.length; const [g, setG] = useState<string[][]>(given.map((r) => r.map((v) => (v ? String(v) : '')))); const [bh, bw] = s.puzzle.box as number[]; const cell = n > 6 ? 36 : 46;
  return <View style={{ gap: 8, alignItems: 'center' }}>
    <View accessibilityLabel="Sudoku grid">{g.map((row, i) => <View key={i} style={{ flexDirection: 'row' }}>{row.map((v, j) => <TextInput key={j} accessibilityLabel={`Row ${i + 1} column ${j + 1}`} value={v} editable={given[i][j] === 0} maxLength={1} keyboardType="number-pad" textAlign="center"
      style={{ width: cell, height: cell, backgroundColor: given[i][j] ? '#E5E7EB' : '#fff', fontWeight: given[i][j] ? '700' : '400', color: '#111', borderTopWidth: i % bh === 0 ? 3 : 1, borderLeftWidth: j % bw === 0 ? 3 : 1, borderRightWidth: j === n - 1 ? 3 : 0, borderBottomWidth: i === n - 1 ? 3 : 0, borderColor: '#374151', padding: 0 }}
      onChangeText={(t) => { const x = t.replace(/[^1-9]/g, ''); if (x === '' || Number(x) <= n) setG(g.map((r, a) => r.map((c, b) => (a === i && b === j ? x : c)))); }} />)}</View>)}</View>
    <Button mode="contained" onPress={() => submit({ grid: g.map((r) => r.map((c) => Number(c || 0))) })}>Check</Button></View>;
}

function Hanoi({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const n: number = s.puzzle.discs; const [pegs, setPegs] = useState<number[][]>([Array.from({ length: n }, (_, i) => n - i), [], []]); const [from, setFrom] = useState<number | null>(null); const [moves, setMoves] = useState<number[][]>([]); const [msg, setMsg] = useState('');
  const tap = (p: number) => {
    if (from === null) { if (!pegs[p].length) return; setFrom(p); setMsg(`Lifted disc ${pegs[p][pegs[p].length - 1]}. Choose a peg to drop it on.`); return; }
    if (from === p) { setFrom(null); setMsg(''); return; }
    const d = pegs[from][pegs[from].length - 1]; const top = pegs[p][pegs[p].length - 1]; if (top !== undefined && top < d) { setMsg('A bigger disc cannot go on a smaller one.'); setFrom(null); return; }
    const np = pegs.map((x) => [...x]); np[from].pop(); np[p].push(d); setPegs(np); const nm = [...moves, [from, p]]; setMoves(nm); setFrom(null); setMsg(''); if (np[2].length === n) submit({ moves: nm });
  };
  return <View style={{ gap: 8 }}><Text accessibilityLiveRegion="polite">Moves: {moves.length}. {msg}</Text>
    <View style={{ flexDirection: 'row', gap: 8 }}>{pegs.map((p, i) => <Button key={i} mode={from === i ? 'contained' : 'contained-tonal'} style={{ flex: 1 }} contentStyle={{ height: n * 28 + 48, flexDirection: 'column', justifyContent: 'flex-end' }} onPress={() => tap(i)} accessibilityLabel={`Peg ${i + 1}, discs from bottom: ${p.join(', ') || 'empty'}`}>
      <View style={{ alignItems: 'center', gap: 2 }}>{[...p].reverse().map((d) => <View key={d} style={{ width: 24 + d * 14, height: 22, borderRadius: 6, backgroundColor: '#1E3A8A', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 12 }}>{d}</Text></View>)}<Text variant="labelSmall">Peg {i + 1}</Text></View></Button>)}</View></View>;
}

function Nim({ s, sid, onDone }: { s: Session; sid: string; onDone: (r: Result) => void }) {
  const o = useOnline(); const [heaps, setHeaps] = useState<number[]>(s.puzzle.heaps); const [log, setLog] = useState<any[]>([]); const [h, setH] = useState<number | null>(null); const [c, setC] = useState('1'); const [hint, setHint] = useState(''); const [err, setErr] = useState('');
  const mv = async () => { try { const r = await o.send<Result>('POST', `/me/games/sessions/${sid}/move`, { heap: h, count: Number(c) }); setHeaps(r.heaps); setLog(r.log); setH(null); setC('1'); setHint(r.hint ?? ''); setErr(''); if (r.finished) onDone(r); } catch (e: any) { setErr(e?.message ?? 'Failed'); } };
  return <View style={{ gap: 8 }}><Row>{heaps.map((v, i) => <Button key={i} mode={h === i ? 'contained' : 'contained-tonal'} disabled={v === 0} onPress={() => { setH(i); setC('1'); }} accessibilityLabel={`Heap ${i + 1} has ${v}`}>Heap {i + 1}: {v}</Button>)}</Row>
    <Row><TextInput mode="outlined" dense label="How many to take" keyboardType="number-pad" value={c} onChangeText={setC} disabled={h === null} style={{ width: 160 }} /><Button mode="contained" disabled={h === null} onPress={mv}>Take</Button></Row>
    {err ? <Text style={{ color: '#B91C1C' }}>{err}</Text> : null}{hint ? <Text>{hint}</Text> : null}
    <View accessibilityLiveRegion="polite">{log.slice(-6).map((l, i) => <Text key={i} variant="bodySmall">{l.by === 'you' ? 'You' : 'Computer'} took {l.count} from heap {l.heap + 1}</Text>)}</View></View>;
}

function Mastermind({ s, sid, onDone }: { s: Session; sid: string; onDone: (r: Result) => void }) {
  const o = useOnline(); const pegs: number = s.puzzle.pegs; const cols: number = s.puzzle.colours; const [g, setG] = useState<number[]>([]); const [rows, setRows] = useState<any[]>([]); const [err, setErr] = useState('');
  const mv = async () => { try { const r = await o.send<Result>('POST', `/me/games/sessions/${sid}/move`, { guess: g }); setRows(r.rows); setG([]); setErr(''); if (r.finished) onDone({ ...r, explanation: `${r.won ? 'You cracked it.' : 'The code was ' + (r.secret as number[]).map((x) => COLOURS[x][0]).join(', ') + '.'} ${r.explanation}` }); } catch (e: any) { setErr(e?.message ?? 'Failed'); } };
  return <View style={{ gap: 8 }}><Text>Pick {pegs} colours, then guess. Attempt {rows.length + 1} of 10.</Text>
    <Row>{COLOURS.slice(0, cols).map(([name, bg, fg], i) => <Button key={name} buttonColor={bg} textColor={fg} disabled={g.length >= pegs} onPress={() => setG([...g, i])} accessibilityLabel={`Add ${name}`}>{name}</Button>)}</Row>
    <Row>{g.length ? g.map((x, i) => <Chip key={i} style={{ backgroundColor: COLOURS[x][1] }} textStyle={{ color: COLOURS[x][2] }}>{COLOURS[x][0]}</Chip>) : <Text>Nothing picked yet</Text>}</Row>
    <Row><Button mode="contained" disabled={g.length !== pegs} onPress={mv}>Guess</Button><Button disabled={!g.length} onPress={() => setG(g.slice(0, -1))}>Undo last colour</Button></Row>
    {err ? <Text style={{ color: '#B91C1C' }}>{err}</Text> : null}
    <View accessibilityLiveRegion="polite">{rows.map((r, i) => <Text key={i}>{i + 1}. {(r.guess as number[]).map((x) => COLOURS[x][0]).join(', ')}: {r.exact} in the right place, {r.partial} right colour elsewhere</Text>)}</View></View>;
}

function Memory({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const lay: string[] = s.puzzle.layout; const [open, setOpen] = useState<number[]>([]); const [done, setDone] = useState<boolean[]>(lay.map(() => false)); const [flips, setFlips] = useState<number[][]>([]); const lock = useRef(false);
  const tap = (i: number) => {
    if (lock.current || done[i] || open.includes(i)) return; const o = [...open, i]; setOpen(o); if (o.length < 2) return;
    const [a, b] = o; const nf = [...flips, [a, b]]; setFlips(nf); lock.current = true;
    setTimeout(() => { let nd = done; if (lay[a] === lay[b]) { nd = done.map((d, k) => d || k === a || k === b); setDone(nd); } setOpen([]); lock.current = false; if (nd.every(Boolean)) submit({ flips: nf }); }, 700);
  };
  return <View style={{ gap: 8 }}><Text accessibilityLiveRegion="polite">Tries: {flips.length}</Text>
    <Row>{lay.map((sym, i) => { const shown = done[i] || open.includes(i); return <Button key={i} mode={done[i] ? 'contained-tonal' : 'outlined'} style={{ minWidth: 64 }} labelStyle={{ fontSize: 24 }} onPress={() => tap(i)} accessibilityLabel={shown ? `Card ${i + 1}: ${sym}` : `Card ${i + 1}, face down`}>{shown ? sym : '?'}</Button>; })}</Row></View>;
}

function Recall({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const seqs: string[] = s.puzzle.sequences; const [round, setRound] = useState(0); const [phase, setPhase] = useState<'show' | 'type'>('show'); const [ans, setAns] = useState<string[]>([]); const [cur, setCur] = useState('');
  useEffect(() => { if (phase === 'show') { const t = setTimeout(() => setPhase('type'), 1200 + seqs[round].length * 700); return () => clearTimeout(t); } }, [phase, round]);   // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { const a = [...ans, cur]; setAns(a); setCur(''); if (round + 1 >= seqs.length) submit({ answers: a }); else { setRound(round + 1); setPhase('show'); } };
  return <View style={{ gap: 8 }}><Text>Round {round + 1} of {seqs.length}</Text>
    {phase === 'show' ? <Text style={{ fontSize: 40, fontWeight: '700', fontFamily: 'monospace' }} accessibilityLabel={`Remember: ${seqs[round].split('').join(' ')}`}>{seqs[round]}</Text>
      : <><TextInput mode="outlined" label="What was the sequence?" value={cur} onChangeText={setCur} autoFocus keyboardType="number-pad" /><Button mode="contained" disabled={!cur} onPress={next}>{round + 1 >= seqs.length ? 'Finish' : 'Next round'}</Button></>}
    <Text variant="bodySmall">A practice game. It does not measure intelligence.</Text></View>;
}

function CustomPlay({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const p = s.puzzle; const [a, setA] = useState<string[]>(() => (p.type === 'quiz' ? p.items.map(() => '') : p.type === 'pairs' ? p.left.map(() => '') : [...p.items])); const [menu, setMenu] = useState<number | null>(null);
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return; const x = [...a]; [x[i], x[j]] = [x[j], x[i]]; setA(x); };
  return <View style={{ gap: 8 }}><Text variant="titleMedium">{p.title}</Text>
    {p.type === 'quiz' && p.items.map((it: any, i: number) => <View key={i}><Text variant="titleSmall">{i + 1}. {it.prompt}</Text><RadioButton.Group value={a[i]} onValueChange={(v) => setA(a.map((x, j) => (j === i ? v : x)))}>{it.choices.map((c: string) => <RadioButton.Item key={c} value={c} label={c} />)}</RadioButton.Group></View>)}
    {p.type === 'pairs' && p.left.map((l: string, i: number) => <View key={l}><Text variant="titleSmall">{l}</Text><Menu visible={menu === i} onDismiss={() => setMenu(null)} anchor={<Button mode="outlined" onPress={() => setMenu(i)}>{a[i] || 'Match with...'}</Button>}>{p.right.map((r: string) => <Menu.Item key={r} title={r} onPress={() => { setA(a.map((x, j) => (j === i ? r : x))); setMenu(null); }} />)}</Menu></View>)}
    {p.type === 'order' && <><Text>{p.hint}</Text>{a.map((x, i) => <View key={x} style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1 }}>{i + 1}. {x}</Text><IconButton icon="arrow-up" accessibilityLabel={`Move ${x} up`} onPress={() => move(i, -1)} /><IconButton icon="arrow-down" accessibilityLabel={`Move ${x} down`} onPress={() => move(i, 1)} /></View>)}</>}
    <Button mode="contained" onPress={() => submit({ answers: a })}>Check</Button></View>;
}

export function GamesScreen() {
  const o = useOnline(); const { motion } = useExperience(); const { act, banner } = useAct(); const lib = useGet<Lib>('/me/games'); const daily = useGet<Daily>('/me/games/daily');
  const [level, setLevel] = useState('1'); const [s, setS] = useState<Session | null>(null); const [res, setRes] = useState<Result | null>(null); const [last, setLast] = useState<{ game: string; level: number; mode?: string; customId?: string } | null>(null); const [limMenu, setLimMenu] = useState(false);
  const [mk, setMk] = useState({ type: 'quiz', title: '', lines: '', topic: '' }); const [busy, setBusy] = useState(false);
  const refresh = () => { lib.reload(); daily.reload(); };
  const start = async (b: { game: string; level: number; mode?: string; customId?: string }) => { setLast(b); const d = await act<Session>('POST', '/me/games/sessions', b); if (d) { setS(d); setRes(null); } };
  const submit = async (b: any) => { const r = await act<Result>('POST', `/me/games/sessions/${s!.sessionId}/submit`, b); if (r) { setRes(r); if (r.finished !== false) refresh(); } };
  const done = (r: Result) => { setRes(r); refresh(); }; const close = () => { setS(null); setRes(null); refresh(); };
  useCompanionContext({ screen: s ? 'game' : 'games', entity_type: s ? 'game' : undefined, entity_id: s?.sessionId });
  useEffect(() => { if (res && res.finished !== false && s) emitCompanionEvent('game_finished', { screen: 'game', entity_type: 'game', entity_id: s.sessionId }); }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const setLimit = async (v: number) => { setLimMenu(false); await act('PUT', '/me/games/prefs', { daily_limit_minutes: v }); refresh(); };
  const toData = () => { const L = mk.lines.split('\n').map((x) => x.trim()).filter(Boolean); if (mk.type === 'quiz') return { items: L.map((l) => { const [prompt, answer, ...wrong] = l.split('|').map((x) => x.trim()); return { prompt, answer, choices: [answer, ...wrong] }; }) }; if (mk.type === 'pairs') return { pairs: L.map((l) => { const [a, b] = l.split('|').map((x) => x.trim()); return { a, b }; }) }; return { items: L }; };
  const create = async () => { const r = await act('POST', '/me/games/custom', { type: mk.type, title: mk.title, data: toData() }, 'Game saved'); if (r) { refresh(); setMk({ ...mk, title: '', lines: '' }); } };
  const gen = async () => { setBusy(true); const r = await act<{ ok: boolean; error?: string; message?: string }>('POST', '/games/custom/generate', { type: mk.type, topic: mk.topic }); setBusy(false); if (r) { refresh(); } };
  const L = lib.data; const g = s && L?.games.find((x) => x.id === s.game);
  if (s) return (
    <OnlineScreen title={s.game === 'custom' ? s.puzzle.title : g?.name ?? 'Game'} actions={<Button textColor="#fff" onPress={close}>Leave</Button>}>
      {banner}{g ? <Text style={{ margin: 12 }}>{g.how}</Text> : null}
      {res ? <ResultCard r={res} onAgain={() => last && start(last)} onClose={close} /> : null}
      <View style={{ padding: 12 }}>{(!res || res.finished === false) && (() => { switch (s.game) {
        case 'mathsprint': return <ListGame s={s} submit={submit} label="Answer as a whole number, fraction or decimal" />;
        case 'sequence': return <ListGame s={s} submit={submit} label="The next number" />;
        case 'sudoku': return <Sudoku s={s} submit={submit} />; case 'hanoi': return <Hanoi s={s} submit={submit} />;
        case 'nim': return <Nim s={s} sid={s.sessionId} onDone={done} />; case 'mastermind': return <Mastermind s={s} sid={s.sessionId} onDone={done} />;
        case 'memory': return <Memory s={s} submit={submit} />; case 'recall': return <Recall s={s} submit={submit} />;
        default: return <CustomPlay s={s} submit={submit} />; } })()}</View>
    </OnlineScreen>
  );
  return (
    <OnlineScreen title="Games">{banner}
      <Text style={{ margin: 12 }}>Practice for reasoning, memory and maths. {L?.note}</Text>
      {L && <Card style={{ marginHorizontal: 12 }}><Card.Content style={{ gap: 6 }}><Text>Game time today: {L.time.used_minutes} of {L.time.limit_minutes} minutes used.</Text>
        <Menu visible={limMenu} onDismiss={() => setLimMenu(false)} anchor={<Button mode="outlined" onPress={() => setLimMenu(true)} accessibilityLabel="Daily game time limit">{L.time.limit_minutes} minutes a day</Button>}>{[10, 15, 20, 30, 45, 60, 90].map((v) => <Menu.Item key={v} title={`${v} minutes a day`} onPress={() => setLimit(v)} />)}</Menu></Card.Content></Card>}
      {daily.data && <Card style={{ margin: 12 }}><Card.Title title="Today's puzzles" /><Card.Content style={{ gap: 6 }}><Text variant="bodySmall">{daily.data.note}</Text>
        <Row>{daily.data.challenges.map((c) => <Button key={c.game} mode={c.done ? 'contained-tonal' : 'contained'} onPress={() => start({ game: c.game, level: c.level, mode: 'daily' })}>{c.name}{c.done ? ` (done, ${c.stars} of 3 stars)` : ''}</Button>)}</Row></Card.Content></Card>}
      <View style={{ paddingHorizontal: 12 }}><Text variant="titleSmall">Level</Text><SegmentedButtons value={level} onValueChange={setLevel} buttons={[{ value: '1', label: 'Easier' }, { value: '2', label: 'Medium' }, { value: '3', label: 'Harder' }]} /></View>
      {(L?.games ?? []).map((x) => { const b = L?.best.find((y) => y.game === x.id); return <Card key={x.id} style={{ marginHorizontal: 12, marginTop: 8 }}><Card.Content style={{ gap: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text variant="titleMedium">{x.name}</Text><Chip compact>{x.category}</Chip></View><Text>{x.blurb}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text variant="bodySmall">{b ? `Best ${b.best}, played ${b.played}` : 'Not played yet'}</Text><Button mode="contained" compact onPress={() => start({ game: x.id, level: Number(level) })}>Play</Button></View></Card.Content></Card>; })}
      <Card style={{ margin: 12 }}><Card.Title title="Your own games" /><Card.Content style={{ gap: 8 }}>
        {(L?.custom ?? []).map((c) => <View key={c.id} style={{ flexDirection: 'row', alignItems: 'center' }}><Text style={{ flex: 1 }}>{c.title} ({c.type}{c.source === 'ai' ? ', AI-made' : ''})</Text><Button compact onPress={() => start({ game: 'custom', level: 1, customId: c.id })}>Play</Button><IconButton icon="delete-outline" accessibilityLabel={`Delete ${c.title}`} onPress={async () => { await act('DELETE', `/me/games/custom/${c.id}`); refresh(); }} /></View>)}
        <SegmentedButtons value={mk.type} onValueChange={(v) => setMk({ ...mk, type: v })} buttons={[{ value: 'quiz', label: 'Quiz' }, { value: 'pairs', label: 'Match pairs' }, { value: 'order', label: 'In order' }]} />
        <TextInput mode="outlined" label="Title" value={mk.title} onChangeText={(v) => setMk({ ...mk, title: v })} />
        <TextInput mode="outlined" label="Content, one per line" multiline numberOfLines={5} value={mk.lines} onChangeText={(v) => setMk({ ...mk, lines: v })} placeholder={mk.type === 'quiz' ? 'question | right answer | wrong answer | another wrong' : mk.type === 'pairs' ? 'term | meaning' : 'items in the correct order (shuffled for the player)'} />
        <Button mode="contained" disabled={!mk.title.trim() || !mk.lines.trim()} onPress={create}>Save game</Button>
        <TextInput mode="outlined" label="Or let AI draft one on a topic (needs AI on; unverified)" value={mk.topic} onChangeText={(v) => setMk({ ...mk, topic: v })} />
        <Button mode="outlined" disabled={!mk.topic.trim() || busy} loading={busy} onPress={gen}>Draft with AI</Button></Card.Content></Card>
    </OnlineScreen>
  );
}
