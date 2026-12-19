export type Task = {
  id: string; parentId: string | null; lifeAreaId: string | null; title: string; description: string | null;
  status: 'todo' | 'in_progress' | 'waiting' | 'someday' | 'done' | 'cancelled';
  priority: number; importance: number | null; urgency: number | null; energy: string | null; difficulty: number | null; value: number | null;
  estimateMinutes: number | null; actualMinutes: number; startDate: string | null; dueDate: string | null; dueTime: string | null; dueTz: string | null;
  deadline: string | null; recurrenceRrule: string | null; recurrenceMode: 'calendar' | 'completion'; recurrenceUntil: string | null;
  waitingFor: string | null; delegatedTo: string | null; customFields: string; completedAt: string | null; tags: string[];
  version?: number; subtaskCount: number; subtasksDone: number; checklistCount: number; checklistDone: number; blockedByCount: number;
};
export type TaskDetail = Task & {
  checklist: { id: string; text: string; done: boolean }[]; comments: { id: string; body: string; createdAt: string; author: string }[];
  activity: { action: string; detail: string | null; createdAt: string }[]; reminders: number[];
  blockedBy: { id: string; title: string; status: string }[]; subtasks: { id: string; title: string; status: string }[];
};
export type Area = { id: string; name: string; color: string; description: string | null };
export const PRIORITY_LABEL = ['None', 'Low', 'Medium', 'High', 'Urgent'];
export const PRIORITY_COLOR = ['gray', 'blue', 'yellow', 'orange', 'red'];
export const STATUS_LABEL: Record<string, string> = { todo: 'To do', in_progress: 'In progress', waiting: 'Waiting for', someday: 'Someday', done: 'Done', cancelled: 'Cancelled' };
