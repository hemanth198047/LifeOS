import { useState } from 'react';
import { NumberInput, SegmentedControl, Stack, Text, Title, Card, Group } from '@mantine/core';

/** Deterministic maths visuals: drawn from the numbers entered, so they cannot show a wrong picture. */
function FractionBars() {
  const [a, setA] = useState<number>(1); const [b, setB] = useState<number>(2); const [c, setC] = useState<number>(1); const [d, setD] = useState<number>(3);
  const bar = (n: number, den: number, y: number, fill: string) => <g key={y}>{Array.from({ length: den }, (_, i) => <rect key={i} x={10 + (i * 480) / den} y={y} width={480 / den} height={36} fill={i < n ? fill : 'none'} stroke="#444" strokeWidth={1.5} />)}</g>;
  const ok = (x: number, y: number) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 1 && y <= 24 && x <= y;
  const valid = ok(a, b) && ok(c, d); const cmp = valid ? (a * d === c * b ? 'equal to' : a * d > c * b ? 'greater than' : 'less than') : '';
  return (
    <Card withBorder><Stack gap="xs"><Title order={4}>Compare fractions</Title>
      <Group><NumberInput label="Top of first fraction" value={a} onChange={(v) => setA(Number(v))} min={0} max={24} w={150} /><NumberInput label="Bottom of first fraction" value={b} onChange={(v) => setB(Number(v))} min={1} max={24} w={150} />
        <NumberInput label="Top of second fraction" value={c} onChange={(v) => setC(Number(v))} min={0} max={24} w={150} /><NumberInput label="Bottom of second fraction" value={d} onChange={(v) => setD(Number(v))} min={1} max={24} w={150} /></Group>
      {valid ? <><svg viewBox="0 0 500 110" role="img" aria-label={`Bars showing ${a} out of ${b} and ${c} out of ${d}`} width="100%" style={{ maxWidth: 520 }}>{bar(a, b, 8, '#4c6ef5')}{bar(c, d, 62, '#12b886')}</svg>
        <Text>{a}/{b} is {cmp} {c}/{d}. Check: {a} × {d} = {a * d} and {c} × {b} = {c * b}.</Text></> : <Text c="red">Use whole numbers: the top can be 0 to the bottom, and the bottom 1 to 24.</Text>}
    </Stack></Card>
  );
}
function NumberLine() {
  const [lo, setLo] = useState<number>(0); const [hi, setHi] = useState<number>(10); const [p, setP] = useState<number>(7);
  const valid = Number.isFinite(lo) && Number.isFinite(hi) && hi > lo && hi - lo <= 40 && p >= lo && p <= hi; const x = (v: number) => 30 + ((v - lo) / (hi - lo)) * 440;
  return (
    <Card withBorder><Stack gap="xs"><Title order={4}>Number line</Title>
      <Group><NumberInput label="Start" value={lo} onChange={(v) => setLo(Number(v))} w={110} /><NumberInput label="End" value={hi} onChange={(v) => setHi(Number(v))} w={110} /><NumberInput label="Mark this number" value={p} onChange={(v) => setP(Number(v))} w={150} /></Group>
      {valid ? <svg viewBox="0 0 500 80" role="img" aria-label={`Number line from ${lo} to ${hi} with a mark at ${p}`} width="100%" style={{ maxWidth: 520 }}><line x1={30} x2={470} y1={40} y2={40} stroke="#444" strokeWidth={2} />
        {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((v) => <g key={v}><line x1={x(v)} x2={x(v)} y1={34} y2={46} stroke="#444" />{(hi - lo <= 20 || v % 5 === 0) && <text x={x(v)} y={66} fontSize={12} textAnchor="middle" fill="currentColor">{v}</text>}</g>)}<circle cx={x(p)} cy={40} r={7} fill="#4c6ef5" /></svg> : <Text c="red">The end must be bigger than the start (at most 40 apart), and the mark must sit between them.</Text>}
    </Stack></Card>
  );
}
function ArrayModel() {
  const [r, setR] = useState<number>(3); const [c, setC] = useState<number>(4); const valid = Number.isInteger(r) && Number.isInteger(c) && r >= 1 && c >= 1 && r <= 12 && c <= 12;
  return (
    <Card withBorder><Stack gap="xs"><Title order={4}>Multiplication array</Title>
      <Group><NumberInput label="Rows" value={r} onChange={(v) => setR(Number(v))} min={1} max={12} w={110} /><NumberInput label="Columns" value={c} onChange={(v) => setC(Number(v))} min={1} max={12} w={110} /></Group>
      {valid ? <><svg viewBox={`0 0 ${c * 30 + 10} ${r * 30 + 10}`} role="img" aria-label={`${r} rows of ${c} dots`} style={{ maxWidth: 400 }}>{Array.from({ length: r * c }, (_, i) => <circle key={i} cx={20 + (i % c) * 30} cy={20 + Math.floor(i / c) * 30} r={10} fill="#fa5252" />)}</svg><Text>{r} rows of {c} makes {r} × {c} = {r * c}.</Text></> : <Text c="red">Use whole numbers from 1 to 12.</Text>}
    </Stack></Card>
  );
}
export function VisualsPage() {
  const [v, setV] = useState('fractions');
  return (
    <Stack maw={800}><Title order={2}>Maths pictures</Title><Text c="dimmed">Type numbers and see them drawn. The pictures and the checks are worked out by the app, not by an AI, so they are always consistent.</Text>
      <SegmentedControl aria-label="Choose a picture" value={v} onChange={setV} data={[{ value: 'fractions', label: 'Fractions' }, { value: 'line', label: 'Number line' }, { value: 'array', label: 'Multiplication' }]} />
      {v === 'fractions' && <FractionBars />}{v === 'line' && <NumberLine />}{v === 'array' && <ArrayModel />}</Stack>
  );
}
