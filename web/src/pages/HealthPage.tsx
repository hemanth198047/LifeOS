import { useState } from 'react';
import { Alert, Button, Checkbox, Group, NumberInput, Paper, Progress, SegmentedControl, Select, SimpleGrid, Stack, Tabs, Text, TextInput, Title } from '@mantine/core';
import { BarChart } from '@mantine/charts';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, download } from '../api';
import { ResourceTable, type Field } from '../lib/ResourceTable';
import { Care, Coach, ReadingChart, Symptoms, Checkups, Guides, Fitness, Food, Mind, PlanView, Sharing, Suggestions } from './HealthMore';

const H = '/me/health';
const DATE: Field = { key: 'logDate', label: 'Date', type: 'date' };
const NOTES: Field = { key: 'notes', label: 'Notes' };
const activity: Field[] = [DATE, { key: 'kind', label: 'Activity' }, { key: 'minutes', label: 'Minutes', type: 'number' }, { key: 'steps', label: 'Steps', type: 'number' }, { key: 'distanceKm', label: 'Distance (km)', type: 'number' }, { key: 'intensity', label: 'Effort', type: 'select', options: ['light', 'moderate', 'hard'] }, { key: 'calories', label: 'Calories', type: 'number' }, NOTES];
const sleep: Field[] = [DATE, { key: 'bedTime', label: 'Went to bed (23:30)' }, { key: 'wakeTime', label: 'Woke up (06:45)' }, { key: 'minutes', label: 'Minutes', type: 'number' }, { key: 'quality', label: 'Quality 1-5', type: 'number' }, { key: 'interruptions', label: 'Times woken', type: 'number' }, { key: 'nap', label: 'Nap', type: 'bool' }, NOTES];
const water: Field[] = [DATE, { key: 'ml', label: 'Millilitres', type: 'number', required: true }, { key: 'beverage', label: 'Drink' }];
const meals: Field[] = [DATE, { key: 'slot', label: 'Meal', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, { key: 'name', label: 'What you ate', required: true }, { key: 'kcal', label: 'Calories (optional)', type: 'number' }, { key: 'proteinG', label: 'Protein g', type: 'number' }, { key: 'carbsG', label: 'Carbs g', type: 'number' }, { key: 'fatG', label: 'Fat g', type: 'number' }, { key: 'fibreG', label: 'Fibre g', type: 'number' }, { key: 'favourite', label: 'Favourite', type: 'bool' }, NOTES];
const symptoms: Field[] = [DATE, { key: 'name', label: 'Symptom', required: true }, { key: 'severity', label: 'Strength 1-10', type: 'number' }, { key: 'durationMin', label: 'Minutes', type: 'number' }, { key: 'triggers', label: 'Possible triggers' }, NOTES];
const meds: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['medicine', 'supplement'] }, { key: 'doseText', label: 'Dose as prescribed' }, { key: 'times', label: 'Times (08:00,20:00)' }, { key: 'startDate', label: 'From', type: 'date' }, { key: 'endDate', label: 'Until', type: 'date' }, { key: 'stock', label: 'Doses left', type: 'number' }, { key: 'perDose', label: 'Used each time', type: 'number', table: false }, { key: 'refillAt', label: 'Warn at', type: 'number', table: false }, { key: 'active', label: 'Still taking', type: 'bool' }, { ...NOTES, table: false }];
const visits: Field[] = [{ key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'atTime', label: 'Time (17:00)' }, { key: 'title', label: 'What', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['doctor', 'checkup', 'dental', 'eye', 'vaccination', 'screening', 'followup', 'other'] }, { key: 'provider', label: 'Doctor or clinic' }, { key: 'done', label: 'Done', type: 'bool' }, { ...NOTES, table: false }];
const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as Error).message });
const nice = (s: string) => s.replace(/_/g, ' ');
const hm = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;
const useHealth = <T,>(path: string, enabled = true) => useQuery({ queryKey: ['health', path], queryFn: () => api<T>(`${H}${path}`), enabled });

