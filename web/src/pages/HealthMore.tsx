import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, Chip, Group, Paper, Progress, SegmentedControl, SimpleGrid, Stack, Switch, Text, Textarea, TextInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LineChart } from '@mantine/charts';
import { api, download } from '../api';
import { ResourceTable, type Field } from '../lib/ResourceTable';

const H = '/me/health';
const DATE: Field = { key: 'logDate', label: 'Date', type: 'date' };
const NOTES: Field = { key: 'notes', label: 'Notes' };
const useH = <T,>(path: string) => useQuery({ queryKey: ['health', path], queryFn: () => api<T>(`${H}${path}`) });
function useSend() {
  const qc = useQueryClient();
  return async (path: string, method: string, body?: unknown, ok?: string) => { try { const r: any = await api(`${H}${path}`, method, body); qc.invalidateQueries({ queryKey: ['health'] }); if (ok) notifications.show({ message: ok }); return r ?? {}; } catch (e) { notifications.show({ color: 'red', message: (e as Error).message }); return null; } };
}
const save = async (path: string, name: string, type: string) => { try { const u = URL.createObjectURL(new Blob([await download(`${H}${path}`)], { type })); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); } catch (e) { notifications.show({ color: 'red', message: (e as Error).message }); } };
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => <Paper withBorder p="md"><Text fw={600} mb={4}>{title}</Text>{children}</Paper>;

export function Suggestions() {
  const { data } = useH<any>('/x/insights'); if (!data || (!data.suggestions.length && !data.sleepDebtMinutes && !data.sleepAndTasks)) return null; const l = data.sleepAndTasks;
  return (<Card title="For you today">{data.suggestions.map((s: string) => <Text key={s} size="sm">• {s}</Text>)}
    {data.sleepDebtMinutes > 0 && <Text size="sm">Sleep shortfall this week: {Math.floor(data.sleepDebtMinutes / 60)}h {data.sleepDebtMinutes % 60}m over {data.sleepNightsLogged} logged nights.</Text>}
    {l && <><Text size="sm">Tasks finished per day: {l.restedDone} after enough sleep, {l.shortDone} after less.</Text><Text size="xs" c="dimmed">{l.note}</Text></>}
    <Text size="xs" c="dimmed">Suggestions only. Nothing in your schedule is changed.</Text></Card>);
}

