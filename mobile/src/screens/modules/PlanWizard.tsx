import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Button, Switch, Text, TextInput } from '../../ui/paper';
import { OnlineScreen, useAct } from '../../online';
import { DateField } from '../../components/ui';
import { Panel, Purpose, SectionTitle, TabPills, useTokens } from '../../ui/kit';
import { Icon3D, type Icon3DName } from '../../ui/icons3d';
import { addDays, today } from '../../core/util';
import { browserTz, toInstant } from '../../core/tz';

/** Ready-made starting points. Every field has a sensible default, so "Create my plan" works after one tap. */
const KINDS: { id: string; label: string; icon: Icon3DName; title: string; why: string; habit: string; phases: string[]; days: number }[] = [
  { id: 'exam', label: 'Exam or study', icon: 'study', title: 'Prepare for my exam', why: 'I want to feel calm and ready on exam day.', habit: 'Study session', phases: ['Gather material and set up', 'Learn the topics', 'Practise and revise', 'Mock test and final review'], days: 60 },
  { id: 'fitness', label: 'Fitness', icon: 'habits', title: 'Get fitter and stronger', why: 'I want more energy and to feel good in my body.', habit: 'Workout', phases: ['Start gently', 'Build the routine', 'Raise the effort', 'Check progress and set the next goal'], days: 90 },
  { id: 'skill', label: 'Learn a skill', icon: 'idea', title: 'Learn a new skill', why: 'I am curious and want to be able to do this.', habit: 'Practice', phases: ['Basics', 'Guided practice', 'Build something small', 'Share or show what I made'], days: 90 },
  { id: 'career', label: 'Career', icon: 'trophy', title: 'Move my career forward', why: 'I want work that fits me better.', habit: 'Career step', phases: ['Clarify what I want', 'Update profile and skills', 'Reach out and apply', 'Review and adjust'], days: 90 },
  { id: 'money', label: 'Save money', icon: 'money', title: 'Build my savings', why: 'I want a safety net and more choices.', habit: 'Money check-in', phases: ['Know my numbers', 'Cut one expense', 'Automate saving', 'Review and raise the target'], days: 120 },
  { id: 'custom', label: 'Something else', icon: 'goals', title: 'My goal', why: 'This matters to me because…', habit: 'Work on my goal', phases: ['Get started', 'Build momentum', 'Push through the middle', 'Finish and celebrate'], days: 90 },
];
const DAYS = [['MO', 'Mon'], ['TU', 'Tue'], ['WE', 'Wed'], ['TH', 'Thu'], ['FR', 'Fri'], ['SA', 'Sat'], ['SU', 'Sun']] as const;
const SLOTS = [['07:00', 'Morning'], ['15:00', 'Afternoon'], ['19:00', 'Evening']] as const;
const jsDay = (code: string) => (['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const).indexOf(code as any);

export function PlanWizardScreen() {
  const k = useTokens(); const nav = useNavigation<any>(); const { act, banner } = useAct();
  const [kind, setKind] = useState(KINDS[0]); const [title, setTitle] = useState(KINDS[0].title); const [why, setWhy] = useState(KINDS[0].why);
  const [end, setEnd] = useState<string | null>(addDays(today(), KINDS[0].days)); const [days, setDays] = useState<string[]>(['MO', 'TU', 'WE', 'TH', 'FR', 'SA']);
  const [time, setTime] = useState('19:00'); const [len, setLen] = useState(45); const [addCal, setAddCal] = useState(true); const [addHabit, setAddHabit] = useState(true); const [busy, setBusy] = useState(false); const [done, setDone] = useState<string | null>(null);
  const pick = (x: typeof KINDS[number]) => { setKind(x); setTitle(x.title); setWhy(x.why); setEnd(addDays(today(), x.days)); };
  const plan = useMemo(() => {
    const total = Math.max(7, Math.round((new Date((end ?? today()) + 'T12:00:00').getTime() - new Date(today() + 'T12:00:00').getTime()) / 86400000)); const weeks = Math.max(1, Math.ceil(total / 7));
    const sessions = weeks * days.length; const hours = Math.round((sessions * len) / 6) / 10;
    const step = total / kind.phases.length; const phases = kind.phases.map((p, i) => ({ title: p, due: addDays(today(), Math.round(step * (i + 1))) }));
    let first = today(); for (let n = 0; n < 8; n++) { const d = addDays(today(), n); if (days.includes((['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const)[new Date(d + 'T12:00:00').getDay()])) { first = d; break; } }
    return { total, weeks, sessions, hours, phases, first };
  }, [end, days, len, kind]);
  const toggle = (c: string) => setDays((d) => (d.includes(c) ? d.filter((x) => x !== c) : [...d, c]));
  const endTime = (t: string) => { const m = +t.slice(0, 2) * 60 + +t.slice(3) + len; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const create = async () => {
    setBusy(true);
    try {
      const g = await act('POST', '/goals', { title: title.trim(), horizon: plan.total > 200 ? 'annual' : 'quarterly', purpose: why.trim() || undefined, targetDate: end ?? undefined }); if (!g) return;
      for (const p of plan.phases) await act('POST', `/goals/${g.id}/milestones`, { title: p.title, dueDate: p.due });
      const tz = browserTz();
      if (addCal && days.length) await act('POST', '/events', { title: `${kind.habit}: ${title.trim()}`, allDay: false, tz, startAt: toInstant(plan.first, time, tz), endAt: toInstant(plan.first, endTime(time), tz), rrule: `FREQ=WEEKLY;BYDAY=${days.join(',')};COUNT=${plan.sessions}`, busy: true, reminders: [10], description: why.trim() || undefined });
      if (addHabit && days.length) { const h = await act('POST', '/habits', { name: `${kind.habit} (${title.trim().slice(0, 40)})`, measure: 'binary', target: 1, period: 'week', timesPerPeriod: days.length, direction: 'build' }); if (h?.id) await act('POST', `/goals/${g.id}/links`, { kind: 'habit', refId: h.id }); }
      setDone(g.id);
    } finally { setBusy(false); }
  };
  if (done) return (<OnlineScreen title="Your plan is ready">
    <Panel style={{ alignItems: 'center', gap: 8 }}><Icon3D name="trophy" size={72} /><Text style={{ fontSize: 20, fontWeight: '800', color: k.ink, textAlign: 'center' }}>Your plan is ready</Text>
      <Text style={{ color: k.muted, textAlign: 'center' }}>{plan.sessions} sessions, {plan.phases.length} milestones{addCal ? ', added to your Calendar' : ''}{addHabit ? ' and a habit to track them' : ''}.</Text>
      <Button mode="contained" icon="calendar-month" onPress={() => nav.navigate('Calendar')}>See it in my calendar</Button><Button mode="outlined" icon="flag-checkered" onPress={() => nav.navigate('GoalsPlus')}>Open my goal</Button></Panel></OnlineScreen>);
  return (<OnlineScreen title="Goal plan builder">{banner}
    <Purpose title="Tell me the goal, I build the plan" icon="map-marker-path" hue="#8b5cf6">Every answer already has a sensible default. Change only what you want, then tap Create. You get a goal with milestones, a weekly timetable in your calendar and a habit to tick off. This works without AI.</Purpose>
    <SectionTitle>1. What do you want to achieve?</SectionTitle>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 14 }}>{KINDS.map((x) => { const on = x.id === kind.id; return (
      <Pressable key={x.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => pick(x)} style={{ width: '31%', flexGrow: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 18, backgroundColor: on ? k.tint(k.primary, 0.2) : k.card, borderWidth: 2, borderColor: on ? k.primary : k.line }}>
        <Icon3D name={x.icon} size={40} /><Text style={{ fontWeight: '700', fontSize: 12.5, color: k.ink, marginTop: 4, textAlign: 'center' }}>{x.label}</Text></Pressable>); })}</View>
    <Panel><TextInput label="My goal" value={title} onChangeText={setTitle} /><TextInput label="Why it matters to me" value={why} onChangeText={setWhy} multiline style={{ marginTop: 8 }} /><DateField label="Finish by" value={end} onChange={setEnd} /></Panel>
    <SectionTitle>2. When can you work on it?</SectionTitle>
    <Panel>
      <Text style={{ color: k.muted, fontSize: 12.5, marginBottom: 6 }}>Days of the week</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{DAYS.map(([c, l]) => { const on = days.includes(c); return <Pressable key={c} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(c)} style={{ flexGrow: 1, minWidth: 44, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: on ? k.primary : k.card, borderWidth: 1, borderColor: on ? k.primary : k.line }}><Text style={{ fontWeight: '800', color: on ? '#fff' : k.ink, fontSize: 12.5 }}>{l}</Text></Pressable>; })}</View>
      <Text style={{ color: k.muted, fontSize: 12.5, marginVertical: 8 }}>Time of day</Text>
      <TabPills value={time} onChange={setTime} style={{ marginHorizontal: 0, marginVertical: 0 }} items={SLOTS.map(([v, l]) => ({ value: v, label: l }))} />
      <Text style={{ color: k.muted, fontSize: 12.5, marginVertical: 8 }}>How long each session</Text>
      <TabPills value={String(len)} onChange={(v) => setLen(+v)} style={{ marginHorizontal: 0, marginVertical: 0 }} items={[25, 45, 60, 90].map((m) => ({ value: String(m), label: `${m} min` }))} />
    </Panel>
    <SectionTitle>3. Your plan</SectionTitle>
    <Panel>
      <Text style={{ fontWeight: '800', color: k.ink }}>{plan.sessions} sessions over {plan.weeks} weeks, about {plan.hours} hours in total</Text>
      <Text style={{ color: k.muted, fontSize: 12.5, marginBottom: 8 }}>{days.length ? `${days.map((d) => DAYS.find((x) => x[0] === d)![1]).join(', ')} at ${time}, ${len} min. Rest on the other days.` : 'Pick at least one day.'}</Text>
      {plan.phases.map((p, i) => <View key={p.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}><View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: k.primary, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{i + 1}</Text></View><Text style={{ flex: 1, color: k.ink }}>{p.title}</Text><Text style={{ color: k.muted, fontSize: 12 }}>by {p.due}</Text></View>)}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}><Switch value={addCal} onValueChange={setAddCal} /><Text style={{ flex: 1, color: k.ink }}>Put the weekly timetable in my calendar</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={addHabit} onValueChange={setAddHabit} /><Text style={{ flex: 1, color: k.ink }}>Add a habit to tick off each session</Text></View>
    </Panel>
    <View style={{ margin: 14 }}><Button mode="contained" icon="check" loading={busy} disabled={busy || !title.trim() || !days.length} onPress={create}>Create my plan</Button></View>
  </OnlineScreen>);
}
