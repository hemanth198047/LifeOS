import React from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '../ui/paper';
import { useGet } from '../online';
import { Panel, ScreenHeader, SectionTitle, Soft, useTokens } from '../ui/kit';
import { today } from '../core/util';
import { PageHeader } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { routeAllowed, useExperience, guardianShown } from '../experience';
import { HUE } from '../ui/colors';
import { confirmSignOut } from '../components/signOut';

/** The places people open most, as coloured tiles at the top of More. */
const FAVOURITES: [string, string, string, string][] = [
  ['Calendar', 'calendar-month', 'Calendar', HUE.calendar], ['Goals', 'flag-checkered', 'Goals', HUE.goals], ['Finance', 'wallet', 'Finance', HUE.finance], ['Documents', 'file-document', 'Documents', HUE.documents],
  ['Family', 'home-heart', 'Family', HUE.family], ['Study', 'book-open-variant', 'StudyToday', HUE.study], ['Journal', 'notebook', 'Journal', HUE.journal], ['Health', 'heart-pulse', 'Wellbeing', HUE.health],
];

export const GROUPS: { title: string; items: [string, string, string, string?][] }[] = [
  { title: 'Plan', items: [['Goal plan builder', 'map-marker-path', 'PlanWizard', 'Answer a few questions, get a timetable'], ['Calendar', 'calendar-month-outline', 'Calendar', 'Day, week, month, agenda, ICS'], ['Planner', 'calendar-clock', 'Planner', 'Plan my day, rollover, close day'], ['Projects', 'folder-outline', 'Projects'], ['Vision', 'telescope', 'Vision'], ['Routines', 'format-list-checks', 'Routines'], ['Reviews', 'clipboard-check-outline', 'Reviews']] },
  { title: 'Work (online)', items: [['Tasks, all views', 'view-list', 'TasksPlus', 'Board, matrix, tags, bulk, trash'], ['Notes, folders and links', 'note-multiple-outline', 'NotesPlus'], ['Habits, full', 'repeat', 'HabitsPlus', 'Heatmap, groups, rest days'], ['Goals, full', 'flag-checkered', 'GoalsPlus', 'Milestones, journal, links'], ['Focus', 'timer-outline', 'Focus'], ['Time tracking', 'clock-outline', 'Time']] },
  { title: 'Life (online)', items: [['Family', 'home-heart', 'Family'], ['Finance', 'cash-multiple', 'Finance'], ['Learning', 'school-outline', 'Learning'], ['Career', 'briefcase-outline', 'Career'], ['Travel', 'airplane', 'Travel'], ['Documents', 'file-document-outline', 'Documents'], ['People hub', 'account-heart-outline', 'PeopleHub'], ['Journal', 'book-open-variant', 'Journal'], ['Wellbeing', 'heart-pulse', 'Wellbeing']] },
  { title: 'Learning (online)', items: [['AI companion', 'robot-happy-outline', 'Companion', 'Chat, voice and look'], ['Curriculum and mastery', 'sitemap-outline', 'Curriculum', 'Topics, practice, hints, explain'], ['Study plan', 'calendar-check-outline', 'StudyPlan', 'Daily to yearly plans, replan, calendar'], ['Study today', 'school-outline', 'StudyToday', 'Today\'s sessions, reminders, tips'], ['Games', 'puzzle-outline', 'Games', 'Eight practice games and your own'], ['Maths pictures', 'chart-box-outline', 'Visuals', 'Fractions, number line, arrays'], ['Library', 'bookshelf', 'LibraryM', 'Find free resources, save, track'], ['Study rooms', 'account-group-outline', 'Rooms', 'Private rooms, chat, notes, board'], ['Insights and support', 'heart-pulse', 'Insights', 'Honest scores, help when it feels hard'], ['Learner profile', 'account-school-outline', 'LearnerProfile', 'What and how you study']] },
  { title: 'Look, feel and safety', items: [['Appearance and experience', 'palette-outline', 'Appearance', 'Style, theme, text size, motion, safety'], ['Guardians and safety', 'shield-check-outline', 'GuardianM', 'Link, limits, what is shared']] },
  { title: 'Insight', items: [['Analytics', 'chart-line', 'Analytics'], ['Progress', 'trending-up', 'Progress'], ['Templates', 'content-copy', 'Templates'], ['Story (who, what, when, where, why, how)', 'graph-outline', 'Story'], ['Life areas', 'shape-outline', 'LifeAreas']] },
  { title: 'AI and system', items: [['Assistant', 'robot-outline', 'Assistant'], ['AI settings', 'cog-outline', 'AiSettings'], ['Automations', 'cog-sync-outline', 'Automations'], ['Reminders', 'bell-outline', 'Notifications'], ['Search everything', 'magnify', 'Search'], ['Your data and admin', 'database-export-outline', 'Data']] },
];

