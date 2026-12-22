import React from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Appbar, Button, useTheme } from 'react-native-paper';
import { FONT, Text } from './text';
import { HERO } from './colors';
import { mix } from '../experience';

/** Colours derived from the chosen theme, so every redesigned screen follows the theme picker and dark mode. */
export function useTokens() {
  const t: any = useTheme(); const dark = !!t.dark; const p: string = t.colors.primary; const a: string = t.colors.secondary ?? p;
  const base = dark ? '#1B1C2B' : '#FFFFFF';
  return {
    dark, primary: p, accent: a,
    // The violet-to-coral of the default theme; other themes keep their own colours.
    hero: (p === '#6D4AE0' || p === '#B7A6FF' ? [...HERO] : [p, mix(p, a, 0.5), a]) as [string, string, string], ink: dark ? '#F1F2FA' : '#1F1B3D', muted: dark ? '#A9ADC4' : '#66637F',
    card: dark ? '#222338' : '#FFFFFF', line: dark ? 'rgba(255,255,255,0.10)' : mix('#FFFFFF', p, 0.14), soft: (k = 0.12) => mix(base, p, dark ? k * 1.6 : k),
    tint: (hex: string, k = 0.16) => mix(base, hex, dark ? k * 1.8 : k * 1.4), flat: !!t.colors.flat,
  };
}

/** Large bold title with an optional badge (right), back button and actions. Replaces the plain Appbar. */
export function ScreenHeader({ title, badge, onBack, actions, subtitle }: { title: string; badge?: string; onBack?: () => void; actions?: React.ReactNode; subtitle?: string }) {
  const k = useTokens();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ padding: 4, marginLeft: -6 }}><MaterialCommunityIcons name="arrow-left" size={26} color={k.ink} /></Pressable> : null}
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '800', color: k.ink }}>{title}</Text>
        {subtitle ? <Text variant="bodySmall" style={{ color: k.muted }}>{subtitle}</Text> : null}
      </View>
      {badge ? <View style={{ backgroundColor: k.soft(0.14), borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: k.primary, fontWeight: '800', fontSize: 12.5 }}>{badge}</Text></View> : null}
      {actions}
    </View>
  );
}

/** Drop-in replacement for Appbar.Header: transparent, bold title, no shadow, so the soft page background shows through. */
export function PageHeader({ children }: { children?: React.ReactNode }) {
  const k = useTokens();
  const kids = React.Children.map(children, (c: any) => (c && c.type === Appbar.Content ? React.cloneElement(c, { titleStyle: { fontFamily: FONT.heavy, fontSize: 22, color: k.ink }, ...c.props }) : c));
  return <Appbar.Header statusBarHeight={0} elevated={false} mode="small" style={{ backgroundColor: 'transparent', elevation: 0, shadowOpacity: 0 }}>{kids}</Appbar.Header>;
}

/** White rounded card with a soft coloured shadow. */
export function Panel({ children, style, tint }: { children: React.ReactNode; style?: any; tint?: string }) {
  const k = useTokens();
  return <View style={[{ backgroundColor: tint ?? k.card, borderRadius: 18, borderWidth: 1, borderColor: k.line, padding: 14, marginHorizontal: 14, marginTop: 12, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.09, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: k.flat ? 0 : 2 }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const k = useTokens();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 18, marginTop: 18, marginBottom: 2 }}><Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>{children}</Text>{right}</View>;
}

/** Friendly empty state: icon bubble, one line, optional button. */
export function EmptyState({ icon = 'emoticon-happy-outline', emoji, title, text, actionLabel, onAction }: { icon?: string; emoji?: string; title: string; text?: string; actionLabel?: string; onAction?: () => void }) {
  const k = useTokens();
  return (
    <View style={{ alignItems: 'center', margin: 20, padding: 24, borderRadius: 24, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: k.soft(0.16), alignItems: 'center', justifyContent: 'center' }}>{emoji ? <Text style={{ fontSize: 32 }}>{emoji}</Text> : <MaterialCommunityIcons name={icon as any} size={32} color={k.primary} />}</View>
      <Text style={{ fontWeight: '800', fontSize: 17, color: k.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ color: k.muted, textAlign: 'center' }}>{text}</Text> : null}
      {actionLabel && onAction ? <Button mode="contained" icon="plus" onPress={onAction} style={{ marginTop: 4 }}>{actionLabel}</Button> : null}
    </View>
  );
}

