import React from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ProgressBar, Text, useTheme } from 'react-native-paper';
import { mix, routeAllowed, useExperience } from '../experience';

const hourWord = () => { const h = new Date().getHours(); return h < 5 ? 'Hello night owl' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Hello night owl'; };

/** Friendly gradient header for the home screen; works offline (the companion greeting replaces the text when it is online). */
export function HeroShell({ children, title, sub }: { children?: React.ReactNode; title?: string; sub?: string }) {
  const t: any = useTheme(); const { mode } = useExperience(); const p: string = t.colors.primary; const a: string = t.colors.secondary ?? p;
  const colors = t.colors.flat ? [t.colors.elevation.level1, t.colors.elevation.level1] : t.dark ? [mix('#1b1c2a', p, 0.35), mix('#1b1c2a', a, 0.25)] : [mix('#ffffff', p, 0.22), mix('#ffffff', a, 0.20)];
  return (
    <LinearGradient colors={colors as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ margin: 12, borderRadius: 28, padding: 16, overflow: 'hidden' }}>
      {title ? <View style={{ gap: 4 }}>
        <Text variant={mode === 'child' ? 'headlineMedium' : 'headlineSmall'} style={{ fontWeight: '800' }}>{title}</Text>
        {!!sub && <Text variant="bodyLarge">{sub}</Text>}
      </View> : null}
      {children}
    </LinearGradient>
  );
}
export const welcomeTitle = () => `${hourWord()}! 👋`;

type Tile = { route: string; label: string; icon: string; color: string };
const TILES: Tile[] = [
  { route: 'Tasks', label: 'Tasks', icon: 'check-circle-outline', color: '#C7F0D8' },
  { route: 'Games', label: 'Games', icon: 'gamepad-variant-outline', color: '#FFD9E6' },
  { route: 'StudyToday', label: 'Study', icon: 'book-open-page-variant-outline', color: '#D6E4FF' },
  { route: 'Habits', label: 'Habits', icon: 'fire', color: '#FFE2C2' },
  { route: 'Notes', label: 'Notes', icon: 'note-text-outline', color: '#FFF2B8' },
  { route: 'Focus', label: 'Focus', icon: 'timer-outline', color: '#E4D9FF' },
  { route: 'Calendar', label: 'Calendar', icon: 'calendar-month-outline', color: '#C9F1F5' },
  { route: 'Goals', label: 'Goals', icon: 'flag-checkered', color: '#FFD3CF' },
  { route: 'Companion', label: 'Chat', icon: 'chat-processing-outline', color: '#DCE9C6' },
];

/** Big, colourful shortcuts. Only the ones allowed for the person's age mode are shown, children get fewer and bigger ones. */
export function QuickTiles({ navigation }: { navigation: any }) {
  const { mode, motion } = useExperience(); const child = mode === 'child';
  const tiles = TILES.filter((x) => ['Tasks', 'Habits', 'Notes'].includes(x.route) || routeAllowed(mode, x.route)).slice(0, child ? 6 : 9); const per = child ? 2 : 3;
  if (!tiles.length) return null;
  return (
    <View style={{ marginHorizontal: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} accessibilityRole="menu">
      {tiles.map((x) => (
        <Pressable key={x.route} accessibilityRole="button" accessibilityLabel={x.label} onPress={() => navigation.navigate(x.route)}
          style={({ pressed }) => ({ flexBasis: `${Math.floor(100 / per) - 3}%`, flexGrow: 1, backgroundColor: x.color, borderRadius: 22, paddingVertical: child ? 22 : 16, alignItems: 'center', gap: 6, transform: [{ scale: pressed && motion !== 'off' ? 0.95 : 1 }] })}>
          <MaterialCommunityIcons name={x.icon as any} size={child ? 40 : 30} color="#2b2350" />
          <Text variant={child ? 'titleMedium' : 'labelLarge'} style={{ color: '#2b2350', fontWeight: '700' }}>{x.label}</Text>
        </Pressable>))}
    </View>
  );
}

/** One simple, encouraging progress line for today. Never shames: zero is shown as "a fresh start". */
export function DayProgress({ done, total, habitsDone, habitsTotal }: { done: number; total: number; habitsDone: number; habitsTotal: number }) {
  const t: any = useTheme(); const all = total + habitsTotal; const got = done + habitsDone; const frac = all ? Math.min(1, got / all) : 0;
  const msg = !all ? 'A fresh day. Add a task or try a game!' : got >= all ? 'All done today. Amazing! ⭐' : got === 0 ? `${all} thing${all === 1 ? '' : 's'} to do today. Start with one small step.` : `${got} of ${all} done. Keep going! 🚀`;
  return (
    <View style={{ marginHorizontal: 12, marginTop: 12, padding: 14, borderRadius: 22, backgroundColor: t.colors.elevation.level1, gap: 8 }} accessible accessibilityLabel={`Today's progress. ${msg}`}>
      <Text variant="titleSmall" style={{ fontWeight: '700' }}>Your day</Text>
      <ProgressBar progress={frac} color={t.colors.primary} style={{ height: 12, borderRadius: 8 }} />
      <Text variant="bodyMedium">{msg}</Text>
    </View>
  );
}