const EVERYDAY: [string, string, string, string?][] = [['Inbox', 'inbox', 'Inbox'], ['Goals (why)', 'flag-outline', 'Goals'], ['People (who)', 'account-multiple-outline', 'People'], ['Places (where)', 'map-marker-outline', 'Places'], ['Settings and sync', 'cloud-sync-outline', 'Settings']];
/** Card order and colours on the More screen. The "Look, feel and safety" group is shown as the highlighted companion card instead. */
export const TILES: { title: string; label: string; icon: string; hue: string; items: [string, string, string, string?][] }[] = [
  { title: 'Everyday', label: 'Everyday', icon: 'cloud-check-outline', hue: '#10b981', items: EVERYDAY },
  ...GROUPS.filter((g) => g.title !== 'Look, feel and safety').map((g, i) => ({ title: g.title, label: g.title.replace(' (online)', ''), icon: ['calendar-month-outline', 'briefcase-outline', 'heart-outline', 'school-outline', 'chart-line', 'robot-outline'][i % 6], hue: ['#6366f1', '#3b82f6', '#ec4899', '#f59e0b', '#06b6d4', '#8b5cf6'][i % 6], items: g.items })),
];
const isOnline = (t: string) => /online/.test(t);

export function MoreScreen({ navigation }: any) {
  const { signedIn, store, session, syncer, syncNow, refreshAuth } = useApp(); const { mode, prefs } = useExperience(); const shown = (to: string) => to !== 'GuardianM' || guardianShown(prefs); const k = useTokens(); const me = useGet<any>('/me');
  const inbox = useLive((s) => s.count('inbox_items', `${col('status')} = 'pending'`)) ?? 0;
  // The server sends snake_case. The saved email identifies the account even when the server cannot be reached.
  const name = (signedIn && (me.data?.display_name || session.email)) || 'Not signed in'; const tiles = TILES.map((g) => ({ ...g, its: g.items.filter(([, , to]) => routeAllowed(mode, to) && shown(to)) })).filter((g) => g.its.length);
  const look = [['Avatar and look', 'face-woman-shimmer-outline', 'CompanionStudio'], ['Themes and style', 'palette-outline', 'Appearance'], ['Safety', 'shield-check-outline', 'GuardianM']].filter(([, , to]) => (routeAllowed(mode, to) && shown(to)) || to === 'CompanionStudio');
  return (
    <View style={{ flex: 1 }}>
      <Soft>
        <ScreenHeader title="More" />
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          <Panel style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LinearGradient colors={[k.primary, k.accent]} style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{String(name).slice(0, 1).toUpperCase()}</Text></LinearGradient>
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ fontWeight: '800', fontSize: 17, color: k.ink }}>{name}</Text><Text numberOfLines={2} style={{ color: k.muted, fontSize: 12.5 }}>{signedIn ? `Signed in as ${session.email}` : 'Works offline on this phone'}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Settings and sync" onPress={() => navigation.navigate('Settings')} style={{ padding: 8 }}><MaterialCommunityIcons name="cog-outline" size={24} color={k.primary} /></Pressable>
          </Panel>
          <Pressable accessibilityRole="search" accessibilityLabel="Search everything" onPress={() => navigation.navigate('Search')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 12, padding: 13, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
            <MaterialCommunityIcons name="magnify" size={20} color={k.muted} /><Text style={{ color: k.muted }}>Search everything…</Text></Pressable>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 14, marginTop: 14 }}>
            {FAVOURITES.filter(([, , to]) => routeAllowed(mode, to)).map(([label, icon, to, hue]) => (
              <Pressable key={to} accessibilityRole="button" accessibilityLabel={label} onPress={() => navigation.navigate(to)}
                style={({ pressed }) => ({ width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, backgroundColor: k.tint(hue, 0.11), transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: hue, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon as any} size={22} color="#fff" /></View>
                <Text numberOfLines={1} style={{ flex: 1, fontWeight: '700', fontSize: 14, color: k.ink }}>{label}</Text>
              </Pressable>))}
          </View>
          <LinearGradient colors={k.hero as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginHorizontal: 14, marginTop: 14, borderRadius: 24, padding: 14, shadowColor: k.primary, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 5 }}>
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>AI Companion & Appearance</Text>
            <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 12.5, marginTop: 2 }}>Choose who talks with you, how they look and sound, and how the app looks.</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              {look.map(([l, ic, to]) => <Pressable key={to} accessibilityRole="button" accessibilityLabel={l} onPress={() => navigation.navigate(to)} style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 16, backgroundColor: pressed ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.22)' })}>
                <MaterialCommunityIcons name={ic as any} size={24} color="#fff" /><Text style={{ color: '#fff', fontWeight: '700', fontSize: 11.5, textAlign: 'center' }}>{l}</Text></Pressable>)}
            </View>
          </LinearGradient>
          <Pressable accessibilityRole="button" accessibilityLabel={signedIn ? 'Sign out' : 'Sign in'} onPress={() => (signedIn ? confirmSignOut({ session, store, syncer, syncNow, refreshAuth }, navigation) : navigation.navigate('Settings'))}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 14, marginTop: 12, paddingVertical: 13, borderRadius: 18, borderWidth: 1, borderColor: k.line, backgroundColor: k.card, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <MaterialCommunityIcons name={signedIn ? 'logout' : 'login'} size={20} color={signedIn ? HUE.goals : k.primary} /><Text style={{ fontWeight: '700', color: k.ink }}>{signedIn ? 'Sign out' : 'Sign in'}</Text>
          </Pressable>
          <SectionTitle>All areas</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 14, marginTop: 8 }}>
            {tiles.map((g) => <Pressable key={g.title} accessibilityRole="button" accessibilityLabel={`${g.label}, ${g.its.length} items`} onPress={() => navigation.navigate('MoreGroup', { title: g.title })}
              style={({ pressed }) => ({ width: '48.2%', flexGrow: 1, padding: 14, borderRadius: 22, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, gap: 8, shadowColor: g.hue, shadowOpacity: k.dark ? 0 : 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 2, transform: [{ scale: pressed ? 0.97 : 1 }] })}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: k.tint(g.hue, 0.18), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={g.icon as any} size={26} color={g.hue} /></View>
              <View><Text style={{ fontWeight: '800', fontSize: 15, color: k.ink }}>{g.label}</Text><Text style={{ color: k.muted, fontSize: 12 }}>{g.its.length} items{isOnline(g.title) ? ' · online' : ''}{g.title === 'Everyday' && inbox ? ` · ${inbox} to sort` : ''}</Text></View></Pressable>)}
          </View>
          {routeAllowed(mode, 'ServerInbox') ? <Pressable accessibilityRole="button" onPress={() => navigation.navigate('ServerInbox')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 14, padding: 14, borderRadius: 20, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
            <MaterialCommunityIcons name="inbox-arrow-down" size={24} color={k.primary} /><View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: k.ink }}>Server inbox</Text><Text style={{ color: k.muted, fontSize: 12 }}>Items captured on web or other devices</Text></View><MaterialCommunityIcons name="chevron-right" size={22} color={k.muted} /></Pressable> : null}
        </ScrollView>
      </Soft>
    </View>
  );
}

