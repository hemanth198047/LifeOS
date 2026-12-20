import { useEffect, useRef, useState } from 'react';
import { Alert, Badge, Button, Card, Group, NumberInput, Radio, Select, SegmentedControl, SimpleGrid, Stack, Text, TextInput, Textarea, Title, ActionIcon } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { useCompanionContext, emitCompanionEvent, noteAnswer } from '../companionBus';

type Game = { id: string; name: string; category: string; blurb: string; levels: number; vsAi: boolean; interactive: boolean; how: string };
type Custom = { id: string; type: string; title: string; source: string };
type Lib = { games: Game[]; time: { limit_minutes: number; used_minutes: number; minutes_left: number; enabled: boolean }; best: { game: string; best: number; stars: number; played: number }[]; custom: Custom[]; note: string };
type Daily = { date: string; challenges: { game: string; name: string; level: number; done: boolean; score: number; stars: number }[]; note: string };
type Session = { sessionId: string; game: string; level: number; mode: string; puzzle: any; minutes_left: number };
type Result = { score?: number; stars?: number; explanation?: string; finished?: boolean; [k: string]: any };
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });
const COLOURS = [['Red', 'red.8'], ['Blue', 'blue.8'], ['Green', 'green.9'], ['Yellow', 'yellow.4'], ['Purple', 'grape.8'], ['Orange', 'orange.8']];

function ResultCard({ r, onAgain, onClose }: { r: Result; onAgain: () => void; onClose: () => void }) {
  return (
    <Alert color={r.finished === false ? 'gray' : 'blue'} title={r.finished === false ? 'Not quite yet' : `Finished: ${r.stars ?? 0} of 3 stars`} aria-live="polite">
      <Stack gap="xs">{r.score !== undefined && r.finished !== false && <Text size="sm">Score {r.score}</Text>}<Text size="sm">{r.explanation}</Text>
        {r.finished !== false && <Group><Button size="xs" onClick={onAgain}>Play again</Button><Button size="xs" variant="subtle" color="gray" onClick={onClose}>Back to games</Button></Group>}</Stack>
    </Alert>
  );
}

function ListGame({ s, submit, label }: { s: Session; submit: (b: any) => void; label: string }) {
  const qs: any[] = s.puzzle.questions; const [a, setA] = useState<string[]>(qs.map(() => ''));
  return (
    <Stack>{qs.map((q, i) => <TextInput key={i} label={`${i + 1}. ${typeof q === 'string' ? q : q.terms.join(', ') + ', ...'}`} description={label} value={a[i]} onChange={(e) => setA(a.map((x, j) => (j === i ? e.currentTarget.value : x)))} />)}
      <Group><Button onClick={() => submit({ answers: a })}>Check my answers</Button></Group></Stack>
  );
}

