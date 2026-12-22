/** Everything in a few places: five spaces for adults, six big tiles for children. */
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '../ui/paper';
import { useGet } from '../online';
import { useTokens } from '../ui/kit';
import { routeAllowed, useExperience } from '../experience';

/** [label, screen, screen used to check the age rules] */
type Link = [string, string, string?];
const SPACES: { name: string; icon: string; hue: string; links: Link[] }[] = [
  { name: 'Plan', icon: 'calendar-month-outline', hue: '#0F6B63', links: [['Tasks', 'Tasks', 'TasksPlus'], ['Calendar', 'Calendar'], ['Planner', 'Planner'], ['Goals', 'Goals'], ['Habits', 'Habits', 'HabitsPlus'], ['Notes', 'Notes', 'NotesPlus'], ['Projects', 'Projects'], ['Routines', 'Routines']] },
  { name: 'Money', icon: 'cash-multiple', hue: '#9A5B00', links: [['Finance', 'Finance'], ['Documents', 'Documents']] },
  { name: 'Family', icon: 'account-group-outline', hue: '#A83C1E', links: [['Family and shopping', 'Family'], ['People', 'PeopleHub'], ['Travel', 'Travel'], ['Places', 'Places']] },
  { name: 'Learn', icon: 'book-open-variant', hue: '#6A4FB0', links: [['Study', 'StudyToday'], ['Games', 'Games'], ['Library', 'LibraryM'], ['Rooms', 'Rooms'], ['Curriculum', 'Curriculum']] },
  { name: 'Wellbeing', icon: 'heart-outline', hue: '#2F5F9E', links: [['Journal', 'Journal'], ['Health', 'Wellbeing'], ['Focus', 'Focus'], ['Insights', 'Insights']] },
];
const CHILD: { title: string; sub: string; icon: string; bg: string; fg: string; to: string }[] = [
  { title: 'Play', sub: 'Puzzles and games', icon: 'gamepad-variant-outline', bg: '#FFD9CE', fg: '#A33A1C', to: 'Games' },
  { title: 'Learn', sub: 'Today’s lessons', icon: 'book-open-variant', bg: '#DDD6FF', fg: '#3D2FC4', to: 'StudyToday' },
  { title: 'My jobs', sub: 'Things to do', icon: 'format-list-checks', bg: '#CDEFD9', fg: '#146B41', to: 'Tasks' },
  { title: 'My stars', sub: 'What I’ve earned', icon: 'star-outline', bg: '#FFEDA8', fg: '#7A5300', to: 'Progress' },
  { title: 'My habits', sub: 'Every day', icon: 'repeat', bg: '#CBE9FA', fg: '#0E5F90', to: 'Habits' },
  { title: 'My notes', sub: 'Draw and write', icon: 'note-text-outline', bg: '#FFD6E8', fg: '#99245C', to: 'Notes' },
];

export function SpacesScreen({ navigation }: any) {
  const { mode } = useExperience(); const k = useTokens(); const me = useGet<any>('/me');
  const corner = (icon: string, label: string, to: string) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => navigation.navigate(to)} hitSlop={6} style={{ padding: 8 }}><MaterialCommunityIcons name={icon as any} size={24} color={k.ink} /></Pressable>;
  const head = (title: string, sub: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 }}>
      <View style={{ flex: 1 }}><Text accessibilityRole="header" style={[k.heading, { fontSize: 26, color: k.ink }]}>{title}</Text><Text style={{ color: k.muted, fontSize: 13 }}>{sub}</Text></View>
      {k.child ? null : corner('magnify', 'Search everything', 'Search')}{corner('cog-outline', 'All tools and settings', 'More')}
    </View>);
  if (k.child) return (
    <View style={{ flex: 1, backgroundColor: k.page }}>
      {head('My places', me.data?.displayName ? `Where to, ${me.data.displayName}?` : 'Where do you want to go?')}
      <ScrollView contentContainerStyle={{ flexGrow: 1, flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingBottom: 10 }}>
        {CHILD.map((c) => <View key={c.title} style={{ width: '50%', minHeight: 140, flexGrow: 1, padding: 6 }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`${c.title}, ${c.sub}`} onPress={() => navigation.navigate(c.to)} style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 28, backgroundColor: c.bg, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <View style={{ width: 60, height: 60, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={c.icon as any} size={34} color={c.fg} /></View>
            <Text style={[k.heading, { fontSize: 21, color: '#1D2340' }]}>{c.title}</Text><Text style={{ fontSize: 12, color: '#1D2340' }}>{c.sub}</Text>
          </Pressable></View>)}
      </ScrollView>
    </View>);
  const spaces = SPACES.map((s) => ({ ...s, links: s.links.filter(([, to, rule]) => routeAllowed(mode, rule ?? to)) })).filter((s) => s.links.length);
  return (
    <View style={{ flex: 1, backgroundColor: k.page }}>
      {head('Your spaces', `Everything, in ${spaces.length} places`)}
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {spaces.map((s) => (
          <View key={s.name} style={{ marginHorizontal: 14, marginTop: 8, padding: 10, borderRadius: 22, backgroundColor: k.tint(s.hue, 0.1) }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: s.hue, alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={s.icon as any} size={20} color="#FFFFFF" /></View>
              <Text accessibilityRole="header" style={[k.heading, { fontSize: 18, color: k.ink }]}>{s.name}</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {s.links.map(([label, to]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => navigation.navigate(to)} style={({ pressed }) => ({ minHeight: 38, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 14, backgroundColor: k.card, opacity: pressed ? 0.7 : 1 })}><Text style={{ fontWeight: '700', fontSize: 13, color: k.ink }}>{label}</Text></Pressable>)}
            </View>
          </View>))}
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('More')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, margin: 14, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: k.line, backgroundColor: k.card }}>
          <MaterialCommunityIcons name="view-grid-plus-outline" size={22} color={k.primary} /><Text style={{ flex: 1, fontWeight: '700', color: k.ink }}>All tools, look and settings</Text><MaterialCommunityIcons name="chevron-right" size={22} color={k.muted} />
        </Pressable>
      </ScrollView>
    </View>
  );
}