/** Pill button that floats bottom right, like Capture. */
export function PillFab({ label, icon = 'plus', onPress }: { label: string; icon?: string; onPress: () => void }) {
  const k = useTokens();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: k.soft(0.28), borderRadius: 26, paddingVertical: 14, paddingHorizontal: 20, elevation: 6, shadowColor: k.primary, shadowOpacity: 0.3, shadowRadius: 10, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <MaterialCommunityIcons name={icon as any} size={20} color={k.primary} /><Text style={{ color: k.primary, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** Soft page background used by the redesigned screens. */
export function Soft({ children }: { children: React.ReactNode }) {
  const k = useTokens();
  const colors = k.flat || k.dark ? ['transparent', 'transparent'] : [k.soft(0.09), k.soft(0.035), k.soft(0.035)];
  return <LinearGradient colors={colors as any} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>{children}</LinearGradient>;
}

/** Icon, colour and one-line purpose for every module screen, so each has its own identity. */
const META: Record<string, [string, string, string]> = {
  'AI settings': ['robot-outline', '#8b5cf6', 'Which AI answers you, free options first'], 'Analytics': ['chart-line', '#06b6d4', 'Trends in your tasks, habits and time'], 'Appearance and experience': ['palette-outline', '#ec4899', 'Style, colours, text size, motion and safety'],
  'Assistant': ['robot-happy-outline', '#6366f1', 'Ask, plan and get things done'], 'Automations': ['cog-sync-outline', '#0ea5e9', 'Let rules do the repeating work'], 'Calendar': ['calendar-month-outline', '#06b6d4', 'Day, week, month and agenda'],
  'Career': ['briefcase-outline', '#3b82f6', 'Jobs, skills and growth'], 'Curriculum': ['sitemap-outline', '#f59e0b', 'Topics, practice and mastery'], 'Daily Planner': ['calendar-clock', '#6366f1', 'Plan your day and close it calmly'],
  'Documents': ['file-document-outline', '#64748b', 'Papers, warranties and renewals'], 'Family and household': ['home-heart', '#ec4899', 'Shared lists and chores'], 'Finance': ['cash-multiple', '#10b981', 'Money in, money out, and goals'],
  'Focus': ['timer-outline', '#8b5cf6', 'One thing at a time'], 'Games': ['gamepad-variant-outline', '#f43f5e', 'Short games that wake up your brain'], 'Goals (full)': ['flag-checkered', '#ec4899', 'Milestones, journal and links'],
  'Guardians and safety': ['shield-check-outline', '#10b981', 'Who can see what, and your limits'], 'Habits (full)': ['repeat', '#f97316', 'Heatmap, groups and rest days'], 'Inbox (server)': ['inbox-arrow-down', '#6366f1', 'Things captured anywhere'],
  'Insights': ['lightbulb-on-outline', '#f59e0b', 'What your week says'], 'Journal': ['notebook-outline', '#a855f7', 'A few honest lines a day'], 'Learner profile': ['account-school-outline', '#3b82f6', 'Your school, goals and needs'],
  'Learning': ['school-outline', '#f59e0b', 'Courses, books and skills'], 'Library': ['bookshelf', '#8b5cf6', 'Your study material'], 'Life areas': ['shape-outline', '#14b8a6', 'Balance across what matters'],
  'Maths pictures': ['function-variant', '#06b6d4', 'See the idea, not just the answer'], 'Notes (folders, links, history)': ['note-multiple-outline', '#eab308', 'Folders, links and history'], 'People hub': ['account-heart-outline', '#ec4899', 'The people in your life'],
  'Progress': ['trending-up', '#10b981', 'How far you have come'], 'Projects': ['folder-outline', '#6366f1', 'Bigger things in small steps'], 'Reviews': ['clipboard-check-outline', '#0ea5e9', 'Look back, then look ahead'],
  'Room': ['account-group-outline', '#f43f5e', 'Study together'], 'Routines': ['format-list-checks', '#22c55e', 'Morning, evening and in between'], 'Search everything': ['magnify', '#6366f1', 'Find anything you saved'],
  'Story': ['graph-outline', '#8b5cf6', 'Who, what, when, where, why, how'], 'Study plan': ['calendar-check-outline', '#3b82f6', 'Daily to yearly plans'], 'Study rooms': ['account-group-outline', '#f43f5e', 'Learn with friends'],
  'Study today': ['book-open-page-variant-outline', '#3b82f6', 'Today\'s learning, in order'], 'Tasks (all views)': ['view-list', '#10b981', 'Board, matrix, tags and bulk edit'], 'Templates': ['content-copy', '#64748b', 'Start from something ready'],
  'Time': ['clock-outline', '#f97316', 'Where your hours went'], 'Travel and events': ['airplane', '#0ea5e9', 'Trips and occasions'], 'Vision & life planning': ['telescope', '#8b5cf6', 'Where you want to be'], 'Wellbeing': ['heart-pulse', '#ec4899', 'Mood, sleep and energy'],
  'Your data': ['database-export-outline', '#64748b', 'Export, import and admin'], 'AI Companion & Appearance': ['face-woman-shimmer-outline', '#8b5cf6', 'Face, name, voice and look'], 'Companion': ['chat-processing-outline', '#8b5cf6', 'Your AI companion'],
};
export function metaFor(title: string, fallback = '#6366f1'): { icon: string; hue: string; blurb?: string } { const m = META[title] ?? (title.startsWith('Reminders') ? ['bell-outline', '#f59e0b', 'Nudges and notifications'] : undefined); return m ? { icon: m[0], hue: m[1], blurb: m[2] } : { icon: 'view-grid-outline', hue: fallback }; }

const EXTRA: Record<string, [string, string, string]> = {
  'Goals': ['flag-checkered', '#ec4899', 'The why behind your tasks'], 'Inbox': ['inbox', '#6366f1', 'Sort what you captured'], 'People': ['account-multiple-outline', '#ec4899', 'The who in your story'], 'Places': ['map-marker-outline', '#10b981', 'The where in your story'],
  'Settings and sync': ['cloud-sync-outline', '#0ea5e9', 'Server, sync, reminders and updates'], 'Notes': ['note-text-outline', '#eab308', 'Write things down'], 'Task': ['check-circle-outline', '#10b981', 'Details'], 'New task': ['check-circle-outline', '#10b981', 'Add the details'],
  'Habit': ['repeat', '#f97316', 'Details'], 'New habit': ['repeat', '#f97316', 'Small and daily'], 'Goal': ['flag-checkered', '#ec4899', 'Details'], 'New goal': ['flag-checkered', '#ec4899', 'Why it matters'], 'Note': ['note-text-outline', '#eab308', 'Details'], 'New note': ['note-text-outline', '#eab308', 'Write it down'],
};
/** Header for the simple screens: back button, coloured icon tile, title and a one-line purpose. */
export function ScreenTop({ title, onBack, actions }: { title: string; onBack?: () => void; actions?: React.ReactNode }) {
  const k = useTokens(); const e = EXTRA[title]; const m = e ? { icon: e[0], hue: e[1], blurb: e[2] } : metaFor(title, k.primary);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 }}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={8} style={{ padding: 4 }}><MaterialCommunityIcons name="arrow-left" size={26} color={k.ink} /></Pressable> : null}
      <View style={{ width: 42, height: 42, borderRadius: 15, backgroundColor: m.hue, alignItems: 'center', justifyContent: 'center', shadowColor: m.hue, shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 }}><MaterialCommunityIcons name={m.icon as any} size={23} color="#fff" /></View>
      <View style={{ flex: 1 }}><Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 21, fontWeight: '800', color: k.ink }}>{title}</Text>{m.blurb ? <Text numberOfLines={1} style={{ fontSize: 12, color: k.muted }}>{m.blurb}</Text> : null}</View>
      {actions}
    </View>
  );
}

