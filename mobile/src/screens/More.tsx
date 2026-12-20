import React from 'react';
import { ScrollView, View } from 'react-native';
import { Appbar, List } from 'react-native-paper';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { routeAllowed, useExperience } from '../experience';

const GROUPS: { title: string; items: [string, string, string, string?][] }[] = [
  { title: 'Plan', items: [['Calendar', 'calendar-month-outline', 'Calendar', 'Day, week, month, agenda, ICS'], ['Planner', 'calendar-clock', 'Planner', 'Plan my day, rollover, close day'], ['Projects', 'folder-outline', 'Projects'], ['Vision', 'telescope', 'Vision'], ['Routines', 'format-list-checks', 'Routines'], ['Reviews', 'clipboard-check-outline', 'Reviews']] },
  { title: 'Work (online)', items: [['Tasks, all views', 'view-list', 'TasksPlus', 'Board, matrix, tags, bulk, trash'], ['Notes, folders and links', 'note-multiple-outline', 'NotesPlus'], ['Habits, full', 'repeat', 'HabitsPlus', 'Heatmap, groups, rest days'], ['Goals, full', 'flag-checkered', 'GoalsPlus', 'Milestones, journal, links'], ['Focus', 'timer-outline', 'Focus'], ['Time tracking', 'clock-outline', 'Time']] },
  { title: 'Life (online)', items: [['Family', 'home-heart', 'Family'], ['Finance', 'cash-multiple', 'Finance'], ['Learning', 'school-outline', 'Learning'], ['Career', 'briefcase-outline', 'Career'], ['Travel', 'airplane', 'Travel'], ['Documents', 'file-document-outline', 'Documents'], ['People hub', 'account-heart-outline', 'PeopleHub'], ['Journal', 'book-open-variant', 'Journal'], ['Wellbeing', 'heart-pulse', 'Wellbeing']] },
  { title: 'Learning (online)', items: [['AI companion', 'robot-happy-outline', 'Companion', 'Chat, voice and look'], ['Curriculum and mastery', 'sitemap-outline', 'Curriculum', 'Topics, practice, hints, explain'], ['Study plan', 'calendar-check-outline', 'StudyPlan', 'Daily to yearly plans, replan, calendar'], ['Study today', 'school-outline', 'StudyToday', 'Today\'s sessions, reminders, tips'], ['Games', 'puzzle-outline', 'Games', 'Eight practice games and your own'], ['Maths pictures', 'chart-box-outline', 'Visuals', 'Fractions, number line, arrays'], ['Library', 'bookshelf', 'LibraryM', 'Find free resources, save, track'], ['Study rooms', 'account-group-outline', 'Rooms', 'Private rooms, chat, notes, board'], ['Insights and support', 'heart-pulse', 'Insights', 'Honest scores, help when it feels hard'], ['Learner profile', 'account-school-outline', 'LearnerProfile', 'What and how you study']] },
  { title: 'Look, feel and safety', items: [['Appearance and experience', 'palette-outline', 'Appearance', 'Style, theme, text size, motion, safety'], ['Guardians and safety', 'shield-check-outline', 'GuardianM', 'Link, limits, what is shared']] },
  { title: 'Insight', items: [['Analytics', 'chart-line', 'Analytics'], ['Progress', 'trending-up', 'Progress'], ['Templates', 'content-copy', 'Templates'], ['Story (who, what, when, where, why, how)', 'graph-outline', 'Story'], ['Life areas', 'shape-outline', 'LifeAreas']] },
  { title: 'AI and system', items: [['Assistant', 'robot-outline', 'Assistant'], ['AI settings', 'cog-outline', 'AiSettings'], ['Automations', 'cog-sync-outline', 'Automations'], ['Reminders', 'bell-outline', 'Notifications'], ['Search everything', 'magnify', 'Search'], ['Your data and admin', 'database-export-outline', 'Data']] },
];

const GROUP_ICONS = ['calendar-month-outline', 'briefcase-outline', 'heart-outline', 'school-outline', 'palette-outline', 'chart-line', 'robot-outline'];

export function MoreScreen({ navigation }: any) {
  const { signedIn } = useApp(); const { mode } = useExperience(); const inbox = useLive((s) => s.count('inbox_items', `${col('status')} = 'pending'`)) ?? 0;
  const row = (title: string, icon: string, to: string, desc?: string) => !routeAllowed(mode, to) ? null : <List.Item key={to + title} title={title} description={desc} left={(p) => <List.Icon {...p} icon={icon} />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => navigation.navigate(to)} />;
  return (
    <View style={{ flex: 1 }}>
      <Appbar.Header><Appbar.Content title="More" /><Appbar.Action icon="magnify" accessibilityLabel="Search" onPress={() => navigation.navigate('Search')} /></Appbar.Header>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        <List.AccordionGroup>
          <List.Accordion id="offline" title="Everyday (works offline)" left={(p) => <List.Icon {...p} icon="cloud-check-outline" />}>
            {row('Inbox', 'inbox', 'Inbox', inbox ? `${inbox} to sort` : undefined)}
            {row('Goals (why)', 'flag-outline', 'Goals')}
            {row('People (who)', 'account-multiple-outline', 'People')}
            {row('Places (where)', 'map-marker-outline', 'Places')}
            {row('Settings and sync', 'cloud-sync-outline', 'Settings', signedIn ? 'Connected' : 'Not connected: works offline')}
          </List.Accordion>
          {GROUPS.map((g, i) => { const its = g.items.filter(([, , to]) => routeAllowed(mode, to)); return its.length ? <List.Accordion key={g.title} id={g.title} title={g.title} description={`${its.length} items`} left={(p) => <List.Icon {...p} icon={GROUP_ICONS[i % GROUP_ICONS.length]} />}>{its.map(([t, ic, to, d]) => row(t, ic, to, d))}</List.Accordion> : null; })}
        </List.AccordionGroup>
        {row('Server inbox', 'inbox-arrow-down', 'ServerInbox', 'Items captured on web or other devices')}
      </ScrollView>
    </View>
  );
}
