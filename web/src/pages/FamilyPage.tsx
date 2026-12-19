import { useState } from 'react';
import { Badge, Button, Group, Paper, Select, SimpleGrid, Stack, Tabs, Text, Title, Checkbox } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';

function Shopping() {
  const { base } = useBase(); const qc = useQueryClient(); const lists = useList<any[]>('res:/family/shopping-lists', '/family/shopping-lists'); const [sel, setSel] = useState<string | null>(null);
  const cur = sel ?? lists.data?.[0]?.id ?? null; const items = useList<any[]>('shop-items', `/family/shopping-items?listId=${cur}`, !!cur);
  const [name, setName] = useState(''); const [ln, setLn] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['shop-items'] }); const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  return (
    <Stack>
      <Group><Select placeholder="Choose list" data={(lists.data ?? []).map((l) => ({ value: l.id, label: l.name }))} value={cur} onChange={setSel} aria-label="List" />
        <input aria-label="New list name" placeholder="New list" value={ln} onChange={(e) => setLn(e.target.value)} /><Button size="xs" disabled={!ln.trim()} onClick={async () => { try { const r = await api(`${base}/family/shopping-lists`, 'POST', { name: ln }); setLn(''); qc.invalidateQueries({ queryKey: ['res:/family/shopping-lists'] }); setSel(r.id); } catch (e) { fail(e); } }}>Create list</Button>
        {cur && <Button size="xs" variant="default" onClick={async () => { await api(`${base}/family/shopping-lists/${cur}/checked`, 'DELETE'); refresh(); }}>Clear checked</Button>}</Group>
      {cur && <Paper withBorder p="sm"><Stack gap={4}>
        {(items.data ?? []).map((i) => <Checkbox key={i.id} label={`${i.name}${i.quantity ? ` · ${i.quantity}` : ''}`} checked={i.checked} onChange={async (e) => { await api(`${base}/family/shopping-items/${i.id}`, 'PATCH', { checked: e.currentTarget.checked }); refresh(); }} />)}
        <input aria-label="Add item" placeholder="Add item and press Enter" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={async (e) => { if (e.key === 'Enter' && name.trim()) { try { await api(`${base}/family/shopping-items`, 'POST', { listId: cur, name }); setName(''); refresh(); } catch (x) { fail(x); } } }} /></Stack></Paper>}
    </Stack>
  );
}

