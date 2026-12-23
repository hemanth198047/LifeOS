import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import Svg, { Rect, Text as SvgText, Polyline } from 'react-native-svg';
import { Button, List, ProgressBar, Switch, Text, TextInput, useTheme } from '../../ui/paper';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Field, FieldInput, ResourceList } from '../../components/forms';
import { Chips, Stat } from '../../components/ui';
import { Purpose } from '../../ui/kit';
import { usePreventRemove } from '@react-navigation/native';
import { HealthHome, Section, SECTIONS, SectionTitle, Switcher } from './HealthNav';
import { useApp } from '../../app';
import { shareText } from '../../platform/files';
import { rescheduleReminders } from '../../platform/reminders';
import { refreshHealthAlerts } from '../../platform/healthAlerts';
import { Care, Coach, Fitness, Food, Mind, PlanView, Sharing, Suggestions } from './HealthMore';
import { today } from '../../core/util';
import { PhoneFeatures, useHealthLock } from './HealthDevice';

const H = '/me/health';
const DATE: Field = { key: 'logDate', label: 'Date', type: 'date' };
const NOTES: Field = { key: 'notes', label: 'Notes' };
const activity: Field[] = [{ key: 'kind', label: 'Activity (walking, yoga…)' }, DATE, { key: 'minutes', label: 'Minutes', type: 'number', unit: 'min' }, { key: 'steps', label: 'Steps', type: 'number', unit: 'steps' }, { key: 'distanceKm', label: 'Distance (km)', type: 'number', unit: 'km' }, { key: 'intensity', label: 'Effort', type: 'select', options: ['light', 'moderate', 'hard'] }, { key: 'calories', label: 'Calories (if your watch shows them)', type: 'number' }, NOTES];
const sleep: Field[] = [DATE, { key: 'bedTime', label: 'Went to bed', type: 'time' }, { key: 'wakeTime', label: 'Woke up', type: 'time' }, { key: 'minutes', label: 'Minutes slept (if no times)', type: 'number' }, { key: 'quality', label: 'How well, 1 to 5', type: 'number' }, { key: 'interruptions', label: 'Times woken', type: 'number' }, { key: 'nap', label: 'This was a nap', type: 'bool' }, NOTES];
const water: Field[] = [{ key: 'ml', label: 'Millilitres', type: 'number', required: true }, DATE, { key: 'beverage', label: 'Drink' }];
const meals: Field[] = [{ key: 'name', label: 'What you ate', required: true }, { key: 'slot', label: 'Meal', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, DATE, { key: 'kcal', label: 'Calories (optional)', type: 'number' }, { key: 'proteinG', label: 'Protein g (optional)', type: 'number' }, { key: 'carbsG', label: 'Carbohydrate g (optional)', type: 'number' }, { key: 'fatG', label: 'Fat g (optional)', type: 'number' }, { key: 'fibreG', label: 'Fibre g (optional)', type: 'number' }, { key: 'favourite', label: 'Favourite', type: 'bool' }, NOTES];
const symptoms: Field[] = [{ key: 'name', label: 'Symptom', required: true }, DATE, { key: 'severity', label: 'How strong, 1 to 10', type: 'number' }, { key: 'durationMin', label: 'Lasted (minutes)', type: 'number' }, { key: 'triggers', label: 'Possible triggers' }, NOTES];
const meds: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['medicine', 'supplement'] }, { key: 'doseText', label: 'Dose as prescribed' }, { key: 'times', label: 'Times, like 08:00,20:00' }, { key: 'startDate', label: 'From', type: 'date' }, { key: 'endDate', label: 'Until', type: 'date' }, { key: 'stock', label: 'Tablets or doses left', type: 'number' }, { key: 'perDose', label: 'Used each time', type: 'number' }, { key: 'refillAt', label: 'Warn when this many left', type: 'number' }, { key: 'active', label: 'Still taking', type: 'bool' }, NOTES];
const visits: Field[] = [{ key: 'title', label: 'What', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['doctor', 'checkup', 'dental', 'eye', 'vaccination', 'screening', 'followup', 'other'] }, { key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'atTime', label: 'Time', type: 'time' }, { key: 'provider', label: 'Doctor or clinic' }, NOTES, { key: 'done', label: 'Done', type: 'bool' }];
const profileFields: Field[] = [{ key: 'birthDate', label: 'Date of birth', type: 'date' }, { key: 'heightCm', label: 'Height (cm)', type: 'number' }, { key: 'activityLevel', label: 'Activity level', type: 'select', options: ['low', 'moderate', 'high'] }, { key: 'diet', label: 'Food preference' }, { key: 'allergies', label: 'Allergies' }, { key: 'conditions', label: 'Health conditions (optional)' }, { key: 'limitations', label: 'Physical limitations (optional)' }, { key: 'bloodGroup', label: 'Blood group', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] }, { key: 'emergencyName', label: 'Emergency contact' }, { key: 'emergencyPhone', label: 'Emergency phone' }, { key: 'goalSteps', label: 'Daily steps goal', type: 'number' }, { key: 'goalActiveMin', label: 'Daily active minutes goal', type: 'number' }, { key: 'goalSleepHours', label: 'Sleep goal (hours)', type: 'number' }, { key: 'goalWaterMl', label: 'Water goal (ml)', type: 'number' }, { key: 'waterGoalOn', label: 'Use a water goal (turn off if a doctor limits fluids)', type: 'bool' }];
const nice = (s: string) => s.replace(/_/g, ' ');
const hm = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

