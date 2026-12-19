import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from './api';
import { useWorkspaces } from './workspace';
import type { Task } from './lib/types';

/** Shared task mutations with undo toasts. */
export function useTaskActions() {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const base = `/workspaces/${current?.id}`;
  const refresh = () => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['task'] }); qc.invalidateQueries({ queryKey: ['inbox'] }); qc.invalidateQueries({ queryKey: ['tags'] }); };
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });

  const toggle = useMutation({
    mutationFn: (t: Task) => t.status === 'done' ? api(`${base}/tasks/${t.id}/reopen`, 'POST') : api(`${base}/tasks/${t.id}/complete`, 'POST'),
    onSuccess: (_r, t) => {
      refresh();
      if (t.status !== 'done') notifications.show({ message: t.recurrenceRrule ? `“${t.title}” done — next occurrence scheduled` : `Completed “${t.title}”`,
        autoClose: 5000 });
    },
    onError: fail,
  });
  const trash = useMutation({
    mutationFn: (t: Pick<Task, 'id' | 'title'>) => api(`${base}/tasks/${t.id}`, 'DELETE'),
    onSuccess: (_r, t) => { refresh(); notifications.show({ title: 'Moved to trash', message: t.title, autoClose: 6000 }); },
    onError: fail,
  });
  const restore = useMutation({ mutationFn: (id: string) => api(`${base}/tasks/${id}/restore`, 'POST'), onSuccess: refresh, onError: fail });
  const bulk = useMutation({
    mutationFn: (v: { ids: string[]; action: string; value?: string }) => api(`${base}/tasks/bulk`, 'POST', v),
    onSuccess: refresh, onError: fail,
  });
  return { toggle, trash, restore, bulk, refresh, base };
}