export function Fitness() {
  const [minutes, setMinutes] = useState('20'); const [kit, setKit] = useState<string[]>([]); const [low, setLow] = useState(true); const [gentle, setGentle] = useState(false); const [avoid, setAvoid] = useState('none'); const [variant, setVariant] = useState(0); const send = useSend();
  const w = useH<any>(`/x/workout?minutes=${minutes}&equipment=${kit.join(',')}&lowImpact=${low}${avoid === 'none' ? '' : `&avoid=${avoid}`}&variant=${variant}&gentle=${gentle}`).data; const fit = useH<any>('/x/fitness').data;
  return (<Stack>
    <Card title="Suggested session"><Group mb="sm"><SegmentedControl value={minutes} onChange={setMinutes} data={['10', '20', '30', '45'].map((v) => ({ value: v, label: `${v} min` }))} />
      <Chip.Group multiple value={kit} onChange={setKit}><Group gap={6}>{['chair', 'dumbbell', 'band'].map((k) => <Chip key={k} value={k}>{k}</Chip>)}</Group></Chip.Group>
      <Text size="sm">Rest:</Text><SegmentedControl value={avoid} onChange={setAvoid} data={['none', 'legs', 'back', 'shoulders', 'chest']} /><Checkbox label="Low impact" checked={low} onChange={(e) => setLow(e.currentTarget.checked)} /><Checkbox label="Gentle" checked={gentle} onChange={(e) => setGentle(e.currentTarget.checked)} /><Button size="xs" variant="default" onClick={() => setVariant(variant + 1)}>Shuffle</Button></Group>
      {w && <><Text size="sm" c="dimmed">About {w.minutes} minutes. {w.why}</Text>{w.exercises.map((e: any) => <Group key={e.name} justify="space-between" wrap="nowrap" mt={8}><div><Text size="sm" fw={600}>{e.name}</Text><Text size="xs" c="dimmed">{e.how}</Text></div><Button size="compact-xs" variant="light" onClick={() => send('/sets', 'POST', { exercise: e.name, sets: 1 }, `${e.name} logged`)}>Done</Button></Group>)}<Text size="xs" c="dimmed" mt="sm">{w.note}</Text></>}</Card>
    {fit && fit.records.length > 0 && <SimpleGrid cols={{ base: 1, md: 2 }}><Card title="Personal bests">{fit.records.map((r: any) => <Text key={r.exercise} size="sm">{r.exercise}: {[r.weightKg != null && `${Number(r.weightKg)} kg`, r.reps != null && `${r.reps} reps`, r.seconds != null && `${r.seconds}s`].filter(Boolean).join(', ') || `${r.days} day(s)`}</Text>)}</Card>
      <Card title="Last weeks">{fit.weeks.map((x: any) => <Text key={x.week} size="sm">Week of {x.week}: {x.sets} sets{Number(x.volumeKg) > 0 ? `, ${Math.round(Number(x.volumeKg))} kg lifted` : ''}</Text>)}</Card></SimpleGrid>}
    <Text fw={600}>My sets</Text><ResourceTable path={`${H}/sets`} root fields={[DATE, { key: 'exercise', label: 'Exercise', required: true }, { key: 'sets', label: 'Sets', type: 'number' }, { key: 'reps', label: 'Reps', type: 'number' }, { key: 'weightKg', label: 'Weight kg', type: 'number' }, { key: 'seconds', label: 'Seconds', type: 'number' }, NOTES]} />
    <Text fw={600}>Recovery check-ins</Text><ResourceTable path={`${H}/checkins`} root fields={[DATE, { key: 'energy', label: 'Energy 1-5', type: 'number' }, { key: 'soreness', label: 'Soreness 1-5', type: 'number' }, { key: 'stress', label: 'Stress 1-5', type: 'number' }, NOTES]} />
    <Text fw={600}>Routines</Text><ResourceTable path={`${H}/routines`} root fields={[{ key: 'name', label: 'Name', required: true }, { key: 'items', label: 'Exercises', type: 'longtext' }, { key: 'days', label: 'Days' }]} />
  </Stack>);
}

function Search() {
  const [q, setQ] = useState(''); const [items, setItems] = useState<any[] | null>(null); const [grams, setGrams] = useState('100'); const send = useSend();
  const add = (f: any) => { const g = Number(grams); if (!(g > 0 && g <= 3000)) return; const part = (v: number | null) => (v == null ? undefined : Math.round(v * g) / 100);
    send('/meals', 'POST', { name: f.name, slot: new Date().getHours() < 11 ? 'breakfast' : new Date().getHours() < 16 ? 'lunch' : 'dinner', kcal: f.kcal == null ? undefined : Math.round((f.kcal * g) / 100), proteinG: part(f.proteinG), carbsG: part(f.carbsG), fatG: part(f.fatG), fibreG: part(f.fibreG) }, `${f.name} added to today`); };
  return (<Card title="Search food"><Group align="end"><TextInput label="Food or brand" value={q} onChange={(e) => setQ(e.currentTarget.value)} /><Button disabled={q.trim().length < 2} onClick={async () => { const r = await send(`/x/food-search?q=${encodeURIComponent(q)}`, 'GET'); setItems(Array.isArray(r) ? r : null); }}>Search</Button><TextInput label="Grams to add" w={110} value={grams} onChange={(e) => setGrams(e.currentTarget.value)} /></Group>
    <Text size="xs" c="dimmed">Open Food Facts (open data, ODbL). Only your search words are sent. Public entries; check them against the label.</Text>
    {items?.length === 0 && <Text size="sm">Nothing found.</Text>}{items?.map((f, i) => <Group key={i} justify="space-between" mt={4}><Text size="sm">{f.name} · per 100 g: {f.kcal ?? '?'} kcal</Text><Button size="compact-xs" variant="light" onClick={() => add(f)}>Add</Button></Group>)}</Card>);
}

