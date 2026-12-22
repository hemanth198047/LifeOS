import React from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { FONT, setFontsReady } from './src/ui/text';
import { HUE } from './src/ui/colors';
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
import { useExperience, mix } from './src/experience';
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
const icons: Record<string, string> = { Today: 'home-variant', Tasks: 'check-circle', Notes: 'note-text', Habits: 'repeat', More: 'view-grid' };

/** Solid colour behind each page. Pages must not be see-through, or two of them show at once while changing screens. */
const pageColor = (t: any) => (t.colors.flat ? t.colors.background : t.dark ? mix('#12131C', t.colors.primary, 0.08) : mix('#FFFFFF', t.colors.primary, 0.035));

const TAB_HUE: Record<string, string> = { Tasks: HUE.tasks, Notes: HUE.notes, Habits: HUE.habits };
function Tabs() {
  const theme: any = useTheme(); const inset = useSafeAreaInsets();
  return (
    <Tab.Navigator screenOptions={({ route }) => { const hue = TAB_HUE[route.name] ?? theme.colors.primary; return ({ headerShown: false, freezeOnBlur: true, tabBarHideOnKeyboard: true, sceneStyle: { backgroundColor: pageColor(theme) },
      tabBarStyle: { backgroundColor: theme.dark ? theme.colors.elevation.level3 : '#FFFFFF', borderTopWidth: 0, elevation: 16, shadowColor: '#2A2160', shadowOpacity: 0.1, shadowRadius: 14, shadowOffset: { width: 0, height: -4 }, height: 68 + inset.bottom, paddingBottom: inset.bottom, paddingTop: 6 },
      tabBarActiveTintColor: hue, tabBarInactiveTintColor: theme.dark ? '#A9ADC4' : '#7A7793', tabBarLabelStyle: { fontFamily: FONT.bold, fontSize: 11 },
      tabBarIcon: ({ color, focused }) => <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? `${hue}22` : 'transparent' }}><MaterialCommunityIcons name={icons[route.name] as any} color={color} size={22} /></View> }); }}>
      <Tab.Screen name="Today" component={TodayScreen} /><Tab.Screen name="Tasks" component={TasksScreen} /><Tab.Screen name="Notes" component={NotesScreen} /><Tab.Screen name="Habits" component={HabitsScreen} /><Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const spinner = <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  const [loaded, failed] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!loaded && !failed) return spinner;
  setFontsReady(loaded);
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
        <StatusBar style={dark ? 'light' : 'dark'} />
    </>
  );
}
