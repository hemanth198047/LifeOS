import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { DateField } from '../../components/ui';
import { Banner, Button, Chip, HelperText, RadioButton, Switch, Text, TextInput, useTheme } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import Slider from '@react-native-community/slider';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Panel, useTokens } from '../../ui/kit';
import { HERO } from '../../ui/colors';
import { mix, MODES, THEMES, useExperience, guardianShown, type Prefs, type ThemeId } from '../../experience';

type Safety = { safe_mode: boolean; guardian_consent: boolean; allow_external_links: boolean; allow_group_study: boolean; session_nudge_minutes: number; locked: boolean; minor: boolean; note: string };
const Section = ({ title, children }: { title: string; children: React.ReactNode }) => { const k = useTokens(); return <Panel style={{ gap: 10 }}><Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>{title}</Text>{children}</Panel>; };
const EMOJI: Record<string, string> = { child: '🧒', teen: '🧑‍🎓', young_adult: '🎓', professional: '💼', lifelong: '📚' };

/** A parent or the server admin types their own sign-in to make this an adult account. */
function AdultConfirm() {
  const o = useOnline(); const { reload } = useExperience(); const [open, setOpen] = useState(false); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (!open) return <Button mode="outlined" onPress={() => setOpen(true)}>Ask a parent or admin to confirm 18 or over</Button>;
  const go = async () => { setBusy(true); setErr(null); try { await o.send('POST', '/me/age-group/confirm', { email: email.trim(), password }); setOpen(false); reload(); } catch (e: any) { setErr(e?.message ?? 'Could not confirm'); } finally { setPassword(''); setBusy(false); } };
  return (
    <View style={{ gap: 8 }}>
      <Text>Parent or server admin: enter your own email and password.</Text>
      <TextInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
      <TextInput label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
      {err ? <HelperText type="error" visible>{err}</HelperText> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}><Button onPress={() => { setPassword(''); setOpen(false); }}>Cancel</Button><Button mode="contained" loading={busy} disabled={busy || !email || !password} onPress={go}>Confirm</Button></View>
    </View>
  );
}