function Sudoku({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const given: number[][] = s.puzzle.grid; const n = given.length; const [g, setG] = useState<string[][]>(given.map((r) => r.map((v) => (v ? String(v) : ''))));
  const [bh, bw] = s.puzzle.box as number[];
  return (
    <Stack>
      <div role="group" aria-label="Sudoku grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${n}, 44px)`, gap: 2, width: 'fit-content' }}>
        {g.map((row, i) => row.map((v, j) => <TextInput key={`${i}-${j}`} aria-label={`Row ${i + 1} column ${j + 1}`} value={v} disabled={given[i][j] !== 0} maxLength={1} inputMode="numeric" styles={{ input: { textAlign: 'center', padding: 0, fontWeight: given[i][j] ? 700 : 400, borderWidth: 2, borderTopColor: i % bh === 0 ? 'var(--mantine-color-dark-3)' : undefined, borderLeftColor: j % bw === 0 ? 'var(--mantine-color-dark-3)' : undefined } }}
          onChange={(e) => { const t = e.currentTarget.value.replace(/[^1-9]/g, ''); if (t === '' || Number(t) <= n) setG(g.map((r, x) => r.map((c, y) => (x === i && y === j ? t : c)))); }} />))}
      </div>
      <Group><Button onClick={() => submit({ grid: g.map((r) => r.map((c) => Number(c || 0))) })}>Check</Button></Group>
    </Stack>
  );
}

function Hanoi({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const n: number = s.puzzle.discs; const [pegs, setPegs] = useState<number[][]>([Array.from({ length: n }, (_, i) => n - i), [], []]); const [from, setFrom] = useState<number | null>(null); const [moves, setMoves] = useState<number[][]>([]); const [msg, setMsg] = useState('');
  const tap = (p: number) => {
    if (from === null) { if (!pegs[p].length) return; setFrom(p); setMsg(`Lifted disc ${pegs[p][pegs[p].length - 1]}. Choose a peg to drop it on.`); return; }
    if (from === p) { setFrom(null); setMsg(''); return; }
    const d = pegs[from][pegs[from].length - 1]; const top = pegs[p][pegs[p].length - 1]; if (top !== undefined && top < d) { setMsg('A bigger disc cannot go on a smaller one.'); setFrom(null); return; }
    const np = pegs.map((x) => [...x]); np[from].pop(); np[p].push(d); setPegs(np); const nm = [...moves, [from, p]]; setMoves(nm); setFrom(null); setMsg('');
    if (np[2].length === n) submit({ moves: nm });
  };
  return (
    <Stack><Text size="sm" aria-live="polite">Moves: {moves.length}. {msg}</Text>
      <SimpleGrid cols={3}>{pegs.map((p, i) => <Button key={i} variant={from === i ? 'filled' : 'light'} h="auto" py="md" onClick={() => tap(i)} aria-label={`Peg ${i + 1}, discs from bottom: ${p.join(', ') || 'empty'}`}>
        <Stack gap={2} align="center" justify="flex-end" mih={n * 26 + 10}>{[...p].reverse().map((d) => <div key={d} style={{ width: 28 + d * 22, height: 22, borderRadius: 6, background: 'var(--mantine-color-blue-9)', color: 'white', fontSize: 12, lineHeight: '22px' }}>{d}</div>)}<Text size="xs">Peg {i + 1}</Text></Stack></Button>)}</SimpleGrid></Stack>
  );
}

function Nim({ s, sid, onDone }: { s: Session; sid: string; onDone: (r: Result) => void }) {
  const [heaps, setHeaps] = useState<number[]>(s.puzzle.heaps); const [log, setLog] = useState<any[]>([]); const [h, setH] = useState<string | null>(null); const [c, setC] = useState<number | string>(1); const [hint, setHint] = useState('');
  const mv = useMutation({ mutationFn: () => api<Result>(`/me/games/sessions/${sid}/move`, 'POST', { heap: Number(h), count: Number(c) }), onSuccess: (r) => { setHeaps(r.heaps); setLog(r.log); setH(null); setC(1); setHint(r.hint ?? ''); if (r.finished) onDone(r); }, onError: err });
  return (
    <Stack>
      <Group>{heaps.map((v, i) => <Button key={i} variant={h === String(i) ? 'filled' : 'light'} disabled={v === 0} onClick={() => { setH(String(i)); setC(1); }} aria-label={`Heap ${i + 1} has ${v}`}>Heap {i + 1}: {v}</Button>)}</Group>
      <Group align="flex-end"><NumberInput label="How many to take" min={1} max={h ? heaps[Number(h)] : 1} value={c} onChange={setC} disabled={h === null} w={160} /><Button disabled={h === null} loading={mv.isPending} onClick={() => mv.mutate()}>Take</Button></Group>
      {hint && <Text size="sm">{hint}</Text>}
      <Stack gap={2} aria-live="polite">{log.slice(-6).map((l, i) => <Text key={i} size="sm" c="dimmed">{l.by === 'you' ? 'You' : 'Computer'} took {l.count} from heap {l.heap + 1}</Text>)}</Stack>
    </Stack>
  );
}

function Mastermind({ s, sid, onDone }: { s: Session; sid: string; onDone: (r: Result) => void }) {
  const pegs: number = s.puzzle.pegs; const cols: number = s.puzzle.colours; const [g, setG] = useState<number[]>([]); const [rows, setRows] = useState<any[]>([]);
  const mv = useMutation({ mutationFn: () => api<Result>(`/me/games/sessions/${sid}/move`, 'POST', { guess: g }), onSuccess: (r) => { setRows(r.rows); setG([]); if (r.finished) onDone({ ...r, explanation: `${r.won ? 'You cracked it.' : 'The code was ' + (r.secret as number[]).map((x) => COLOURS[x][0]).join(', ') + '.'} ${r.explanation}` }); }, onError: err });
  return (
    <Stack>
      <Text size="sm">Pick {pegs} colours, then guess. Attempt {rows.length + 1} of 10.</Text>
      <Group gap="xs">{COLOURS.slice(0, cols).map(([name, col], i) => <Button key={name} color={col} disabled={g.length >= pegs} onClick={() => setG([...g, i])} aria-label={`Add ${name}`}>{name}</Button>)}</Group>
      <Group gap="xs" aria-label="Your guess">{g.length ? g.map((x, i) => <Badge key={i} size="lg" color={COLOURS[x][1]} c={x === 3 ? 'black' : 'white'}>{COLOURS[x][0]}</Badge>) : <Text size="sm" c="dimmed">Nothing picked yet</Text>}</Group>
      <Group><Button disabled={g.length !== pegs} loading={mv.isPending} onClick={() => mv.mutate()}>Guess</Button><Button variant="subtle" color="gray" disabled={!g.length} onClick={() => setG(g.slice(0, -1))}>Undo last colour</Button></Group>
      <Stack gap={4} aria-live="polite">{rows.map((r, i) => <Text key={i} size="sm">{i + 1}. {(r.guess as number[]).map((x) => COLOURS[x][0]).join(', ')}: {r.exact} in the right place, {r.partial} right colour elsewhere</Text>)}</Stack>
    </Stack>
  );
}

function Memory({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const lay: string[] = s.puzzle.layout; const [open, setOpen] = useState<number[]>([]); const [done, setDone] = useState<boolean[]>(lay.map(() => false)); const [flips, setFlips] = useState<number[][]>([]); const lock = useRef(false);
  const tap = (i: number) => {
    if (lock.current || done[i] || open.includes(i)) return; const o = [...open, i]; setOpen(o); if (o.length < 2) return;
    const [a, b] = o; const nf = [...flips, [a, b]]; setFlips(nf); lock.current = true;
    setTimeout(() => { let nd = done; if (lay[a] === lay[b]) { nd = done.map((d, k) => d || k === a || k === b); setDone(nd); } setOpen([]); lock.current = false; if (nd.every(Boolean)) submit({ flips: nf }); }, 700);
  };
  return (
    <Stack><Text size="sm" aria-live="polite">Tries: {flips.length}</Text>
      <SimpleGrid cols={{ base: 4, sm: 5 }} maw={460}>{lay.map((sym, i) => { const shown = done[i] || open.includes(i); return <Button key={i} variant={done[i] ? 'light' : 'default'} h={56} fz={24} onClick={() => tap(i)} aria-label={shown ? `Card ${i + 1}: ${sym}` : `Card ${i + 1}, face down`}>{shown ? sym : '?'}</Button>; })}</SimpleGrid></Stack>
  );
}

function Recall({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const seqs: string[] = s.puzzle.sequences; const [round, setRound] = useState(0); const [phase, setPhase] = useState<'show' | 'type'>('show'); const [ans, setAns] = useState<string[]>([]); const [cur, setCur] = useState('');
  useEffect(() => { if (phase === 'show') { const t = setTimeout(() => setPhase('type'), 1200 + seqs[round].length * 700); return () => clearTimeout(t); } }, [phase, round]);   // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { const a = [...ans, cur]; setAns(a); setCur(''); if (round + 1 >= seqs.length) submit({ answers: a }); else { setRound(round + 1); setPhase('show'); } };
  return (
    <Stack><Text size="sm">Round {round + 1} of {seqs.length}</Text>
      {phase === 'show' ? <Text fz={40} fw={700} ff="monospace" aria-label={`Remember: ${seqs[round].split('').join(' ')}`}>{seqs[round]}</Text>
        : <><TextInput label="What was the sequence?" value={cur} onChange={(e) => setCur(e.currentTarget.value)} autoFocus inputMode="numeric" /><Group><Button disabled={!cur} onClick={next}>{round + 1 >= seqs.length ? 'Finish' : 'Next round'}</Button></Group></>}
      <Text size="xs" c="dimmed">A practice game. It does not measure intelligence.</Text></Stack>
  );
}

function CustomPlay({ s, submit }: { s: Session; submit: (b: any) => void }) {
  const p = s.puzzle; const [a, setA] = useState<string[]>(() => (p.type === 'quiz' ? p.items.map(() => '') : p.type === 'pairs' ? p.left.map(() => '') : [...p.items]));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return; const x = [...a]; [x[i], x[j]] = [x[j], x[i]]; setA(x); };
  return (
    <Stack><Title order={4}>{p.title}</Title>
      {p.type === 'quiz' && p.items.map((it: any, i: number) => <Radio.Group key={i} label={`${i + 1}. ${it.prompt}`} value={a[i]} onChange={(v) => setA(a.map((x, j) => (j === i ? v : x)))}><Stack gap={4} mt={4}>{it.choices.map((c: string) => <Radio key={c} value={c} label={c} />)}</Stack></Radio.Group>)}
      {p.type === 'pairs' && p.left.map((l: string, i: number) => <Select key={l} label={l} data={p.right} value={a[i] || null} onChange={(v) => setA(a.map((x, j) => (j === i ? v ?? '' : x)))} placeholder="Match with..." />)}
      {p.type === 'order' && <><Text size="sm">{p.hint}</Text>{a.map((x, i) => <Group key={x} justify="space-between"><Text>{i + 1}. {x}</Text><Group gap={2}><ActionIcon variant="subtle" aria-label={`Move ${x} up`} onClick={() => move(i, -1)}><IconArrowUp size={16} /></ActionIcon><ActionIcon variant="subtle" aria-label={`Move ${x} down`} onClick={() => move(i, 1)}><IconArrowDown size={16} /></ActionIcon></Group></Group>)}</>}
      <Group><Button onClick={() => submit({ answers: a })}>Check</Button></Group></Stack>
  );
}

export function GamesPage() {
  const qc = useQueryClient(); const { current } = useWorkspaces();
  const lib = useQuery({ queryKey: ['games'], queryFn: () => api<Lib>('/me/games') }); const daily = useQuery({ queryKey: ['games-daily'], queryFn: () => api<Daily>('/me/games/daily') });
  const [level, setLevel] = useState('1'); const [s, setS] = useState<Session | null>(null); const [res, setRes] = useState<Result | null>(null); const [last, setLast] = useState<{ game: string; level: number; mode?: string; customId?: string } | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: ['games'] }); qc.invalidateQueries({ queryKey: ['games-daily'] }); };
  const start = useMutation({ mutationFn: (b: { game: string; level: number; mode?: string; customId?: string }) => { setLast(b); return api<Session>('/me/games/sessions', 'POST', b); }, onSuccess: (d) => { setS(d); setRes(null); }, onError: err });
  const submit = useMutation({ mutationFn: (b: any) => api<Result>(`/me/games/sessions/${s!.sessionId}/submit`, 'POST', b), onSuccess: (r) => { setRes(r); if (r.finished !== false) refresh(); }, onError: err });
  const done = (r: Result) => { setRes(r); refresh(); };
  const setLimit = useMutation({ mutationFn: (v: number) => api('/me/games/prefs', 'PUT', { daily_limit_minutes: v }), onSuccess: refresh, onError: err });
  const [mk, setMk] = useState({ type: 'quiz', title: '', lines: '', topic: '' });
  const toData = () => { const L = mk.lines.split('\n').map((x) => x.trim()).filter(Boolean); if (mk.type === 'quiz') return { items: L.map((l) => { const [prompt, answer, ...wrong] = l.split('|').map((x) => x.trim()); return { prompt, answer, choices: [answer, ...wrong] }; }) }; if (mk.type === 'pairs') return { pairs: L.map((l) => { const [a, b] = l.split('|').map((x) => x.trim()); return { a, b }; }) }; return { items: L }; };
  const create = useMutation({ mutationFn: () => api('/me/games/custom', 'POST', { type: mk.type, title: mk.title, data: toData() }), onSuccess: () => { refresh(); setMk({ ...mk, title: '', lines: '' }); notifications.show({ message: 'Game saved' }); }, onError: err });
  const gen = useMutation({ mutationFn: () => api<{ ok: boolean; error?: string; message?: string }>(`/workspaces/${current!.id}/games/custom/generate`, 'POST', { type: mk.type, topic: mk.topic }), onSuccess: (r) => { refresh(); notifications.show({ color: r.ok ? undefined : 'red', message: r.ok ? 'AI game saved. Check the answers before relying on it.' : (r.error ?? r.message ?? 'Not available') }); }, onError: err });
  const delC = useMutation({ mutationFn: (id: string) => api(`/me/games/custom/${id}`, 'DELETE'), onSuccess: refresh, onError: err });
  const L = lib.data; const g = s && L?.games.find((x) => x.id === s.game);
  const close = () => { setS(null); setRes(null); };
  useCompanionContext({ screen: s ? 'game' : 'games', entity_type: s ? 'game' : undefined, entity_id: s?.sessionId });
  useEffect(() => { if (res && res.finished !== false && s) emitCompanionEvent('game_finished', { screen: 'game', entity_type: 'game', entity_id: s.sessionId }); }, [res]); // eslint-disable-line react-hooks/exhaustive-deps

  if (s) return (
    <Stack maw={760}>
      <Group justify="space-between"><Title order={2}>{s.game === 'custom' ? s.puzzle.title : g?.name}</Title><Button variant="subtle" color="gray" onClick={close}>Leave game</Button></Group>
      {g && <Text c="dimmed" size="sm">{g.how}</Text>}
      {res ? <ResultCard r={res} onAgain={() => last && start.mutate(last)} onClose={close} /> : null}
      {(!res || res.finished === false) && (() => { switch (s.game) {
        case 'mathsprint': return <ListGame s={s} submit={submit.mutate} label="Answer as a whole number, fraction or decimal" />;
        case 'sequence': return <ListGame s={s} submit={submit.mutate} label="The next number" />;
        case 'sudoku': return <Sudoku s={s} submit={submit.mutate} />; case 'hanoi': return <Hanoi s={s} submit={submit.mutate} />;
        case 'nim': return <Nim s={s} sid={s.sessionId} onDone={done} />; case 'mastermind': return <Mastermind s={s} sid={s.sessionId} onDone={done} />;
        case 'memory': return <Memory s={s} submit={submit.mutate} />; case 'recall': return <Recall s={s} submit={submit.mutate} />;
        default: return <CustomPlay s={s} submit={submit.mutate} />; } })()}
    </Stack>
  );

  return (
    <Stack maw={960}>
      <Title order={2}>Games</Title>
      <Text c="dimmed">Practice for reasoning, memory and maths. {L?.note}</Text>
      {L && <Card withBorder><Group justify="space-between"><Text>Game time today: {L.time.used_minutes} of {L.time.limit_minutes} minutes used.</Text>
        <Select aria-label="Daily game time limit" w={190} data={[10, 15, 20, 30, 45, 60, 90].map((v) => ({ value: String(v), label: `${v} minutes a day` }))} value={String(L.time.limit_minutes)} onChange={(v) => v && setLimit.mutate(Number(v))} allowDeselect={false} /></Group></Card>}
      {daily.data && <Card withBorder><Stack gap="xs"><Title order={4}>Today's puzzles</Title><Text size="sm" c="dimmed">{daily.data.note}</Text>
        <Group>{daily.data.challenges.map((c) => <Button key={c.game} variant={c.done ? 'light' : 'filled'} onClick={() => start.mutate({ game: c.game, level: c.level, mode: 'daily' })}>{c.name}{c.done ? ` (done, ${c.stars} of 3 stars)` : ''}</Button>)}</Group></Stack></Card>}
      <Group align="center"><Text fw={500}>Level</Text><SegmentedControl data={[{ value: '1', label: 'Easier' }, { value: '2', label: 'Medium' }, { value: '3', label: 'Harder' }]} value={level} onChange={setLevel} aria-label="Level" /></Group>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>{(L?.games ?? []).map((x) => { const b = L?.best.find((y) => y.game === x.id); return (
        <Card key={x.id} withBorder><Stack gap="xs"><Group justify="space-between"><Text fw={600}>{x.name}</Text><Badge variant="default">{x.category}</Badge></Group><Text size="sm">{x.blurb}</Text>
          <Group justify="space-between"><Text size="xs" c="dimmed">{b ? `Best ${b.best}, played ${b.played}` : 'Not played yet'}</Text><Button size="xs" onClick={() => start.mutate({ game: x.id, level: Number(level) })} loading={start.isPending}>Play</Button></Group></Stack></Card>); })}</SimpleGrid>
      <Card withBorder><Stack><Title order={4}>Your own games</Title>
        {(L?.custom ?? []).map((c) => <Group key={c.id} justify="space-between"><Text>{c.title} <Badge variant="default" size="xs">{c.type}{c.source === 'ai' ? ', AI-made' : ''}</Badge></Text><Group gap={4}><Button size="xs" onClick={() => start.mutate({ game: 'custom', level: 1, customId: c.id })}>Play</Button><ActionIcon variant="subtle" color="red" aria-label={`Delete ${c.title}`} onClick={() => delC.mutate(c.id)}><IconTrash size={16} /></ActionIcon></Group></Group>)}
        <SegmentedControl data={[{ value: 'quiz', label: 'Quiz' }, { value: 'pairs', label: 'Match pairs' }, { value: 'order', label: 'Put in order' }]} value={mk.type} onChange={(v) => setMk({ ...mk, type: v })} aria-label="Game type" />
        <TextInput label="Title" value={mk.title} onChange={(e) => setMk({ ...mk, title: e.currentTarget.value })} />
        <Textarea label="Content, one per line" description={mk.type === 'quiz' ? 'question | right answer | wrong answer | another wrong answer' : mk.type === 'pairs' ? 'term | meaning' : 'items in the correct order (they get shuffled for the player)'} minRows={4} autosize value={mk.lines} onChange={(e) => setMk({ ...mk, lines: e.currentTarget.value })} />
        <Group><Button disabled={!mk.title.trim() || !mk.lines.trim()} loading={create.isPending} onClick={() => create.mutate()}>Save game</Button></Group>
        <TextInput label="Or let AI draft one on a topic" description="Needs AI turned on. The draft is data only and unverified." value={mk.topic} onChange={(e) => setMk({ ...mk, topic: e.currentTarget.value })} />
        <Group><Button variant="light" disabled={!mk.topic.trim() || !current} loading={gen.isPending} onClick={() => gen.mutate()}>Draft with AI</Button></Group></Stack></Card>
    </Stack>
  );
}
