import { Icon3D, type Icon3DName } from '../ui/icons3d';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { Button, Text } from '../ui/paper';
import { useNavigation } from '@react-navigation/native';
import { CompanionAvatar, type AvatarKind } from './parts';
import { useExperience, routeAllowed } from '../experience';
import { useGet } from '../online';
import { useSpeaker } from './voice';
import { voiceKind } from './voiceGender';
import { secrets } from '../platform/secrets';
import type { Look } from './personAvatar';
import { useTokens } from '../ui/kit';
import { mix } from '../experience';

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

/** Top bar: the Livoriyo logo, greeting with date and weather, sync and notifications. */
export function LandingHeader({ name, unread, onBell, onSync, syncing }: { name?: string; unread: boolean; onBell: () => void; onSync?: () => void; syncing?: boolean }) {
  const wx = useWeather(); const k = useTokens();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 6 }}>
      <Image accessibilityLabel="Livoriyo" source={require('../../assets/splash-icon.png')} style={{ width: 46, height: 46 }} resizeMode="contain" />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 18, fontWeight: '800', color: k.ink }}>{hourWord()}{name ? `, ${name}` : ''}! 👋</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: k.muted }}>{dayLabel()}{wx ? ` • ${wx}` : ''}</Text>
      </View>
      {onSync ? <Pressable accessibilityRole="button" accessibilityLabel={syncing ? 'Syncing' : 'Sync now'} disabled={syncing} onPress={onSync} hitSlop={6} style={{ padding: 6 }}><MaterialCommunityIcons name={syncing ? 'sync' : 'cloud-sync-outline'} size={23} color={k.primary} /></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notifications, you have new ones' : 'Notifications'} onPress={onBell} hitSlop={6} style={{ padding: 6 }}>
        <MaterialCommunityIcons name="bell-outline" size={25} color={k.ink} />
        {unread ? <View style={{ position: 'absolute', top: 6, right: 6, width: 10, height: 10, borderRadius: 5, backgroundColor: '#f43f5e', borderWidth: 2, borderColor: '#fff' }} /> : null}
      </Pressable>
    </View>
  );
}

type Greeting = { speak: boolean; show: boolean; frequency: string; text: string; companion: string; avatar: AvatarKind; look?: Look; date: string; type: string };

