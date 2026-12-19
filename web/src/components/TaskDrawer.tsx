import { StoryButton } from './StoryPanel';
import { useEffect, useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, Divider, Drawer, Group, MultiSelect, NumberInput, Select, SegmentedControl, Stack, TagsInput, Text, TextInput, Textarea, Title } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconTrash, IconCopy, IconTemplate, IconPlayerSkipForward } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { useTaskActions } from '../hooks';
import { describeRule, RECURRENCE_PRESETS } from '../lib/parse';
import { PRIORITY_LABEL, STATUS_LABEL, type Area, type Task, type TaskDetail } from '../lib/types';

const REMINDERS = [0, 5, 10, 15, 30, 60, 120, 1440].map((m) => ({ value: String(m), label: m === 0 ? 'At due time' : m < 60 ? `${m} min before` : m < 1440 ? `${m / 60} h before` : '1 day before' }));
const lvl = (n: number | null) => (n == null ? null : String(n));
const num = (v: string | null) => (v ? Number(v) : null);

/** Full task editor. `taskId` null + `initial` creates a new task (used by inbox conversion). */
export function TaskDrawer({ taskId, initial, inboxId, onClose }: { taskId: string | null; initial?: Partial<Task> & { reminders?: number[] }; inboxId?: string; onClose: () => void }) {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const actions = useTaskActions();
  const base = `/workspaces/${current?.id}`;
  const opened = taskId !== null || !!initial;
  const detail = useQuery({ queryKey: ['task', taskId], enabled: !!taskId, queryFn: () => api<TaskDetail>(`${base}/tasks/${taskId}`) });
  const areas = useQuery({ queryKey: ['areas', current?.id], enabled: opened, queryFn: () => api<Area[]>(`${base}/life-areas`) });
  const tagList = useQuery({ queryKey: ['tags', current?.id], enabled: opened, queryFn: () => api<{ name: string }[]>(`${base}/tags`) });
  const candidates = useQuery({ queryKey: ['tasks', 'deps', current?.id], enabled: !!taskId, queryFn: () => api<Task[]>(`${base}/tasks?view=open`) });
  const d = detail.data;
  const [newItem, setNewItem] = useState(''); const [comment, setComment] = useState(''); const [subs, setSubs] = useState('');

  const form = useForm({
    initialValues: {
      title: '', description: '', status: 'todo', priority: '0', lifeAreaId: '' as string, dueDate: null as string | null, dueTime: '', startDate: null as string | null, deadline: null as string | null,
      estimateMinutes: '' as number | string, actualMinutes: 0 as number | string, energy: '', importance: '', urgency: '', difficulty: '', value: '',
      recurrenceRrule: '', recurrenceMode: 'calendar', recurrenceUntil: null as string | null, waitingFor: '', delegatedTo: '', tags: [] as string[], reminders: [] as string[],
    },
    validate: { title: (v) => (v.trim() ? null : 'Title is required') },
  });
  useEffect(() => {
    const t: any = d ?? initial; if (!t) return;
    form.setValues({
      title: t.title ?? '', description: t.description ?? '', status: t.status ?? 'todo', priority: String(t.priority ?? 0), lifeAreaId: t.lifeAreaId ?? '',
      dueDate: t.dueDate ?? null, dueTime: t.dueTime?.slice(0, 5) ?? '', startDate: t.startDate ?? null, deadline: t.deadline ?? null,
      estimateMinutes: t.estimateMinutes ?? '', actualMinutes: t.actualMinutes ?? 0, energy: t.energy ?? '', importance: lvl(t.importance) ?? '', urgency: lvl(t.urgency) ?? '',
      difficulty: lvl(t.difficulty) ?? '', value: lvl(t.value) ?? '', recurrenceRrule: t.recurrenceRrule ?? '', recurrenceMode: t.recurrenceMode ?? 'calendar',
      recurrenceUntil: t.recurrenceUntil ?? null, waitingFor: t.waitingFor ?? '', delegatedTo: t.delegatedTo ?? '', tags: t.tags ?? [], reminders: (t.reminders ?? []).map(String),
    });
    form.resetDirty();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id, d?.version, initial]);

  const payload = (v: typeof form.values) => ({
    title: v.title, description: v.description || null, status: v.status, priority: Number(v.priority), lifeAreaId: v.lifeAreaId || null, parentId: d?.parentId ?? (initial as any)?.parentId ?? null,
    dueDate: v.dueDate, dueTime: v.dueTime || null, dueTz: v.dueDate ? Intl.DateTimeFormat().resolvedOptions().timeZone : null, startDate: v.startDate, deadline: v.deadline,
    estimateMinutes: v.estimateMinutes === '' ? null : Number(v.estimateMinutes), actualMinutes: Number(v.actualMinutes) || 0, energy: v.energy || null,
    importance: num(v.importance), urgency: num(v.urgency), difficulty: num(v.difficulty), value: num(v.value),
    recurrenceRrule: v.recurrenceRrule || null, recurrenceMode: v.recurrenceMode, recurrenceUntil: v.recurrenceUntil, waitingFor: v.waitingFor || null, delegatedTo: v.delegatedTo || null,
    tags: v.tags, reminders: v.reminders.map(Number), customFields: d?.customFields ? JSON.parse(d.customFields) : {},
  });
  const onError = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const save = useMutation({
    mutationFn: async (v: typeof form.values) => {
      if (taskId) return api(`${base}/tasks/${taskId}`, 'PUT', payload(v));
      if (inboxId) return api(`${base}/inbox/${inboxId}/convert`, 'POST', payload(v));
      return api(`${base}/tasks`, 'POST', payload(v));
    },
    onSuccess: () => { actions.refresh(); notifications.show({ message: 'Saved' }); onClose(); }, onError,
  });
  const sub = (fn: () => Promise<unknown>, after?: () => void) => useMutation({ mutationFn: fn, onSuccess: () => { qc.invalidateQueries({ queryKey: ['task', taskId] }); actions.refresh(); after?.(); }, onError });
  const addItem = sub(() => api(`${base}/tasks/${taskId}/checklist`, 'POST', { text: newItem }), () => setNewItem(''));
  const toggleItem = useMutation({ mutationFn: (i: { id: string; done: boolean }) => api(`${base}/tasks/${taskId}/checklist/${i.id}`, 'PUT', { done: i.done }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['task', taskId] }); actions.refresh(); }, onError });
  const delItem = useMutation({ mutationFn: (id: string) => api(`${base}/tasks/${taskId}/checklist/${id}`, 'DELETE'), onSuccess: () => qc.invalidateQueries({ queryKey: ['task', taskId] }), onError });
  const addComment = sub(() => api(`${base}/tasks/${taskId}/comments`, 'POST', { text: comment }), () => setComment(''));
  const split = sub(() => api(`${base}/tasks/${taskId}/split`, 'POST', { titles: subs.split('\n').filter((s) => s.trim()) }), () => setSubs(''));
  const addDep = useMutation({ mutationFn: (id: string) => api(`${base}/tasks/${taskId}/dependencies`, 'POST', { blockedByTaskId: id }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['task', taskId] }); actions.refresh(); }, onError });
  const delDep = useMutation({ mutationFn: (id: string) => api(`${base}/tasks/${taskId}/dependencies/${id}`, 'DELETE'), onSuccess: () => { qc.invalidateQueries({ queryKey: ['task', taskId] }); actions.refresh(); }, onError });
  const dup = useMutation({ mutationFn: () => api(`${base}/tasks/${taskId}/duplicate`, 'POST'), onSuccess: () => { actions.refresh(); notifications.show({ message: 'Duplicated' }); }, onError });
  const skip = useMutation({ mutationFn: () => api(`${base}/tasks/${taskId}/skip`, 'POST'), onSuccess: () => { actions.refresh(); notifications.show({ message: 'Occurrence skipped' }); }, onError });
  const asTemplate = useMutation({ mutationFn: () => api(`${base}/task-templates`, 'POST', { name: form.values.title, fromTaskId: taskId }), onSuccess: () => notifications.show({ message: 'Saved as template' }), onError });

  const rrulePreset = RECURRENCE_PRESETS.some((p) => p.value === form.values.recurrenceRrule);
  const levels = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));

  return (
    <Drawer opened={opened} onClose={onClose} position="right" size="lg" title={<Title order={4}>{taskId ? 'Task' : 'New task'}</Title>} trapFocus>
      <form onSubmit={form.onSubmit((v) => save.mutate(v))}>
        <Stack gap="sm">{taskId && <StoryButton type="task" id={taskId} label="Story: who, where, why, how" />}
          <TextInput label="Title" data-autofocus {...form.getInputProps('title')} />
          <Textarea label="Description" autosize minRows={2} maxRows={8} {...form.getInputProps('description')} />
          <Group grow>
            <Select label="Status" allowDeselect={false} data={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} {...form.getInputProps('status')} />
            <Select label="Priority" allowDeselect={false} data={PRIORITY_LABEL.map((label, i) => ({ value: String(i), label }))} {...form.getInputProps('priority')} />
          </Group>
          <Select label="Life area" clearable data={(areas.data ?? []).map((a) => ({ value: a.id, label: a.name }))} {...form.getInputProps('lifeAreaId')} />
          <Group grow align="flex-end">
            <DateInput label="Due date" clearable valueFormat="YYYY-MM-DD" {...form.getInputProps('dueDate')} />
            <TimeInput label="Due time" {...form.getInputProps('dueTime')} />
          </Group>
          <Group grow>
            <DateInput label="Start date" clearable valueFormat="YYYY-MM-DD" {...form.getInputProps('startDate')} />
            <DateInput label="Hard deadline" clearable valueFormat="YYYY-MM-DD" {...form.getInputProps('deadline')} />
          </Group>
          <MultiSelect label="Reminders" data={REMINDERS} {...form.getInputProps('reminders')} />
          <TagsInput label="Tags" data={(tagList.data ?? []).map((t) => t.name)} {...form.getInputProps('tags')} />
          <Select label="Repeat" data={[...RECURRENCE_PRESETS.map((p) => ({ value: p.value || 'none', label: p.label })), ...(rrulePreset ? [] : [{ value: form.values.recurrenceRrule, label: describeRule(form.values.recurrenceRrule) }])]}
            value={form.values.recurrenceRrule || 'none'} allowDeselect={false} onChange={(v) => form.setFieldValue('recurrenceRrule', !v || v === 'none' ? '' : v)} />
          {form.values.recurrenceRrule && (
            <Group align="flex-end">
              <SegmentedControl data={[{ value: 'calendar', label: 'On a schedule' }, { value: 'completion', label: 'After completion' }]} {...form.getInputProps('recurrenceMode')} />
              <DateInput label="Repeat until" clearable valueFormat="YYYY-MM-DD" {...form.getInputProps('recurrenceUntil')} />
              {taskId && <Button variant="light" size="xs" leftSection={<IconPlayerSkipForward size={14} />} onClick={() => skip.mutate()}>Skip this occurrence</Button>}
            </Group>
          )}
          <Group grow>
            <NumberInput label="Estimate (min)" min={0} {...form.getInputProps('estimateMinutes')} />
            <NumberInput label="Actual (min)" min={0} {...form.getInputProps('actualMinutes')} />
            <Select label="Energy" clearable data={['low', 'medium', 'high']} {...form.getInputProps('energy')} />
          </Group>
          <Group grow>
            <Select label="Importance" clearable data={levels} {...form.getInputProps('importance')} />
            <Select label="Urgency" clearable data={levels} {...form.getInputProps('urgency')} />
            <Select label="Difficulty" clearable data={levels} {...form.getInputProps('difficulty')} />
            <Select label="Value" clearable data={levels} {...form.getInputProps('value')} />
          </Group>
          {form.values.status === 'waiting' && <TextInput label="Waiting for" {...form.getInputProps('waitingFor')} />}
          <TextInput label="Delegated to" {...form.getInputProps('delegatedTo')} />
          <Group justify="space-between">
            <Group gap="xs">
              {taskId && <>
                <Button variant="subtle" size="xs" leftSection={<IconCopy size={14} />} onClick={() => dup.mutate()}>Duplicate</Button>
                <Button variant="subtle" size="xs" leftSection={<IconTemplate size={14} />} onClick={() => asTemplate.mutate()}>Save as template</Button>
                <Button variant="subtle" size="xs" color="red" leftSection={<IconTrash size={14} />} onClick={() => { actions.trash.mutate({ id: taskId, title: form.values.title }); onClose(); }}>Delete</Button>
              </>}
            </Group>
            <Button type="submit" loading={save.isPending}>{taskId ? 'Save changes' : 'Create task'}</Button>
          </Group>
        </Stack>
      </form>

      {taskId && d && (
        <Stack mt="lg" gap="md">
          <Divider label="Checklist" />
          {d.checklist.map((i) => (
            <Group key={i.id} justify="space-between">
              <Checkbox label={i.text} checked={i.done} onChange={(e) => toggleItem.mutate({ id: i.id, done: e.currentTarget.checked })} />
              <ActionIcon variant="subtle" color="gray" aria-label={`Remove ${i.text}`} onClick={() => delItem.mutate(i.id)}><IconTrash size={14} /></ActionIcon>
            </Group>
          ))}
          <Group><TextInput style={{ flex: 1 }} placeholder="Add checklist item" value={newItem} onChange={(e) => setNewItem(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && newItem.trim()) { e.preventDefault(); addItem.mutate(); } }} /></Group>

          <Divider label="Subtasks" />
          {d.subtasks.map((s) => <Group key={s.id} gap="xs"><Badge size="xs" variant="light">{STATUS_LABEL[s.status]}</Badge><Text size="sm">{s.title}</Text></Group>)}
          <Textarea placeholder="Split into subtasks — one per line" autosize minRows={2} value={subs} onChange={(e) => setSubs(e.currentTarget.value)} />
          <Button variant="light" size="xs" disabled={!subs.trim()} onClick={() => split.mutate()}>Add subtasks</Button>

          <Divider label="Blocked by" />
          {d.blockedBy.map((b) => <Group key={b.id} justify="space-between"><Text size="sm" td={b.status === 'done' ? 'line-through' : undefined}>{b.title}</Text><Button size="compact-xs" variant="subtle" onClick={() => delDep.mutate(b.id)}>Remove</Button></Group>)}
          <Select placeholder="Add a task this depends on" searchable clearable value={null}
            data={(candidates.data ?? []).filter((c) => c.id !== taskId && !d.blockedBy.some((b) => b.id === c.id)).map((c) => ({ value: c.id, label: c.title }))}
            onChange={(v) => v && addDep.mutate(v)} />

          <Divider label="Comments" />
          {d.comments.map((c) => <div key={c.id}><Text size="xs" c="dimmed">{c.author} · {new Date(c.createdAt).toLocaleString()}</Text><Text size="sm">{c.body}</Text></div>)}
          <Group align="flex-end"><Textarea style={{ flex: 1 }} autosize minRows={1} placeholder="Add a comment" value={comment} onChange={(e) => setComment(e.currentTarget.value)} /><Button size="xs" disabled={!comment.trim()} onClick={() => addComment.mutate()}>Post</Button></Group>

          <Divider label="Activity" />
          {d.activity.map((a, i) => <Text key={i} size="xs" c="dimmed">{new Date(a.createdAt).toLocaleString()} · {a.action.replace(/_/g, ' ')}{a.detail ? ` — ${a.detail}` : ''}</Text>)}
        </Stack>
      )}
    </Drawer>
  );
}