/** Appearance and experience: same choices as web (style, age group, theme, text size, motion, focus, safety). */
export function AppearanceScreen() {
  const k = useTokens(); const { prefs, save, scheme, setScheme } = useExperience(); const t = useTheme(); const [msg, setMsg] = useState<string | null>(null); const [size, setSize] = useState(prefs.text_scale);
  const nav = useNavigation<any>(); const safety = useGet<Safety>('/me/safety'); const { act, banner } = useAct(); const s = safety.data;
  const set = async (patch: Partial<Prefs>) => { const e = await save(patch); if (e) setMsg(e); };
  const setSafety = async (b: Partial<Safety>) => { const r = await act<Safety>('PUT', '/me/safety', b); if (r) safety.setData(r); };
  const changeMode = (m: string) => { const mm = MODES[m as keyof typeof MODES]; setSize(mm.scale); set({ experience_mode: m as Prefs['experience_mode'], theme: mm.theme, text_scale: mm.scale }); };
  const changeAge = (a: string) => set({ age_group: a as Prefs['age_group'], ...(a !== 'adult' && prefs.experience_mode === 'professional' ? { experience_mode: 'teen', theme: MODES.teen.theme, text_scale: 100 } : {}) });
  return (
    <OnlineScreen title="Appearance and experience">
      <Banner visible={!!msg} actions={[{ label: 'OK', onPress: () => setMsg(null) }]}>{msg}</Banner>{banner}
      <Text style={{ margin: 12 }}>Pick how Livoriyo looks and feels. Your age group does not limit what you can do; a style is just a starting point.</Text>
      <Section title="Light or dark">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['light', 'Light', 'white-balance-sunny'], ['dark', 'Dark', 'weather-night'], ['system', 'Match phone', 'cellphone'], ['time', 'By time', 'clock-outline']] as const).map(([v, l, ic]) => { const on = v === 'time' ? prefs.day_night : !prefs.day_night && scheme === v; return (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={l} onPress={() => { if (v === 'time') { set({ day_night: true }); return; } setScheme(v); if (prefs.day_night) set({ day_night: false }); }}
              style={{ width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: on ? k.primary : k.soft(0.08) }}>
              <MaterialCommunityIcons name={ic} size={20} color={on ? (k.dark ? '#111827' : '#fff') : k.ink} /><Text style={{ fontWeight: '700', color: on ? (k.dark ? '#111827' : '#fff') : k.ink }}>{l}</Text></Pressable>); })}
        </View>
        <Text style={{ color: k.muted, fontSize: 12.5 }}>"By time" is dark from 7 pm to 6 am.</Text>
      </Section>
      <Section title="Color theme">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {(Object.entries(THEMES) as [ThemeId, (typeof THEMES)[ThemeId]][]).map(([id, th]) => { const on = prefs.theme === id; const hero = id === 'professional' ? [...HERO] : [th.primary, th.accent]; return (
            <Pressable key={id} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${th.label} theme. ${th.blurb}`} onPress={() => set({ theme: id })}
              style={{ width: '30%', flexGrow: 1, borderRadius: 16, borderWidth: on ? 3 : 1, borderColor: on ? k.primary : k.line, overflow: 'hidden', backgroundColor: k.dark ? '#1B1C2B' : mix('#FFFFFF', th.primary, 0.05) }}>
              <LinearGradient colors={hero as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ height: 38, alignItems: 'flex-end', padding: 5 }}>{on ? <MaterialCommunityIcons name="check-circle" size={20} color="#fff" /> : null}</LinearGradient>
              <View style={{ padding: 7, gap: 4 }}>
                <View style={{ height: 8, width: '80%', borderRadius: 4, backgroundColor: mix(k.dark ? '#1B1C2B' : '#FFFFFF', th.primary, 0.28) }} />
                <View style={{ height: 8, width: '55%', borderRadius: 4, backgroundColor: mix(k.dark ? '#1B1C2B' : '#FFFFFF', th.accent, 0.28) }} />
                <Text numberOfLines={1} style={{ fontSize: 11.5, fontWeight: on ? '800' : '600', color: k.ink }}>{th.label}</Text>
              </View></Pressable>); })}
        </View>
        <Text style={{ color: k.muted, fontSize: 12.5 }}>{THEMES[prefs.theme].blurb}</Text>
      </Section>
      <Section title="Style">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {Object.entries(MODES).map(([v, m]) => { const on = prefs.experience_mode === v; return (
            <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${m.label}. ${m.blurb}`} onPress={() => changeMode(v)} style={{ width: '47.5%', flexGrow: 1, padding: 12, borderRadius: 18, borderWidth: 2, borderColor: on ? k.primary : k.line, backgroundColor: on ? k.soft(0.12) : 'transparent', gap: 2 }}>
              <Text style={{ fontSize: 24 }}>{EMOJI[v] ?? '✨'}</Text><Text style={{ fontWeight: '800', color: k.ink, fontSize: 14 }}>{m.label.replace(/ \(.*\)/, '')}</Text><Text style={{ color: k.muted, fontSize: 11.5 }}>{m.blurb}</Text>
              {on ? <MaterialCommunityIcons name="check-circle" size={20} color={k.primary} style={{ position: 'absolute', top: 8, right: 8 }} /> : null}</Pressable>); })}
        </View>
        <Text style={{ fontWeight: '700', color: k.ink }}>Age group (self-declared, not verified)</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>{[['under13', 'Under 13'], ['teen', '13 to 17'], ['adult', '18 or over']].map(([v, l]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ selected: prefs.age_group === v }} onPress={() => changeAge(v)} style={{ flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: prefs.age_group === v ? k.primary : k.soft(0.1) }}><Text style={{ fontWeight: '700', color: prefs.age_group === v ? '#fff' : k.ink, fontSize: 13 }}>{l}</Text></Pressable>)}</View>
        {prefs.age_group !== 'adult' && <HelperText type="info" visible>Safe mode is on for your age group. It cannot be switched off from this account.</HelperText>}
        {prefs.age_group !== 'adult' && <AdultConfirm />}
      </Section>
      <Section title="Text and visuals">
        <Text style={{ fontWeight: '700', color: k.ink }}>Text size ({size}%)</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Text style={{ fontSize: 12, color: k.muted }}>A</Text>
          <Slider style={{ flex: 1 }} minimumValue={80} maximumValue={150} step={5} value={size} onValueChange={setSize} onSlidingComplete={(v) => set({ text_scale: v })} minimumTrackTintColor={k.primary} thumbTintColor={k.primary} accessibilityLabel="Text size" /><Text style={{ fontSize: 20, color: k.muted }}>A</Text></View>
      </Section>
      <Section title="Motion and focus">
        <RadioButton.Group value={prefs.motion} onValueChange={(v) => set({ motion: v as Prefs['motion'] })}>
          <RadioButton.Item value="auto" label="Follow my phone's setting (recommended)" /><RadioButton.Item value="full" label="Full" /><RadioButton.Item value="reduced" label="Reduced (fades only)" /><RadioButton.Item value="off" label="Off" />
        </RadioButton.Group>
        <Text>Animation intensity: {['', 'Gentle', 'Normal', 'Lively'][prefs.intensity]}</Text>
        <Slider minimumTrackTintColor={k.primary} thumbTintColor={k.primary} minimumValue={1} maximumValue={3} step={1} value={prefs.intensity} onSlidingComplete={(v) => set({ intensity: v })} accessibilityLabel="Animation intensity" />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={prefs.focus_mode} onValueChange={(v) => set({ focus_mode: v })} accessibilityLabel="Distraction-free mode" /><Text style={{ flex: 1 }}>Distraction-free mode: no decorative animation or celebrations.</Text></View>
      </Section>
      <Section title="Family accounts">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={!!prefs.guardian_visible || prefs.age_group !== 'adult'} disabled={prefs.age_group !== 'adult' || !!prefs.guardian_linked} onValueChange={(v) => set({ family_controls: v })} accessibilityLabel="Parent and child accounts (optional)" /><Text style={{ flex: 1 }}>Parent and child accounts (optional)</Text></View>
        <Text style={{ color: k.muted, fontSize: 12.5 }}>{prefs.age_group !== 'adult' ? 'Always available for under-18 accounts.' : prefs.guardian_linked ? 'On because this account is linked to another one. Remove the link first to hide it.' : 'Link a parent and a child account to set limits and share a weekly summary. Leave this off if you do not need it.'}</Text>
        {guardianShown(prefs) && <Button mode="outlined" onPress={() => nav.navigate('GuardianM')}>Open guardians and safety</Button>}
      </Section>
      <Section title="Safety">
        {s?.safe_mode && <Chip icon="shield-check">Safe mode on</Chip>}
        {s && <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={s.safe_mode} disabled={s.locked} onValueChange={(v) => setSafety({ safe_mode: v })} accessibilityLabel="Safe mode" /><Text style={{ flex: 1 }}>Safe mode: AI stays on local or no-training providers. Always on for under-18 age groups.</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={s.allow_external_links} disabled={s.locked} onValueChange={(v) => setSafety({ allow_external_links: v })} accessibilityLabel="Allow links to outside websites" /><Text style={{ flex: 1 }}>Allow links to outside websites</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Switch value={s.allow_group_study} disabled={s.locked} onValueChange={(v) => setSafety({ allow_group_study: v })} accessibilityLabel="Allow group study" /><Text style={{ flex: 1 }}>Allow group study</Text></View>
          <TextInput mode="outlined" label="Gentle break reminder (minutes, 0 = off)" keyboardType="number-pad" defaultValue={String(s.session_nudge_minutes)} onEndEditing={(e) => { const n = parseInt(e.nativeEvent.text, 10); if (!isNaN(n)) setSafety({ session_nudge_minutes: Math.max(0, Math.min(240, n)) }); }} />
          <Text variant="bodySmall">{s.note}</Text></>}
      </Section>
    </OnlineScreen>
  );
}

