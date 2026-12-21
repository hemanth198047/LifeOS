import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { Button, Text } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { CompanionAvatar, type AvatarKind } from './parts';
import { useExperience, routeAllowed } from '../experience';
import { useGet } from '../online';
import { useSpeaker } from './voice';
import { voiceKind } from './voiceGender';
import { secrets } from '../platform/secrets';
import type { Look } from './personAvatar';

const INK = '#2b2350';
const WX: [number, string][] = [[0, '☀️'], [2, '🌤️'], [3, '☁️'], [48, '🌫️'], [57, '🌦️'], [67, '🌧️'], [77, '❄️'], [82, '🌧️'], [86, '🌨️'], [99, '⛈️']];
const wxIcon = (c: number) => (WX.find(([m]) => c <= m) ?? WX[WX.length - 1])[1];
/** Current weather from Open-Meteo (free, no key). Only the city name taken from the phone's time zone is sent; cached for 30 minutes. */
export function useWeather(): string | null {
  const [w, setW] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const raw = await secrets.get('lifeos.weather'); if (raw) { const c = JSON.parse(raw); if (Date.now() - c.at < 30 * 60000) { setW(c.text); return; } }
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; const ALIAS: Record<string, string> = { Calcutta: 'Kolkata', Saigon: 'Ho Chi Minh City', Katmandu: 'Kathmandu', Rangoon: 'Yangon' }; const c0 = (tz.split('/').pop() || '').replace(/_/g, ' '); const city = ALIAS[c0] ?? c0; if (!city) return;
        const us = /-US$|^en$/.test(Intl.DateTimeFormat().resolvedOptions().locale) && /America\//.test(tz);
        const geo = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`)).json(); const p = geo?.results?.[0]; if (!p) return;
        const r = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code&temperature_unit=${us ? 'fahrenheit' : 'celsius'}`)).json();
        const text = `${wxIcon(r.current.weather_code)} ${Math.round(r.current.temperature_2m)}°${us ? 'F' : 'C'}`;
        secrets.set('lifeos.weather', JSON.stringify({ at: Date.now(), text })).catch(() => {}); if (!off) setW(text);
      } catch { /* offline: no weather shown */ }
    })();
    return () => { off = true; };
  }, []);
  return w;
}
const hourWord = () => { const h = new Date().getHours(); return h < 5 ? 'Hello night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Hello night owl'; };
const dayLabel = () => new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** Springy press: shrinks a little under the finger and bounces back. */
export function Tap({ children, onPress, style, label, glow }: { children: React.ReactNode; onPress?: () => void; style?: any; label?: string; glow?: string }) {
  const { motion } = useExperience(); const v = useRef(new Animated.Value(1)).current; const [down, setDown] = useState(false);
  const to = (x: number) => { if (motion !== 'off') Animated.spring(v, { toValue: x, useNativeDriver: true, friction: 5, tension: 220 }).start(); };
  return (
    <Animated.View style={[{ transform: [{ scale: v }] }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={() => { setDown(true); to(0.95); }} onPressOut={() => { setDown(false); to(1); }}
        style={{ borderRadius: 24, borderWidth: glow ? 1.5 : 0, borderColor: glow && down ? glow : 'transparent' }}>{children}</Pressable>
    </Animated.View>
  );
}

/** Top bar: gradient "Lo" mark, product name, date pill, bell, and the greeting line. */
export function LandingHeader({ name, unread, onBell }: { name?: string; unread: boolean; onBell: () => void }) {
  const wx = useWeather();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LinearGradient colors={['#6366f1', '#a855f7', '#fb7185']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 17 }}>Lo</Text>
          </LinearGradient>
          <Text style={{ fontWeight: '800', fontSize: 22, color: INK }}>Today</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.75)', borderColor: 'rgba(99,102,241,0.18)', borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 6 }}>
            <MaterialCommunityIcons name="calendar-today" size={14} color="#6366f1" /><Text style={{ fontSize: 12, fontWeight: '700', color: INK }}>{dayLabel()}{wx ? ` • ${wx}` : ''}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notifications, you have new ones' : 'Notifications'} onPress={onBell} style={{ padding: 4 }}>
            <MaterialCommunityIcons name="bell-outline" size={26} color={INK} />
            {unread ? <View style={{ position: 'absolute', top: 5, right: 5, width: 10, height: 10, borderRadius: 5, backgroundColor: '#f43f5e', borderWidth: 2, borderColor: '#fff' }} /> : null}
          </Pressable>
        </View>
      </View>
      <Text style={{ fontSize: 22, fontWeight: '700', color: INK, marginTop: 14 }}>{hourWord()}{name ? `, ${name}` : ''}! 👋</Text>
    </View>
  );
}

