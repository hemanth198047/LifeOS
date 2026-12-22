import { useEffect, useSyncExternalStore } from 'react';
import { createTheme, useMantineColorScheme, type MantineThemeOverride } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, auth } from './api';

/** ALIVE A1: age-adaptive experience (mode + theme + motion). Server-stored per user, cached locally to avoid a flash on load. */
export type Mode = 'child' | 'teen' | 'young_adult' | 'professional' | 'lifelong';
export type ThemeId = 'sunrise' | 'ocean' | 'forest' | 'space' | 'adventure' | 'creative' | 'scholar' | 'calm' | 'professional' | 'minimalist';
export type Motion = 'auto' | 'full' | 'reduced' | 'off';
export type Prefs = { age_group: 'under13' | 'teen' | 'adult'; experience_mode: Mode; theme: ThemeId; motion: Motion; intensity: number; focus_mode: boolean; text_scale: number; day_night: boolean; family_controls?: boolean; guardian_linked?: boolean; guardian_visible?: boolean };

export const DEFAULTS: Prefs = { age_group: 'adult', experience_mode: 'professional', theme: 'professional', motion: 'auto', intensity: 2, focus_mode: false, text_scale: 100, day_night: false };

export const THEMES: Record<ThemeId, { label: string; color: string; shade: number; blurb: string }> = {
  sunrise: { label: 'Sunrise', color: 'orange', shade: 7, blurb: 'Warm and energetic' },
  ocean: { label: 'Ocean', color: 'cyan', shade: 7, blurb: 'Fresh and clear' },
  forest: { label: 'Forest', color: 'green', shade: 7, blurb: 'Grounded and natural' },
  space: { label: 'Space Explorer', color: 'violet', shade: 6, blurb: 'Curious and bold' },
  adventure: { label: 'Adventure', color: 'red', shade: 8, blurb: 'Playful and daring' },
  creative: { label: 'Creative Studio', color: 'pink', shade: 7, blurb: 'Expressive and bright' },
  scholar: { label: 'Scholar', color: 'blue', shade: 8, blurb: 'Focused and studious' },
  calm: { label: 'Calm', color: 'teal', shade: 7, blurb: 'Quiet and soft' },
  professional: { label: 'Professional', color: 'indigo', shade: 6, blurb: 'Bright and polished (the Livoriyo look)' },
  minimalist: { label: 'Minimalist', color: 'dark', shade: 7, blurb: 'Plain and distraction-free' },
};
export const MODES: Record<Mode, { label: string; blurb: string; theme: ThemeId; scale: number }> = {
  child: { label: 'Children (about 6-12)', blurb: 'Big controls, simple menu, friendly colours', theme: 'sunrise', scale: 115 },
  teen: { label: 'Teen (about 13-17)', blurb: 'Energetic, study and goals first', theme: 'space', scale: 100 },
  young_adult: { label: 'Young adult', blurb: 'College, career and skills', theme: 'ocean', scale: 100 },
  professional: { label: 'Professional', blurb: 'Full dashboard for work and life', theme: 'professional', scale: 100 },
  lifelong: { label: 'Lifelong learner', blurb: 'Any age, learning-first', theme: 'scholar', scale: 100 },
};

// Darker ladders (Tailwind palette, MIT) so white text on filled buttons meets WCAG AA (4.5:1) at shade 7. Mantine's stock orange/green/teal/cyan do not.
type Ladder = [string, string, string, string, string, string, string, string, string, string];
const DARKER: Record<string, Ladder> = {
  orange: ['#FFF7ED', '#FFEDD5', '#FED7AA', '#FDBA74', '#FB923C', '#F97316', '#EA580C', '#C2410C', '#9A3412', '#7C2D12'],
  green: ['#F0FDF4', '#DCFCE7', '#BBF7D0', '#86EFAC', '#4ADE80', '#22C55E', '#16A34A', '#15803D', '#166534', '#14532D'],
  teal: ['#F0FDFA', '#CCFBF1', '#99F6E4', '#5EEAD4', '#2DD4BF', '#14B8A6', '#0D9488', '#0F766E', '#115E59', '#134E4A'],
  cyan: ['#ECFEFF', '#CFFAFE', '#A5F3FC', '#67E8F9', '#22D3EE', '#06B6D4', '#0891B2', '#0E7490', '#155E75', '#164E63'],
};

/** Navigation shown per mode (null = everything). Hidden pages stay reachable by URL; this only simplifies the menu. */
const CHILD_NAV = ['/', '/tasks', '/habits', '/goals', '/learning', '/curriculum', '/study-plan', '/games', '/insights', '/library', '/rooms', '/guardian', '/visuals', '/focus', '/notes', '/progress', '/companion', '/assistant', '/settings/appearance', '/settings/learning-profile'];
const TEEN_HIDE = ['/finance', '/career', '/documents', '/travel', '/family', '/people', '/automations', '/settings/data', '/templates', '/projects', '/vision'];
/** Parent and child accounts: hidden for adults until switched on. Always shown to under-18 and already linked accounts. */
export const guardianShown = (p: Prefs) => p.age_group !== 'adult' || !!p.guardian_visible;
export function navAllowed(mode: Mode, path: string): boolean {
  if (mode === 'child') return CHILD_NAV.includes(path);
  if (mode === 'teen') return !TEEN_HIDE.includes(path);
  return true;
}