/** Keeps the phone's health reminders matching the server. */
function useMedReminders() {
  const { store, session } = useApp();
  return useCallback(() => refreshHealthAlerts(store, session, true), [store, session]);
}

function Goal({ label, value, goal, text }: { label: string; value: number | null; goal: number; text: string }) {
  return (<View style={{ marginVertical: 5 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text>{label}</Text><Text>{value == null ? 'not logged' : text}</Text></View><ProgressBar progress={value == null ? 0 : Math.min(1, value / goal)} /></View>);
}

function Today({ rev, changed }: { rev: number; changed: () => void }) {
  const th = useTheme(); const { data: s, error } = useGet<any>(`${H}/summary`, [rev]); const { act, banner } = useAct(); const soft = { color: th.colors.onSurfaceVariant };
  if (!s) return <Text style={{ margin: 16 }}>{error ?? 'Loading…'}</Text>;
  const g = s.goals; const run = async (p: Promise<any>) => { if (await p) changed(); };
  return (<View>
    {banner}
    <Suggestions rev={rev} />
    <Stat><Text variant="titleSmall">Today’s wellness score</Text><Text variant="displaySmall">{s.score.value ?? '–'}</Text><Text variant="bodySmall" style={soft}>{s.score.confidence}</Text>
      {s.score.parts.map((p: any) => <Text key={p.key} variant="bodySmall">{p.label}: {p.score}/100 ({p.detail})</Text>)}
      {s.score.missing.length > 0 && <Text variant="bodySmall" style={soft}>Not logged: {s.score.missing.join(', ')}</Text>}<Text variant="bodySmall" style={soft}>{s.score.note}</Text></Stat>
    <Stat><Goal label="Steps" value={s.steps == null ? null : Number(s.steps)} goal={g.steps} text={`${Number(s.steps).toLocaleString()} / ${g.steps.toLocaleString()}`} />
      <Goal label="Active time" value={s.activeMinutes == null ? null : Number(s.activeMinutes)} goal={g.activeMinutes} text={`${s.activeMinutes} / ${g.activeMinutes} min`} />
      <Goal label="Sleep" value={s.sleepMinutes} goal={g.sleepHours * 60} text={`${hm(s.sleepMinutes ?? 0)} / ${g.sleepHours}h`} />
      {g.waterMl != null && <Goal label="Water" value={s.waterMl == null ? null : Number(s.waterMl)} goal={g.waterMl} text={`${s.waterMl} / ${g.waterMl} ml`} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{[150, 250, 500].map((ml) => <Button key={ml} mode="outlined" icon="water" onPress={() => run(act('POST', `${H}/water`, { ml }))}>+{ml} ml</Button>)}</View></Stat>
    {s.doses.length > 0 && <Stat><Text variant="titleSmall">Medicines today</Text>{s.doses.map((d: any) => <View key={d.medicationId + d.time} style={{ marginTop: 6 }}><Text>{d.time.slice(0, 5)} · {d.name}{d.dose ? ` · ${d.dose}` : ''}{d.overdue ? '  (not recorded)' : ''}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{(['taken', 'skipped'] as const).map((st) => <Button key={st} compact mode={d.status === st ? 'contained' : 'text'} onPress={() => run(act('POST', `${H}/doses`, { medicationId: d.medicationId, time: d.time, status: d.status === st ? null : st }))}>{st === 'taken' ? 'Taken' : 'Skipped'}</Button>)}</View></View>)}
      {s.adherence && <Text variant="bodySmall" style={soft}>Last 30 days: {s.adherence.taken} of {s.adherence.due} doses marked taken.</Text>}</Stat>}
    {s.refills.length > 0 && <Stat><Text variant="titleSmall">Running low</Text>{s.refills.map((r: any) => <Text key={r.id}>{r.name}: {Number(r.stock)} left</Text>)}</Stat>}
    {s.appointments.length > 0 && <Stat><Text variant="titleSmall">Coming up</Text>{s.appointments.map((a: any) => <Text key={a.id}>{a.onDate}{a.atTime ? ` ${a.atTime.slice(0, 5)}` : ''} · {a.title}</Text>)}</Stat>}
    {s.latest.length > 0 && <Stat><Text variant="titleSmall">Latest readings</Text>{s.latest.map((m: any) => <Text key={m.kind}>{nice(m.kind)}: {Number(m.value)}{m.value2 != null ? `/${Number(m.value2)}` : ''} {m.unit} ({m.logDate})</Text>)}
      {s.bmi != null && <><Text>BMI: {s.bmi}</Text><Text variant="bodySmall" style={soft}>A rough adult screening figure, not a diagnosis.</Text></>}</Stat>}
    {s.mood == null && <Stat><Text>Mood, energy and stress check-ins are on the Wellbeing screen and count here.</Text></Stat>}
    <Text variant="bodySmall" style={{ margin: 12 }}>{s.disclaimer}</Text>
  </View>);
}

function Readings({ kinds }: { kinds: { kind: string; unit: string }[] }) {
  const [kind, setKind] = useState('weight'); const unit = kinds.find((k) => k.kind === kind)?.unit ?? ''; const bp = kind === 'blood_pressure';
  const fields: Field[] = [{ key: 'value', label: bp ? `Upper number (${unit})` : `Value (${unit})`, type: 'number', required: true }, ...(bp ? [{ key: 'value2', label: 'Lower number', type: 'number', required: true } as Field] : []), DATE, { key: 'logTime', label: 'Time', type: 'time' }, { key: 'context', label: 'Context (fasting, after a walk…)' }, NOTES];
  return (<View>
    <View style={{ paddingHorizontal: 12 }}><FieldInput f={{ key: 'kind', label: 'Measurement', type: 'select', options: kinds.map((k) => k.kind) }} value={kind} set={(v) => setKind(v ?? 'weight')} /></View>
    <ReadingChart kind={kind} />
    <KindList kind={kind} fields={fields} />
  </View>);
}
function ReadingChart({ kind }: { kind: string }) {
  const th = useTheme(); const { data } = useGet<any[]>(`${H}/measurements?kind=${kind}`, [kind]);
  const rows = (data ?? []).slice(0, 30).reverse(); if (rows.length < 2) return null;
  const v = rows.map((r) => Number(r.value)), lo = Math.min(...v), hi = Math.max(...v), W = 320;
  const x = (i: number) => (i / (v.length - 1)) * (W - 8) + 4, y = (n: number) => (hi === lo ? 30 : 56 - ((n - lo) / (hi - lo)) * 50);
  return (<Stat><Text variant="titleSmall">Last {v.length} readings</Text><Text variant="bodySmall">Lowest {lo}, highest {hi} {rows[0].unit}</Text>
    <Svg width="100%" height={72} viewBox={`0 0 ${W} 72`} preserveAspectRatio="none"><Polyline points={v.map((n, i) => `${x(i)},${y(n)}`).join(' ')} fill="none" stroke={th.colors.primary} strokeWidth={2} /><SvgText x={0} y={70} fontSize={8} fill={th.colors.onSurfaceVariant}>{rows[0].logDate}</SvgText><SvgText x={W} y={70} fontSize={8} textAnchor="end" fill={th.colors.onSurfaceVariant}>{rows[rows.length - 1].logDate}</SvgText></Svg></Stat>);
}

function KindList({ kind, fields }: { kind: string; fields: Field[] }) {
  // Lists and adds readings of the chosen kind.
  return <ResourceList key={kind} path={`${H}/measurements`} filter={`kind=${kind}`} fields={[{ key: 'logDate', label: 'Date', type: 'date' }, ...fields.filter((f) => f.key !== 'logDate')]} defaults={{ kind }} empty="No readings yet." />;
}

function SymptomSummary() {
  const { data } = useGet<any[]>(`${H}/x/symptom-summary`);
  if (!data?.length) return null;
  return (<Stat><Text variant="titleSmall">Last 90 days, to show your doctor</Text>{data.map((r) => <Text key={r.name}>{r.name}: {r.entries} time(s){r.severity != null ? `, average strength ${Number(r.severity)}` : ''}, last {r.lastDate}{r.triggers ? `. Noted: ${r.triggers}` : ''}</Text>)}</Stat>);
}

function Log({ kinds }: { kinds: { kind: string; unit: string }[] }) {
  const [part, setPart] = useState('activity');
  const list = (res: string, fields: Field[], empty: string) => <ResourceList key={res} path={`${H}/${res}`} fields={fields} defaults={{ logDate: today() }} empty={empty} />;
  return (<View>
    <Switcher value={part} onChange={setPart} hue={SECTIONS.log.hue} items={[{ value: 'activity', label: 'Activity' }, { value: 'sleep', label: 'Sleep' }, { value: 'water', label: 'Water' }, { value: 'meals', label: 'Meals' }, { value: 'vitals', label: 'Readings' }, { value: 'symptoms', label: 'Symptoms' }]} />
    {part === 'activity' && list('activities', activity, 'Log a walk, a workout or your step count.')}
    {part === 'sleep' && list('sleep', sleep, 'Add when you went to bed and woke up.')}
    {part === 'water' && list('water', water, 'No drinks logged yet.')}
    {part === 'meals' && list('meals', meals, 'A simple food diary. Calories are optional.')}
    {part === 'vitals' && <Readings kinds={kinds} />}
    {part === 'symptoms' && <><Stat><Text>This app can’t assess symptoms. If something is severe, sudden or worrying (such as chest pain, trouble breathing, weakness on one side or heavy bleeding), call your local emergency number (112 in India) or see a doctor now.</Text></Stat><SymptomSummary />{list('symptoms', symptoms, 'Note symptoms to show your doctor.')}</>}
  </View>);
}

const METRICS = [['steps', 'Steps'], ['activeMinutes', 'Active minutes'], ['sleepMinutes', 'Sleep'], ['waterMl', 'Water'], ['mood', 'Mood']] as const;
function Trends({ rev }: { rev: number }) {
  const th = useTheme(); const [days, setDays] = useState('7'); const { data, error } = useGet<any[]>(`${H}/trends?days=${days}`, [rev, days]);
  return (<View>
    <Switcher value={days} onChange={setDays} hue={SECTIONS.insights.hue} items={[{ value: '7', label: 'Week' }, { value: '30', label: 'Month' }, { value: '90', label: '3 months' }, { value: '365', label: 'Year' }]} />
    {!data ? <Text style={{ margin: 16 }}>{error ?? 'Loading…'}</Text> : METRICS.map(([k, label]) => {
      const v = data.map((d) => (d[k] == null ? null : Number(d[k]))); const logged = v.filter((x): x is number => x != null);
      if (!logged.length) return null;
      const avg = logged.reduce((a, b) => a + b, 0) / logged.length, max = Math.max(...logged, 1), W = 320, step = W / v.length;
      return (<Stat key={k}><Text variant="titleSmall">{label}</Text><Text variant="bodySmall">Average {k === 'sleepMinutes' ? hm(Math.round(avg)) : Math.round(avg * 10) / 10} on {logged.length} of {v.length} days</Text>
        <Svg width="100%" height={80} viewBox={`0 0 ${W} 80`} preserveAspectRatio="none">{v.map((x, i) => x == null ? null : <Rect key={i} x={i * step + step * 0.15} y={70 - (x / max) * 68} width={Math.max(step * 0.7, 0.6)} height={(x / max) * 68} fill={th.colors.primary} />)}<Rect x={0} y={71} width={W} height={1} fill={th.colors.outlineVariant} /><SvgText x={0} y={80} fontSize={8} fill={th.colors.onSurfaceVariant}>{data[0].date}</SvgText></Svg></Stat>);
    })}
    {data && data.every((d) => METRICS.every(([k]) => d[k] == null)) && <Text style={{ margin: 16 }}>Nothing logged in this period yet.</Text>}
  </View>);
}

function Me({ profile, reload }: { profile: any; reload: () => void }) {
  const th = useTheme(); const o = useOnline(); const { store } = useApp(); const { act, banner, setMsg } = useAct(); const [v, setV] = useState<any>(profile); const { data: medList } = useGet<any[]>(`${H}/medications`);
  const save = async () => { const body: any = {}; for (const f of profileFields) body[f.key] = v[f.key] === '' ? null : f.type === 'number' && v[f.key] != null ? Number(v[f.key]) : v[f.key] ?? null; if (await act('PUT', `${H}/profile`, body, 'Saved')) reload(); };
  const share = async (path: string, name: string, mime: string) => { try { await shareText(name, await o.session.text(path), mime); } catch (e: any) { setMsg(e?.message ?? 'Failed'); } };
  const stopReminders = async () => { await store.kvSet('health_alerts', '[]'); await rescheduleReminders(store); };
  const withdraw = () => Alert.alert('Turn off health tracking?', 'Your records are kept but hidden until you allow tracking again.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Turn off', onPress: async () => { if (await act('DELETE', `${H}/consent`)) { await stopReminders(); reload(); } } }]);
  const erase = () => Alert.alert('Delete all health data?', 'This removes every health record and your health profile for good. It cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete everything', style: 'destructive', onPress: async () => { if (await act('DELETE', `${H}/data?confirm=DELETE`)) { await stopReminders(); reload(); } } }]);
  const taking = (medList ?? []).filter((m) => m.active).map((m) => m.name);
  return (<View>
    {banner}
    <Stat><Text variant="titleSmall">Emergency card</Text><Text>Blood group: {profile.bloodGroup ?? 'not set'}</Text><Text>Allergies: {profile.allergies ?? 'none entered'}</Text><Text>Conditions: {profile.conditions ?? 'none entered'}</Text><Text>Medicines: {taking.length ? taking.join(', ') : 'none entered'}</Text>
      {profile.emergencyPhone ? <Button mode="contained" icon="phone" style={{ marginTop: 8 }} onPress={() => Linking.openURL(`tel:${profile.emergencyPhone}`)}>Call {profile.emergencyName ?? 'emergency contact'}</Button> : <Text variant="bodySmall">Add an emergency contact below.</Text>}
      <Button icon="phone-alert" textColor={th.colors.error} onPress={() => Linking.openURL('tel:112')}>Call 112</Button></Stat>
    <PhoneFeatures />
    <Stat><Text variant="titleSmall">Your profile and goals</Text><Text variant="bodySmall">Everything here is optional.</Text>
      {profileFields.map((f) => <FieldInput key={f.key} f={f} value={v[f.key]} set={(x) => setV({ ...v, [f.key]: x })} />)}<Button mode="contained" onPress={save}>Save</Button></Stat>
    <Stat><Text variant="titleSmall">Your health data</Text>
      <Button icon="text-box-outline" onPress={() => share(`${H}/report`, 'health-summary.txt', 'text/plain')}>Summary for a doctor (last 30 days)</Button>
      <Button icon="export-variant" onPress={() => share(`${H}/export`, 'livoriyo-health.json', 'application/json')}>Export everything</Button>
      <Button onPress={withdraw}>Turn off health tracking</Button>
      <Button textColor={th.colors.error} onPress={erase}>Delete all health data</Button></Stat>
  </View>);
}