type Greeting = { speak: boolean; show: boolean; frequency: string; text: string; companion: string; avatar: AvatarKind; look?: Look; date: string; type: string };
const CHIPS = [
  { icon: '💡', label: 'Plan evening', say: 'Let us plan your evening. Pick one thing that matters, then one small thing that feels good.', go: 'Planner' },
  { icon: '🎮', label: 'Play a game', say: 'Great choice! A short game wakes up your brain. Ready when you are.', go: 'Games' },
  { icon: '📝', label: 'Journal', say: 'A few honest lines can lighten the day. Write whatever comes to mind.', go: 'Journal' },
];

/** Purple companion card: avatar with sparkles, speech bubble that types out replies, talk / listen buttons and quick chips. */
export function CompanionHero({ allowed }: { allowed: (route: string) => boolean }) {
  const nav = useNavigation<any>(); const { prefs, mode, motion } = useExperience(); const g = useGet<Greeting>('/companion/greeting'); const prof = useGet<any>('/me/companion'); const sp = useSpeaker();
  const d = g.data; const name = d?.companion ?? 'Your companion'; const base = d?.text ?? 'Nothing urgent. What would you like to do today?';
  const [bubble, setBubble] = useState<string | null>(null); const [shown, setShown] = useState(''); const [open, setOpen] = useState(true); const [typing, setTyping] = useState(false);
  const text = bubble ?? base;
  useEffect(() => { // typing effect for chip replies; the first greeting appears at once
    if (bubble === null || motion === 'off') { setShown(text); setTyping(false); return; }
    setShown(''); setTyping(true); let i = 0; const t = setInterval(() => { i += 2; setShown(text.slice(0, i)); if (i >= text.length) { clearInterval(t); setTyping(false); } }, 28); return () => clearInterval(t);
  }, [text, bubble, motion]);
  const star = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (motion === 'off' || motion === 'reduced') return; const a = Animated.loop(Animated.sequence([Animated.timing(star, { toValue: 1, duration: 1800, useNativeDriver: true }), Animated.timing(star, { toValue: 0, duration: 1800, useNativeDriver: true })])); a.start(); return () => a.stop(); }, [motion, star]);
  useEffect(() => { secrets.get('lifeos.landing.hero').then((v) => { if (v === new Date().toDateString()) setOpen(false); }).catch(() => {}); }, []);
  const vo = { polite: true, voice: prof.data?.tts_voice, rate: prof.data?.tts_rate, pitch: prof.data?.tts_pitch, gender: voiceKind(prof.data), lipSync: motion !== 'off' };
  if (!open) return null;
  const chips = CHIPS.filter((c) => allowed(c.go));
  const sparkle = (left: number, top: number, d0: number) => <Animated.Text style={{ position: 'absolute', left, top, fontSize: 14, opacity: star.interpolate({ inputRange: [0, 1], outputRange: [0.25 + d0, 1 - d0] }), transform: [{ translateY: star.interpolate({ inputRange: [0, 1], outputRange: [2, -4] }) }] }}>✨</Animated.Text>;
  return (
    <LinearGradient colors={['#6366f1', '#9333ea', '#4f46e5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginHorizontal: 14, marginTop: 14, borderRadius: 28, padding: 16, overflow: 'hidden', shadowColor: '#4f46e5', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 6 }}>
      <View style={{ position: 'absolute', right: -40, top: -40, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(255,255,255,0.10)' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: 13 }}>{name} · AI Companion ✨</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide for today" onPress={() => { sp.stop(); setOpen(false); secrets.set('lifeos.landing.hero', new Date().toDateString()).catch(() => {}); }} hitSlop={10}><MaterialCommunityIcons name="close" size={18} color="rgba(255,255,255,0.85)" /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 }}>
        <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ borderRadius: 60, padding: 4, backgroundColor: 'rgba(255,255,255,0.85)', shadowColor: '#fff', shadowOpacity: 0.8, shadowRadius: 12, elevation: 4 }}>
            <CompanionAvatar look={d?.look} kind={d?.avatar ?? 'person'} state={sp.speaking ? 'speaking' : prefs.focus_mode ? 'idle' : 'happy'} viseme={undefined} size={mode === 'child' ? 96 : 84} label={name} />
          </View>
          {sparkle(-2, 2, 0)}{sparkle(78, 8, 0.2)}{sparkle(74, 76, 0.1)}
        </View>
        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 20, borderTopLeftRadius: 6, padding: 12, minHeight: 84, justifyContent: 'center' }}>
          <Text accessibilityLiveRegion="polite" style={{ color: INK, fontSize: mode === 'child' ? 17 : 14.5, fontWeight: '600', lineHeight: 21 }}>{shown}{typing ? ' ▍' : ''}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Tap style={{ flex: 1 }} label={`Talk to ${name}`} onPress={() => nav.navigate('Companion')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 24, paddingVertical: 12 }}>
            <MaterialCommunityIcons name="chat-processing" size={18} color="#4f46e5" /><Text style={{ color: '#4f46e5', fontWeight: '800' }} numberOfLines={1}>Talk to {name}</Text>
          </View>
        </Tap>
        <Tap label={sp.speaking ? 'Stop' : 'Listen'} onPress={() => (sp.speaking ? sp.stop() : sp.speak(text, vo))}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.22)', borderColor: 'rgba(255,255,255,0.5)', borderWidth: 1, borderRadius: 24, paddingVertical: 11, paddingHorizontal: 16 }}>
            <MaterialCommunityIcons name={sp.speaking ? 'stop' : 'waveform'} size={18} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700' }}>{sp.speaking ? 'Stop' : 'Listen'}</Text>
          </View>
        </Tap>
      </View>
      {chips.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {chips.map((c) => (
          <Tap key={c.label} label={c.label} onPress={() => setBubble(c.say)}>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 }}><Text style={{ color: '#fff', fontWeight: '600', fontSize: 12.5 }}>{c.icon} {c.label}</Text></View>
          </Tap>))}
        {bubble && chips.length ? <Pressable accessibilityRole="link" onPress={() => { const c = CHIPS.find((x) => x.say === bubble); if (c) nav.navigate(c.go); }} style={{ justifyContent: 'center', paddingHorizontal: 6 }}><Text style={{ color: '#fff', textDecorationLine: 'underline', fontSize: 12.5 }}>Open it</Text></Pressable> : null}
      </View> : null}
    </LinearGradient>
  );
}

