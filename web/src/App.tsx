import { useSyncExternalStore } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { auth } from './api';
import { AuthPage } from './pages/AuthPage';
import { Shell } from './Shell';
import { TodayPage } from './pages/TodayPage';
import { InboxPage } from './pages/InboxPage';
import { TasksPage } from './pages/TasksPage';
import { LifeAreasPage } from './pages/LifeAreasPage';
import { CalendarPage } from './pages/CalendarPage';
import { PlannerPage } from './pages/PlannerPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { GoalsPage } from './pages/GoalsPage';
import { VisionPage } from './pages/VisionPage';
import { HabitsPage } from './pages/HabitsPage';
import { RoutinesPage } from './pages/RoutinesPage';
import { FocusPage } from './pages/FocusPage';
import { TimePage } from './pages/TimePage';
import { WorkspacesProvider } from './workspace';

export function App() {
  const user = useSyncExternalStore(auth.subscribe, () => auth.user);
  if (!user) return <AuthPage />;
  return (
    <WorkspacesProvider>
      <Shell>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/inbox" element={<InboxPage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/planner" element={<PlannerPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/vision" element={<VisionPage />} />
          <Route path="/habits" element={<HabitsPage />} />
          <Route path="/routines" element={<RoutinesPage />} />
          <Route path="/focus" element={<FocusPage />} />
          <Route path="/time" element={<TimePage />} />
          <Route path="/life-areas" element={<LifeAreasPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </WorkspacesProvider>
  );
}
