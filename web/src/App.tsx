import { useSyncExternalStore } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { auth } from './api';
import { AuthPage } from './pages/AuthPage';
import { Shell } from './Shell';
import { TodayPage } from './pages/TodayPage';
import { LifeAreasPage } from './pages/LifeAreasPage';
import { WorkspacesProvider } from './workspace';

export function App() {
  const user = useSyncExternalStore(auth.subscribe, () => auth.user);
  if (!user) return <AuthPage />;
  return (
    <WorkspacesProvider>
      <Shell>
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/life-areas" element={<LifeAreasPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </WorkspacesProvider>
  );
}