/** Compact companion card: avatar, a short message, talk and listen. */
export function CompanionHero() {
  const k = useTokens(); const nav = useNavigation<any>(); const { prefs, motion } = useExperience(); const g = useGet<Greeting>('/companion/greeting'); const prof = useGet<any>('/me/companion'); const sp = useSpeaker();
  const d = g.data; const name = d?.companion ?? 'Your companion'; const text = d?.text ?? 'Nothing urgent. What would you like to do today?';
  const vo = { polite: true, voice: prof.data?.tts_voice, rate: prof.data?.tts_rate, pitch: prof.data?.tts_pitch, gender: voiceKind(prof.data), lipSync: motion !== 'off' };
  const btn = (icon: string, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon as any} size={19} color="#fff" /></Pressable>);
  return (
    <LinearGradient colors={[k.primary, mix(k.primary, k.accent, 0.55), mix(k.primary, '#000000', 0.18)] as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginHorizontal: 14, marginTop: 8, borderRadius: 22, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <CompanionAvatar look={d?.look} kind={d?.avatar ?? 'person'} state={sp.speaking ? 'speaking' : prefs.focus_mode ? 'idle' : 'happy'} viseme={undefined} size={58} label={name} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Talk to ${name}. ${text}`} onPress={() => nav.navigate('Companion')} style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{name} · AI Companion</Text>
        <Text numberOfLines={3} style={{ color: '#fff', fontSize: 13.5, lineHeight: 18 }}>{text}</Text>
      </Pressable>
      <View style={{ gap: 6 }}>{btn('chat-processing', `Talk to ${name}`, () => nav.navigate('Companion'))}{btn(sp.speaking ? 'stop' : 'volume-high', sp.speaking ? 'Stop' : 'Listen', () => (sp.speaking ? sp.stop() : sp.speak(text, vo)))}</View>
    </LinearGradient>
  );
}

/** "Your Day" strip: how much is done, and the Capture button. */
export function DayWidget({ done, total, onAdd }: { done: number; total: number; onAdd: () => void }) {
  const k = useTokens(); const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0; const R = 20; const C = 2 * Math.PI * R;
  const msg = !total ? 'Capture a task or idea to start.' : done >= total ? 'All done. Well done! ⭐' : done === 0 ? 'Start with one small step.' : 'Nice pace, keep going!';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginTop: 8, padding: 10, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={48} height={48} viewBox="0 0 48 48" style={{ position: 'absolute' }}>
          <Circle cx="24" cy="24" r={R} stroke={k.soft(0.2)} strokeWidth="5" fill="none" />
          <Circle cx="24" cy="24" r={R} stroke={k.primary} strokeWidth="5" fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={`${C * (1 - pct / 100)}`} rotation="-90" origin="24, 24" />
        </Svg>
        <Text style={{ fontWeight: '800', color: k.ink, fontSize: 12 }}>{pct}%</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontWeight: '800', color: k.ink }}>{done} of {total} done today</Text>
        <Text numberOfLines={2} style={{ color: k.muted, fontSize: 12 }}>{msg}</Text>
      </View>
      <Button mode="contained" compact icon="lightning-bolt" onPress={onAdd}>Capture</Button>
    </View>
  );
}

/** Feature cards that share whatever height is left, so the page fits without scrolling. */
export function FeatureGrid({ navigation, pending, habitsDone, habitsTotal }: { navigation: any; pending: number; habitsDone: number; habitsTotal: number }) {
  const { mode } = useExperience(); const child = mode === 'child'; const k = useTokens(); const [h, setH] = useState(0);
  const all: { route: string; label: string; hue: string; i3: Icon3DName; sub: string }[] = [
    { i3: 'tasks', route: 'Tasks', label: 'Tasks', hue: '#10b981', sub: `${pending} pending` }, { i3: 'games', route: 'Games', label: 'Games', hue: '#f43f5e', sub: 'Play now' },
    { i3: 'study', route: 'StudyToday', label: 'Study', hue: '#3b82f6', sub: 'Learn' }, { i3: 'habits', route: 'Habits', label: 'Habits', hue: '#f97316', sub: `${habitsDone} of ${habitsTotal} done` },
    { i3: 'notes', route: 'Notes', label: 'Notes', hue: '#eab308', sub: 'Quick draft' }, { i3: 'focus', route: 'Focus', label: 'Focus', hue: '#8b5cf6', sub: '25m timer' },
    { i3: 'calendar', route: 'Calendar', label: 'Calendar', hue: '#06b6d4', sub: dayLabel() }, { i3: 'goals', route: 'Goals', label: 'Goals', hue: '#ec4899', sub: 'Set targets' },
    { i3: 'chat', route: 'Companion', label: 'Chat', hue: '#22c55e', sub: 'AI chat' },
  ];
  const items = all.filter((x) => ['Tasks', 'Habits', 'Notes', 'Companion'].includes(x.route) || routeAllowed(mode, x.route)).slice(0, child ? 6 : 9); const per = child ? 2 : 3;
  const rows = Array.from({ length: Math.ceil(items.length / per) }, (_, i) => items.slice(i * per, i * per + per));
  const cell = h && rows.length ? h / rows.length : 90; const icon = Math.max(24, Math.min(child ? 62 : 52, Math.round(cell - 48)));
  const tab = (r: string) => r === 'Tasks' || r === 'Notes' || r === 'Habits';
  return (
    <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ flex: 1, minHeight: rows.length * 72, marginHorizontal: 14, marginTop: 8, gap: 8 }}>
      {rows.map((row, i) => (
        <View key={i} style={{ flex: 1, flexDirection: 'row', gap: 8 }}>
          {row.map((x) => (
            <Pressable key={x.route} accessibilityRole="button" accessibilityLabel={`${x.label}, ${x.sub}`} onPress={() => navigation.navigate(tab(x.route) ? 'Tabs' : x.route, tab(x.route) ? { screen: x.route } : undefined)}
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1, borderColor: k.line, backgroundColor: k.tint(x.hue, 0.14), transform: [{ scale: pressed ? 0.96 : 1 }] })}>
              <Icon3D name={x.i3} size={icon} />
              <Text numberOfLines={1} style={{ color: k.ink, fontWeight: '800', fontSize: child ? 15 : 13 }}>{x.label}</Text>
              {cell >= 82 ? <Text numberOfLines={1} style={{ color: k.muted, fontSize: 10.5 }}>{x.sub}</Text> : null}
            </Pressable>))}
        </View>))}
    </View>
  );
}

/** One line at the bottom for what needs attention (or a tip when nothing does). */
export function TodayLine({ icon, text, onPress }: { icon: string; text: string; onPress?: () => void }) {
  const k = useTokens();
  return (
    <Pressable accessibilityRole={onPress ? 'button' : 'text'} accessibilityLabel={text} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginVertical: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 16, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <Text style={{ fontSize: 18 }}>{icon}</Text><Text numberOfLines={2} style={{ flex: 1, color: k.ink, fontSize: 13 }}>{text}</Text>
      {onPress ? <MaterialCommunityIcons name="chevron-right" size={20} color={k.muted} /> : null}
    </Pressable>
  );
}

/** Soft page background: lavender to cream. */
export function SoftBackground({ children }: { children: React.ReactNode }) {
  const k = useTokens();
  return <LinearGradient colors={(k.dark || k.flat ? ['transparent', 'transparent'] : [k.soft(0.1), '#fdf2f8', '#fff8ee']) as any} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>{children}</LinearGradient>;
}
