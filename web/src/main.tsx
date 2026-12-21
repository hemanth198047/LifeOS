import { UpdatePrompt } from './components/UpdatePrompt';
import React, { useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, type CSSVariablesResolver } from '@mantine/core';
import { Notifications, notifications } from '@mantine/notifications';

// Every toast gets a labelled close button (accessibility)
const showToast = notifications.show;
(notifications as { show: typeof showToast }).show = (n: Parameters<typeof showToast>[0]) => showToast({ closeButtonProps: { 'aria-label': 'Close notification' }, ...n });
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/tiptap/styles.css';
import '@mantine/charts/styles.css';
import '@mantine/spotlight/styles.css';
import './styles.css';
import { App } from './App';
import { DayNight, buildTheme, useApplyExperience, useExperience } from './experience';

// Accessibility: Mantine's default 'dimmed' grey fails WCAG AA contrast on white; use a darker grey for secondary text.
const resolver: CSSVariablesResolver = () => ({ variables: {}, light: { '--mantine-color-dimmed': 'var(--mantine-color-gray-7)' }, dark: { '--mantine-color-dimmed': '#b4b9c4', '--mantine-color-anchor': '#a5acf5' } });

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: false } } });

/** Theme comes from the user's saved experience (ALIVE A1), so it lives inside the query client but outside Mantine. */
function Themed() {
  const { prefs } = useExperience();
  useApplyExperience(prefs);
  const theme = useMemo(() => buildTheme(prefs), [prefs.theme, prefs.experience_mode]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <MantineProvider theme={theme} cssVariablesResolver={resolver} defaultColorScheme="light">
      <DayNight on={prefs.day_night} />
      <Notifications position="top-right" />
      <BrowserRouter><App /><UpdatePrompt /></BrowserRouter>
    </MantineProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}><Themed /></QueryClientProvider>
  </React.StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* offline shell is optional */ }); });
