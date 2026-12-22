import React from 'react';
import { ActivityIndicator, Pressable, useColorScheme, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Baloo2_800ExtraBold } from '@expo-google-fonts/baloo-2/800ExtraBold';
import { CaptureSheet } from './src/components/CaptureSheet';
import { Snackbar } from './src/ui/paper';
import { useTokens } from './src/ui/kit';
import { SpacesScreen } from './src/screens/Spaces';
import { AttentionScreen } from './src/screens/Attention';
import { useTheme } from 'react-native-paper';
import { ExperienceProvider } from './src/experience';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NavigationContainer, DarkTheme as NavDark, DefaultTheme as NavLight, useNavigationContainerRef } from '@react-navigation/native';
import { CompanionDock } from './src/alive/Dock';
import { UpdateBar } from './src/components/UpdateBar';
import { setRoute } from './src/alive/bus';
import { Backdrop } from './src/alive/Backdrop';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardProvider, useKeyboardPad } from './src/ui/keyboard';
import { Welcome } from './src/alive/Welcome';
import { useExperience } from './src/experience';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from './src/app';
import { TodayScreen } from './src/screens/Today';
import { TasksScreen, TaskEditScreen } from './src/screens/Tasks';
import { NotesScreen, NoteEditScreen } from './src/screens/Notes';
import { HabitsScreen, HabitEditScreen } from './src/screens/Habits';
import { GoalsScreen, GoalEditScreen } from './src/screens/Goals';
import { PeopleScreen, PlacesScreen } from './src/screens/Lists';
import { InboxScreen } from './src/screens/Inbox';
import { SettingsScreen } from './src/screens/Settings';
import { MoreScreen, MoreGroupScreen } from './src/screens/More';
import { CompanionStudioScreen } from './src/screens/modules/CompanionStudio';
import { TasksPlusScreen, NotesPlusScreen, LifeAreasScreen, StoryScreen } from './src/screens/modules/Work';
import { PlanWizardScreen } from './src/screens/modules/PlanWizard';
import { HabitsPlusScreen, GoalsPlusScreen } from './src/screens/modules/Tracking';
import { AssistantScreen, AiSettingsScreen, AutomationsScreen, DataScreen } from './src/screens/modules/AI';
import { NotificationsScreen, SearchScreen, ServerInboxScreen } from './src/screens/modules/Misc';
import { FamilyScreen } from './src/screens/modules/Family';
import { FinanceScreen } from './src/screens/modules/Finance';
import { LearningScreen, PeopleHubScreen, CareerScreen, TravelScreen, DocumentsScreen } from './src/screens/modules/Life';
import { RoutinesScreen } from './src/screens/modules/Routines';
import { FocusScreen, TimeScreen } from './src/screens/modules/Time';
import { CalendarScreen } from './src/screens/modules/Calendar';
import { StudyTodayScreen } from './src/screens/modules/Alive';
import { InsightsScreen, VisualsScreen } from './src/screens/modules/AliveInsights';
import { LibraryMobileScreen } from './src/screens/modules/AliveLibrary';
import { RoomsMobileScreen, RoomMobileScreen } from './src/screens/modules/AliveRooms';
import { GuardianMobileScreen } from './src/screens/modules/AliveGuardian';
import { AppearanceScreen, LearnerProfileScreen } from './src/screens/modules/AliveSettings';
import { CompanionScreen } from './src/screens/modules/AliveCompanion';
import { CurriculumScreen } from './src/screens/modules/AliveCurriculum';
import { StudyPlanScreen } from './src/screens/modules/AliveStudyPlan';
import { GamesScreen } from './src/screens/modules/AliveGames';
import { JournalScreen, WellbeingScreen, AnalyticsScreen, ProgressScreen, TemplatesScreen, ReviewsScreen } from './src/screens/modules/Insight';
import { ProjectsScreen, VisionScreen, PlannerScreen } from './src/screens/modules/Plan';

const Tab = createBottomTabNavigator(); const Stack = createNativeStackNavigator();

/** Solid colour behind each page. Pages must not be see-through, or two of them show at once while changing screens. */
const pageColor = (t: any) => t.colors.background as string;