/** One group of the More screen, listed as rich rows. */
export function MoreGroupScreen({ route, navigation }: any) {
  const { mode } = useExperience(); const k = useTokens(); const { signedIn } = useApp(); const g = TILES.find((x) => x.title === route.params?.title) ?? TILES[0];
  const inbox = useLive((s) => s.count('inbox_items', `${col('status')} = 'pending'`)) ?? 0;
  const its = g.items.filter(([, , to]) => routeAllowed(mode, to));
  return (
    <View style={{ flex: 1 }}>
      <Soft>
        <ScreenHeader title={g.label} onBack={() => navigation.goBack()} subtitle={isOnline(g.title) ? 'These need your server connection' : undefined} />
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          {its.map(([t, ic, to, d]) => <Pressable key={to + t} accessibilityRole="button" onPress={() => navigation.navigate(to)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 10, padding: 14, borderRadius: 20, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, shadowColor: g.hue, shadowOpacity: k.dark ? 0 : 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: k.tint(g.hue, 0.3), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={ic as any} size={23} color={g.hue} /></View>
            <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', fontSize: 15, color: k.ink }}>{t}</Text>
              {(d || (to === 'Inbox' && inbox) || (to === 'Settings')) ? <Text style={{ color: k.muted, fontSize: 12 }}>{to === 'Inbox' && inbox ? `${inbox} to sort` : to === 'Settings' ? (signedIn ? 'Connected' : 'Not connected: works offline') : d}</Text> : null}</View>
            <MaterialCommunityIcons name="chevron-right" size={22} color={k.muted} /></Pressable>)}
        </ScrollView>
      </Soft>
    </View>
  );
}
