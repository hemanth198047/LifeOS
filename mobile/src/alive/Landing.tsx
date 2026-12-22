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
import { HUE } from '../ui/colors';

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

/** Top bar: the Livoriyo logo, a large greeting with date and weather, sync and notifications. */
export function LandingHeader({ name, unread, onBell, onSync, syncing }: { name?: string; unread: boolean; onBell: () => void; onSync?: () => void; syncing?: boolean }) {
  const wx = useWeather(); const k = useTokens();
  const round = { width: 40, height: 40, borderRadius: 20, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, alignItems: 'center' as const, justifyContent: 'center' as const };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10 }}>
      <Image accessibilityLabel="Livoriyo" source={require('../../assets/splash-icon.png')} style={{ width: 44, height: 44 }} resizeMode="contain" />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ fontSize: 19, lineHeight: 24, fontWeight: '800', color: k.ink }}>{hourWord()}{name ? `, ${name.split(' ')[0]}` : ''}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12.5, color: k.muted }}>{dayLabel()}{wx ? `  •  ${wx}` : ''}</Text>
      </View>
      {onSync ? <Pressable accessibilityRole="button" accessibilityLabel={syncing ? 'Syncing' : 'Sync now'} disabled={syncing} onPress={onSync} hitSlop={4} style={round}><MaterialCommunityIcons name={syncing ? 'cloud-sync-outline' : 'sync'} size={21} color={k.ink} /></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={unread ? 'Notifications, you have new ones' : 'Notifications'} onPress={onBell} hitSlop={4} style={round}>
        <MaterialCommunityIcons name="bell-outline" size={22} color={k.ink} />
        {unread ? <View style={{ position: 'absolute', top: 8, right: 9, width: 10, height: 10, borderRadius: 5, backgroundColor: '#E5484D', borderWidth: 2, borderColor: '#fff' }} /> : null}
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
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.24)', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon as any} size={19} color="#fff" /></Pressable>);
  return (
    <LinearGradient colors={k.hero as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginHorizontal: 16, marginTop: 12, borderRadius: 22, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, shadowColor: k.hero[0], shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 7 }, elevation: 5 }}>
      <CompanionAvatar look={d?.look} kind={d?.avatar ?? 'person'} state={sp.speaking ? 'speaking' : prefs.focus_mode ? 'idle' : 'happy'} viseme={undefined} size={66} label={name} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Talk to ${name}. ${text}`} onPress={() => nav.navigate('Companion')} style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: '#fff', fontWeight: '800', fontSize: 15 }}>{d?.companion ? `${d.companion} · AI` : 'AI Companion'}</Text>
        <Text numberOfLines={3} style={{ color: '#fff', fontSize: 13.5, lineHeight: 19, opacity: 0.96 }}>{text}</Text>
      </Pressable>
      <View style={{ gap: 6 }}>{btn('chat-processing', `Talk to ${name}`, () => nav.navigate('Companion'))}{btn(sp.speaking ? 'stop' : 'volume-high', sp.speaking ? 'Stop' : 'Listen', () => (sp.speaking ? sp.stop() : sp.speak(text, vo)))}</View>
    </LinearGradient>
  );
}

/** Today's progress: ring, count and the Capture button. */
export function DayWidget({ done, total, onAdd }: { done: number; total: number; onAdd: () => void }) {
  const k = useTokens(); const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0; const R = 23; const C = 2 * Math.PI * R;
  const msg = !total ? 'Capture a task or idea to start.' : done >= total ? 'All done. Well done!' : done === 0 ? 'Start with one small step.' : 'Nice pace, keep going!';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={56} height={56} viewBox="0 0 56 56" style={{ position: 'absolute' }}>
          <Circle cx="28" cy="28" r={R} stroke={k.soft(0.18)} strokeWidth="6" fill="none" />
          <Circle cx="28" cy="28" r={R} stroke={k.hero[2]} strokeWidth="6" fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={`${C * (1 - pct / 100)}`} rotation="-90" origin="28, 28" />
        </Svg>
        <Text style={{ fontWeight: '800', color: k.ink, fontSize: 13 }}>{pct}%</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontWeight: '800', fontSize: 15, color: k.ink }}>{total ? `${done} of ${total} done` : 'Your day'}</Text>
        <Text numberOfLines={2} style={{ color: k.muted, fontSize: 12.5 }}>{msg}</Text>
      </View>
      <Button mode="contained" compact icon="plus" onPress={onAdd}>Capture</Button>
    </View>
  );
}

/** Four coloured shortcuts. Children get the ones their mode allows. */
export function ShortcutRow({ navigation }: { navigation: any }) {
  const { mode } = useExperience(); const k = useTokens(); const child = mode === 'child';
  const all = [
    { route: 'Games', label: 'Games', icon: 'gamepad-variant', hue: HUE.games, childOnly: true },
    { route: 'Calendar', label: 'Calendar', icon: 'calendar-month', hue: HUE.calendar }, { route: 'Goals', label: 'Goals', icon: 'flag-checkered', hue: HUE.goals },
    { route: 'Focus', label: 'Focus', icon: 'timer', hue: HUE.focus }, { route: 'StudyToday', label: 'Study', icon: 'book-open-variant', hue: HUE.study },
  ];
  const items = all.filter((x) => (child || !x.childOnly) && routeAllowed(mode, x.route)).slice(0, 4);
  return (
    <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 16, marginTop: 12 }}>
      {items.map((x) => (
        <Pressable key={x.route} accessibilityRole="button" accessibilityLabel={x.label} onPress={() => navigation.navigate(x.route)}
          style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 6, paddingVertical: child ? 16 : 11, borderRadius: 18, backgroundColor: k.tint(x.hue, 0.1), transform: [{ scale: pressed ? 0.96 : 1 }] })}>
          <View style={{ width: child ? 48 : 40, height: child ? 48 : 40, borderRadius: 14, backgroundColor: x.hue, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={x.icon as any} size={child ? 28 : 23} color="#fff" /></View>
          <Text numberOfLines={1} style={{ color: k.ink, fontWeight: '700', fontSize: 12 }}>{x.label}</Text>
        </Pressable>))}
    </View>
  );
}

export type HomeTask = { id: string; title: string; hue: string; when: string; late: boolean };
const ROW = 66;
/** Today's tasks. Shows only as many as fit in the space left, so the home page does not need scrolling. */
export function TodayList({ items, empty, onOpen, onToggle, onAll }: { items: HomeTask[]; empty: string; onOpen: (id: string) => void; onToggle: (id: string) => void; onAll: () => void }) {
  const k = useTokens(); const [h, setH] = useState(0);
  const fit = h ? Math.max(1, Math.floor(h / ROW)) : 2; const shown = items.slice(0, fit);
  return (
    <View style={{ flex: 1, minHeight: ROW + 34, marginTop: 10, marginHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
        <Text accessibilityRole="header" style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>Today</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="See all tasks" onPress={onAll} hitSlop={10}><Text style={{ color: k.primary, fontWeight: '700', fontSize: 13 }}>{items.length > shown.length ? `See all ${items.length}` : 'See all'}</Text></Pressable>
      </View>
      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
        {shown.map((t) => (
          <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.title}, ${t.when}`} onPress={() => onOpen(t.id)}
            style={{ height: ROW - 8, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, overflow: 'hidden', paddingRight: 12 }}>
            <View style={{ width: 5, alignSelf: 'stretch', backgroundColor: t.hue }} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontWeight: '700', fontSize: 14.5, color: k.ink }}>{t.title}</Text>
              <Text numberOfLines={1} style={{ fontSize: 12, color: t.late ? '#D92D20' : k.muted }}>{t.when}</Text>
            </View>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Mark ${t.title} done`} hitSlop={10} onPress={() => onToggle(t.id)}
              style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.hue }} />
          </Pressable>))}
        {!items.length ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: k.tint(HUE.habits, 0.1) }}>
          <MaterialCommunityIcons name="white-balance-sunny" size={24} color={HUE.habits} /><Text numberOfLines={3} style={{ flex: 1, color: k.ink, fontSize: 13 }}>{empty}</Text></View> : null}
      </View>
    </View>
  );
}

/** Soft page background: lavender to cream. */
export function SoftBackground({ children }: { children: React.ReactNode }) {
  const k = useTokens();
  return <LinearGradient colors={(k.dark || k.flat ? ['transparent', 'transparent'] : [k.soft(0.09), k.soft(0.035), k.soft(0.035)]) as any} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>{children}</LinearGradient>;
}
