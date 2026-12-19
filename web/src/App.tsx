import { Suspense, lazy, useSyncExternalStore } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { auth } from './api';
import { AuthPage } from './pages/AuthPage';
import { Shell } from './Shell';
import { TodayPage } from './pages/TodayPage';
const InboxPage = lazy(() => import('./pages/InboxPage').then((m) => ({ default: m.InboxPage })));
const TasksPage = lazy(() => import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const LifeAreasPage = lazy(() => import('./pages/LifeAreasPage').then((m) => ({ default: m.LifeAreasPage })));
const CalendarPage = lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const PlannerPage = lazy(() => import('./pages/PlannerPage').then((m) => ({ default: m.PlannerPage })));
const ProjectsPage = lazy(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const GoalsPage = lazy(() => import('./pages/GoalsPage').then((m) => ({ default: m.GoalsPage })));
const VisionPage = lazy(() => import('./pages/VisionPage').then((m) => ({ default: m.VisionPage })));
const HabitsPage = lazy(() => import('./pages/HabitsPage').then((m) => ({ default: m.HabitsPage })));
const RoutinesPage = lazy(() => import('./pages/RoutinesPage').then((m) => ({ default: m.RoutinesPage })));
const FocusPage = lazy(() => import('./pages/FocusPage').then((m) => ({ default: m.FocusPage })));
const TimePage = lazy(() => import('./pages/TimePage').then((m) => ({ default: m.TimePage })));
const NotesPage = lazy(() => import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })));
const JournalPage = lazy(() => import('./pages/JournalPage').then((m) => ({ default: m.JournalPage })));
const WellbeingPage = lazy(() => import('./pages/WellbeingPage').then((m) => ({ default: m.WellbeingPage })));
const ReviewsPage = lazy(() => import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const ProgressPage = lazy(() => import('./pages/ProgressPage').then((m) => ({ default: m.ProgressPage })));
const TemplatesPage = lazy(() => import('./pages/TemplatesPage').then((m) => ({ default: m.TemplatesPage })));
const FamilyPage = lazy(() => import('./pages/FamilyPage').then((m) => ({ default: m.FamilyPage })));
const PeoplePage = lazy(() => import('./pages/PeoplePage').then((m) => ({ default: m.PeoplePage })));
const FinancePage = lazy(() => import('./pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const LearningPage = lazy(() => import('./pages/LearningPage').then((m) => ({ default: m.LearningPage })));
const CareerPage = lazy(() => import('./pages/CareerPage').then((m) => ({ default: m.CareerPage })));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })));
const TravelPage = lazy(() => import('./pages/TravelPage').then((m) => ({ default: m.TravelPage })));
const AssistantPage = lazy(() => import('./pages/AssistantPage').then((m) => ({ default: m.AssistantPage })));
const CurriculumPage = lazy(() => import('./pages/CurriculumPage').then((m) => ({ default: m.CurriculumPage })));
const StudyPlanPage = lazy(() => import('./pages/StudyPlanPage').then((m) => ({ default: m.StudyPlanPage })));
const GamesPage = lazy(() => import('./pages/GamesPage').then((m) => ({ default: m.GamesPage })));
const LibraryPage = lazy(() => import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const RoomsPage = lazy(() => import('./pages/RoomsPage').then((m) => ({ default: m.RoomsPage })));
const RoomPage = lazy(() => import('./pages/RoomPage').then((m) => ({ default: m.RoomPage })));
const VisualsPage = lazy(() => import('./pages/VisualsPage').then((m) => ({ default: m.VisualsPage })));
const GuardianPage = lazy(() => import('./pages/GuardianPage').then((m) => ({ default: m.GuardianPage })));
const InsightsPage = lazy(() => import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage })));
const AppearancePage = lazy(() => import('./pages/AppearancePage').then((m) => ({ default: m.AppearancePage })));
const LearnerProfilePage = lazy(() => import('./pages/LearnerProfilePage').then((m) => ({ default: m.LearnerProfilePage })));
const CompanionPage = lazy(() => import('./pages/CompanionPage').then((m) => ({ default: m.CompanionPage })));
const AiSettingsPage = lazy(() => import('./pages/AiSettingsPage').then((m) => ({ default: m.AiSettingsPage })));
const AutomationsPage = lazy(() => import('./pages/AutomationsPage').then((m) => ({ default: m.AutomationsPage })));
const DataPage = lazy(() => import('./pages/DataPage').then((m) => ({ default: m.DataPage })));
const StoryPage = lazy(() => import('./pages/StoryPage').then((m) => ({ default: m.StoryPage })));
import { WorkspacesProvider } from './workspace';

export function App() {
  const user = useSyncExternalStore(auth.subscribe, () => auth.user);
  if (!user) return <AuthPage />;
  return (
    <WorkspacesProvider>
      <Shell>
        <Suspense fallback={null}><Routes>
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
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/wellbeing" element={<WellbeingPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/progress" element={<ProgressPage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/family" element={<FamilyPage />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/finance" element={<FinancePage />} />
          <Route path="/learning" element={<LearningPage />} />
          <Route path="/career" element={<CareerPage />} />
          <Route path="/documents" element={<DocumentsPage />} />
          <Route path="/travel" element={<TravelPage />} />
          <Route path="/assistant" element={<AssistantPage />} />
          <Route path="/settings/appearance" element={<AppearancePage />} />
          <Route path="/settings/learning-profile" element={<LearnerProfilePage />} />
          <Route path="/study-plan" element={<StudyPlanPage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/visuals" element={<VisualsPage />} />
          <Route path="/guardian" element={<GuardianPage />} />
          <Route path="/rooms" element={<RoomsPage />} />
          <Route path="/rooms/:id" element={<RoomPage />} />
          <Route path="/insights" element={<InsightsPage />} />
          <Route path="/curriculum" element={<CurriculumPage />} />
          <Route path="/companion" element={<CompanionPage />} />
          <Route path="/settings/ai" element={<AiSettingsPage />} />
          <Route path="/automations" element={<AutomationsPage />} />
          <Route path="/settings/data" element={<DataPage />} />
          <Route path="/story" element={<StoryPage />} />
          <Route path="/life-areas" element={<LifeAreasPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes></Suspense>
      </Shell>
    </WorkspacesProvider>
  );
}