export function Food() {
  const foods = useH<any[]>('/x/foods').data ?? []; const g = useH<any>('/x/grocery').data; const send = useSend();
  return (<Stack>
    <Search />
    {foods.length > 0 && <Card title="Log again">{foods.slice(0, 10).map((f) => <Group key={f.name} justify="space-between" mt={4}><Text size="sm">{f.favourite ? '★ ' : ''}{f.name}</Text><Button size="compact-xs" variant="light" onClick={() => send('/meals', 'POST', { ...f, slot: new Date().getHours() < 11 ? 'breakfast' : new Date().getHours() < 16 ? 'lunch' : 'dinner' }, `${f.name} added to today`)}>Add</Button></Group>)}</Card>}
    <Text fw={600}>Meal plan</Text><ResourceTable path={`${H}/mealplan`} root fields={[{ key: 'planDate', label: 'Date', type: 'date', required: true }, { key: 'slot', label: 'When', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, { key: 'name', label: 'Meal', required: true }, { key: 'ingredients', label: 'Ingredients (commas)', type: 'longtext' }]} />
    <Card title="Shopping list, next 7 days">{(g?.items ?? []).length === 0 ? <Text size="sm" c="dimmed">Add ingredients to your meal plan.</Text> : g.items.map((i: any) => <Text key={i.name} size="sm">• {i.name}{i.meals > 1 ? ` (${i.meals} meals)` : ''}</Text>)}</Card>
  </Stack>);
}

const STEPS: [string, number][] = [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]];
export function Mind() {
  const [sec, setSec] = useState<number | null>(null); const send = useSend();
  useEffect(() => { if (sec == null) return; if (sec >= 180) { setSec(null); send('/sessions', 'POST', { kind: 'breathing', minutes: 3 }, 'Saved to your history'); return; } const t = setTimeout(() => setSec(sec + 1), 1000); return () => clearTimeout(t); }, [sec]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [name] = STEPS[Math.floor(((sec ?? 0) % 16) / 4)];
  return (<Stack>
    <Card title="Box breathing, 3 minutes">{sec == null ? <Button onClick={() => setSec(0)}>Start</Button> : <Group><Text fz={28} fw={700}>{name}</Text><Text c="dimmed">{180 - sec}s left</Text><Button variant="default" onClick={() => setSec(null)}>Stop</Button></Group>}<Text size="xs" c="dimmed" mt={4}>Breathe at a comfortable pace. Stop if you feel dizzy.</Text></Card>
    <Card title="Quiet practices"><Text size="sm">Grounding: notice 5 things you see, 4 you feel, 3 you hear, 2 you smell and 1 you taste.</Text><Text size="sm">Body scan: move your attention slowly from feet to head.</Text><Text size="sm">Focus: pick one task, follow ten breaths, then begin.</Text></Card>
    <Alert color="violet" title="If things feel too heavy">Talk to someone you trust. In India, Tele-MANAS is free on 14416 at any hour; in an emergency call 112.</Alert>
    <Text fw={600}>History</Text><ResourceTable path={`${H}/sessions`} root fields={[DATE, { key: 'kind', label: 'Type', type: 'select', options: ['breathing', 'meditation', 'grounding', 'focus', 'stretch'] }, { key: 'minutes', label: 'Minutes', type: 'number', required: true }, NOTES]} />
  </Stack>);
}

export function Care({ visits }: { visits: Field[] }) {
  const [part, setPart] = useState('visits'); const labs = useH<any[]>('/x/labs').data ?? []; const c = useH<any>('/x/cycle').data; const [cycle, setCycle] = useState(() => localStorage.getItem('health_cycle') === '1');
  return (<Stack><SegmentedControl value={part} onChange={setPart} data={[{ value: 'visits', label: 'Visits' }, { value: 'reminders', label: 'Reminders' }, { value: 'records', label: 'Records' }, { value: 'labs', label: 'Lab results' }, { value: 'cycle', label: 'Cycle' }]} />
    {part === 'visits' && <ResourceTable path={`${H}/appointments`} root fields={visits} />}
    {part === 'reminders' && <><Text size="sm" c="dimmed">These ring on your phone.</Text><ResourceTable path={`${H}/reminders`} root fields={[{ key: 'kind', label: 'Remind me to', type: 'select', options: ['water', 'move', 'eyes', 'bedtime', 'checkin', 'exercise', 'meal'] }, { key: 'times', label: 'Times (10:00,15:00)', required: true }, { key: 'active', label: 'On', type: 'bool' }]} /></>}
    {part === 'records' && <><Text size="sm" c="dimmed">A list of your medical history. Keep the files themselves under Documents.</Text><ResourceTable path={`${H}/records`} root fields={[DATE, { key: 'category', label: 'Category', type: 'select', options: ['visit', 'prescription', 'lab', 'diagnostic', 'vaccination', 'allergy', 'surgery', 'hospital', 'dental', 'vision', 'insurance', 'bill', 'certificate', 'family_history', 'other'] }, { key: 'title', label: 'Title', required: true }, { key: 'provider', label: 'Provider' }, { key: 'cost', label: 'Cost', type: 'number' }, { key: 'expiresOn', label: 'Expires', type: 'date' }, { ...NOTES, type: 'longtext', table: false }]} /></>}
    {part === 'labs' && <><Card title="Latest results">{labs.map((r) => <Text key={r.test} size="sm">{r.test}: {Number(r.value)} {r.unit ?? ''} · {r.position}</Text>)}<Text size="xs" c="dimmed">A result outside a range does not by itself mean something is wrong; discuss it with your doctor.</Text></Card>
      <ResourceTable path={`${H}/labs`} root fields={[DATE, { key: 'test', label: 'Test', required: true }, { key: 'value', label: 'Result', type: 'number', required: true }, { key: 'unit', label: 'Unit' }, { key: 'refLow', label: 'Range low', type: 'number' }, { key: 'refHigh', label: 'Range high', type: 'number' }, { key: 'lab', label: 'Laboratory' }]} /></>}
    {part === 'cycle' && (!cycle ? <Card title="Cycle tracking (optional)"><Text size="sm" mb="sm">Private to you. Never included in sharing or sent to AI.</Text><Button onClick={() => { localStorage.setItem('health_cycle', '1'); setCycle(true); }}>Turn on</Button></Card>
      : <><Card title="Estimate">{c?.nextStart ? <><Text size="sm">Next period around {c.nextStart} (between {c.earliest} and {c.latest})</Text><Text size="sm">Possible fertile days: {c.fertileFrom} to {c.fertileTo}</Text></> : <Text size="sm">{c?.message}</Text>}<Text size="xs" c="dimmed">{c?.note}</Text></Card>
        <ResourceTable path={`${H}/cycles`} root fields={[{ key: 'startDate', label: 'Started', type: 'date', required: true }, { key: 'endDate', label: 'Ended', type: 'date' }, { key: 'flow', label: 'Flow', type: 'select', options: ['light', 'medium', 'heavy'] }, NOTES]} /></>)}
  </Stack>);
}

export function PlanView() {
  const [days, setDays] = useState('7'); const p = useH<any>(`/x/plan?days=${days}`).data; const a = useH<any>('/x/achievements').data;
  return (<Stack><SegmentedControl value={days} onChange={setDays} data={[{ value: '1', label: 'Today' }, { value: '7', label: 'Week' }, { value: '30', label: 'Month' }, { value: '90', label: 'Quarter' }, { value: '180', label: '6 months' }, { value: '365', label: 'Year' }]} />
    {p && <Card title="Your plan">{p.habits.map((h: string) => <Text key={h} size="sm">• {h}</Text>)}{p.appointments.map((x: any) => <Text key={x.title + x.onDate} size="sm">Visit {x.onDate}: {x.title}</Text>)}{p.expiring.map((x: any) => <Text key={x.title + x.expiresOn} size="sm">Renew by {x.expiresOn}: {x.title}</Text>)}<Text size="xs" c="dimmed">{p.note}</Text></Card>}
    {a && <Card title={`Your badges · ${a.xp} points`}>{a.badges.map((b: any) => <div key={b.name}><Text size="sm">{b.earned ? '🏅 ' : ''}{b.name} · {b.have}/{b.need}</Text><Progress value={(b.have / b.need) * 100} mb={6} /></div>)}<Text size="xs" c="dimmed">Private. Nothing is lost if you take a day off.</Text></Card>}
  </Stack>);
}

export function Symptoms() {
  const data = useH<any[]>('/x/symptom-summary').data ?? []; if (!data.length) return null;
  return (<Card title="Last 90 days, to show your doctor">{data.map((r) => <Text key={r.name} size="sm">{r.name}: {r.entries} time(s){r.severity != null ? `, average strength ${Number(r.severity)}` : ''}, last {r.lastDate}</Text>)}</Card>);
}

export function ReadingChart({ kind }: { kind: string }) {
  const data = useH<any[]>(`/measurements?kind=${kind}`).data ?? []; const rows = data.slice(0, 30).reverse(); if (rows.length < 2) return null;
  return (<Card title={`Last ${rows.length} readings (${rows[0].unit ?? ''})`}><LineChart h={160} yAxisProps={{ domain: ['auto', 'auto'] }} data={rows.map((r) => ({ date: r.logDate, value: Number(r.value) }))} dataKey="date" series={[{ name: 'value', color: 'indigo.6' }]} /></Card>);
}

/** Things people commonly ask a doctor about. No ages or intervals: those depend on the person and the country. */
const CHECKUPS: [string, string][] = [['General health check', 'checkup'], ['Blood pressure check', 'screening'], ['Blood sugar and cholesterol test', 'screening'], ['Dental check', 'dental'], ['Eye test', 'eye'], ['Hearing test', 'screening'], ['Vaccination review', 'vaccination'], ['Ask about cancer screening', 'screening'], ['Ask about bone health', 'screening'], ['Prostate health discussion', 'doctor'], ['Breast and cervical health discussion', 'doctor']];
const GUIDE_TEXT: [string, string][] = [
  ['Desk and study days', 'Set the screen at eye level and rest your feet flat. Every 20 minutes look far away for 20 seconds. Stand and move every hour. Plan breaks before long study or exam sessions, and protect your sleep before an exam.'],
  ['Getting older', 'Keep moving every day, and include balance and strength work with a support nearby. Good lighting and clear floors help prevent falls. Stay in touch with people. Review medicines with your doctor or pharmacist from time to time.'],
  ['Men’s health', 'Regular activity, sleep and not smoking matter at every age. Talk to a doctor about changes that worry you, including low mood. Seeking help early is a strength.'],
  ['Women’s health', 'Note cycle changes if you wish, and ask a doctor about very painful, heavy or irregular periods. Ask which screenings suit your age and history.'],
  ['Recovery and healthy ageing', 'Rest days are part of training. Sleep, varied food, strength, movement and company are the basics. No app can measure your biological age.'],
];
export function Checkups() {
  const send = useSend();
  const plan = (title: string, kind: string) => { const d = new Date(); d.setDate(d.getDate() + 14); const onDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; send('/appointments', 'POST', { title, kind, onDate }, `Added for ${onDate}. Change the date under Visits.`); };
  return (<Card title="Check-ups to ask about"><Text size="xs" c="dimmed">Ideas to discuss with your doctor, who can say which apply to you and how often.</Text>{CHECKUPS.map(([t, k]) => <Group key={t} justify="space-between" mt={4}><Text size="sm">{t}</Text><Button size="compact-xs" variant="light" onClick={() => plan(t, k)}>Plan</Button></Group>)}</Card>);
}

export function Guides() {
  return (<Card title="Everyday guides"><Text size="xs" c="dimmed">General information written for this app. Not reviewed by a clinician, and not advice about your health.</Text>{GUIDE_TEXT.map(([t, body]) => <details key={t}><summary>{t}</summary><Text size="sm" mb={6}>{body}</Text></details>)}</Card>);
}

export function Coach({ profile, call }: { profile: any; call: (path: string, method: string, body?: unknown) => Promise<any> }) {
  const [q, setQ] = useState(''); const [reply, setReply] = useState<any>(null); const [busy, setBusy] = useState(false); const send = useSend();
  return (<Stack><Card title="Wellness coach (AI)"><Switch label="Allow AI for health" checked={!!profile.aiOptIn} onChange={(e) => call('/profile', 'PUT', { aiOptIn: e.currentTarget.checked })} />
    <Text size="xs" c="dimmed" my="xs">When on, your 7-day averages (sleep, activity, steps, water, mood) and your question go to the AI provider set in AI settings. Medicines, conditions, symptoms, readings, cycle and records are never sent. It is not a doctor.</Text>
    <Textarea label="Ask (or leave empty for ideas)" value={q} onChange={(e) => setQ(e.currentTarget.value)} /><Button mt="sm" loading={busy} onClick={async () => { setBusy(true); setReply(await send('/x/coach', 'POST', { question: q })); setBusy(false); }}>Ask</Button></Card>
    {reply?.text && <Paper withBorder p="md"><Text size="sm">{reply.text}</Text><Text size="xs" c="dimmed">{reply.safety ? 'A fixed safety message, not from AI.' : `AI generated (${reply.provider}). Check anything important with a professional.`}</Text></Paper>}</Stack>);
}

export function Sharing() {
  const data = useH<any>('/x/shares').data; const send = useSend(); const [pick, setPick] = useState<string[]>([]); const [code, setCode] = useState(''); const [entry, setEntry] = useState(''); const [view, setView] = useState<any>(null);
  return (<Stack>
    <Card title="Share with someone you trust"><Text size="sm" c="dimmed" mb="xs">They need their own account. They can only look, only at what you tick, and you can stop it at any time.</Text>
      <Chip.Group multiple value={pick} onChange={setPick}><Group gap={6}>{[['today', 'Today: steps, activity, sleep, water'], ['medicines', 'Medicines'], ['visits', 'Visits'], ['emergency', 'Emergency card']].map(([v, l]) => <Chip key={v} value={v}>{l}</Chip>)}</Group></Chip.Group>
      <Button mt="sm" disabled={!pick.length} onClick={async () => { const r = await send('/x/shares', 'POST', { sections: pick }); if (r) setCode(r.code); }}>Make a code</Button>{code && <Text fz={24} fw={700}>{code} <Text span size="xs" c="dimmed">works once, for 24 hours</Text></Text>}
      {(data?.mine ?? []).map((s: any) => <Group key={s.id} justify="space-between" mt={6}><Text size="sm">{s.who} · {s.sections}</Text><Button size="compact-xs" color="red" variant="light" onClick={() => send(`/x/shares/${s.id}`, 'DELETE')}>Stop</Button></Group>)}</Card>
    <Card title="Shared with you"><Group align="end"><TextInput label="Code" value={entry} onChange={(e) => setEntry(e.currentTarget.value)} /><Button disabled={entry.length < 10} onClick={async () => { if (await send('/x/shares/claim', 'POST', { code: entry }, 'Joined')) setEntry(''); }}>Join</Button></Group>
      {(data?.withMe ?? []).map((s: any) => <Group key={s.id} justify="space-between" mt={6}><Text size="sm">{s.who} · {s.sections}</Text><Group gap={4}><Button size="compact-xs" variant="light" onClick={async () => { const r = await send(`/x/shares/${s.id}/view`, 'GET'); if (r) setView({ who: s.who, ...r }); }}>View</Button><Button size="compact-xs" variant="default" onClick={() => { setView(null); send(`/x/shares/${s.id}`, 'DELETE'); }}>Leave</Button></Group></Group>)}
      {view && <Alert mt="sm" title={view.who}>{view.today && <Text size="sm">Today: {Number(view.today.steps ?? 0)} steps, {Number(view.today.activeMinutes ?? 0)} active min, water {Number(view.today.waterMl ?? 0)} ml</Text>}{view.medicines?.map((m: any) => <Text key={m.name} size="sm">{m.name} {m.times} · taken today: {m.takenToday}</Text>)}{view.visits?.map((v: any) => <Text key={v.title + v.onDate} size="sm">{v.onDate}: {v.title}</Text>)}{view.emergency && <Text size="sm">Blood group {view.emergency.bloodGroup ?? '-'} · allergies {view.emergency.allergies ?? '-'} · {view.emergency.emergencyName ?? ''} {view.emergency.emergencyPhone ?? ''}</Text>}</Alert>}</Card>
    <Card title="Spreadsheet files (CSV)"><Group gap={6}>{['activities', 'sleep', 'water', 'meals', 'measurements', 'sets', 'labs', 'symptoms', 'records', 'sessions', 'checkins'].map((r) => <Button key={r} size="compact-sm" variant="default" onClick={() => save(`/x/csv?res=${r}`, `health-${r}.csv`, 'text/csv')}>{r}</Button>)}</Group></Card>
  </Stack>);
}
