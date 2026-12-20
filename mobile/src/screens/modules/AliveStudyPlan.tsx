import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Checkbox, Chip, Dialog, Menu, Portal, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { DateField, Empty } from '../../components/ui';
import { useCompanionContext, emitCompanionEvent } from '../../alive/bus';

type Scenario = { id: string; label: string; blurb: string }; type Cur = { id: string; title: string };
type Summary = { id: string; title: string; scenario: string; start_date: string; end_date: string; exam_date?: string; version: number; coverage: number | null; done: number; total: number };
type Item = { id: string; title: string; item_date: string; minutes: number; kind: string; status: string };
type Detail = { id: string; title: string; scenario: string; start_date: string; end_date: string; exam_date?: string; version: number; coverage: number | null; items: Item[]; roadmap: { week_start: string; minutes: number; sessions: number; topics: string[] }[]; roadmap_note?: string; progress: { done: number; total: number }; warning?: string };
type Proposal = { applied: boolean; explanation: string[]; kept: number; removed: number; added: number; minutes_before: number; minutes_after: number; unscheduled_topics: string[]; warning?: string; note?: string; version?: number };
const HORIZONS: [string, string][] = [['tomorrow', 'Tomorrow'], ['three_days', 'Next 3 days'], ['week', 'Next week'], ['two_weeks', 'Next 2 weeks'], ['month', 'Next month'], ['quarter', 'Next quarter'], ['half_year', 'Next 6 months'], ['year', 'Next year'], ['multi_year', 'Next 2 years'], ['custom', 'Custom dates']];
const DAYS: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']];
const REASONS: [string, string][] = [['missed', 'I missed some sessions'], ['lighter', 'I want a lighter schedule'], ['more_time', 'I have more time'], ['unavailable', 'I am unavailable on some days'], ['exam_moved', 'My exam date changed'], ['early_mastery', 'I learned something faster than planned'], ['extra_revision', 'I want more revision']];
const KIND: Record<string, string> = { learn: 'Learn', practice: 'Practise', revise: 'Revise', mock: 'Mock test' };
const nice = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