const Nothing = () => null;
/** Bottom bar: Today, Tasks, +, Spaces, Companion. Children get Today, Games, +, Places, Buddy. */
function Tabs() {
  const theme: any = useTheme(); const k = useTokens(); const { mode } = useExperience(); const child = mode === 'child'; const inset = useSafeAreaInsets();
  const [capture, setCapture] = React.useState(false); const [saved, setSaved] = React.useState('');
  const icon = (name: string) => ({ color, size }: { color: string; size: number }) => <MaterialCommunityIcons name={name as any} color={color} size={size + 1} />;
  const add = () => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Add something" onPress={() => setCapture(true)}
        style={({ pressed }) => ({ width: 56, height: 56, borderRadius: 28, marginTop: -18, backgroundColor: k.fab, borderWidth: 4, borderColor: k.card, alignItems: 'center', justifyContent: 'center', elevation: 6, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        <MaterialCommunityIcons name="plus" size={28} color={k.onFab} />
      </Pressable>
    </View>);
  return (
    <>
      <Tab.Navigator screenOptions={{ headerShown: false, freezeOnBlur: true, tabBarHideOnKeyboard: true, sceneStyle: { backgroundColor: pageColor(theme) }, tabBarStyle: { backgroundColor: k.card, borderTopWidth: 1, borderTopColor: k.line, height: 66 + inset.bottom, paddingTop: 4 }, tabBarActiveTintColor: theme.colors.primary, tabBarInactiveTintColor: k.muted, tabBarLabelStyle: { fontWeight: '700', fontSize: 11.5 } }}>
        <Tab.Screen name="Today" component={TodayScreen} options={{ tabBarIcon: icon(child ? 'home-variant-outline' : 'white-balance-sunny') }} />
        <Tab.Screen name="Play" component={GamesScreen} options={{ tabBarLabel: 'Games', tabBarIcon: icon('gamepad-variant-outline'), ...(child ? {} : { tabBarItemStyle: { display: 'none' } }) }} />
        <Tab.Screen name="Tasks" component={TasksScreen} options={{ tabBarIcon: icon('checkbox-marked-circle-outline'), ...(child ? { tabBarItemStyle: { display: 'none' } } : {}) }} />
        <Tab.Screen name="Add" component={Nothing} options={{ tabBarButton: add }} />
        <Tab.Screen name="Spaces" component={SpacesScreen} options={{ tabBarLabel: child ? 'Places' : 'Spaces', tabBarIcon: icon('view-grid-outline') }} />
        <Tab.Screen name="Buddy" component={CompanionScreen} options={{ tabBarLabel: child ? 'Buddy' : 'Companion', tabBarIcon: icon('face-woman-shimmer-outline') }} />
      </Tab.Navigator>
      <CaptureSheet visible={capture} onClose={() => setCapture(false)} onSaved={setSaved} />
      <Snackbar visible={!!saved} onDismiss={() => setSaved('')} duration={2500}>{saved}</Snackbar>
    </>
  );
}

export default function App() {
  const spinner = <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  const [fonts, fontError] = useFonts({ Fraunces_600SemiBold, Baloo2_800ExtraBold });
  if (!fonts && !fontError) return spinner;
  return (
    <SafeAreaProvider>
      <KeyboardProvider><AppProvider fallback={spinner}><ExperienceProvider><Themed /></ExperienceProvider></AppProvider></KeyboardProvider>
    </SafeAreaProvider>
  );
}

function Themed() {
  const t: any = useTheme(); const dark = t.dark; const inset = useSafeAreaInsets(); const pad = useKeyboardPad(); const { motion } = useExperience(); const page = pageColor(t); const navTheme = { ...(dark ? NavDark : NavLight), colors: { ...(dark ? NavDark : NavLight).colors, background: page, primary: t.colors.primary, card: t.colors.elevation.level2, border: 'transparent' } }; const navRef = useNavigationContainerRef(); const [routeName, setRouteName] = React.useState<string | undefined>();
  const sync = () => { const r: any = navRef.getCurrentRoute(); setRoute(r?.name, r?.params); setRouteName(r?.name); };
  return (
    <>
        <Backdrop />
        {/* Keep every page below the clock and signal icons, and above the keyboard. */}
        <View style={{ flex: 1, paddingTop: inset.top, paddingBottom: pad }}>
        <NavigationContainer ref={navRef} theme={navTheme} onReady={sync} onStateChange={sync}>
          <Stack.Navigator screenOptions={({ route }) => ({ headerShown: false, freezeOnBlur: true, animation: motion === 'off' ? 'none' : 'fade', contentStyle: { backgroundColor: page, paddingBottom: route.name === 'Tabs' || pad ? 0 : inset.bottom } })}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="Notes" component={NotesScreen} /><Stack.Screen name="Habits" component={HabitsScreen} /><Stack.Screen name="More" component={MoreScreen} /><Stack.Screen name="NeedsAttention" component={AttentionScreen} />
            <Stack.Screen name="TaskEdit" component={TaskEditScreen} /><Stack.Screen name="NoteEdit" component={NoteEditScreen} /><Stack.Screen name="HabitEdit" component={HabitEditScreen} /><Stack.Screen name="GoalEdit" component={GoalEditScreen} />
            <Stack.Screen name="Goals" component={GoalsScreen} /><Stack.Screen name="People" component={PeopleScreen} /><Stack.Screen name="Places" component={PlacesScreen} /><Stack.Screen name="Inbox" component={InboxScreen} /><Stack.Screen name="Settings" component={SettingsScreen} />
            <Stack.Screen name="TasksPlus" component={TasksPlusScreen} />
            <Stack.Screen name="NotesPlus" component={NotesPlusScreen} />
            <Stack.Screen name="LifeAreas" component={LifeAreasScreen} />
            <Stack.Screen name="Story" component={StoryScreen} />
            <Stack.Screen name="HabitsPlus" component={HabitsPlusScreen} />
            <Stack.Screen name="GoalsPlus" component={GoalsPlusScreen} /><Stack.Screen name="PlanWizard" component={PlanWizardScreen} />
            <Stack.Screen name="Assistant" component={AssistantScreen} />
            <Stack.Screen name="AiSettings" component={AiSettingsScreen} />
            <Stack.Screen name="Automations" component={AutomationsScreen} />
            <Stack.Screen name="Data" component={DataScreen} />
            <Stack.Screen name="Notifications" component={NotificationsScreen} />
            <Stack.Screen name="Search" component={SearchScreen} />
            <Stack.Screen name="ServerInbox" component={ServerInboxScreen} />
            <Stack.Screen name="Family" component={FamilyScreen} />
            <Stack.Screen name="Finance" component={FinanceScreen} />
            <Stack.Screen name="Learning" component={LearningScreen} />
            <Stack.Screen name="StudyToday" component={StudyTodayScreen} /><Stack.Screen name="Insights" component={InsightsScreen} /><Stack.Screen name="LibraryM" component={LibraryMobileScreen} /><Stack.Screen name="Rooms" component={RoomsMobileScreen} /><Stack.Screen name="Room" component={RoomMobileScreen} /><Stack.Screen name="GuardianM" component={GuardianMobileScreen} />
            <Stack.Screen name="Companion" component={CompanionScreen} /><Stack.Screen name="Curriculum" component={CurriculumScreen} /><Stack.Screen name="StudyPlan" component={StudyPlanScreen} /><Stack.Screen name="Games" component={GamesScreen} /><Stack.Screen name="Visuals" component={VisualsScreen} /><Stack.Screen name="Appearance" component={AppearanceScreen} /><Stack.Screen name="LearnerProfile" component={LearnerProfileScreen} />
            <Stack.Screen name="PeopleHub" component={PeopleHubScreen} />
            <Stack.Screen name="Career" component={CareerScreen} />
            <Stack.Screen name="Travel" component={TravelScreen} />
            <Stack.Screen name="Documents" component={DocumentsScreen} />
            <Stack.Screen name="Routines" component={RoutinesScreen} />
            <Stack.Screen name="Focus" component={FocusScreen} />
            <Stack.Screen name="Time" component={TimeScreen} />
            <Stack.Screen name="Calendar" component={CalendarScreen} />
            <Stack.Screen name="Journal" component={JournalScreen} />
            <Stack.Screen name="Wellbeing" component={WellbeingScreen} />
            <Stack.Screen name="Analytics" component={AnalyticsScreen} />
            <Stack.Screen name="Progress" component={ProgressScreen} />
            <Stack.Screen name="Templates" component={TemplatesScreen} />
            <Stack.Screen name="Reviews" component={ReviewsScreen} />
            <Stack.Screen name="Projects" component={ProjectsScreen} />
            <Stack.Screen name="Vision" component={VisionScreen} />
            <Stack.Screen name="Planner" component={PlannerScreen} /><Stack.Screen name="MoreGroup" component={MoreGroupScreen} /><Stack.Screen name="CompanionStudio" component={CompanionStudioScreen} />
          </Stack.Navigator>
          <UpdateBar />
          <CompanionDock route={routeName} onOpenFull={() => navRef.isReady() && navRef.navigate('Companion' as never)} />
        </NavigationContainer>
        </View>
        <Welcome />
        <StatusBar style="auto" />
    </>
  );
}
