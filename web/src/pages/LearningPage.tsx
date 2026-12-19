import { useState } from 'react';
import { Button, Group, Paper, Progress, SimpleGrid, Stack, Tabs, Text, Title } from '@mantine/core';
import { BarChart } from '@mantine/charts';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { today, useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';

function Review() {
  const { base } = useBase(); const qc = useQueryClient(); const due = useList<any[]>('cards-due', '/learning/cards/due'); const [show, setShow] = useState(false);
  const card = due.data?.[0];
  const grade = async (g: string) => { try { await api(`${base}/learning/cards/${card.id}/review`, 'POST', { grade: g }); setShow(false); qc.invalidateQueries({ queryKey: ['cards-due'] }); qc.invalidateQueries({ queryKey: ['learning-report'] }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } };
  if (!card) return <Text c="dimmed">No cards are due. Add cards below and they will come back on a spaced schedule.</Text>;
  return <Paper withBorder p="xl"><Stack align="center"><Text size="xs" c="dimmed">{due.data!.length} due</Text><Text size="xl" fw={600}>{card.front}</Text>
    {show ? <><Text size="lg">{card.back}</Text><Group><Button color="red" variant="light" onClick={() => grade('again')}>Again</Button><Button variant="light" onClick={() => grade('hard')}>Hard</Button><Button variant="light" color="teal" onClick={() => grade('good')}>Good</Button><Button variant="light" color="blue" onClick={() => grade('easy')}>Easy</Button></Group></> : <Button onClick={() => setShow(true)}>Show answer</Button>}</Stack></Paper>;
}

export function LearningPage() {
  const { base } = useBase(); const rep = useList<any>('learning-report', '/learning/report'); const r = rep.data;
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Learning</Title>{r && <Text size="sm" c="dimmed">Study streak: {r.streakDays} day{r.streakDays === 1 ? '' : 's'} · {r.cardsDue} cards due</Text>}</Group>
      <Tabs defaultValue="review"><Tabs.List><Tabs.Tab value="review">Review</Tabs.Tab><Tabs.Tab value="library">Library</Tabs.Tab><Tabs.Tab value="skills">Skills</Tabs.Tab><Tabs.Tab value="sessions">Study log</Tabs.Tab><Tabs.Tab value="cards">Decks and cards</Tabs.Tab><Tabs.Tab value="report">Report</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="review" pt="md"><Review /></Tabs.Panel>
        <Tabs.Panel value="library" pt="md"><ResourceTable path="/learning/items" storyType="learning_item" empty="Books, courses, articles, videos and podcasts you want to learn from." fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['book', 'article', 'video', 'podcast', 'course', 'other'] }, { key: 'title', label: 'Title', required: true }, { key: 'author', label: 'Author' }, { key: 'status', label: 'Status', type: 'select', options: ['planned', 'in_progress', 'done', 'dropped'] }, { key: 'progress', label: 'Progress %', type: 'number' }, { key: 'examDate', label: 'Exam / deadline', type: 'date', table: false }, { key: 'url', label: 'Link', table: false }, { key: 'highlights', label: 'Highlights', type: 'longtext', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]}
          rowActions={(row) => <Button size="compact-xs" variant="light" onClick={async () => { const n = prompt('How many study sessions?', '6'); if (!n) return; try { const x = await api(`${base}/learning/items/${row.id}/plan`, 'POST', { sessions: Number(n), minutes: 45, everyDays: 3 }); notifications.show({ message: `Created ${x.tasksCreated} study tasks` }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } }}>Make plan</Button>} /></Tabs.Panel>
        <Tabs.Panel value="skills" pt="md"><ResourceTable path="/learning/skills" fields={[{ key: 'name', label: 'Skill', required: true }, { key: 'level', label: 'Level (1-5)', type: 'number' }, { key: 'targetLevel', label: 'Target (1-5)', type: 'number' }, { key: 'roadmap', label: 'Roadmap', type: 'longtext', table: false }]} /></Tabs.Panel>
        <Tabs.Panel value="sessions" pt="md"><ResourceTable path="/learning/sessions" defaults={{ onDate: today() }} fields={[{ key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'minutes', label: 'Minutes', type: 'number', required: true }, { key: 'itemId', label: 'Resource', type: 'ref', refPath: '/learning/items', refLabel: 'title', table: false }, { key: 'skillId', label: 'Skill', type: 'ref', refPath: '/learning/skills', table: false }, { key: 'note', label: 'Note' }]} /></Tabs.Panel>
        <Tabs.Panel value="cards" pt="md"><SimpleGrid cols={{ base: 1, lg: 2 }}>
          <ResourceTable path="/learning/decks" title="Decks" fields={[{ key: 'name', label: 'Deck', required: true }]} />
          <ResourceTable path="/learning/cards" title="Cards" fields={[{ key: 'deckId', label: 'Deck', type: 'ref', refPath: '/learning/decks', required: true, table: false }, { key: 'front', label: 'Front', required: true }, { key: 'back', label: 'Back', required: true }, { key: 'dueOn', label: 'Next review' }]} /></SimpleGrid></Tabs.Panel>
        <Tabs.Panel value="report" pt="md">{r && <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Paper withBorder p="md"><Text fw={600}>Minutes per day (30 days)</Text><BarChart h={200} data={r.perDay} dataKey="day" series={[{ name: 'minutes', color: 'indigo.6' }]} /></Paper>
          <Paper withBorder p="md"><Text fw={600} mb="xs">By resource</Text>{r.perItem.map((i: any) => <Group key={i.title} justify="space-between"><Text size="sm">{i.title}</Text><Text size="sm">{i.minutes} min</Text></Group>)}<Text fw={600} mt="md" mb="xs">By skill</Text>{r.perSkill.map((i: any) => <Group key={i.name} justify="space-between"><Text size="sm">{i.name}</Text><Text size="sm">{i.minutes} min</Text></Group>)}</Paper></SimpleGrid>}</Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
