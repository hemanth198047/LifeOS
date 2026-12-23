import React, { useEffect, useRef, useState } from 'react';
import { Animated, Linking, View } from 'react-native';
import { Button, List, ProgressBar, Switch, Text, TextInput, useTheme } from '../../ui/paper';
import { useAct, useGet, useOnline } from '../../online';
import { Field, ResourceList } from '../../components/forms';
import { Chips, Stat } from '../../components/ui';
import { SECTIONS as AREAS, Switcher } from './HealthNav';
import { useApp } from '../../app';
import { shareText } from '../../platform/files';
import { refreshHealthAlerts } from '../../platform/healthAlerts';
import { today } from '../../core/util';
import { Scanner } from './HealthDevice';

const H = '/me/health';
const NOTES: Field = { key: 'notes', label: 'Notes' };
const Soft = ({ children }: { children: React.ReactNode }) => { const th = useTheme(); return <Text variant="bodySmall" style={{ color: th.colors.onSurfaceVariant }}>{children}</Text>; };
const Row = ({ children }: { children: React.ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{children}</View>;
const Pick = ({ items, value, set }: { items: [string, string][]; value: string; set: (v: string) => void }) => <Row>{items.map(([v, l]) => <Button key={v} compact mode={value === v ? 'contained' : 'outlined'} onPress={() => set(v)}>{l}</Button>)}</Row>;

export function Suggestions({ rev }: { rev: number }) {
  const { data } = useGet<any>(`${H}/x/insights`, [rev]);
  if (!data) return null;
  const debt = data.sleepDebtMinutes; const l = data.sleepAndTasks;
  if (!data.suggestions.length && !debt && !l) return null;
  return (<Stat><Text variant="titleSmall">For you today</Text>
    {data.suggestions.map((s: string) => <Text key={s} style={{ marginTop: 4 }}>• {s}</Text>)}
    {debt > 0 && <Text style={{ marginTop: 4 }}>Sleep shortfall this week: {Math.floor(debt / 60)}h {debt % 60}m over {data.sleepNightsLogged} logged nights.</Text>}
    {l && <><Text style={{ marginTop: 4 }}>Tasks finished per day: {l.restedDone} after enough sleep, {l.shortDone} after less.</Text><Soft>{l.note}</Soft></>}
    <Soft>Suggestions only. Nothing in your schedule is changed.</Soft></Stat>);
}

// ---- fitness ----
const setFields: Field[] = [{ key: 'exercise', label: 'Exercise', required: true }, { key: 'sets', label: 'Sets', type: 'number' }, { key: 'reps', label: 'Repetitions', type: 'number' }, { key: 'weightKg', label: 'Weight (kg)', type: 'number', unit: 'kg' }, { key: 'seconds', label: 'Seconds (for holds)', type: 'number', unit: 's' }, { key: 'logDate', label: 'Date', type: 'date' }, NOTES];
const routineFields: Field[] = [{ key: 'name', label: 'Routine name', required: true }, { key: 'items', label: 'Exercises (e.g. Squat 3x10, Plank 30s)', type: 'longtext' }, { key: 'days', label: 'Days' }, NOTES];

function Countdown() {
  const [left, setLeft] = useState(0); const [total, setTotal] = useState(60);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  return (<Stat><Text variant="titleSmall">Rest timer</Text><Text variant="headlineMedium">{left > 0 ? `${left}s` : 'Ready'}</Text>{left > 0 && <ProgressBar progress={left / total} />}
    <Row>{[30, 60, 90].map((s) => <Button key={s} mode="outlined" compact onPress={() => { setTotal(s); setLeft(s); }}>{s}s</Button>)}<Button compact onPress={() => setLeft(0)}>Stop</Button></Row></Stat>);
}

const rating = (key: string, label: string): Field => ({ key, label, type: 'number' });
function Recovery() {
  const { data } = useGet<any[]>(`${H}/checkins`); const t = data?.[0]?.logDate === today() ? data[0] : null;
  const rest = t && (t.soreness >= 4 || t.energy <= 2 || t.stress >= 4);
  return (<><Stat><Text variant="titleSmall">How recovered do you feel?</Text><Text>{!t ? 'Add today’s check-in.' : rest ? 'You marked low energy, soreness or stress. A rest day or a gentle session is a good choice.' : 'Nothing you marked suggests holding back today.'}</Text><Soft>From your own ratings only.</Soft></Stat>
    <ResourceList path={`${H}/checkins`} fields={[{ key: 'logDate', label: 'Date', type: 'date' }, rating('energy', 'Energy 1-5'), rating('soreness', 'Soreness 1-5'), rating('stress', 'Stress 1-5'), NOTES]} defaults={{ logDate: today() }} empty="No check-ins yet." /></>);
}

export function Fitness() {
  const [part, setPart] = useState('session'); const [minutes, setMinutes] = useState('20'); const [kit, setKit] = useState<string[]>([]); const [low, setLow] = useState(true); const [gentle, setGentle] = useState(false); const [avoid, setAvoid] = useState(''); const [variant, setVariant] = useState(0); const [open, setOpen] = useState<string | null>(null);
  const q = `${H}/x/workout?minutes=${minutes}&equipment=${kit.join(',')}&lowImpact=${low}${avoid ? `&avoid=${avoid}` : ''}&variant=${variant}&gentle=${gentle}`;
  const { data: w } = useGet<any>(part === 'session' ? q : null, [q]); const { data: lib } = useGet<any[]>(part === 'library' ? `${H}/x/exercises` : null); const { data: fit } = useGet<any>(part === 'progress' ? `${H}/x/fitness` : null, [part]); const { act, banner } = useAct();
  const log = (name: string) => act('POST', `${H}/sets`, { exercise: name, sets: 1 }, `${name} logged`);
  const exercise = (e: any) => <List.Item key={e.name} title={e.name} description={open === e.name ? e.how : `${e.type} · ${e.area}${e.equipment !== 'none' ? ` · ${e.equipment}` : ''}`} descriptionNumberOfLines={6} onPress={() => setOpen(open === e.name ? null : e.name)} right={() => <Button compact onPress={() => log(e.name)}>Done</Button>} />;
  return (<View>
    {banner}
    <Switcher value={part} onChange={setPart} hue={AREAS.fitness.hue} items={[{ value: 'session', label: 'Session' }, { value: 'log', label: 'My sets' }, { value: 'routines', label: 'Routines' }, { value: 'progress', label: 'Progress' }, { value: 'library', label: 'Exercises' }, { value: 'recovery', label: 'Recovery' }]} />
    {part === 'session' && <><Stat><Text variant="titleSmall">Time</Text><Pick value={minutes} set={setMinutes} items={[['10', '10 min'], ['20', '20 min'], ['30', '30 min'], ['45', '45 min']]} />
      <Text variant="titleSmall" style={{ marginTop: 10 }}>Equipment</Text><Row>{['chair', 'dumbbell', 'band'].map((k) => <Button key={k} compact mode={kit.includes(k) ? 'contained' : 'outlined'} onPress={() => setKit(kit.includes(k) ? kit.filter((x) => x !== k) : [...kit, k])}>{k}</Button>)}</Row>
      <Text variant="titleSmall" style={{ marginTop: 10 }}>Rest an area</Text><Pick value={avoid} set={setAvoid} items={[['', 'none'], ['legs', 'legs'], ['back', 'back'], ['shoulders', 'shoulders'], ['chest', 'chest']]} />
      <List.Item title="Low impact (no jumping)" right={() => <Switch value={low} onValueChange={setLow} />} /><List.Item title="Gentle (balance and seated moves)" right={() => <Switch value={gentle} onValueChange={setGentle} />} /><Button icon="shuffle" onPress={() => setVariant(variant + 1)}>Shuffle</Button></Stat>
      {w && <Stat><Text variant="titleSmall">About {w.minutes} minutes</Text><Soft>{w.why}</Soft>{w.exercises.map(exercise)}<Soft>{w.note}</Soft></Stat>}<Countdown /></>}
    {part === 'log' && <><ResourceList path={`${H}/sets`} fields={setFields} defaults={{ logDate: today() }} empty="Log sets, repetitions and weights." /><Countdown /></>}
    {part === 'routines' && <ResourceList path={`${H}/routines`} fields={routineFields} empty="Save your own routines here." />}
    {part === 'progress' && fit && <><Stat><Text variant="titleSmall">Personal bests</Text>{fit.records.length === 0 && <Soft>Nothing logged yet.</Soft>}{fit.records.map((r: any) => <Text key={r.exercise}>{r.exercise}: {[r.weightKg != null && `${Number(r.weightKg)} kg`, r.reps != null && `${r.reps} reps`, r.seconds != null && `${r.seconds}s`].filter(Boolean).join(', ') || `${r.days} day(s)`}</Text>)}</Stat>
      <Stat><Text variant="titleSmall">Last weeks</Text>{fit.weeks.map((x: any) => <Text key={x.week}>Week of {x.week}: {x.sets} sets{Number(x.volumeKg) > 0 ? `, ${Math.round(Number(x.volumeKg))} kg lifted` : ''}</Text>)}</Stat></>}
    {part === 'recovery' && <Recovery />}
    {part === 'library' && <Stat>{(lib ?? []).map(exercise)}</Stat>}
  </View>);
}

// ---- food ----
const planFields: Field[] = [{ key: 'name', label: 'Meal', required: true }, { key: 'planDate', label: 'Date', type: 'date', required: true }, { key: 'slot', label: 'When', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, { key: 'ingredients', label: 'Ingredients, separated by commas', type: 'longtext' }];
function Search() {
  const [q, setQ] = useState(''); const [found, setFound] = useState<any[] | null>(null); const [busy, setBusy] = useState(false); const [scan, setScan] = useState(false); const { act, banner } = useAct();
  const lookup = async (code: string) => { setScan(false); const r: any = await act('GET', `${H}/x/barcode?code=${code}`); setFound(Array.isArray(r) ? r : null); };
  const go = async () => { setBusy(true); const r: any = await act('GET', `${H}/x/food-search?q=${encodeURIComponent(q)}`); setFound(Array.isArray(r) ? r : null); setBusy(false); };
  return (<View>{banner}<Stat><TextInput mode="outlined" label="Food or brand" value={q} onChangeText={setQ} onSubmitEditing={go} /><Button mode="contained" loading={busy} disabled={busy || q.trim().length < 2} onPress={go} style={{ marginTop: 8 }}>Search</Button>
    <Button icon="barcode-scan" onPress={() => setScan(true)}>Scan a barcode</Button>
    <Soft>Searches Open Food Facts (open data, ODbL). Only your search words or the barcode number are sent. Entries are typed in by the public, so check them against the label.</Soft></Stat>
    {scan && <Scanner onCode={lookup} onClose={() => setScan(false)} />}
    {found && <FoodResults items={found} />}</View>);
}
export function FoodResults({ items }: { items: any[] }) {
  const { act, banner } = useAct(); const [open, setOpen] = useState<number | null>(null); const [grams, setGrams] = useState('100');
  const add = async (f: any) => { const g = Number(grams); if (!(g > 0 && g <= 3000)) return; const h = new Date().getHours(); const part = (v: number | null) => (v == null ? undefined : Math.round(v * g) / 100);
    if (await act('POST', `${H}/meals`, { name: f.name, slot: h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner', kcal: f.kcal == null ? undefined : Math.round((f.kcal * g) / 100), proteinG: part(f.proteinG), carbsG: part(f.carbsG), fatG: part(f.fatG), fibreG: part(f.fibreG) }, `${f.name} added to today`)) setOpen(null); };
  return (<Stat>{banner}{items.length === 0 && <Text>Nothing found. Add it by hand in Health, Log, Meals.</Text>}{items.map((f, i) => <View key={i}>
    <List.Item title={f.name} titleNumberOfLines={2} description={`per 100 g: ${f.kcal ?? '?'} kcal, protein ${f.proteinG ?? '?'} g`} onPress={() => { setOpen(open === i ? null : i); setGrams(String(f.servingG ?? 100)); }} />
    {open === i && <Row><TextInput mode="outlined" dense label="Grams" keyboardType="numeric" value={grams} onChangeText={setGrams} style={{ width: 110 }} /><Button mode="contained" onPress={() => add(f)}>Add to today</Button></Row>}</View>)}</Stat>);
}

export function Food() {
  const [part, setPart] = useState('again'); const { data: foods, reload } = useGet<any[]>(part === 'again' ? `${H}/x/foods` : null, [part]); const { data: g } = useGet<any>(part === 'shop' ? `${H}/x/grocery` : null, [part]); const { act, banner } = useAct();
  const again = async (f: any) => { const h = new Date().getHours(); const { favourite, ...rest } = f; if (await act('POST', `${H}/meals`, { ...rest, favourite, slot: h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner' }, `${f.name} added to today`)) reload(); };
  return (<View>
    {banner}
    <Switcher value={part} onChange={setPart} hue={AREAS.food.hue} items={[{ value: 'again', label: 'Log again' }, { value: 'search', label: 'Search' }, { value: 'plan', label: 'Meal plan' }, { value: 'shop', label: 'Shopping list' }]} />
    {part === 'search' && <Search />}
    {part === 'again' && <Stat><Soft>Favourites first. Add new foods in Health, Log, Meals.</Soft>{(foods ?? []).length === 0 && <Text>Nothing yet.</Text>}{(foods ?? []).map((f) => <List.Item key={f.name} title={`${f.favourite ? '★ ' : ''}${f.name}`} description={f.kcal ? `${f.kcal} kcal (your figure)` : undefined} right={() => <Button compact onPress={() => again(f)}>Add</Button>} />)}</Stat>}
    {part === 'plan' && <ResourceList path={`${H}/mealplan`} fields={planFields} defaults={{ planDate: today() }} empty="Plan meals for the week." />}
    {part === 'shop' && <Stat><Text variant="titleSmall">For planned meals, next 7 days</Text>{(g?.items ?? []).length === 0 && <Soft>Add ingredients to your meal plan.</Soft>}{(g?.items ?? []).map((i: any) => <Text key={i.name}>• {i.name}{i.meals > 1 ? ` (${i.meals} meals)` : ''}</Text>)}
      {(g?.items ?? []).length > 0 && <Button icon="share-variant" onPress={() => shareText('shopping-list.txt', g.items.map((i: any) => i.name).join('\n'), 'text/plain')}>Share list</Button>}</Stat>}
  </View>);
}

// ---- mind ----
const PATTERNS: Record<string, { label: string; steps: [string, number][] }> = {
  box: { label: 'Box 4-4-4-4', steps: [['Breathe in', 4], ['Hold', 4], ['Breathe out', 4], ['Hold', 4]] },
  calm: { label: 'Longer out 4-6', steps: [['Breathe in', 4], ['Breathe out', 6]] },
};
const GUIDES: [string, string, string][] = [
  ['Grounding 5-4-3-2-1', 'grounding', 'Notice 5 things you can see, 4 you can feel, 3 you can hear, 2 you can smell and 1 you can taste. Take your time.'],
  ['Body scan', 'meditation', 'Sit or lie comfortably. Move your attention slowly from your feet to your head, noticing each part and letting it soften.'],
  ['Focus', 'focus', 'Pick one task. Put the phone away. Follow ten breaths, then begin. When your mind wanders, simply come back.'],
  ['Desk stretch', 'stretch', 'Roll your shoulders, turn your head gently each way, open your chest and stand up for a minute.'],
];
export function Mind() {
  const th = useTheme(); const [pattern, setPattern] = useState('box'); const [mins, setMins] = useState('3'); const [run, setRun] = useState<{ start: number; breathing: boolean; minutes: number; kind: string } | null>(null); const [sec, setSec] = useState(0); const size = useRef(new Animated.Value(0.5)).current; const { act, banner } = useAct(); const [open, setOpen] = useState<string | null>(null);
  const steps = PATTERNS[pattern].steps; const cycle = steps.reduce((a, s) => a + s[1], 0);
  let at = sec % cycle, index = 0; while (at >= steps[index][1]) { at -= steps[index][1]; index++; }
  useEffect(() => { if (!run) return; const t = setInterval(() => setSec(Math.floor((Date.now() - run.start) / 1000)), 250); return () => clearInterval(t); }, [run]);
  useEffect(() => { if (!run?.breathing) return; const [name, len] = steps[index]; if (name === 'Hold') return; Animated.timing(size, { toValue: name === 'Breathe in' ? 1 : 0.5, duration: len * 1000, useNativeDriver: true }).start(); }, [index, run]);   // eslint-disable-line react-hooks/exhaustive-deps
  const save = (kind: string, minutes: number) => act('POST', `${H}/sessions`, { kind, minutes }, 'Saved to your history');
  useEffect(() => { if (run && sec >= run.minutes * 60) { setRun(null); save(run.kind, run.minutes); } }, [sec]);   // eslint-disable-line react-hooks/exhaustive-deps
  const begin = (breathing: boolean) => { setSec(0); size.setValue(0.5); setRun({ start: Date.now(), breathing, minutes: Number(mins), kind: breathing ? 'breathing' : 'meditation' }); };
  const stop = () => { const done = Math.floor(sec / 60); const k = run?.kind ?? 'meditation'; setRun(null); if (done >= 1) save(k, done); };
  const left = run ? Math.max(0, run.minutes * 60 - sec) : 0;
  return (<View>
    {banner}
    <Stat><Text variant="titleSmall">Breathe or sit quietly</Text>
      {run ? <View style={{ alignItems: 'center', paddingVertical: 12 }}>
        {run.breathing && <><View style={{ height: 160, justifyContent: 'center' }}><Animated.View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: th.colors.primary, opacity: 0.35, transform: [{ scale: size }] }} /></View><Text variant="headlineSmall">{steps[index][0]} · {steps[index][1] - at}</Text></>}
        <Text variant="displaySmall">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</Text><Button onPress={stop}>Stop</Button></View>
        : <><Pick value={pattern} set={setPattern} items={Object.entries(PATTERNS).map(([k, v]) => [k, v.label])} /><Pick value={mins} set={setMins} items={[['1', '1 min'], ['3', '3 min'], ['5', '5 min'], ['10', '10 min']]} />
          <Row><Button mode="contained" icon="weather-windy" onPress={() => begin(true)}>Breathing</Button><Button mode="outlined" icon="timer-outline" onPress={() => begin(false)}>Quiet timer</Button></Row>
          <Soft>Breathe at a comfortable pace. Stop if you feel dizzy.</Soft></>}</Stat>
    <Stat>{GUIDES.map(([name, kind, text]) => <View key={name}><List.Item title={name} description={open === name ? text : 'Tap to read'} descriptionNumberOfLines={8} onPress={() => setOpen(open === name ? null : name)} right={() => open === name ? <Button compact onPress={() => save(kind, 3)}>Done</Button> : null} /></View>)}</Stat>
    <Stat><Text variant="titleSmall">If things feel too heavy</Text><Text>You don’t have to handle it alone. Talk to someone you trust, or call a helpline now.</Text>
      <Button mode="contained" icon="phone" style={{ marginTop: 8 }} onPress={() => Linking.openURL('tel:14416')}>Tele-MANAS 14416 (India)</Button><Button icon="phone-alert" textColor={th.colors.error} onPress={() => Linking.openURL('tel:112')}>Emergency 112</Button></Stat>
    <ResourceList title="History" path={`${H}/sessions`} fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['breathing', 'meditation', 'grounding', 'focus', 'stretch'] }, { key: 'minutes', label: 'Minutes', type: 'number', unit: 'min', required: true }, { key: 'logDate', label: 'Date', type: 'date' }, NOTES]} defaults={{ logDate: today() }} empty="Sessions you finish appear here." />
  </View>);
}

// ---- care: visits, records, labs, cycle, reminders ----
const recordFields: Field[] = [{ key: 'title', label: 'Title', required: true }, { key: 'category', label: 'Category', type: 'select', options: ['visit', 'prescription', 'lab', 'diagnostic', 'vaccination', 'allergy', 'surgery', 'hospital', 'dental', 'vision', 'insurance', 'bill', 'certificate', 'family_history', 'other'] }, { key: 'logDate', label: 'Date', type: 'date' }, { key: 'provider', label: 'Doctor, lab or insurer' }, { key: 'cost', label: 'Cost', type: 'number' }, { key: 'expiresOn', label: 'Expires or renew on', type: 'date' }, { key: 'notes', label: 'Notes', type: 'longtext' }];
const labFields: Field[] = [{ key: 'test', label: 'Test name', required: true }, { key: 'value', label: 'Result', type: 'number', required: true }, { key: 'unit', label: 'Unit' }, { key: 'logDate', label: 'Test date', type: 'date' }, { key: 'refLow', label: 'Lab range: low (from your report)', type: 'number' }, { key: 'refHigh', label: 'Lab range: high (from your report)', type: 'number' }, { key: 'lab', label: 'Laboratory' }, NOTES];
const cycleFields: Field[] = [{ key: 'startDate', label: 'Period started', type: 'date', required: true }, { key: 'endDate', label: 'Ended', type: 'date' }, { key: 'flow', label: 'Flow', type: 'select', options: ['light', 'medium', 'heavy'] }, NOTES];
const reminderFields: Field[] = [{ key: 'kind', label: 'Remind me to', type: 'select', options: ['water', 'move', 'eyes', 'bedtime', 'checkin', 'exercise', 'meal'] }, { key: 'times', label: 'Times, like 10:00,15:00', required: true }, { key: 'active', label: 'On', type: 'bool' }];
function Labs() {
  const { data } = useGet<any[]>(`${H}/x/labs`);
  return (<><Stat><Text variant="titleSmall">Latest results</Text><Soft>Copied from your reports. A result outside a range does not by itself mean something is wrong; discuss it with your doctor.</Soft>{(data ?? []).map((r) => <Text key={r.test}>{r.test}: {Number(r.value)} {r.unit ?? ''} · {r.position}</Text>)}</Stat>
    <ResourceList path={`${H}/labs`} fields={labFields} defaults={{ logDate: today() }} empty="Add results from your lab reports." /></>);
}
function Cycle() {
  const { store } = useApp(); const [on, setOn] = useState<boolean | null>(null); const [rev, setRev] = useState(0);
  useEffect(() => { store.kvGet('health_cycle').then((v) => setOn(v === '1')); }, [store]);
  const { data: c } = useGet<any>(on ? `${H}/x/cycle` : null, [rev, on]);
  if (on === null) return null;
  if (!on) return <Stat><Text variant="titleSmall">Cycle tracking (optional)</Text><Text>Private to you. It is never included in sharing or sent to AI.</Text><Button mode="contained" onPress={() => { store.kvSet('health_cycle', '1'); setOn(true); }}>Turn on</Button></Stat>;
  return (<><Stat><Text variant="titleSmall">Estimate</Text>{c?.nextStart ? <><Text>Next period around {c.nextStart} (between {c.earliest} and {c.latest})</Text><Text>Possible fertile days: {c.fertileFrom} to {c.fertileTo}</Text></> : <Text>{c?.message}</Text>}<Soft>{c?.note}</Soft><Button compact onPress={() => setRev(rev + 1)}>Refresh estimate</Button></Stat>
    <ResourceList path={`${H}/cycles`} fields={cycleFields} empty="Add the first day of each period." /><Button onPress={() => { store.kvSet('health_cycle', '0'); setOn(false); }}>Hide cycle tracking</Button></>);
}
/** Things people commonly ask a doctor about. No ages or intervals: those depend on the person and the country. */
const CHECKUPS: [string, string][] = [['General health check', 'checkup'], ['Blood pressure check', 'screening'], ['Blood sugar and cholesterol test', 'screening'], ['Dental check', 'dental'], ['Eye test', 'eye'], ['Hearing test', 'screening'], ['Vaccination review', 'vaccination'], ['Ask about cancer screening', 'screening'], ['Ask about bone health', 'screening'], ['Prostate health discussion', 'doctor'], ['Breast and cervical health discussion', 'doctor']];
function Checkups() {
  const { act, banner } = useAct();
  const plan = (title: string, kind: string) => { const d = new Date(); d.setDate(d.getDate() + 14); const onDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; act('POST', `${H}/appointments`, { title, kind, onDate }, `Added for ${onDate}. Change the date under Visits.`); };
  return (<>{banner}<Stat><Soft>Ideas to discuss with your doctor, who can say which apply to you and how often.</Soft>{CHECKUPS.map(([t, k]) => <List.Item key={t} title={t} titleNumberOfLines={2} right={() => <Button compact onPress={() => plan(t, k)}>Plan</Button>} />)}</Stat></>);
}

export function Care({ visits, changed, medicines, share }: { visits: Field[]; changed: () => void; medicines: React.ReactNode; share: React.ReactNode }) {
  const [part, setPart] = useState('meds'); useEffect(() => { changed(); }, [part]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (<View>
    <Switcher value={part} onChange={setPart} hue={AREAS.care.hue} items={[{ value: 'meds', label: 'Medicines' }, { value: 'visits', label: 'Visits' }, { value: 'reminders', label: 'Reminders' }, { value: 'records', label: 'Records' }, { value: 'labs', label: 'Lab results' }, { value: 'cycle', label: 'Cycle' }, { value: 'checkups', label: 'Check-ups' }, { value: 'share', label: 'Sharing' }]} />
    {part === 'meds' && medicines}
    {part === 'share' && share}
    {part === 'visits' && <ResourceList path={`${H}/appointments`} fields={visits} empty="Doctor visits, check-ups, vaccinations and screenings. You get a reminder the evening before." />}
    {part === 'reminders' && <><Stat><Text>Water, movement, eye breaks, bedtime and more. Set up to 8 times a day.</Text><Button onPress={changed}>Update phone reminders</Button></Stat><ResourceList path={`${H}/reminders`} fields={reminderFields} defaults={{ active: true }} empty="No reminders yet." /></>}
    {part === 'records' && <><Stat><Soft>A list of your medical history. Keep the files themselves in More → Documents.</Soft></Stat><ResourceList path={`${H}/records`} fields={recordFields} defaults={{ logDate: today() }} empty="Visits, prescriptions, vaccinations, insurance, bills…" /></>}
    {part === 'labs' && <Labs />}
    {part === 'cycle' && <Cycle />}
    {part === 'checkups' && <Checkups />}
  </View>);
}

// ---- plan and badges ----
export function PlanView() {
  const [days, setDays] = useState('7'); const { data: p } = useGet<any>(`${H}/x/plan?days=${days}`, [days]); const { data: a } = useGet<any>(`${H}/x/achievements`);
  return (<View>
    <Switcher value={days} onChange={setDays} hue={AREAS.insights.hue} items={[{ value: '1', label: 'Today' }, { value: '7', label: 'Week' }, { value: '30', label: 'Month' }, { value: '90', label: 'Quarter' }, { value: '180', label: '6 months' }, { value: '365', label: 'Year' }]} />
    {p && <Stat><Text variant="titleSmall">Your plan</Text>{p.habits.map((h: string) => <Text key={h} style={{ marginTop: 4 }}>• {h}</Text>)}
      {p.appointments.map((x: any) => <Text key={x.title + x.onDate}>Visit {x.onDate}: {x.title}</Text>)}{p.expiring.map((x: any) => <Text key={x.title + x.expiresOn}>Renew by {x.expiresOn}: {x.title}</Text>)}<Soft>{p.note}</Soft></Stat>}
    {a && <Stat><Text variant="titleSmall">Your badges · {a.xp} points</Text><Chips items={a.badges.filter((b: any) => b.earned).map((b: any) => ({ key: b.name, label: b.name }))} />{a.badges.filter((b: any) => !b.earned).map((b: any) => <View key={b.name} style={{ marginTop: 6 }}><Text>{b.name} · {b.have}/{b.need}</Text><ProgressBar progress={b.have / b.need} /></View>)}<Soft>Private. Nothing is lost if you take a day off.</Soft></Stat>}
    <Guides />
  </View>);
}

// ---- wellness guides ----
export const GUIDE_TEXT: [string, string][] = [
  ['Desk and study days', 'Set the screen at eye level and rest your feet flat. Every 20 minutes look far away for 20 seconds. Stand and move every hour. Plan breaks before long study or exam sessions, and protect your sleep before an exam.'],
  ['Getting older', 'Keep moving every day, and include balance and strength work with a support nearby. Good lighting and clear floors help prevent falls. Stay in touch with people. Review medicines with your doctor or pharmacist from time to time.'],
  ['Men’s health', 'Regular activity, sleep and not smoking matter at every age. Talk to a doctor about changes that worry you, including low mood. Seeking help early is a strength.'],
  ['Women’s health', 'Note cycle changes if you wish, and ask a doctor about very painful, heavy or irregular periods. Ask which screenings suit your age and history.'],
  ['Recovery and healthy ageing', 'Rest days are part of training. Sleep, varied food, strength, movement and company are the basics. No app can measure your biological age.'],
];
function Guides() {
  const [open, setOpen] = useState<string | null>(null);
  return (<Stat><Text variant="titleSmall">Everyday guides</Text><Soft>General information written for this app. Not reviewed by a clinician, and not advice about your health.</Soft>{GUIDE_TEXT.map(([t, body]) => <List.Item key={t} title={t} description={open === t ? body : 'Tap to read'} descriptionNumberOfLines={12} onPress={() => setOpen(open === t ? null : t)} />)}</Stat>);
}

// ---- coach ----
export function Coach({ profile, reload }: { profile: any; reload: () => void }) {
  const { act, banner } = useAct(); const [q, setQ] = useState(''); const [reply, setReply] = useState<any>(null); const [busy, setBusy] = useState(false); const on = !!profile.aiOptIn;
  const ask = async () => { setBusy(true); setReply(await act('POST', `${H}/x/coach`, { question: q }) ?? null); setBusy(false); };
  return (<View>
    {banner}
    <Stat><Text variant="titleSmall">Wellness coach (AI)</Text>
      <List.Item title="Allow AI for health" description="Off unless you turn it on" right={() => <Switch value={on} onValueChange={async (v) => { if (await act('PUT', `${H}/profile`, { aiOptIn: v })) reload(); }} />} />
      <Soft>When on, your 7-day averages (sleep, activity, steps, water, mood) and your question go to the AI provider set in AI settings. Medicines, conditions, symptoms, readings, cycle and records are never sent. It is not a doctor.</Soft>
      <TextInput mode="outlined" label="Ask (or leave empty for ideas)" value={q} onChangeText={setQ} multiline style={{ marginTop: 8 }} />
      <Button mode="contained" loading={busy} disabled={busy} onPress={ask} style={{ marginTop: 8 }}>Ask</Button></Stat>
    {reply?.text && <Stat><Text>{reply.text}</Text><Soft>{reply.safety ? 'A fixed safety message, not from AI.' : `AI generated (${reply.provider}). Check anything important with a professional.`}</Soft></Stat>}
  </View>);
}

// ---- sharing and exports ----
const SECTIONS: [string, string][] = [['today', 'Today: steps, activity, sleep, water'], ['medicines', 'Medicines'], ['visits', 'Visits'], ['emergency', 'Emergency card']];
export function Sharing() {
  const o = useOnline(); const { act, banner, setMsg } = useAct(); const { data, reload } = useGet<any>(`${H}/x/shares`); const [pick, setPick] = useState<string[]>([]); const [code, setCode] = useState<string | null>(null); const [entry, setEntry] = useState(''); const [view, setView] = useState<any>(null);
  const make = async () => { const r: any = await act('POST', `${H}/x/shares`, { sections: pick }); if (r) { setCode(r.code); reload(); } };
  const join = async () => { if (await act('POST', `${H}/x/shares/claim`, { code: entry }, 'Joined')) { setEntry(''); reload(); } };
  const see = async (s: any) => { const r = await act('GET', `${H}/x/shares/${s.id}/view`); if (r) setView({ who: s.who, ...r as any }); };
  const csv = async (res: string) => { try { await shareText(`health-${res}.csv`, await o.session.text(`${H}/x/csv?res=${res}`), 'text/csv'); } catch (e: any) { setMsg(e?.message ?? 'Failed'); } };
  return (<View>
    {banner}
    <Stat><Text variant="titleSmall">Share with someone you trust</Text><Soft>They need their own Livoriyo account. They can only look, only at what you tick, and you can stop it at any time.</Soft>
      {SECTIONS.map(([k, l]) => <List.Item key={k} title={l} right={() => <Switch value={pick.includes(k)} onValueChange={(v) => setPick(v ? [...pick, k] : pick.filter((x) => x !== k))} />} />)}
      <Button mode="contained" disabled={!pick.length} onPress={make}>Make a code</Button>{code && <><Text variant="headlineSmall" selectable>{code}</Text><Soft>Give this to one person. It works once, for 24 hours.</Soft></>}
      {(data?.mine ?? []).map((s: any) => <List.Item key={s.id} title={s.who} description={`${s.sections}${s.lastViewedAt ? ` · last viewed ${String(s.lastViewedAt).slice(0, 10)}` : ''}`} right={() => <Button compact onPress={async () => { if (await act('DELETE', `${H}/x/shares/${s.id}`)) reload(); }}>Stop</Button>} />)}</Stat>
    <Stat><Text variant="titleSmall">Shared with you</Text><TextInput mode="outlined" label="Enter a code" value={entry} onChangeText={setEntry} autoCapitalize="characters" /><Button disabled={entry.length < 10} onPress={join}>Join</Button>
      {(data?.withMe ?? []).map((s: any) => <List.Item key={s.id} title={s.who} description={s.sections} onPress={() => see(s)} right={() => <Button compact onPress={async () => { if (await act('DELETE', `${H}/x/shares/${s.id}`)) { setView(null); reload(); } }}>Leave</Button>} />)}</Stat>
    {view && <Stat><Text variant="titleSmall">{view.who}</Text>
      {view.today && <Text>Today: {Number(view.today.steps ?? 0)} steps, {Number(view.today.activeMinutes ?? 0)} active min, sleep {view.today.sleepMinutes ? `${Math.round(view.today.sleepMinutes / 6) / 10} h` : 'not logged'}, water {Number(view.today.waterMl ?? 0)} ml</Text>}
      {view.medicines?.map((m: any) => <Text key={m.name}>{m.name}{m.times ? ` at ${m.times}` : ''} · taken today: {m.takenToday}</Text>)}
      {view.visits?.map((v: any) => <Text key={v.title + v.onDate}>{v.onDate}: {v.title}</Text>)}
      {view.emergency && <Text>Blood group {view.emergency.bloodGroup ?? '-'} · allergies {view.emergency.allergies ?? '-'} · contact {view.emergency.emergencyName ?? '-'} {view.emergency.emergencyPhone ?? ''}</Text>}</Stat>}
    <Stat><Text variant="titleSmall">Spreadsheet files (CSV)</Text><Row>{['activities', 'sleep', 'water', 'meals', 'measurements', 'sets', 'labs', 'symptoms', 'checkins'].map((r) => <Button key={r} compact mode="outlined" onPress={() => csv(r)}>{r}</Button>)}</Row></Stat>
  </View>);
}