export function HealthPage() {
  const qc = useQueryClient(); const profile = useHealth<any>('/profile'); const p = profile.data; const [agree, setAgree] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['health'] });
  const call = async (path: string, method: string, body?: unknown) => { try { const r = await api(`${H}${path}`, method, body); refresh(); return r ?? {}; } catch (e) { fail(e); return null; } };
  if (!p) return <Text c="dimmed">{profile.error ? (profile.error as Error).message : 'Loading…'}</Text>;
  if (!p.consented) return (<Stack maw={640}><Title order={3}>Health</Title>
    <Paper withBorder p="md"><Stack><Text fw={600}>Before you start</Text><Text size="sm">Your health records are stored on your Livoriyo server. They are private to your account, not shared with workspaces or family, not sent to AI and not used for advertising. Whoever runs the server can technically access its database. You can export or delete them at any time.</Text>
      <Text size="sm">{p.disclaimer}</Text><Checkbox label="I agree to store my health records" checked={agree} onChange={(e) => setAgree(e.currentTarget.checked)} />
      <Button disabled={!agree} onClick={() => call('/consent', 'POST', { agree: true })}>Start</Button></Stack></Paper></Stack>);
  return (<Stack><Title order={3}>Health</Title>
    <Tabs defaultValue="today" keepMounted={false} onChange={refresh}>
      <Tabs.List><Tabs.Tab value="today">Today</Tabs.Tab><Tabs.Tab value="activity">Activity</Tabs.Tab><Tabs.Tab value="sleep">Sleep</Tabs.Tab><Tabs.Tab value="water">Water</Tabs.Tab><Tabs.Tab value="meals">Meals</Tabs.Tab><Tabs.Tab value="readings">Readings</Tabs.Tab><Tabs.Tab value="symptoms">Symptoms</Tabs.Tab><Tabs.Tab value="meds">Medicines</Tabs.Tab><Tabs.Tab value="care">Care</Tabs.Tab><Tabs.Tab value="fitness">Fitness</Tabs.Tab><Tabs.Tab value="food">Food</Tabs.Tab><Tabs.Tab value="mind">Mind</Tabs.Tab><Tabs.Tab value="plan">Plan</Tabs.Tab><Tabs.Tab value="coach">Coach</Tabs.Tab><Tabs.Tab value="share">Sharing</Tabs.Tab><Tabs.Tab value="trends">Trends</Tabs.Tab><Tabs.Tab value="me">Profile and data</Tabs.Tab></Tabs.List>
      <Tabs.Panel value="today" pt="md"><Today call={call} /></Tabs.Panel>
      {([['activity', 'activities', activity], ['sleep', 'sleep', sleep], ['water', 'water', water], ['meals', 'meals', meals], ['meds', 'medications', meds]] as const).map(([tab, res, fields]) => (
        <Tabs.Panel key={tab} value={tab} pt="md">{tab === 'meds' && <Text size="sm" c="dimmed" mb="xs">Enter medicines exactly as prescribed. Doses and interactions are not checked. The phone app rings at these times.</Text>}<ResourceTable path={`${H}/${res}`} root fields={fields} /></Tabs.Panel>))}
      <Tabs.Panel value="symptoms" pt="md"><Alert color="orange" mb="sm">This app can’t assess symptoms. If something is severe, sudden or worrying (such as chest pain, trouble breathing, weakness on one side or heavy bleeding), call your local emergency number (112 in India) or see a doctor now.</Alert><Symptoms /><ResourceTable path={`${H}/symptoms`} root fields={symptoms} /></Tabs.Panel>
      <Tabs.Panel value="care" pt="md"><Stack><Care visits={visits} /><Checkups /></Stack></Tabs.Panel>
      <Tabs.Panel value="fitness" pt="md"><Fitness /></Tabs.Panel>
      <Tabs.Panel value="food" pt="md"><Food /></Tabs.Panel>
      <Tabs.Panel value="mind" pt="md"><Mind /></Tabs.Panel>
      <Tabs.Panel value="plan" pt="md"><Stack><PlanView /><Guides /></Stack></Tabs.Panel>
      <Tabs.Panel value="coach" pt="md"><Coach profile={p} call={call} /></Tabs.Panel>
      <Tabs.Panel value="share" pt="md"><Sharing /></Tabs.Panel>
      <Tabs.Panel value="readings" pt="md"><Readings kinds={p.measures} /></Tabs.Panel>
      <Tabs.Panel value="trends" pt="md"><Trends /></Tabs.Panel>
      <Tabs.Panel value="me" pt="md"><Me profile={p} call={call} /></Tabs.Panel>
    </Tabs>
  </Stack>);
}