const KEY = 'lifeos.experience';
function cached(): Prefs { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; } }

export function useExperience() {
  const user = useSyncExternalStore(auth.subscribe, () => auth.user);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['experience'], enabled: !!user, initialData: cached, initialDataUpdatedAt: 0, staleTime: 60_000,
    queryFn: async () => { const { options: _o, ...p } = await api<Prefs & { options: unknown }>('/me/experience'); try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* optional */ } return p as Prefs; },
  });
  const save = useMutation({
    mutationFn: (patch: Partial<Prefs>) => api<Prefs & { options: unknown }>('/me/experience', 'PUT', patch),
    onMutate: async (patch) => { const prev = qc.getQueryData<Prefs>(['experience']); qc.setQueryData(['experience'], { ...(prev ?? DEFAULTS), ...patch }); return { prev }; },   // optimistic: the page reacts instantly
    onError: (_e, _p, ctx) => { if (ctx?.prev) qc.setQueryData(['experience'], ctx.prev); },
    onSuccess: ({ options: _o, ...p }) => { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* optional */ } qc.setQueryData(['experience'], p); },
  });
  return { prefs: q.data ?? DEFAULTS, save };
}

/** Two-colour gradient per theme (used by buttons, the nav highlight and page accents). Minimalist stays flat on purpose. */
export const GRADIENTS: Record<ThemeId, { from: string; to: string }> = {
  sunrise: { from: 'orange', to: 'pink' }, ocean: { from: 'cyan', to: 'blue' }, forest: { from: 'green', to: 'teal' }, space: { from: 'violet', to: 'indigo' }, adventure: { from: 'red', to: 'orange' },
  creative: { from: 'pink', to: 'grape' }, scholar: { from: 'blue', to: 'indigo' }, calm: { from: 'teal', to: 'cyan' }, professional: { from: 'indigo', to: 'violet' }, minimalist: { from: 'dark', to: 'gray' },
};
export function buildTheme(p: Prefs): MantineThemeOverride {
  const t = THEMES[p.theme];
  const child = p.experience_mode === 'child';
  return createTheme({
    defaultGradient: { ...GRADIENTS[p.theme], deg: 135 },
    components: p.theme === 'minimalist' ? {} : { Card: { defaultProps: { radius: 'md' } }, Paper: { defaultProps: { radius: 'md' } } },
    primaryColor: t.color, primaryShade: { light: t.shade as 6, dark: 6 }, autoContrast: true,
    fontFamily: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
    headings: { fontWeight: child ? '750' : '650' },
    defaultRadius: child ? 'xl' : p.experience_mode === 'teen' ? 'lg' : 'md',
    colors: { ...DARKER, indigo: ['#EEF0FF', '#DDE0FB', '#BDC1F5', '#9AA0EF', '#7C82EA', '#6469E8', '#4F46E5', '#4339CA', '#382FB0', '#2A2390'] },
  });
}

/** Effective motion level: the user's choice, or the device's reduced-motion setting when 'auto'. Focus mode always means off. */
export function effectiveMotion(p: Prefs): 'full' | 'reduced' | 'off' {
  if (p.focus_mode) return 'off';
  if (p.motion !== 'auto') return p.motion;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
}

/** Writes the prefs to <html> so plain CSS can react (see styles.css). */
export function useApplyExperience(p: Prefs) {
  useEffect(() => {
    const el = document.documentElement; el.dataset.motion = effectiveMotion(p); el.dataset.intensity = String(p.intensity); el.dataset.focus = String(p.focus_mode); el.dataset.theme = p.theme;
    el.style.fontSize = `${p.text_scale}%`;
  }, [p]);
  useEffect(() => {
    if (p.motion !== 'auto' || typeof matchMedia !== 'function') return;
    const m = matchMedia('(prefers-reduced-motion: reduce)'); const on = () => { document.documentElement.dataset.motion = effectiveMotion(p); };
    m.addEventListener('change', on); return () => m.removeEventListener('change', on);
  }, [p]);
}

/** Optional day/night colour switch (dark after 19:00 and before 06:00 local time). Renders nothing. */
export function DayNight({ on }: { on: boolean }) {
  const { setColorScheme } = useMantineColorScheme();
  useEffect(() => {
    if (!on) return;
    const tick = () => { const h = new Date().getHours(); setColorScheme(h >= 19 || h < 6 ? 'dark' : 'light'); };
    tick(); const id = setInterval(tick, 10 * 60_000); return () => clearInterval(id);
  }, [on, setColorScheme]);
  return null;
}
