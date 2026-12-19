import React from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NavigationContainer, DarkTheme as NavDark, DefaultTheme as NavLight } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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
import { MoreScreen } from './src/screens/More';

const Tab = createBottomTabNavigator(); const Stack = createNativeStackNavigator();
const icons: Record<string, string> = { Today: 'calendar-today', Tasks: 'check-circle-outline', Notes: 'note-text-outline', Habits: 'repeat', More: 'dots-horizontal' };

function Tabs() {
  return (
    <Tab.Navigator screenOptions={({ route }) => ({ headerShown: false, tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name={icons[route.name] as any} color={color} size={size} /> })}>
      <Tab.Screen name="Today" component={TodayScreen} /><Tab.Screen name="Tasks" component={TasksScreen} /><Tab.Screen name="Notes" component={NotesScreen} /><Tab.Screen name="Habits" component={HabitsScreen} /><Tab.Screen name="More" component={MoreScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const dark = useColorScheme() === 'dark'; const theme = dark ? MD3DarkTheme : MD3LightTheme;
  const spinner = <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return (
    <SafeAreaProvider><PaperProvider theme={theme}>
      <AppProvider fallback={spinner}>
        <NavigationContainer theme={dark ? NavDark : NavLight}>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Tabs" component={Tabs} />
            <Stack.Screen name="TaskEdit" component={TaskEditScreen} /><Stack.Screen name="NoteEdit" component={NoteEditScreen} /><Stack.Screen name="HabitEdit" component={HabitEditScreen} /><Stack.Screen name="GoalEdit" component={GoalEditScreen} />
            <Stack.Screen name="Goals" component={GoalsScreen} /><Stack.Screen name="People" component={PeopleScreen} /><Stack.Screen name="Places" component={PlacesScreen} /><Stack.Screen name="Inbox" component={InboxScreen} /><Stack.Screen name="Settings" component={SettingsScreen} />
          </Stack.Navigator>
        </NavigationContainer>
        <StatusBar style="auto" />
      </AppProvider>
    </PaperProvider></SafeAreaProvider>
  );
}