type Call = (path: string, method: string, body?: unknown) => Promise<any>;
function Today({ call }: { call: Call }) {
  const q = useHealth<any>('/summary'); const s = q.data; if (!s) return <Text c="dimmed">Loading…</Text>; const g = s.goals;
  const bar = (label: string, value: number | null, goal: number, text: string) => <div><Group justify="space-between"><Text size="sm">{label}</Text><Text size="sm" c="dimmed">{value == null ? 'not logged' : text}</Text></Group><Progress value={value == null ? 0 : Math.min(100, (value / goal) * 100)} /></div>;
  return (<Stack><Suggestions /><SimpleGrid cols={{ base: 1, md: 2 }}>
    <Paper withBorder p="md"><Text fw={600}>Today’s wellness score</Text><Text fz={40} fw={800}>{s.score.value ?? '–'}</Text><Text size="xs" c="dimmed">{s.score.confidence}</Text>{s.score.parts.map((x: any) => <Text key={x.key} size="sm">{x.label}: {x.score}/100 ({x.detail})</Text>)}{s.score.missing.length > 0 && <Text size="xs" c="dimmed">Not logged: {s.score.missing.join(', ')}</Text>}<Text size="xs" c="dimmed">{s.score.note}</Text></Paper>
    <Paper withBorder p="md"><Stack gap="xs">{bar('Steps', s.steps == null ? null : Number(s.steps), g.steps, `${s.steps} / ${g.steps}`)}{bar('Active time', s.activeMinutes == null ? null : Number(s.activeMinutes), g.activeMinutes, `${s.activeMinutes} / ${g.activeMinutes} min`)}{bar('Sleep', s.sleepMinutes, g.sleepHours * 60, `${hm(s.sleepMinutes ?? 0)} / ${g.sleepHours}h`)}{g.waterMl != null && bar('Water', s.waterMl == null ? null : Number(s.waterMl), g.waterMl, `${s.waterMl} / ${g.waterMl} ml`)}
      <Group>{[150, 250, 500].map((ml) => <Button key={ml} size="xs" variant="default" onClick={() => call('/water', 'POST', { ml })}>+{ml} ml</Button>)}</Group></Stack></Paper>
    <Paper withBorder p="md"><Text fw={600}>Medicines today</Text>{s.doses.length === 0 && <Text size="sm" c="dimmed">None scheduled.</Text>}{s.doses.map((d: any) => <Group key={d.medicationId + d.time} justify="space-between" mt={6}><Text size="sm">{d.time.slice(0, 5)} · {d.name}{d.overdue ? ' (not recorded)' : ''}</Text><Group gap={4}>{(['taken', 'skipped'] as const).map((st) => <Button key={st} size="compact-xs" variant={d.status === st ? 'filled' : 'light'} onClick={() => call('/doses', 'POST', { medicationId: d.medicationId, time: d.time, status: d.status === st ? null : st })}>{st === 'taken' ? 'Taken' : 'Skipped'}</Button>)}</Group></Group>)}
      {s.adherence && <Text size="xs" c="dimmed" mt="xs">Last 30 days: {s.adherence.taken} of {s.adherence.due} doses marked taken.</Text>}{s.refills.map((r: any) => <Text key={r.id} size="sm" c="orange">{r.name}: only {Number(r.stock)} left</Text>)}</Paper>
    <Paper withBorder p="md"><Text fw={600}>Coming up</Text>{s.appointments.length === 0 && <Text size="sm" c="dimmed">No visits planned.</Text>}{s.appointments.map((a: any) => <Text key={a.id} size="sm">{a.onDate} · {a.title}</Text>)}
      {s.latest.length > 0 && <><Text fw={600} mt="sm">Latest readings</Text>{s.latest.map((m: any) => <Text key={m.kind} size="sm">{nice(m.kind)}: {Number(m.value)}{m.value2 != null ? `/${Number(m.value2)}` : ''} {m.unit} ({m.logDate})</Text>)}{s.bmi != null && <Text size="sm">BMI {s.bmi} <Text span size="xs" c="dimmed">(rough adult screening figure, not a diagnosis)</Text></Text>}</>}</Paper>
  </SimpleGrid><Text size="xs" c="dimmed">{s.disclaimer}</Text></Stack>);
}

function Readings({ kinds }: { kinds: { kind: string; unit: string }[] }) {
  const [kind, setKind] = useState('weight'); const unit = kinds.find((k) => k.kind === kind)?.unit ?? '';
  const fields: Field[] = [DATE, { key: 'logTime', label: 'Time' }, { key: 'value', label: kind === 'blood_pressure' ? `Upper (${unit})` : `Value (${unit})`, type: 'number', required: true }, ...(kind === 'blood_pressure' ? [{ key: 'value2', label: 'Lower', type: 'number', required: true } as Field] : []), { key: 'context', label: 'Context' }, NOTES];
  return (<Stack><Select w={260} label="Measurement" data={kinds.map((k) => ({ value: k.kind, label: nice(k.kind) }))} value={kind} onChange={(v) => setKind(v ?? 'weight')} />
    <ReadingChart kind={kind} />
    <ResourceTable key={kind} path={`${H}/measurements`} root filter={`kind=${kind}`} defaults={{ kind }} fields={fields} /></Stack>);
}

