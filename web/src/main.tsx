import React from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider, createTheme, type CSSVariablesResolver } from '@mantine/core';
import { Notifications } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import '@mantine/core/styles.css';
import '@mantine/notifications/styles.css';
import '@mantine/dates/styles.css';
import '@mantine/tiptap/styles.css';
import '@mantine/charts/styles.css';
import '@mantine/spotlight/styles.css';
import { App } from './App';

// Palette from master prompt section 46 (starting palette).
// Accessibility: Mantine's default 'dimmed' grey fails WCAG AA contrast on white; use a darker grey for secondary text.
const resolver: CSSVariablesResolver = () => ({ variables: {}, light: { '--mantine-color-dimmed': 'var(--mantine-color-gray-7)' }, dark: {} });

const theme = createTheme({
  primaryColor: 'indigo',
  fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  headings: { fontWeight: '650' },
  defaultRadius: 'md',
  colors: {
    indigo: ['#EEF0FF', '#DDE0FB', '#BDC1F5', '#9AA0EF', '#7C82EA', '#6469E8', '#4F46E5', '#4339CA', '#382FB0', '#2A2390'],
  },
});

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MantineProvider theme={theme} cssVariablesResolver={resolver} defaultColorScheme="light">
      <Notifications position="top-right" />
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: false } } })}>
        <BrowserRouter><App /></BrowserRouter>
      </QueryClientProvider>
    </MantineProvider>
  </React.StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* offline shell is optional */ }); });