/* ---------------- Learner profile ---------------- */
type Exam = { name: string; date: string };
type LP = { grade?: string; standard?: string; class_name?: string; board?: string; country?: string; curriculum?: string; academic_year?: string; explanation_language?: string; goals?: string; notes?: string; weekly_study_minutes?: number | null; subjects?: string[]; languages?: string[]; preferred_activities?: string[]; accessibility?: string[]; exams?: Exam[] };
const BOARDS = ['CBSE', 'ICSE', 'ISC', 'State board (India)', 'Cambridge (IGCSE/A-Level)', 'International Baccalaureate', 'GCSE / A-Level (UK)', 'US K-12', 'University', 'Professional certification', 'Homeschooling', 'Self-directed', 'Custom'];
const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function LearnerProfileScreen() {
  const q = useGet<LP>('/me/learner-profile'); const { act, banner } = useAct(); const [f, setF] = useState<LP>({}); const [tags, setTags] = useState<Record<string, string>>({}); const [loaded, setLoaded] = useState(false);
  React.useEffect(() => { if (q.data && !loaded) { setLoaded(true); setF(q.data); setTags({ subjects: (q.data.subjects ?? []).join(', '), languages: (q.data.languages ?? []).join(', '), preferred_activities: (q.data.preferred_activities ?? []).join(', '), accessibility: (q.data.accessibility ?? []).join(', ') }); } }, [q.data, loaded]);
  const txt = (k: keyof LP, label: string, ph?: string) => <TextInput mode="outlined" label={label} placeholder={ph} value={(f[k] as string) ?? ''} onChangeText={(v) => setF({ ...f, [k]: v })} />;
  const tg = (k: string, label: string, hint?: string) => <TextInput mode="outlined" label={`${label} (comma separated)`} placeholder={hint} value={tags[k] ?? ''} onChangeText={(v) => setTags({ ...tags, [k]: v })} />;
  const exams = f.exams ?? [];
  const save = async () => { const body = { ...f, subjects: list(tags.subjects ?? ''), languages: list(tags.languages ?? ''), preferred_activities: list(tags.preferred_activities ?? ''), accessibility: list(tags.accessibility ?? ''), exams: exams.filter((e) => e.name || e.date), weekly_study_minutes: f.weekly_study_minutes ?? null }; const r = await act<LP>('PUT', '/me/learner-profile', body, 'Learner profile saved'); if (r) setF(r); };
  const del = () => Alert.alert('Delete profile', 'Delete your learner profile? This removes everything on this page and cannot be undone.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { const r = await act('DELETE', '/me/learner-profile', undefined, 'Learner profile deleted'); if (r) { setF({}); setTags({}); } } }]);
  return (
    <OnlineScreen title="Learner profile">{banner}
      <Text style={{ margin: 12 }}>Tell Livoriyo what and how you study so plans and explanations fit you. Every field is optional. This stays in your account, is never used for advertising, and you can delete it any time. Nothing here labels you as strong or weak.</Text>
      <Section title="School or course">
        <Text variant="titleSmall">Board or system</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{BOARDS.map((b) => <Chip key={b} selected={f.board === b} onPress={() => setF({ ...f, board: f.board === b ? '' : b })}>{b}</Chip>)}</View>
        {txt('country', 'Country')}{txt('grade', 'Grade or year', 'e.g. 8')}{txt('standard', 'Standard / level')}{txt('class_name', 'Class or section')}{txt('academic_year', 'Academic year', '2026-27')}{txt('curriculum', 'Curriculum or syllabus', 'e.g. NCERT')}{tg('subjects', 'Subjects')}
      </Section>
      <Section title="Languages and accessibility">{tg('languages', 'Languages I know')}{txt('explanation_language', 'Preferred language for explanations')}{tg('accessibility', 'Accessibility needs', 'larger text, dyslexia-friendly, screen reader')}</Section>
      <Section title="Goals and time">
        <TextInput mode="outlined" label="Learning goals" multiline value={f.goals ?? ''} onChangeText={(v) => setF({ ...f, goals: v })} />
        <TextInput mode="outlined" label="Study time per week (minutes)" keyboardType="number-pad" value={f.weekly_study_minutes == null ? '' : String(f.weekly_study_minutes)} onChangeText={(v) => setF({ ...f, weekly_study_minutes: v === '' ? null : Math.min(10080, parseInt(v, 10) || 0) })} />
        {tg('preferred_activities', 'Ways I like to learn', 'reading, videos, practice questions, games')}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Text variant="titleSmall">Upcoming exams</Text><Button compact icon="plus" onPress={() => setF({ ...f, exams: [...exams, { name: '', date: '' }] })}>Add exam</Button></View>
        {exams.map((e, i) => <View key={i} style={{ gap: 4 }}><TextInput mode="outlined" dense label="Exam name" placeholder="JEE Main, Unit test..." value={e.name} onChangeText={(v) => setF({ ...f, exams: exams.map((x, j) => (j === i ? { ...x, name: v } : x)) })} />
          <DateField label="Date" value={e.date || null} onChange={(v) => setF({ ...f, exams: exams.map((x, j) => (j === i ? { ...x, date: v ?? '' } : x)) })} /><Button compact textColor="#B91C1C" onPress={() => setF({ ...f, exams: exams.filter((_, j) => j !== i) })}>Remove exam</Button></View>)}
        <TextInput mode="outlined" label="Anything else" multiline value={f.notes ?? ''} onChangeText={(v) => setF({ ...f, notes: v })} />
      </Section>
      <View style={{ flexDirection: 'row', gap: 8, margin: 12 }}><Button mode="contained" onPress={save}>Save profile</Button><Button textColor="#B91C1C" onPress={del}>Delete my profile</Button></View>
    </OnlineScreen>
  );
}