function Trends() {
  const [days, setDays] = useState('30'); const q = useHealth<any[]>(`/trends?days=${days}`);
  const data = (q.data ?? []).map((d) => ({ date: d.date.slice(5), Steps: d.steps == null ? null : Number(d.steps), 'Active minutes': d.activeMinutes == null ? null : Number(d.activeMinutes), 'Sleep hours': d.sleepMinutes == null ? null : Math.round(d.sleepMinutes / 6) / 10, 'Water ml': d.waterMl == null ? null : Number(d.waterMl), Mood: d.mood }));
  return (<Stack><SegmentedControl value={days} onChange={setDays} data={[{ value: '7', label: 'Week' }, { value: '30', label: 'Month' }, { value: '90', label: '3 months' }, { value: '365', label: 'Year' }]} />
    <SimpleGrid cols={{ base: 1, md: 2 }}>{(['Steps', 'Active minutes', 'Sleep hours', 'Water ml', 'Mood'] as const).filter((k) => data.some((d) => d[k] != null)).map((k) => <Paper key={k} withBorder p="md"><Text fw={600} mb="xs">{k}</Text><BarChart h={180} data={data} dataKey="date" series={[{ name: k, color: 'indigo.6' }]} /></Paper>)}</SimpleGrid>
    {q.data && data.every((d) => d.Steps == null && d['Active minutes'] == null && d['Sleep hours'] == null && d['Water ml'] == null && d.Mood == null) && <Text c="dimmed">Nothing logged in this period yet.</Text>}</Stack>);
}

function Me({ profile, call }: { profile: any; call: Call }) {
  const [v, setV] = useState<any>(profile); const set = (k: string, x: unknown) => setV({ ...v, [k]: x === '' ? null : x });
  const text = (k: string, label: string) => <TextInput key={k} label={label} value={v[k] ?? ''} onChange={(e) => set(k, e.currentTarget.value)} />;
  const num = (k: string, label: string) => <NumberInput key={k} label={label} value={v[k] ?? ''} onChange={(x) => set(k, x)} />;
  const pick = (k: string, label: string, data: string[]) => <Select key={k} label={label} clearable data={data} value={v[k] ?? null} onChange={(x) => set(k, x)} />;
  const keys = ['birthDate', 'heightCm', 'activityLevel', 'diet', 'allergies', 'conditions', 'limitations', 'bloodGroup', 'emergencyName', 'emergencyPhone', 'goalSteps', 'goalActiveMin', 'goalSleepHours', 'goalWaterMl', 'waterGoalOn'];
  const save = async () => { if (await call('/profile', 'PUT', Object.fromEntries(keys.map((k) => [k, v[k] ?? null])))) notifications.show({ message: 'Saved' }); };
  const save2 = async (path: string, name: string, type: string) => { try { const u = URL.createObjectURL(new Blob([await download(`${H}${path}`)], { type })); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); } catch (e) { fail(e); } };
  return (<Stack>
    <Paper withBorder p="md"><Text fw={600}>Profile and goals</Text><Text size="xs" c="dimmed" mb="sm">Everything here is optional.</Text>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }}><TextInput type="date" label="Date of birth" value={v.birthDate ?? ''} onChange={(e) => set('birthDate', e.currentTarget.value)} />{num('heightCm', 'Height (cm)')}{pick('activityLevel', 'Activity level', ['low', 'moderate', 'high'])}{text('diet', 'Food preference')}{text('allergies', 'Allergies')}{text('conditions', 'Health conditions')}{text('limitations', 'Physical limitations')}{pick('bloodGroup', 'Blood group', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'])}{text('emergencyName', 'Emergency contact')}{text('emergencyPhone', 'Emergency phone')}{num('goalSteps', 'Daily steps goal')}{num('goalActiveMin', 'Active minutes goal')}{num('goalSleepHours', 'Sleep goal (hours)')}{num('goalWaterMl', 'Water goal (ml)')}</SimpleGrid>
      <Checkbox mt="sm" label="Use a water goal (turn off if a doctor limits fluids)" checked={v.waterGoalOn !== false} onChange={(e) => set('waterGoalOn', e.currentTarget.checked)} /><Button mt="md" onClick={save}>Save</Button></Paper>
    <Paper withBorder p="md"><Text fw={600} mb="xs">Your health data</Text><Group>
      <Button variant="default" onClick={() => save2('/report', 'health-summary.txt', 'text/plain')}>Summary for a doctor</Button>
      <Button variant="default" onClick={() => save2('/export', 'livoriyo-health.json', 'application/json')}>Export everything</Button>
      <Button variant="default" onClick={() => confirm('Turn off health tracking? Records are kept but hidden until you allow it again.') && call('/consent', 'DELETE')}>Turn off tracking</Button>
      <Button color="red" variant="light" onClick={() => confirm('Delete every health record and your health profile for good? This cannot be undone.') && call('/data?confirm=DELETE', 'DELETE')}>Delete all health data</Button></Group></Paper>
  </Stack>);
}
