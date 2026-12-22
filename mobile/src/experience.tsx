import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import { MD3DarkTheme, MD3LightTheme, PaperProvider, configureFonts } from 'react-native-paper';
import { useApp } from './app';
import { secrets } from './platform/secrets';

/** ALIVE on mobile: same age-adaptive experience as web (server-stored, cached on device so it applies before sign-in finishes). */
export type Mode = 'child' | 'teen' | 'young_adult' | 'professional' | 'lifelong';
export type ThemeId = 'sunrise' | 'ocean' | 'forest' | 'space' | 'adventure' | 'creative' | 'scholar' | 'calm' | 'professional' | 'minimalist';
export type Motion = 'auto' | 'full' | 'reduced' | 'off';
export type Prefs = { age_group: 'under13' | 'teen' | 'adult'; experience_mode: Mode; theme: ThemeId; motion: Motion; intensity: number; focus_mode: boolean; text_scale: number; day_night: boolean };
export const DEFAULTS: Prefs = { age_group: 'adult', experience_mode: 'professional', theme: 'professional', motion: 'auto', intensity: 2, focus_mode: false, text_scale: 100, day_night: false };

// Primary colours chosen so white text on them meets WCAG AA (same Tailwind-derived hues as the web themes).
/** Mixes two #RRGGBB colours (k = share of b). */
export const mix = (a: string, b: string, k: number) => { const f = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const [x, y] = [f(a), f(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
export const THEMES: Record<ThemeId, { label: string; primary: string; darkPrimary: string; accent: string; blurb: string }> = {
  sunrise: { label: 'Sunrise', primary: '#C2410C', darkPrimary: '#FDBA74', accent: '#DB2777', blurb: 'Warm and energetic' },
  ocean: { label: 'Ocean', primary: '#0E7490', darkPrimary: '#67E8F9', accent: '#2563EB', blurb: 'Fresh and clear' },
  forest: { label: 'Forest', primary: '#15803D', darkPrimary: '#86EFAC', accent: '#0D9488', blurb: 'Grounded and natural' },
  space: { label: 'Space Explorer', primary: '#7C3AED', darkPrimary: '#C4B5FD', accent: '#4F46E5', blurb: 'Curious and bold' },
  adventure: { label: 'Adventure', primary: '#B91C1C', darkPrimary: '#FCA5A5', accent: '#EA580C', blurb: 'Playful and daring' },
  creative: { label: 'Creative Studio', primary: '#BE185D', darkPrimary: '#F9A8D4', accent: '#9333EA', blurb: 'Expressive and bright' },
  scholar: { label: 'Scholar', primary: '#1D4ED8', darkPrimary: '#93C5FD', accent: '#4F46E5', blurb: 'Focused and studious' },
  calm: { label: 'Calm', primary: '#0F766E', darkPrimary: '#5EEAD4', accent: '#0891B2', blurb: 'Quiet and soft' },
  professional: { label: 'Livoriyo', primary: '#0F6B63', darkPrimary: '#6FD3C6', accent: '#C9791A', blurb: 'Warm and calm (bright and playful for children)' },
  minimalist: { label: 'Minimalist', primary: '#374151', darkPrimary: '#D1D5DB', accent: '#6B7280', blurb: 'Plain and distraction-free' },
};
/** Page, card and text colours. Children get a bright look, everyone else the warm one. A theme picked by hand keeps its own main colour. */
export type Look = { child: boolean; page: string; card: string; line: string; ink: string; muted: string; fab: string; onFab: string; heading: string; primary?: string };
export function lookFor(mode: Mode, theme: ThemeId, dark: boolean): Look {
  const child = mode === 'child'; const own = theme === 'professional' || (child && theme === 'sunrise');
  const base = child
    ? { child, heading: 'Baloo2_800ExtraBold', fab: '#FF7A59', onFab: '#3A0E00', ...(dark ? { page: '#151728', card: '#20233A', line: '#343A66', ink: '#F0F2FF', muted: '#B4B9DA' } : { page: '#EEF3FF', card: '#FFFFFF', line: '#CBD8FF', ink: '#1D2340', muted: '#4A5270' }) }
    : { child, heading: 'Fraunces_600SemiBold', fab: '#E5962D', onFab: '#2B1A02', ...(dark ? { page: '#14191A', card: '#1E2526', line: '#333C3B', ink: '#F4EFE3', muted: '#AFB6B2' } : { page: '#FAF5EA', card: '#FFFDF8', line: '#EADFC8', ink: '#1E2A32', muted: '#5C6670' }) };
  return { ...base, primary: own ? (child ? (dark ? '#B3A9FF' : '#3D2FC4') : (dark ? '#6FD3C6' : '#0F6B63')) : undefined };
}
export const MODES: Record<Mode, { label: string; blurb: string; theme: ThemeId; scale: number }> = {
  child: { label: 'Children (about 6-12)', blurb: 'Big controls, simple menu, friendly colours', theme: 'sunrise', scale: 115 },
  teen: { label: 'Teen (about 13-17)', blurb: 'Energetic, study and goals first', theme: 'space', scale: 100 },
  young_adult: { label: 'Young adult', blurb: 'College, career and skills', theme: 'ocean', scale: 100 },
  professional: { label: 'Professional', blurb: 'Full dashboard for work and life', theme: 'professional', scale: 100 },
  lifelong: { label: 'Lifelong learner', blurb: 'Any age, learning-first', theme: 'scholar', scale: 100 },
};

/** Same allow-lists as web (`experience.tsx`). Keys are web paths; ROUTE_PATH maps mobile route names onto them. */
const CHILD_NAV = ['/', '/tasks', '/habits', '/goals', '/learning', '/curriculum', '/study-plan', '/games', '/insights', '/library', '/rooms', '/guardian', '/visuals', '/focus', '/notes', '/progress', '/companion', '/assistant', '/settings/appearance', '/settings/learning-profile'];
const TEEN_HIDE = ['/finance', '/career', '/documents', '/travel', '/family', '/people', '/automations', '/settings/data', '/templates', '/projects', '/vision'];
export const ROUTE_PATH: Record<string, string> = {
  Calendar: '/calendar', Planner: '/planner', Projects: '/projects', Vision: '/vision', Routines: '/routines', Reviews: '/reviews', TasksPlus: '/tasks', NotesPlus: '/notes', HabitsPlus: '/habits', GoalsPlus: '/goals',
  Focus: '/focus', Time: '/time', Family: '/family', Finance: '/finance', Learning: '/learning', Career: '/career', Travel: '/travel', Documents: '/documents', PeopleHub: '/people', Journal: '/journal', Wellbeing: '/wellbeing',
  StudyToday: '/study-plan', StudyPlan: '/study-plan', LibraryM: '/library', Rooms: '/rooms', Room: '/rooms', Insights: '/insights', GuardianM: '/guardian', Analytics: '/analytics', Progress: '/progress', Templates: '/templates', Story: '/story',
  LifeAreas: '/life-areas', Assistant: '/assistant', AiSettings: '/settings/ai', Automations: '/automations', Notifications: '/notifications', Data: '/settings/data', Games: '/games', Curriculum: '/curriculum', Companion: '/companion',
  Visuals: '/visuals', Appearance: '/settings/appearance', LearnerProfile: '/settings/learning-profile', Inbox: '/inbox', Goals: '/goals', People: '/people', Places: '/places',
};
export function navAllowed(mode: Mode, path: string): boolean {
  if (mode === 'child') return CHILD_NAV.includes(path);
  if (mode === 'teen') return !TEEN_HIDE.includes(path);
  return true;
}
/** Items with no web path (Settings, Search, Server inbox) are always shown. */
export function routeAllowed(mode: Mode, route: string): boolean { const p = ROUTE_PATH[route]; return p === undefined ? ['Settings', 'Search', 'ServerInbox', 'CompanionStudio', 'MoreGroup', 'PlanWizard'].includes(route) || mode !== 'child' : navAllowed(mode, p); }

export function effectiveMotion(p: Prefs, reduceOs: boolean): 'full' | 'reduced' | 'off' { if (p.focus_mode) return 'off'; if (p.motion !== 'auto') return p.motion; return reduceOs ? 'reduced' : 'full'; }

type Ctx = { prefs: Prefs; motion: 'full' | 'reduced' | 'off'; mode: Mode; minor: boolean; save: (patch: Partial<Prefs>) => Promise<string | null>; reload: () => void };
const C = createContext<Ctx>({ prefs: DEFAULTS, motion: 'full', mode: 'professional', minor: false, save: async () => null, reload: () => {} });
export const useExperience = () => useContext(C);
const KEY = 'lifeos.experience';

/** Wraps the app: loads prefs, builds the Paper theme from them, and applies text size, colour scheme and mode. */
export function ExperienceProvider({ children }: { children: React.ReactNode }) {
  const { session, signedIn } = useApp(); const sys = useColorScheme(); const [prefs, setPrefs] = useState<Prefs>(DEFAULTS); const [reduceOs, setReduceOs] = useState(false); const [tick, setTick] = useState(0); const [hour, setHour] = useState(new Date().getHours());
  useEffect(() => { secrets.get(KEY).then((v) => { if (v) try { setPrefs({ ...DEFAULTS, ...JSON.parse(v) }); } catch { /* ignore */ } }).catch(() => {}); }, []);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduceOs).catch(() => {}); const s = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceOs); return () => s.remove(); }, []);
  useEffect(() => { if (!prefs.day_night) return; const id = setInterval(() => setHour(new Date().getHours()), 10 * 60_000); return () => clearInterval(id); }, [prefs.day_night]);
  useEffect(() => {
    if (!signedIn) return; let live = true;
    session.request<any>('GET', '/me/experience').then((r) => { if (!live) return; const { options: _o, ...p } = r; setPrefs({ ...DEFAULTS, ...p }); secrets.set(KEY, JSON.stringify(p)).catch(() => {}); }).catch(() => { /* offline: keep cached */ });
    return () => { live = false; };
  }, [signedIn, session, tick]);
  const save = useCallback(async (patch: Partial<Prefs>) => {
    const prev = prefs; const next = { ...prefs, ...patch }; setPrefs(next);
    try { const { options: _o, ...p } = await session.request<any>('PUT', '/me/experience', patch); setPrefs({ ...DEFAULTS, ...p }); secrets.set(KEY, JSON.stringify(p)).catch(() => {}); return null; }
    catch (e: any) { setPrefs(prev); return e?.message ?? 'Could not save'; }
  }, [prefs, session]);
  const dark = prefs.day_night ? (hour >= 19 || hour < 6) : sys === 'dark';
  const theme = useMemo(() => {
    const base = dark ? MD3DarkTheme : MD3LightTheme; const t = THEMES[prefs.theme]; const s = prefs.text_scale / 100;
    const fonts = configureFonts({ config: Object.fromEntries(Object.entries(base.fonts).map(([k, f]: any) => [k, { ...f, fontSize: f.fontSize ? Math.round(f.fontSize * s) : f.fontSize, lineHeight: f.lineHeight ? Math.round(f.lineHeight * s) : f.lineHeight }])) as any });
    const look = lookFor(prefs.experience_mode, prefs.theme, dark);
    const primary = look.primary ?? (dark ? t.darkPrimary : t.primary);
    const flat = prefs.theme === 'minimalist' || prefs.focus_mode; const W = look.card; const tint = (k: number) => mix(W, primary, flat ? k / 3 : k);
    const elevation = { level0: 'transparent', level1: look.card, level2: tint(dark ? 0.2 : 0.14), level3: tint(dark ? 0.26 : 0.2), level4: tint(dark ? 0.3 : 0.24), level5: tint(dark ? 0.34 : 0.28) };
    return { ...base, fonts, roundness: prefs.experience_mode === 'child' ? 6 : prefs.experience_mode === 'teen' ? 5 : 4, colors: { ...base.colors, primary, onPrimary: dark ? '#111827' : '#FFFFFF', primaryContainer: dark ? t.primary : mix('#FFFFFF', primary, 0.22), onPrimaryContainer: dark ? '#FFFFFF' : '#111827',
      secondary: dark ? mix(t.accent, '#FFFFFF', 0.45) : t.accent, tertiary: flat ? primary : dark ? mix(t.accent, '#FFFFFF', 0.45) : t.accent, secondaryContainer: dark ? mix('#1B1C2B', t.accent, 0.4) : mix('#FFFFFF', t.accent, 0.2), elevation, flat, look, background: look.page, surface: look.card } as any };
  }, [dark, prefs.theme, prefs.text_scale, prefs.experience_mode, prefs.focus_mode]);
  const value = useMemo<Ctx>(() => ({ prefs, motion: effectiveMotion(prefs, reduceOs), mode: prefs.experience_mode, minor: prefs.age_group !== 'adult', save, reload: () => setTick((x) => x + 1) }), [prefs, reduceOs, save]);
  return <C.Provider value={value}><PaperProvider theme={theme}>{children}</PaperProvider></C.Provider>;
}
export { MD3LightTheme };