export function StudyPlanScreen() {
  useCompanionContext({ screen: 'study_plan' });
  const nav = useNavigation<any>(); const o = useOnline(); const { act, banner } = useAct(); const plans = useGet<Summary[]>('/me/study-plans'); const curricula = useGet<Cur[]>('/me/curricula'); const scen = useGet<Scenario[]>('/me/study-plans/scenarios');
  const [sel, setSel] = useState<string | null>(null); const id = sel ?? plans.data?.[0]?.id ?? null; const detail = useGet<Detail>(id ? `/me/study-plans/${id}` : null); const versions = useGet<{ version: number; reason: string; summary: string }[]>(id ? `/me/study-plans/${id}/versions` : null, [detail.data?.version]);
  const [creating, setCreating] = useState(false); const [pick, setPick] = useState(false);
  const [f, setF] = useState({ curriculumId: '', scenario: 'balanced', horizon: 'month', weekdayMinutes: '90', weekendMinutes: '120', restDays: [7] as number[], examDate: null as string | null, startDate: null as string | null, endDate: null as string | null, customFactor: '70' });
  const [rp, setRp] = useState(false); const [reason, setReason] = useState('missed'); const [blocked, setBlocked] = useState(''); const [newExam, setNewExam] = useState<string | null>(null); const [prop, setProp] = useState<Proposal | null>(null);
  const d = detail.data; const refresh = () => { plans.reload(); detail.reload(); versions.reload(); };
  const create = async () => { const r = await act<{ id: string; warning?: string }>('POST', '/me/study-plans', { curriculumId: f.curriculumId || curricula.data?.[0]?.id, scenario: f.scenario, horizon: f.horizon, weekdayMinutes: Number(f.weekdayMinutes), weekendMinutes: Number(f.weekendMinutes), restDays: f.restDays, examDate: f.examDate || undefined, startDate: f.startDate || undefined, endDate: f.endDate || undefined, customFactor: Number(f.customFactor) / 100 }, 'Plan created. You can edit any session.'); if (r?.id) { setSel(r.id); setCreating(false); refresh(); } };
  const mark = async (iid: string, status: string) => { await act('PATCH', `/me/study-plans/items/${iid}`, { status }); if (status === 'done') emitCompanionEvent('plan_item_done', { screen: 'study_plan' }); detail.reload(); plans.reload(); };
  const toCal = async () => { const r = await act<{ created: number; skipped: number }>('POST', `/study-plans/${id}/calendar`, { days: 14 }); if (r) { setSel(id); } };
  const rmCal = async () => { await act('DELETE', `/study-plans/${id}/calendar`, undefined, 'Study sessions removed from your calendar'); };
  const logTime = async (iid: string) => { await act('POST', `/study-plans/items/${iid}/log-time`, undefined, 'Time logged'); };
  const del = () => Alert.alert('Delete plan', 'Delete this plan?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await act('DELETE', `/me/study-plans/${id}`); setSel(null); refresh(); } }]);
  const replan = async (apply: boolean) => { const p = await act<Proposal>('POST', `/me/study-plans/${id}/replan`, { reason, apply, blockedDates: blocked.split(/[ ,]+/).filter(Boolean), examDate: newExam || undefined }); if (p) { setProp(p); if (p.applied) { refresh(); setRp(false); setProp(null); } } };
  const byDay = new Map<string, Item[]>(); (d?.items ?? []).forEach((i) => byDay.set(i.item_date, [...(byDay.get(i.item_date) ?? []), i]));
  const num = (k: 'weekdayMinutes' | 'weekendMinutes' | 'customFactor', label: string) => <TextInput mode="outlined" label={label} keyboardType="number-pad" value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v.replace(/\D/g, '') })} />;
  return (
    <OnlineScreen title="Study plan">{banner}
      <Text style={{ margin: 12 }}>A realistic plan for a curriculum. It never uses every free minute, keeps rest days, and puts revision on a spaced schedule. Later weeks are a flexible roadmap, not a promise.</Text>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, alignItems: 'center' }}>
        <Menu visible={pick} onDismiss={() => setPick(false)} anchor={<Button mode="outlined" onPress={() => setPick(true)}>{(plans.data ?? []).find((p) => p.id === id)?.title ?? 'No plan yet'}</Button>}>{(plans.data ?? []).map((p) => <Menu.Item key={p.id} title={p.title} onPress={() => { setSel(p.id); setPick(false); }} />)}</Menu>
        <Button onPress={() => setCreating((x) => !x)}>{creating ? 'Cancel' : 'New plan'}</Button><Button onPress={() => nav.navigate('StudyToday')}>Today</Button></View>
      {creating && <Card style={{ margin: 12 }}><Card.Content style={{ gap: 8 }}>
        <Text variant="titleSmall">Curriculum</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(curricula.data ?? []).map((c) => <Chip key={c.id} selected={(f.curriculumId || curricula.data?.[0]?.id) === c.id} onPress={() => setF({ ...f, curriculumId: c.id })}>{c.title}</Chip>)}</View>
        <Text variant="titleSmall">How far ahead</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{HORIZONS.map(([v, l]) => <Chip key={v} selected={f.horizon === v} onPress={() => setF({ ...f, horizon: v })}>{l}</Chip>)}</View>
        <Text variant="titleSmall">Pace</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(scen.data ?? []).map((s) => <Chip key={s.id} selected={f.scenario === s.id} onPress={() => setF({ ...f, scenario: s.id })}>{s.label}</Chip>)}</View>
        <Text variant="bodySmall">{scen.data?.find((s) => s.id === f.scenario)?.blurb}</Text>
        {f.scenario === 'custom' && num('customFactor', 'Share of your study time to plan (%)')}
        {num('weekdayMinutes', 'Study minutes on a weekday')}{num('weekendMinutes', 'Study minutes on a weekend day')}
        <DateField label="Exam date (optional)" value={f.examDate} onChange={(v) => setF({ ...f, examDate: v })} /><DateField label="Start date (optional)" value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} />
        {f.horizon === 'custom' && <DateField label="End date" value={f.endDate} onChange={(v) => setF({ ...f, endDate: v })} />}
        <Text variant="titleSmall">Rest days</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{DAYS.map(([v, l]) => <Chip key={v} selected={f.restDays.includes(v)} onPress={() => setF({ ...f, restDays: f.restDays.includes(v) ? f.restDays.filter((x) => x !== v) : [...f.restDays, v] })}>{l}</Chip>)}</View>
        <Button mode="contained" onPress={create}>Create plan</Button></Card.Content></Card>}
      {d ? <>
        <View style={{ padding: 12, gap: 6 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}><Chip compact>{scen.data?.find((s) => s.id === d.scenario)?.label ?? d.scenario}</Chip><Chip compact>version {d.version}</Chip></View>
          <Text>{nice(d.start_date)} to {nice(d.end_date)}{d.exam_date ? `, exam ${nice(d.exam_date)}` : ''}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Button mode="contained" compact onPress={() => { setProp(null); setRp(true); }}>Things changed</Button><Button mode="outlined" compact onPress={toCal}>Add next 14 days to my calendar</Button><Button compact onPress={rmCal}>Remove from calendar</Button><Button compact textColor="#B91C1C" onPress={del}>Delete</Button></View>
        </View>
        {d.coverage !== null && d.coverage < 1 && <Card style={{ marginHorizontal: 12 }}><Card.Content><Text variant="titleSmall">This pace does not fit every topic</Text><Text>About {Math.round(d.coverage * 100)}% of the topics that need learning are scheduled. Raise your daily minutes, move the end date, or use "Things changed". Nothing was squeezed in.</Text></Card.Content></Card>}
        <Text style={{ margin: 12 }}>Progress: {d.progress.done} of {d.progress.total} planned minutes done.</Text>
        {[...byDay.entries()].map(([day, its]) => <Card key={day} style={{ marginHorizontal: 12, marginVertical: 4 }}><Card.Content>
          <Text variant="titleSmall">{nice(day)}</Text>
          {its.map((i) => <View key={i.id} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
            <Checkbox.Item style={{ flex: 1 }} position="leading" labelStyle={{ textAlign: 'left' }} status={i.status === 'done' ? 'checked' : i.status === 'skipped' ? 'indeterminate' : 'unchecked'} disabled={i.status === 'missed'} onPress={() => mark(i.id, i.status === 'done' ? 'planned' : 'done')} label={`${KIND[i.kind] ?? i.kind}: ${i.title} (${i.minutes} min)${i.status === 'skipped' ? ' · skipped' : i.status === 'missed' ? ' · missed' : ''}`} />
            {i.status === 'planned' && <Button compact onPress={() => mark(i.id, 'skipped')}>Skip</Button>}{i.status === 'done' && <Button compact onPress={() => logTime(i.id)} accessibilityLabel={`Log time for ${i.title}`}>Log time</Button>}</View>)}
        </Card.Content></Card>)}
        {byDay.size === 0 && <Empty text="No sessions in the next two weeks. Rest days and blocked days stay empty on purpose." />}
        {d.roadmap.length > 0 && <Card style={{ margin: 12 }}><Card.Title title="Roadmap" /><Card.Content style={{ gap: 4 }}><Text variant="bodySmall">{d.roadmap_note}</Text>{d.roadmap.slice(0, 26).map((w) => <Text key={w.week_start}>{nice(w.week_start)} · {w.minutes} min · {w.topics.join(', ')}</Text>)}</Card.Content></Card>}
        {(versions.data ?? []).length > 1 && <Card style={{ margin: 12 }}><Card.Title title="Plan history" /><Card.Content>{versions.data!.map((v) => <Text key={v.version}>Version {v.version}: {v.summary}</Text>)}</Card.Content></Card>}
      </> : !creating ? <Empty text="Create a plan from a curriculum. Add one on the Curriculum screen first if you have not." /> : null}
      <Portal><Dialog visible={rp} onDismiss={() => setRp(false)} style={{ maxHeight: '88%' }}><Dialog.Title>Things changed</Dialog.Title><Dialog.ScrollArea><ScrollView contentContainerStyle={{ padding: 8, gap: 8 }} keyboardShouldPersistTaps="handled">
        <Text variant="titleSmall">What changed?</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{REASONS.map(([v, l]) => <Chip key={v} selected={reason === v} onPress={() => setReason(v)}>{l}</Chip>)}</View>
        {reason === 'unavailable' && <TextInput mode="outlined" label="Days you are unavailable (2027-01-05, separated by commas)" value={blocked} onChangeText={setBlocked} />}
        {reason === 'exam_moved' && <DateField label="New exam date" value={newExam} onChange={setNewExam} />}
        <Button mode="contained" onPress={() => replan(false)}>Show me the changes</Button>
        {prop && <View style={{ gap: 6 }} accessibilityLiveRegion="polite"><Card><Card.Content><Text variant="titleSmall">Proposed change (nothing has changed yet)</Text>{prop.explanation.map((x) => <Text key={x}>• {x}</Text>)}</Card.Content></Card>
          <Text>{prop.kept} sessions stay, {prop.removed} move or go, {prop.added} are new. Planned minutes: {prop.minutes_before} to {prop.minutes_after}.</Text>
          {prop.warning ? <Text>{prop.warning} {prop.unscheduled_topics.length > 0 ? `Not scheduled: ${prop.unscheduled_topics.join(', ')}.` : ''}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" onPress={() => replan(true)}>Use this plan</Button><Button onPress={() => setRp(false)}>Keep my current plan</Button></View></View>}
      </ScrollView></Dialog.ScrollArea><Dialog.Actions><Button onPress={() => setRp(false)}>Close</Button></Dialog.Actions></Dialog></Portal>
    </OnlineScreen>
  );
}
