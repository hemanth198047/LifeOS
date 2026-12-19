import { useEffect, useState } from 'react';
import { Anchor, Badge, Group, Paper, SimpleGrid, Stack, Text, Title } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api, auth } from '../api';
import { useWorkspaces } from '../workspace';
import { useTaskActions } from '../hooks';
import { TaskRow } from '../components/TaskBits';
import { TaskDrawer } from '../components/TaskDrawer';
import type { Task } from '../lib/types';

function greeting(d: Date) { const h = d.getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

/** Command Center v1: priorities, overdue, upcoming, unscheduled and inbox counts. More widgets arrive with calendar/habits/goals. */
import { CompanionGreeting } from '../components/CompanionGreeting';
import { StudyToday } from '../components/StudyToday';
import { NudgeCard } from '../components/NudgeCard';
export function TodayPage() {
  const [now, setNow] = useState(new Date());
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const { current } = useWorkspaces();
  const actions = useTaskActions();
  const user = auth.user!;
  const base = `/workspaces/${current?.id}`;
  const q = (view: string) => useQuery({ queryKey: ['tasks', current?.id, 'today-' + view], enabled: !!current, queryFn: () => api<Task[]>(`${base}/tasks?view=${view}`) }); // eslint-disable-line react-hooks/rules-of-hooks
  const today = q('today'), upcoming = q('upcoming'), unscheduled = q('unscheduled');
  const inbox = useQuery({ queryKey: ['inbox', current?.id], enabled: !!current, queryFn: () => api<unknown[]>(`${base}/inbox`) });
  const gaps = useQuery({ queryKey: ['story-gaps', current?.id], enabled: !!current, queryFn: () => api<any>(`${base}/story/gaps`) });
  const due = [...(today.data ?? [])].sort((a, b) => b.priority - a.priority);
  const top3 = due.slice(0, 3);
  const section = (title: string, items: Task[], empty: string) => (
    <Paper withBorder p="md"><Group justify="space-between" mb="xs"><Text fw={600}>{title}</Text><Badge variant="light" color="gray">{items.length}</Badge></Group>
      {items.length === 0 ? <Text size="sm" c="dimmed">{empty}</Text> : items.slice(0, 8).map((t) => <TaskRow key={t.id} task={t} onToggle={(x) => actions.toggle.mutate(x)} onOpen={(x) => setOpen(x.id)} />)}</Paper>);
  return (
    <Stack gap="xs">
      <CompanionGreeting />
      <StudyToday />
      <NudgeCard />
      <Title order={2}>{greeting(now)}, {user.display_name.split(' ')[0]}</Title>
      <Text c="dimmed">{now.toLocaleDateString(user.locale, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: user.timezone })} · {now.toLocaleTimeString(user.locale, { hour: '2-digit', minute: '2-digit', timeZone: user.timezone })} ({user.timezone})</Text>
      <SimpleGrid cols={{ base: 1, md: 2 }} mt="md">
        {section('Today’s top three', top3, 'Nothing due today. Enjoy the space, or pick something from Upcoming.')}
        {section('Due today & overdue', due, 'You’re clear for today.')}
        {section('Upcoming', upcoming.data ?? [], 'Nothing scheduled ahead.')}
        {section('Unscheduled', unscheduled.data ?? [], 'Every open task has a date.')}
      </SimpleGrid>
      {(gaps.data?.tasksWithoutWhy?.length ?? 0) > 0 && <Paper withBorder p="sm" mt="sm"><Text size="sm"><b>Why?</b> {gaps.data.tasksWithoutWhy.length} important task(s) are not linked to a goal or project, e.g. “{gaps.data.tasksWithoutWhy[0].title}”. <Anchor component={Link} to="/story" size="sm">Connect the story</Anchor></Text></Paper>}
      <Text size="sm" c="dimmed" mt="sm">Inbox: {(inbox.data ?? []).length} item(s) waiting to be processed.</Text>
      <TaskDrawer taskId={open} onClose={() => setOpen(null)} />
    </Stack>
  );
}