function Insights({ rev, profile, reload }: { rev: number; profile: any; reload: () => void }) {
  const [part, setPart] = useState('trends');
  return (<View>
    <Switcher value={part} onChange={setPart} hue={SECTIONS.insights.hue} items={[{ value: 'trends', label: 'Trends' }, { value: 'plan', label: 'Plan' }, { value: 'coach', label: 'Coach' }]} />
    {part === 'trends' && <Trends rev={rev} />}
    {part === 'plan' && <PlanView />}
    {part === 'coach' && <Coach profile={profile} reload={reload} />}
  </View>);
}

export function HealthScreen() {
  const { open, tryUnlock } = useHealthLock();
  if (open === null) return null;
  return open ? <HealthBody /> : <View style={{ padding: 24 }}><Text variant="titleMedium">Health is locked</Text><Button mode="contained" icon="lock-open-outline" style={{ marginTop: 16 }} onPress={tryUnlock}>Unlock</Button></View>;
}

function HealthBody() {
  const { data: p, reload, error } = useGet<any>(`${H}/profile`); const { act, banner } = useAct(); const [section, setSection] = useState<Section | null>(null); const [rev, setRev] = useState(0); const [agree, setAgree] = useState(false);
  const reminders = useMedReminders(); const changed = () => setRev((x) => x + 1);
  const { data: summary } = useGet<any>(p?.consented && !section ? `${H}/summary` : null, [p?.consented, section, rev]);
  usePreventRemove(section !== null, () => setSection(null));   // back goes to the tiles first
  useEffect(() => { if (p?.consented) reminders(); }, [p?.consented, section]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (<OnlineScreen title="Health">
    {banner}
    {!p ? <Text style={{ margin: 16 }}>{error ?? 'Loading…'}</Text> : !p.consented ? (<View>
      <Purpose title="Look after yourself" icon="heart-pulse" hue="#ef4444">Track activity, sleep, water, food, readings, symptoms, medicines and visits in one place.</Purpose>
      <Stat><Text variant="titleSmall">Before you start</Text>
        <Chips items={[{ key: 'a', label: 'Private to you' }, { key: 'b', label: 'Not sent to AI' }, { key: 'c', label: 'Export or delete any time' }]} />
        <Text>Your health records are stored on your Livoriyo server. They are not shared with your workspaces or family, and not used for advertising. Whoever runs the server can technically access its database.</Text>
        <Text style={{ marginTop: 8 }}>{p.disclaimer}</Text>
        <List.Item title="I agree to store my health records" right={() => <Switch value={agree} onValueChange={setAgree} />} />
        <Button mode="contained" disabled={!agree} onPress={async () => { if (await act('POST', `${H}/consent`, { agree: true })) reload(); }}>Start</Button></Stat>
    </View>) : !section ? <HealthHome summary={summary} open={setSection} /> : (<View>
      <SectionTitle section={section} onBack={() => setSection(null)} />
      {section === 'today' && <Today rev={rev} changed={changed} />}
      {section === 'log' && <Log kinds={p.measures} />}
      {section === 'fitness' && <Fitness />}
      {section === 'food' && <Food />}
      {section === 'mind' && <Mind />}
      {section === 'care' && <Care visits={visits} changed={reminders} share={<Sharing />} medicines={<><Stat><Text variant="bodySmall">Enter medicines exactly as prescribed. Livoriyo does not check doses or interactions; ask your doctor or pharmacist. Reminders ring daily at the times you list and stop after the end date.</Text></Stat>
        <ResourceList path={`${H}/medications`} fields={meds} defaults={{ active: true }} empty="Add medicines and supplements to get reminders." /><Button onPress={reminders}>Update reminders</Button></>} />}
      {section === 'insights' && <Insights rev={rev} profile={p} reload={reload} />}
      {section === 'me' && <Me profile={p} reload={reload} />}
    </View>)}
  </OnlineScreen>);
}
