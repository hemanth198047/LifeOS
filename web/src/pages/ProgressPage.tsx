import { useState } from 'react';
import { Badge, Button, Group, NumberInput, Paper, Progress, SimpleGrid, Stack, Switch, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';

export function ProgressPage() {
  const { base } = useBase(); const qc = useQueryClient(); const q = useList<any>('progress', '/progress'); const p = q.data;
  const [name, setName] = useState(''); const [cost, setCost] = useState<number | string>(50);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const refresh = () => qc.invalidateQueries({ queryKey: ['progress'] });
  return (
    <Stack maw={900}>
      <Group justify="space-between"><Title order={3}>Progress</Title>
        <Switch label="Show progress and rewards" checked={!!p?.enabled} onChange={async (e) => { try { await api('/me/settings', 'PUT', { gamification: e.currentTarget.checked }); refresh(); } catch (x) { fail(x); } }} /></Group>
      {!p?.enabled ? <Text c="dimmed">Off by default. When on, points come from work you actually did (tasks, habits, focus, routines, journaling, goals). Nothing expires and nothing is lost if you take a break.</Text> : <>
        <Paper withBorder p="md"><Group justify="space-between"><Text fw={700} size="lg">Level {p.level}</Text><Text>{p.xp} XP · {p.points} points to spend</Text></Group>
          <Progress mt="xs" value={((p.xp - p.levelStartXp) / (p.nextLevelXp - p.levelStartXp)) * 100} aria-label="Progress to next level" /><Text size="xs" c="dimmed">{p.nextLevelXp - p.xp} XP to level {p.level + 1}</Text></Paper>
        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Paper withBorder p="md"><Text fw={600} mb="xs">Achievements</Text>{p.achievements.map((a: any) => <div key={a.id}><Group justify="space-between"><Text size="sm">{a.name}</Text>{a.unlocked ? <Badge color="teal" size="sm">Done</Badge> : <Text size="xs" c="dimmed">{a.progress}/{a.goal}</Text>}</Group><Progress size="xs" value={(a.progress / a.goal) * 100} mb="xs" color={a.unlocked ? 'teal' : 'indigo'} /></div>)}</Paper>
          <Paper withBorder p="md"><Text fw={600} mb="xs">Personal records</Text>{p.records.map((r: any) => <Group key={r.name} justify="space-between"><Text size="sm">{r.name}</Text><Text fw={600}>{r.value}</Text></Group>)}</Paper>
        </SimpleGrid>
        <Paper withBorder p="md"><Text fw={600} mb="xs">Your rewards</Text>
          {p.rewards.map((r: any) => <Group key={r.id} justify="space-between" mb={4}><Text size="sm">{r.name}</Text><Group gap="xs"><Text size="xs" c="dimmed">{r.cost} pts</Text>
            <Button size="compact-xs" disabled={p.points < r.cost} onClick={async () => { try { await api(`${base}/rewards/${r.id}/claim`, 'POST'); refresh(); notifications.show({ message: `Enjoy: ${r.name}` }); } catch (e) { fail(e); } }}>Claim</Button>
            <Button size="compact-xs" variant="subtle" color="red" onClick={async () => { await api(`${base}/rewards/${r.id}`, 'DELETE'); refresh(); }}>Remove</Button></Group></Group>)}
          <Group mt="sm" align="flex-end"><TextInput label="Reward" placeholder="Coffee out, a movie night…" value={name} onChange={(e) => setName(e.currentTarget.value)} /><NumberInput label="Cost (points)" min={1} value={cost} onChange={setCost} w={130} />
            <Button disabled={!name.trim()} onClick={async () => { try { await api(`${base}/rewards`, 'POST', { name, cost }); setName(''); refresh(); } catch (e) { fail(e); } }}>Add</Button></Group></Paper></>}
    </Stack>
  );
}