/** "Your Day" widget: a ring with the percentage done and a quick add button. */
export function DayWidget({ done, total, onAdd }: { done: number; total: number; onAdd: () => void }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0; const R = 28; const C = 2 * Math.PI * R;
  const msg = !total ? 'Add a task or start a game to kickstart your day!' : done >= total ? 'Everything is done. Well done! ⭐' : done === 0 ? 'Start with one small step.' : 'Nice pace, keep going! 🚀';
  return (
    <View accessible accessibilityLabel={`Your day. ${done} of ${total} things done. ${msg}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 14, marginTop: 14, padding: 14, borderRadius: 22, backgroundColor: 'rgba(238,242,255,0.85)', borderWidth: 1, borderColor: 'rgba(199,210,254,0.7)' }}>
      <View style={{ alignItems: 'center', width: 78 }}>
        <View style={{ width: 66, height: 66, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={66} height={66} viewBox="0 0 66 66" style={{ position: 'absolute' }}>
            <Circle cx="33" cy="33" r={R} stroke="#e0e7ff" strokeWidth="7" fill="none" />
            <Circle cx="33" cy="33" r={R} stroke="#6366f1" strokeWidth="7" fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={`${C * (1 - pct / 100)}`} rotation="-90" origin="33, 33" />
          </Svg>
          <Text style={{ fontWeight: '800', color: INK, fontSize: 15 }}>{pct}%</Text>
        </View>
        <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#6366f1', marginTop: 2 }}>{pct === 0 ? 'Fresh Start! ✨' : pct >= 100 ? 'Perfect! 🌟' : 'Going well!'}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={{ fontWeight: '800', color: INK }}>Your Day • {done} of {total} things done</Text>
        <Text variant="bodySmall" style={{ color: '#4b5563' }}>{msg}</Text>
        <Button mode="outlined" compact icon="plus" onPress={onAdd} style={{ alignSelf: 'flex-start', marginTop: 4, borderColor: '#c7d2fe' }} textColor="#4f46e5">Add Task</Button>
      </View>
    </View>
  );
}

type G = { route: string; label: string; icon: string; bg: [string, string]; line: string; sub: string };
/** 3 x 3 pastel feature cards. Only the ones suitable for the person's age mode appear. */
export function FeatureGrid({ navigation, pending, habitsDone, habitsTotal }: { navigation: any; pending: number; habitsDone: number; habitsTotal: number }) {
  const { mode } = useExperience(); const child = mode === 'child';
  const all: G[] = [
    { route: 'Tasks', label: 'Tasks', icon: 'check-circle-outline', bg: ['#ecfdf5', '#d1fae5'], line: '#a7f3d0', sub: `${pending} pending` },
    { route: 'Games', label: 'Games', icon: 'gamepad-variant-outline', bg: ['#fff1f2', '#ffe4e6'], line: '#fecdd3', sub: 'Play now' },
    { route: 'StudyToday', label: 'Study', icon: 'book-open-page-variant-outline', bg: ['#eff6ff', '#dbeafe'], line: '#bfdbfe', sub: 'Learn' },
    { route: 'Habits', label: 'Habits', icon: 'fire', bg: ['#fff7ed', '#ffedd5'], line: '#fed7aa', sub: `${habitsDone} of ${habitsTotal} done` },
    { route: 'Notes', label: 'Notes', icon: 'note-edit-outline', bg: ['#fffbeb', '#fef3c7'], line: '#fde68a', sub: 'Quick draft' },
    { route: 'Focus', label: 'Focus', icon: 'timer-outline', bg: ['#f5f3ff', '#ede9fe'], line: '#ddd6fe', sub: '25m timer' },
    { route: 'Calendar', label: 'Calendar', icon: 'calendar-month-outline', bg: ['#ecfeff', '#cffafe'], line: '#a5f3fc', sub: dayLabel() },
    { route: 'Goals', label: 'Goals', icon: 'flag-checkered', bg: ['#fdf2f8', '#fce7f3'], line: '#fbcfe8', sub: 'Set targets' },
    { route: 'Companion', label: 'Chat', icon: 'chat-processing-outline', bg: ['#f0fdf4', '#dcfce7'], line: '#bbf7d0', sub: 'AI chat' },
  ];
  const items = all.filter((x) => ['Tasks', 'Habits', 'Notes', 'Companion'].includes(x.route) || routeAllowed(mode, x.route)).slice(0, child ? 6 : 9); const per = child ? 2 : 3;
  return (
    <View style={{ marginHorizontal: 14, marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {items.map((x) => (
        <Tap key={x.route} label={`${x.label}, ${x.sub}`} glow={x.line} style={{ width: `${100 / per - 3.2}%`, flexGrow: 1 }} onPress={() => navigation.navigate(x.route === 'Tasks' || x.route === 'Notes' || x.route === 'Habits' ? 'Tabs' : x.route, x.route === 'Tasks' || x.route === 'Notes' || x.route === 'Habits' ? { screen: x.route } : undefined)}>
          <LinearGradient colors={x.bg} style={{ borderRadius: 22, borderWidth: 1, borderColor: x.line, paddingVertical: child ? 20 : 14, alignItems: 'center', gap: 3, shadowColor: x.line, shadowOpacity: 0.6, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 2 }}>
            <MaterialCommunityIcons name={x.icon as any} size={child ? 38 : 28} color={INK} />
            <Text style={{ color: INK, fontWeight: '800', fontSize: child ? 16 : 14 }}>{x.label}</Text>
            <Text style={{ color: '#6b7280', fontSize: 11 }} numberOfLines={1}>{x.sub}</Text>
          </LinearGradient>
        </Tap>))}
    </View>
  );
}

/** Calm status card with a sleepy mascot when nothing is due. */
export function DueCard({ count, onNew }: { count: number; onNew: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 14, padding: 14, borderRadius: 22, backgroundColor: '#fffdf8', borderWidth: 1, borderColor: '#f3ead7' }}>
      <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: '#fff1dc', alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: 32 }}>{count ? '🐱' : '😴'}</Text></View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '800', color: INK, fontSize: 16 }}>{count ? `${count} due today or overdue` : 'All Caught Up! ✨'}</Text>
        <Text variant="bodySmall" style={{ color: '#6b7280' }}>{count ? 'Pick one and start small.' : 'Nothing due today. Enjoy the calm.'}</Text>
      </View>
      <Button mode="contained-tonal" compact icon="plus" onPress={onNew}>New</Button>
    </View>
  );
}

/** One gentle tip on a warm banner. */
export function TipBanner({ text }: { text?: string }) {
  return (
    <View accessible style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginHorizontal: 14, marginTop: 14, padding: 14, borderRadius: 20, backgroundColor: 'rgba(255,251,235,0.9)', borderWidth: 1, borderColor: 'rgba(253,230,138,0.7)' }}>
      <Text style={{ fontSize: 24 }}>💡</Text>
      <Text style={{ flex: 1, color: '#78350f' }}><Text style={{ fontWeight: '800', color: '#78350f' }}>Daily Tip: </Text>{text ?? 'Start with one small step instead of trying to finish everything at once.'}</Text>
    </View>
  );
}

/** Soft page background: lavender to cream. */
export function SoftBackground({ children }: { children: React.ReactNode }) {
  return <LinearGradient colors={['#f3efff', '#fdf2f8', '#fff8ee']} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>{children}</LinearGradient>;
}

/** "+ Capture" pill with the companion's avatar peeking over the top edge. */
export function CaptureFab({ onPress }: { onPress: () => void }) {
  const g = useGet<Greeting>('/companion/greeting'); const d = g.data; const { motion } = useExperience(); const b = useRef(new Animated.Value(0)).current;
  useEffect(() => { if (motion === 'off' || motion === 'reduced') return; const a = Animated.loop(Animated.sequence([Animated.timing(b, { toValue: 1, duration: 1400, useNativeDriver: true }), Animated.timing(b, { toValue: 0, duration: 1400, useNativeDriver: true })])); a.start(); return () => a.stop(); }, [motion, b]);
  return (
    <View style={{ position: 'absolute', right: 16, bottom: 16, alignItems: 'center' }} pointerEvents="box-none">
      <Animated.View pointerEvents="none" style={{ width: 60, height: 32, overflow: 'hidden', alignItems: 'center', marginBottom: -8, zIndex: 2, transform: [{ translateY: b.interpolate({ inputRange: [0, 1], outputRange: [3, -2] }) }] }}>
        <View style={{ borderRadius: 30, borderWidth: 3, borderColor: '#fff' }}><CompanionAvatar look={d?.look} kind={d?.avatar ?? 'person'} state="happy" size={56} label={d?.companion ?? 'Companion'} /></View>
      </Animated.View>
      <Tap label="Capture" onPress={onPress}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#e0e7ff', borderRadius: 26, paddingVertical: 14, paddingHorizontal: 22, elevation: 6, shadowColor: '#6366f1', shadowOpacity: 0.3, shadowRadius: 10 }}>
          <MaterialCommunityIcons name="plus" size={20} color="#4338ca" /><Text style={{ color: '#4338ca', fontWeight: '800' }}>Capture</Text>
        </View>
      </Tap>
    </View>
  );
}