/** Big circular timer: ring fills as the session goes on. */
export function TimerRing({ progress, label, sub, size = 220 }: { progress: number; label: string; sub?: string; size?: number }) {
  const k = useTokens(); const R = size / 2 - 12; const C = 2 * Math.PI * R; const p = Math.max(0, Math.min(1, progress));
  return (
    <View accessible accessibilityLabel={`${label}${sub ? ', ' + sub : ''}`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={R} stroke={k.soft(0.2)} strokeWidth={12} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={R} stroke={k.primary} strokeWidth={12} fill="none" strokeLinecap="round" strokeDasharray={`${C}`} strokeDashoffset={`${C * (1 - p)}`} rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      <Text style={{ fontSize: size / 4.4, fontWeight: '800', color: k.ink }}>{label}</Text>
      {sub ? <Text style={{ color: k.muted, fontSize: 13 }}>{sub}</Text> : null}
    </View>
  );
}

/** Choices that wrap onto several rows (no sideways scrolling), each with an icon and a plain label. */
export function TabPills<T extends string>({ value, onChange, items, style }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; icon?: string; badge?: string | number }[]; style?: any }) {
  const k = useTokens();
  // A few short tabs share one line; more wrap onto extra lines.
  const oneLine = items.length <= 4 && items.reduce((n, i) => n + i.label.length, 0) <= 30;
  return (
    <View accessibilityRole="tablist" style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginHorizontal: 14, marginVertical: 8 }, style]}>
      {items.map((it) => { const on = it.value === value; return (
        <Pressable key={it.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(it.value)}
          style={({ pressed }) => ({ flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: oneLine ? 8 : 14, borderRadius: 16, backgroundColor: on ? k.primary : k.card, borderWidth: 1, borderColor: on ? k.primary : k.line, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
          {it.icon ? <MaterialCommunityIcons name={it.icon as any} size={17} color={on ? '#fff' : k.primary} /> : null}
          <Text style={{ fontWeight: '800', fontSize: 13, color: on ? '#fff' : k.ink }}>{it.label}{it.badge !== undefined ? ` (${it.badge})` : ''}</Text>
        </Pressable>); })}
    </View>
  );
}

/** Plain explanation card shown at the top of a page: what it is for and how to use it. */
export function Purpose({ title, children, icon = 'information-outline', hue }: { title: string; children: React.ReactNode; icon?: string; hue?: string }) {
  const k = useTokens(); const h = hue ?? k.primary;
  return (
    <View accessible style={{ flexDirection: 'row', gap: 12, marginHorizontal: 14, marginTop: 6, marginBottom: 4, padding: 14, borderRadius: 20, backgroundColor: k.tint(h, 0.12), borderWidth: 1, borderColor: k.line }}>
      <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: h, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon as any} size={21} color="#fff" /></View>
      <View style={{ flex: 1, gap: 2 }}><Text style={{ fontWeight: '800', color: k.ink }}>{title}</Text><Text style={{ color: k.muted, fontSize: 13, lineHeight: 19 }}>{children}</Text></View>
    </View>
  );
}
