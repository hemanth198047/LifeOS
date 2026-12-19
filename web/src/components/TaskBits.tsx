import { Badge, Checkbox, Group, Text, Tooltip } from '@mantine/core';
import { IconCalendar, IconRepeat, IconLock, IconChecklist, IconSubtask } from '@tabler/icons-react';
import { describeRule } from '../lib/parse';
import { PRIORITY_COLOR, PRIORITY_LABEL, type Task } from '../lib/types';

export const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function DueChip({ task }: { task: Task }) {
  if (!task.dueDate) return null;
  const t = todayStr(); const open = task.status !== 'done' && task.status !== 'cancelled';
  const color = open && task.dueDate < t ? 'red' : task.dueDate === t ? 'indigo' : 'gray';
  return <Badge size="sm" variant="light" color={color} leftSection={<IconCalendar size={12} />}>{task.dueDate === t ? 'Today' : task.dueDate}{task.dueTime ? ` ${task.dueTime.slice(0, 5)}` : ''}</Badge>;
}

export function TaskRow({ task, onToggle, onOpen, selected, onSelect }: {
  task: Task; onToggle: (t: Task) => void; onOpen: (t: Task) => void; selected?: boolean; onSelect?: (t: Task, v: boolean) => void;
}) {
  const done = task.status === 'done';
  return (
    <Group wrap="nowrap" py={6} px="xs" gap="sm" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
      {onSelect && <Checkbox size="xs" aria-label={`Select ${task.title}`} checked={!!selected} onChange={(e) => onSelect(task, e.currentTarget.checked)} />}
      <Checkbox radius="xl" aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`} checked={done} onChange={() => onToggle(task)}
        color={PRIORITY_COLOR[task.priority] === 'gray' ? 'indigo' : PRIORITY_COLOR[task.priority]} />
      <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => onOpen(task)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}>
        <Text td={done ? 'line-through' : undefined} c={done ? 'dimmed' : undefined} truncate>{task.title}</Text>
        <Group gap={6} mt={2}>
          <DueChip task={task} />
          {task.priority >= 3 && <Badge size="xs" color={PRIORITY_COLOR[task.priority]} variant="dot">{PRIORITY_LABEL[task.priority]}</Badge>}
          {task.recurrenceRrule && <Tooltip label={describeRule(task.recurrenceRrule)}><IconRepeat size={14} color="gray" /></Tooltip>}
          {task.blockedByCount > 0 && <Tooltip label={`Blocked by ${task.blockedByCount} task(s)`}><IconLock size={14} color="gray" /></Tooltip>}
          {task.subtaskCount > 0 && <Group gap={2}><IconSubtask size={14} color="gray" /><Text size="xs" c="dimmed">{task.subtasksDone}/{task.subtaskCount}</Text></Group>}
          {task.checklistCount > 0 && <Group gap={2}><IconChecklist size={14} color="gray" /><Text size="xs" c="dimmed">{task.checklistDone}/{task.checklistCount}</Text></Group>}
          {task.tags.map((g) => <Badge key={g} size="xs" variant="outline" color="gray">#{g}</Badge>)}
        </Group>
      </div>
    </Group>
  );
}
