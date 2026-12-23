import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '../../ui/paper';
import { useTokens } from '../../ui/kit';

/** Health home (coloured tiles) and the one-row switch used inside each section. */
export type Section = 'today' | 'log' | 'fitness' | 'food' | 'mind' | 'care' | 'insights' | 'me';
export const SECTIONS: Record<Section, { title: string; blurb: string; icon: string; hue: string }> = {
  today: { title: 'Today', blurb: 'Score, goals and medicines', icon: 'white-balance-sunny', hue: '#5537cf' },
  log: { title: 'Log', blurb: 'Water, sleep, symptoms', icon: 'plus-circle-outline', hue: '#6D4AE0' },
  fitness: { title: 'Fitness', blurb: 'Workouts, recovery', icon: 'dumbbell', hue: '#D2541B' },
  food: { title: 'Food', blurb: 'Meals, search, plan', icon: 'silverware-fork-knife', hue: '#128A55' },
  mind: { title: 'Mind', blurb: 'Breathing, calm', icon: 'meditation', hue: '#1873BF' },
  care: { title: 'Care', blurb: 'Medicines, visits, sharing', icon: 'medical-bag', hue: '#CC2F6B' },
  insights: { title: 'Insights', blurb: 'Trends, plan, coach', icon: 'chart-line', hue: '#A86E00' },
  me: { title: 'Profile and emergency card', blurb: 'Your details, export, delete', icon: 'card-account-details-outline', hue: '#4F7A9E' },
};
const TILES: Section[] = ['log', 'fitness', 'food', 'mind', 'care', 'insights'];

export function Switcher<T extends string>({ value, onChange, items, hue }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[]; hue?: string }) {
  const k = useTokens(); const h = hue ?? k.primary;
  return (<ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" style={{ flexGrow: 0, marginVertical: 8 }} contentContainerStyle={{ paddingHorizontal: 14 }}>
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: k.tint(h, 0.12) }}>
      {items.map((it) => { const on = it.value === value; return (
        <Pressable key={it.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.value)}
          style={{ minHeight: 44, minWidth: 72, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, borderRadius: 14, backgroundColor: on ? h : 'transparent' }}>
          <Text style={{ fontWeight: '800', fontSize: 13, color: on ? '#fff' : k.ink }}>{it.label}</Text>
        </Pressable>); })}
    </View>
  </ScrollView>);
}

export function SectionTitle({ section, onBack }: { section: Section; onBack: () => void }) {
  const k = useTokens(); const s = SECTIONS[section];
  return (<Pressable accessibilityRole="button" accessibilityLabel={`${s.title}. Back to all Health sections`} onPress={onBack}
    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginTop: 4, padding: 12, borderRadius: 20, backgroundColor: k.tint(s.hue, 0.14) }}>
    <MaterialCommunityIcons name="chevron-left" size={24} color={k.ink} />
    <MaterialCommunityIcons name={s.icon as any} size={22} color={s.hue} />
    <Text style={{ flex: 1, fontSize: 18, fontWeight: '800', color: k.ink }}>{s.title}</Text>
    <Text style={{ fontSize: 12, color: k.muted }}>All sections</Text>
  </Pressable>);
}

const hm = (m: number) => `${Math.floor(m / 60)} h ${m % 60} min`;
export function HealthHome({ summary: s, open }: { summary: any; open: (s: Section) => void }) {
  const k = useTokens(); const score: number | null = s?.score?.value ?? null; const C = 2 * Math.PI * 40;
  const waiting = (s?.doses ?? []).filter((d: any) => !d.status).length;
  const line = { color: '#fff', fontSize: 13, fontWeight: '600' as const };
  return (<View style={{ paddingHorizontal: 14, gap: 12 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Today. Wellness score ${score ?? 'not yet available'}. Open details`} onPress={() => open('today')}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 18, padding: 18, borderRadius: 28, backgroundColor: '#5537cf' }}>
      <View style={{ width: 96, height: 96, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={96} height={96} viewBox="0 0 96 96" style={{ position: 'absolute' }}>
          <Circle cx={48} cy={48} r={40} fill="none" stroke="#7d66dd" strokeWidth={10} />
          {score != null && <Circle cx={48} cy={48} r={40} fill="none" stroke="#ffd166" strokeWidth={10} strokeLinecap="round" strokeDasharray={`${(C * Math.min(100, score)) / 100} ${C}`} transform="rotate(-90 48 48)" />}
        </Svg>
        <Text style={{ color: '#fff', fontSize: 28, fontWeight: '800' }}>{score ?? '–'}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>Today</Text>
        {s ? <>
          {s.goals.waterMl != null && <Text style={line}>Water {s.waterMl ?? 0} of {s.goals.waterMl} ml</Text>}
          <Text style={line}>Sleep {s.sleepMinutes == null ? 'not logged' : hm(Number(s.sleepMinutes))}</Text>
          <Text style={line}>Active {s.activeMinutes ?? 0} of {s.goals.activeMinutes} min</Text>
          {waiting > 0 && <Text style={line}>Medicines to record: {waiting}</Text>}
        </> : <Text style={line}>Loading…</Text>}
      </View>
    </Pressable>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {TILES.map((key) => { const t = SECTIONS[key]; return (
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${t.title}: ${t.blurb}`} onPress={() => open(key)}
          style={({ pressed }) => ({ width: '47%', flexGrow: 1, minHeight: 118, justifyContent: 'space-between', gap: 10, padding: 16, borderRadius: 24, backgroundColor: k.tint(t.hue, 0.16), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          <MaterialCommunityIcons name={t.icon as any} size={34} color={t.hue} />
          <View><Text style={{ fontSize: 17, fontWeight: '800', color: k.ink }}>{t.title}</Text><Text style={{ fontSize: 12, color: k.muted }}>{t.blurb}</Text></View>
        </Pressable>); })}
    </View>
    <Pressable accessibilityRole="button" onPress={() => open('me')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <MaterialCommunityIcons name={SECTIONS.me.icon as any} size={28} color={SECTIONS.me.hue} />
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '800', color: k.ink }}>{SECTIONS.me.title}</Text><Text style={{ fontSize: 12, color: k.muted }}>{SECTIONS.me.blurb}</Text></View>
      <MaterialCommunityIcons name="chevron-right" size={22} color={k.muted} />
    </Pressable>
  </View>);
}
