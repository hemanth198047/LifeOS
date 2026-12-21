import React, { useEffect, useRef, useState } from 'react';
import { voiceKind } from './voiceGender';
import { View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useIdleGaze } from './useIdleGaze';
import { buildPerson, describeLook, type Look } from './personAvatar';
import { Button, Checkbox, IconButton, Text, useTheme } from 'react-native-paper';
import { HeroShell } from './Home';
import { Card3D as Card } from './Card3D';
import { useAct } from '../online';
import { useNavigation } from '@react-navigation/native';
import { useGet } from '../online';
import { useExperience } from '../experience';
import { useSpeaker, type Viseme } from './voice';
import { secrets } from '../platform/secrets';
import { isVideo, useAvatars } from './avatarManifest';
import VideoAvatar from './VideoAvatar';

export type AvatarState = 'idle' | 'thinking' | 'speaking' | 'happy' | 'listening' | 'resting' | 'celebrating';
export type AvatarKind = 'orb' | 'star' | 'leaf' | 'cloud' | 'person';

/** Companion face: the same SVG shapes as web, drawn with react-native-svg. With motion off it is a still picture. */
export function CompanionAvatar({ kind = 'orb', state = 'idle', size = 64, label = 'AI companion', viseme, look, gaze }: { gaze?: { x: number; y: number } | null; look?: Look; kind?: AvatarKind; state?: AvatarState; size?: number; label?: string; viseme?: Viseme }) {
  const fill = useTheme().colors.primary; const { motion: mo } = useExperience(); const uid = 'pa' + React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const gz = useIdleGaze(kind === 'person' && mo !== 'off' && mo !== 'reduced' && state !== 'resting', gaze, state === 'speaking' || state === 'listening');
  const wanted = kind === 'person' && look?.model && look.model !== 'none' ? look.model : null; const { list, base } = useAvatars(); 
  const entry = wanted ? list?.find((e) => e.id === wanted) : undefined;
  if (wanted && list === null) return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#eee9ff' }} />;
  if (isVideo(entry)) return <View accessible accessibilityRole="image" accessibilityLabel={`${label}, ${state}. Animated character. Your companion is an AI.`}><VideoAvatar entry={entry} base={base} size={size} speaking={state === 'speaking'} motion={mo !== 'off' && mo !== 'reduced' && state !== 'resting'} /></View>;
  if (kind === 'person') return <View accessible accessibilityRole="image" accessibilityLabel={`${label}, ${state}. ${describeLook(look ?? {})}`} style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}><Svg width={size} height={size} viewBox="0 0 100 100">{buildPerson({ G, P: Path, El: Ellipse, C: Circle, R: Rect, Defs, LG: LinearGradient, RG: RadialGradient, Stop }, look, state, viseme, gz, uid)}</Svg></View>;
  const shape = kind === 'star' ? <Path d="M50 6l12 28 30 3-23 20 7 30-26-16-26 16 7-30L8 37l30-3z" fill={fill} />
    : kind === 'leaf' ? <Path d="M50 8C80 14 92 44 84 70 76 90 52 94 30 86 10 76 8 44 24 26 32 16 40 10 50 8z" fill={fill} />
    : kind === 'cloud' ? <Path d="M28 78a20 20 0 01-2-40 24 24 0 0146-6 22 22 0 0112 44z" fill={fill} />
    : <Circle cx="50" cy="50" r="42" fill={fill} />;
  const w = '#fff';
  const mouth = state === 'speaking' ? (viseme === 'open' ? <Ellipse cx="50" cy="66" rx="8" ry="7" fill={w} /> : viseme === 'wide' ? <Ellipse cx="50" cy="65" rx="12" ry="3.5" fill={w} /> : viseme === 'round' ? <Ellipse cx="50" cy="66" rx="5" ry="5.5" fill={w} /> : <Path d="M42 66h16" stroke={w} strokeWidth="4" strokeLinecap="round" />)
    : state === 'happy' || state === 'celebrating' ? <Path d="M38 62q12 16 24 0" stroke={w} strokeWidth="4" fill="none" strokeLinecap="round" />
    : state === 'thinking' ? <Path d="M42 67h16" stroke={w} strokeWidth="4" strokeLinecap="round" />
    : state === 'listening' ? <Ellipse cx="50" cy="66" rx="4" ry="3.5" fill={w} />
    : <Path d="M40 63q10 9 20 0" stroke={w} strokeWidth="4" fill="none" strokeLinecap="round" />;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${label}, ${state}`}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {state === 'listening' && <Circle cx="50" cy="50" r="46" fill="none" stroke={fill} strokeWidth="3" opacity={0.5} />}
        <G>{shape}
          {state === 'resting' ? <Path d="M30 47q7 6 14 0M56 47q7 6 14 0" stroke={w} strokeWidth="4" fill="none" strokeLinecap="round" /> : <><Ellipse cx="37" cy="46" rx="5" ry="6" fill={w} /><Ellipse cx="63" cy="46" rx="5" ry="6" fill={w} /><Circle cx={state === 'thinking' ? 39 : 37} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /><Circle cx={state === 'thinking' ? 65 : 63} cy={state === 'thinking' ? 43 : 47} r="2.6" fill="#1f2937" /></>}
          {mouth}</G>
      </Svg>
    </View>
  );
}

type Greeting = { speak: boolean; show: boolean; frequency: string; text: string; companion: string; avatar: AvatarKind; look?: Look; date: string; type: string };
/** One short greeting from the companion; dismissal remembered per day on this device. */
export function CompanionGreeting({ fallback = null }: { fallback?: React.ReactNode }) {
  const nav = useNavigation<any>(); const { prefs, mode, motion } = useExperience(); const g = useGet<Greeting>('/companion/greeting'); const prof = useGet<any>('/me/companion'); const sp = useSpeaker(); const auto = useRef(false);
  const [dismissed, setDismissed] = useState<boolean | null>(null); const d = g.data;
  useEffect(() => { if (d) secrets.get(`lifeos.greeting.${d.date}`).then((v) => setDismissed(v === '1' && d.frequency === 'daily')).catch(() => setDismissed(false)); }, [d?.date, d?.frequency]);   // eslint-disable-line react-hooks/exhaustive-deps
  const vo = { polite: true, voice: prof.data?.tts_voice, rate: prof.data?.tts_rate, pitch: prof.data?.tts_pitch, gender: voiceKind(prof.data), lipSync: motion !== 'off' };
  useEffect(() => { if (d?.show && d.speak && prof.data?.tts_enabled && dismissed === false && !auto.current) { auto.current = true; sp.speak(d.text, vo); } }, [d, prof.data, dismissed]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!d || !d.show || dismissed !== false) return <>{fallback}</>;
  const dismiss = () => { sp.stop(); setDismissed(true); secrets.set(`lifeos.greeting.${d.date}`, '1').catch(() => {}); };
  return (
    <HeroShell>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ borderRadius: 60, padding: 4, backgroundColor: 'rgba(255,255,255,0.7)' }}><CompanionAvatar look={d.look} kind={d.avatar} state={sp.speaking ? 'speaking' : prefs.focus_mode ? 'idle' : 'happy'} viseme={sp.speaking ? sp.viseme : undefined} size={mode === 'child' ? 104 : 88} label={d.companion} /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="labelMedium" style={{ opacity: 0.75 }}>{d.companion} · AI companion</Text>
          <Text variant={mode === 'child' ? 'titleLarge' : 'titleMedium'} style={{ fontWeight: '700' }}>{d.text}</Text>
        </View>
        <IconButton icon="close" size={18} accessibilityLabel="Dismiss greeting" onPress={dismiss} style={{ alignSelf: 'flex-start', margin: -6 }} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <Button mode="contained" icon="chat-processing-outline" style={{ flex: 1 }} onPress={() => nav.navigate('Companion')}>Talk to {d.companion}</Button>
        <Button mode="contained-tonal" icon={sp.speaking ? 'stop' : 'volume-high'} onPress={() => (sp.speaking ? sp.stop() : sp.speak(d.text, vo))}>{sp.speaking ? 'Stop' : 'Listen'}</Button>
      </View>
    </HeroShell>
  );
}

/** Calm, optional suggestions and one tip. Hidden when empty, switched off, or in quiet hours. */
export function NudgeCard({ showTip = true }: { showTip?: boolean }) {
  const nav = useNavigation<any>(); const n = useGet<{ nudges: { kind: string; text: string; path: string }[] }>('/nudges'); const t = useGet<{ tips: { id: string; text: string }[] }>('/tips');
  const nudges = n.data?.nudges ?? []; const tip = showTip ? t.data?.tips?.[0] : undefined; if (!nudges.length && !tip) return null;
  const go = (path: string) => { const m: Record<string, string> = { '/study-plan': 'StudyToday', '/library': 'LibraryM', '/insights': 'Insights', '/rooms': 'Rooms', '/games': 'Games', '/curriculum': 'Curriculum', '/companion': 'Companion', '/learning': 'Learning', '/focus': 'Focus', '/habits': 'HabitsPlus', '/goals': 'GoalsPlus', '/tasks': 'TasksPlus', '/wellbeing': 'Wellbeing' }; nav.navigate(m[path] ?? 'More'); };
  return (
    <Card style={{ margin: 12 }}><Card.Content style={{ gap: 6 }}>
      {nudges.map((x) => <Text key={x.kind}>{x.text} <Text style={{ textDecorationLine: 'underline' }} onPress={() => go(x.path)} accessibilityRole="link">Open</Text></Text>)}
      {tip && <Text variant="bodySmall">Tip: {tip.text}</Text>}
    </Card.Content></Card>
  );
}

type StudyIt = { id: string; title: string; minutes: number; kind: string; status: string; plan: string };
const SKIND: Record<string, string> = { learn: 'Learn', practice: 'Practise', revise: 'Revise', mock: 'Mock test' };
/** Today's study sessions from the active study plans (nothing is shown when there are none). */
export function StudyTodayCard() {
  const nav = useNavigation<any>(); const q = useGet<{ today: StudyIt[]; tomorrow: StudyIt[] }>('/me/study-plans/today'); const { act } = useAct(); const t = q.data?.today ?? []; if (!t.length) return null;
  const mark = async (id: string, status: string) => { await act('PATCH', `/me/study-plans/items/${id}`, { status }); q.reload(); };
  return (
    <Card style={{ margin: 12 }}><Card.Title title="Study today" right={() => <Button compact onPress={() => nav.navigate('StudyPlan')}>Open plan</Button>} /><Card.Content>
      {t.map((i) => <Checkbox.Item key={i.id} position="leading" labelStyle={{ textAlign: 'left' }} status={i.status === 'done' ? 'checked' : 'unchecked'} onPress={() => mark(i.id, i.status === 'done' ? 'planned' : 'done')} label={`${SKIND[i.kind] ?? i.kind}: ${i.title} (${i.minutes} min)`} />)}
      <Text variant="bodySmall">Missing a session is fine. Re-plan from the plan screen and nothing piles up.</Text></Card.Content></Card>
  );
}
