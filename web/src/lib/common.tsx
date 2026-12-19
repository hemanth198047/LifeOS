import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { useWorkspaces } from '../workspace';

/** `/workspaces/{id}` prefix for the current workspace. */
export function useBase() { const { current } = useWorkspaces(); return { base: `/workspaces/${current?.id}`, ready: !!current, wsId: current?.id }; }
export const fmtMin = (m?: number | null) => (m == null ? '–' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
export const HEALTH_COLOR: Record<string, string> = { green: 'teal', amber: 'yellow', red: 'red', paused: 'gray', done: 'blue' };
export const today = () => new Date().toISOString().slice(0, 10);

export function useList<T = any>(key: string, path: string, enabled = true) {
  const { base, ready, wsId } = useBase();
  return useQuery({ queryKey: [key, wsId, path], enabled: ready && enabled, queryFn: () => api<T>(`${base}${path}`) });
}
export function useTaskOptions() {
  const q = useList<{ id: string; title: string; status: string }[]>('tasks', '/tasks?view=all');
  return (q.data ?? []).filter((t) => t.status !== 'done' && t.status !== 'cancelled').map((t) => ({ value: t.id, label: t.title }));
}

/** Authenticated download saved as a file in the browser. */
export async function saveFile(path: string, filename: string, mime = 'text/plain') {
  const { download } = await import('../api');
  const t = await download(path); const u = URL.createObjectURL(new Blob([t], { type: mime }));
  const a = document.createElement('a'); a.href = u; a.download = filename.replace(/[^\p{L}\p{N} ._-]/gu, '_'); a.click(); URL.revokeObjectURL(u);
}
