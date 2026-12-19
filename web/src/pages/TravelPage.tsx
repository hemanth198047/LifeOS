import { useState } from 'react';
import { Badge, Button, Group, Paper, Select, SimpleGrid, Stack, Tabs, Text, Title, Checkbox } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';

function Checklist({ trip }: { trip: string }) {
  const { base } = useBase(); const qc = useQueryClient(); const items = useList<any[]>('trip-check', `/travel/checklist?tripId=${trip}`); const [t, setT] = useState('');
  const refresh = () => { qc.invalidateQueries({ queryKey: ['trip-check'] }); qc.invalidateQueries({ queryKey: ['trip-summary'] }); };
  return <Stack gap={4}><Group><Button size="xs" variant="default" onClick={async () => { await api(`${base}/travel/trips/${trip}/seed-checklist`, 'POST'); refresh(); }}>Add standard list</Button></Group>
    {(items.data ?? []).map((i) => <Group key={i.id} justify="space-between"><Checkbox label={`${i.text}${i.category ? ` (${i.category})` : ''}`} checked={i.done} onChange={async (e) => { await api(`${base}/travel/checklist/${i.id}`, 'PATCH', { done: e.currentTarget.checked }); refresh(); }} />
      <Button size="compact-xs" variant="subtle" color="red" onClick={async () => { await api(`${base}/travel/checklist/${i.id}`, 'DELETE'); refresh(); }}>Remove</Button></Group>)}
    <input aria-label="Add checklist item" placeholder="Add an item and press Enter" value={t} onChange={(e) => setT(e.target.value)} onKeyDown={async (e) => { if (e.key === 'Enter' && t.trim()) { try { await api(`${base}/travel/checklist`, 'POST', { tripId: trip, text: t }); setT(''); refresh(); } catch (x) { notifications.show({ color: 'red', message: (x as ApiError).message }); } } }} /></Stack>;
}

export function TravelPage() {
  const trips = useList<any[]>('res:/travel/trips', '/travel/trips'); const [sel, setSel] = useState<string | null>(null);
  const cur = trips.data?.find((t) => t.id === sel) ?? null; const sum = useList<any>('trip-summary', `/travel/trips/${cur?.id}/summary`, !!cur);
  return (
    <Stack>
      <Title order={3}>Travel and events</Title>
      <Group align="flex-start" wrap="nowrap" gap="lg"><Stack w={360} style={{ flexShrink: 0 }}>
        <ResourceTable path="/travel/trips" storyType="trip" title="Trips and events" fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['trip', 'event'] }, { key: 'name', label: 'Name', required: true }, { key: 'destination', label: 'Where', table: false }, { key: 'startDate', label: 'From', type: 'date' }, { key: 'endDate', label: 'To', type: 'date', table: false }, { key: 'timezone', label: 'Time zone (IANA)', table: false }, { key: 'budget', label: 'Budget', type: 'number', table: false }, { key: 'currency', label: 'Currency', table: false }, { key: 'status', label: 'Status', type: 'select', options: ['planning', 'booked', 'ongoing', 'done', 'cancelled'], table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]}
          rowActions={(r) => <Button size="compact-xs" variant={sel === r.id ? 'filled' : 'light'} onClick={() => setSel(r.id)}>Open</Button>} /></Stack>
        <Stack style={{ flex: 1, minWidth: 0 }}>{!cur ? <Text c="dimmed">Open a trip or event to plan it.</Text> : <>
          <Group><Text fw={700} size="lg">{cur.name}</Text><Badge variant="light">{cur.kind}</Badge><Text size="sm" c="dimmed">{cur.startDate} → {cur.endDate} · {cur.timezone}</Text></Group>
          {sum.data && <Paper withBorder p="sm"><Group gap="lg"><Text size="sm">Budget: {sum.data.budget ?? '–'} {sum.data.budgetCurrency}</Text><Text size="sm">Planned costs: {sum.data.plannedCosts}</Text><Text size="sm">Spent: {sum.data.spent.map((s: any) => `${s.currency} ${s.total}`).join(', ') || '0'}</Text><Text size="sm">Checklist: {sum.data.checklist.done}/{sum.data.checklist.total}</Text></Group></Paper>}
          <Tabs defaultValue="items" keepMounted={false}><Tabs.List><Tabs.Tab value="items">Plan and bookings</Tabs.Tab><Tabs.Tab value="check">Checklist</Tabs.Tab><Tabs.Tab value="expenses">Expenses</Tabs.Tab>{cur.kind === 'event' && <Tabs.Tab value="guests">Guests</Tabs.Tab>}</Tabs.List>
            <Tabs.Panel value="items" pt="md"><ResourceTable path="/travel/items" filter={`tripId=${cur.id}`} defaults={{ tripId: cur.id }} empty="Add flights, hotels, trains, places, schedule items and journal entries." fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['flight', 'hotel', 'train', 'transport', 'place', 'booking', 'schedule', 'journal', 'other'] }, { key: 'title', label: 'What', required: true }, { key: 'startsAt', label: 'Starts', type: 'datetime' }, { key: 'endsAt', label: 'Ends', type: 'datetime', table: false }, { key: 'tz', label: 'Time zone (IANA)', table: false }, { key: 'reference', label: 'Booking reference', table: false }, { key: 'cost', label: 'Cost', type: 'number' }, { key: 'remindMinutes', label: 'Remind (min before)', type: 'number', table: false }, { key: 'details', label: 'Details', type: 'longtext', table: false }]} /></Tabs.Panel>
            <Tabs.Panel value="check" pt="md"><Checklist trip={cur.id} /></Tabs.Panel>
            <Tabs.Panel value="expenses" pt="md"><ResourceTable path="/travel/expenses" filter={`tripId=${cur.id}`} defaults={{ tripId: cur.id }} fields={[{ key: 'spentOn', label: 'Date', type: 'date' }, { key: 'category', label: 'Category' }, { key: 'amount', label: 'Amount', type: 'number', required: true }, { key: 'currency', label: 'Currency' }, { key: 'note', label: 'Note' }]} /></Tabs.Panel>
            <Tabs.Panel value="guests" pt="md"><ResourceTable path="/travel/guests" filter={`tripId=${cur.id}`} defaults={{ tripId: cur.id }} fields={[{ key: 'name', label: 'Guest', required: true }, { key: 'rsvp', label: 'RSVP', type: 'select', options: ['invited', 'yes', 'no', 'maybe'] }, { key: 'notes', label: 'Notes' }]} /></Tabs.Panel>
          </Tabs></>}</Stack></Group>
    </Stack>
  );
}