export function FamilyPage() {
  const { base } = useBase(); const up = useList<any>('family-upcoming', '/family/upcoming'); const members = useList<any[]>('res:/family/members', '/family/members');
  const lists = useList<any[]>('res:/family/shopping-lists', '/family/shopping-lists');
  const name = (id?: string) => members.data?.find((m) => m.id === id)?.name ?? '';
  return (
    <Stack>
      <Title order={3}>Family and household</Title>
      <Text size="sm" c="dimmed">Shared with members of this workspace. Your journal, finances, documents, contacts and other personal areas are never shown here.</Text>
      {up.data && (up.data.chores.length + up.data.maintenance.length + up.data.birthdays.length + up.data.warranties.length > 0) && <Paper withBorder p="sm"><Text fw={600} size="sm">Coming up (30 days)</Text><Group gap="xs" mt={4}>
        {up.data.chores.map((c: any) => <Badge key={c.id} variant="light">Chore: {c.title} · {c.nextDue}</Badge>)}{up.data.maintenance.map((c: any) => <Badge key={c.id} color="orange" variant="light">{c.name} · {c.nextDue}</Badge>)}
        {up.data.warranties.map((c: any) => <Badge key={c.id} color="red" variant="light">Warranty: {c.name} · {c.warrantyUntil}</Badge>)}{up.data.birthdays.map((c: any) => <Badge key={c.id} color="grape" variant="light">{c.name}'s birthday</Badge>)}</Group></Paper>}
      <Tabs defaultValue="chores"><Tabs.List><Tabs.Tab value="chores">Chores</Tabs.Tab><Tabs.Tab value="shopping">Shopping</Tabs.Tab><Tabs.Tab value="meals">Meals and recipes</Tabs.Tab><Tabs.Tab value="maintenance">Maintenance</Tabs.Tab><Tabs.Tab value="members">Members</Tabs.Tab><Tabs.Tab value="notes">Notes</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="chores" pt="md"><ResourceTable path="/family/chores" empty="No chores yet." fields={[
          { key: 'title', label: 'Chore', required: true }, { key: 'assigneeId', label: 'Assigned to', type: 'ref', refPath: '/family/members', render: (r) => name(r.assigneeId) }, { key: 'everyDays', label: 'Repeat every (days)', type: 'number' }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]}
          rowActions={(r, refresh) => <Button size="compact-xs" variant="light" onClick={async () => { await api(`${base}/family/chores/${r.id}/done`, 'POST'); refresh(); }}>Done</Button>} /></Tabs.Panel>
        <Tabs.Panel value="shopping" pt="md"><Shopping /></Tabs.Panel>
        <Tabs.Panel value="meals" pt="md"><SimpleGrid cols={{ base: 1, lg: 2 }}>
          <ResourceTable path="/family/meals" title="Meal plan" fields={[{ key: 'mealDate', label: 'Date', type: 'date', required: true }, { key: 'slot', label: 'Meal', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, { key: 'title', label: 'What', required: true }, { key: 'recipeId', label: 'Recipe', type: 'ref', refPath: '/family/recipes', refLabel: 'title', table: false }]} />
          <ResourceTable path="/family/recipes" title="Recipes" fields={[{ key: 'title', label: 'Recipe', required: true }, { key: 'servings', label: 'Serves', type: 'number' }, { key: 'ingredients', label: 'Ingredients (one per line)', type: 'longtext', table: false }, { key: 'steps', label: 'Steps', type: 'longtext', table: false }, { key: 'tags', label: 'Tags', type: 'tags' }]}
            rowActions={(r) => (lists.data ?? []).length > 0 ? <Button size="compact-xs" variant="light" onClick={async () => { try { const x = await api(`${base}/family/recipes/${r.id}/to-list?listId=${lists.data![0].id}`, 'POST'); notifications.show({ message: `Added ${x.added} items to ${lists.data![0].name}` }); } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); } }}>To list</Button> : null} /></SimpleGrid></Tabs.Panel>
        <Tabs.Panel value="maintenance" pt="md"><ResourceTable path="/family/maintenance" storyType="maintenance" empty="Track household, vehicle and appliance upkeep and warranties." fields={[
          { key: 'kind', label: 'Type', type: 'select', options: ['household', 'vehicle', 'appliance'] }, { key: 'name', label: 'Item', required: true }, { key: 'everyDays', label: 'Every (days)', type: 'number' }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'warrantyUntil', label: 'Warranty until', type: 'date' }, { key: 'vendor', label: 'Vendor', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]}
          rowActions={(r, refresh) => <Button size="compact-xs" variant="light" onClick={async () => { await api(`${base}/family/maintenance/${r.id}/done`, 'POST'); refresh(); }}>Done</Button>} /></Tabs.Panel>
        <Tabs.Panel value="members" pt="md"><ResourceTable path="/family/members" storyType="family_member" fields={[{ key: 'name', label: 'Name', required: true }, { key: 'relation', label: 'Relation' }, { key: 'birthday', label: 'Birthday', type: 'date' }, { key: 'phone', label: 'Phone' }, { key: 'emergency', label: 'Emergency contact', type: 'bool' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]} /></Tabs.Panel>
        <Tabs.Panel value="notes" pt="md"><ResourceTable path="/family/notes" fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['meeting', 'school', 'activity', 'appointment', 'vacation', 'document'] }, { key: 'title', label: 'Title', required: true }, { key: 'noteDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Details', type: 'longtext', table: false }]} /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
