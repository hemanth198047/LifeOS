import { useState } from 'react';
import { Badge, Button, FileButton, Group, Paper, Stack, Tabs, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { saveFile, today, useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';

export function PeoplePage() {
  const { base } = useBase(); const qc = useQueryClient(); const up = useList<any>('people-upcoming', '/people/upcoming'); const [q, setQ] = useState('');
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>People</Title><Group gap="xs">
        <FileButton accept=".csv,text/csv" onChange={async (f) => { if (!f) return; try { const r = await api(`${base}/people/import`, 'POST', { csv: await f.text() }); notifications.show({ message: `Imported ${r.imported}, skipped ${r.skipped}` }); qc.invalidateQueries(); } catch (e) { fail(e); } }}>{(p) => <Button size="xs" variant="default" {...p}>Import CSV</Button>}</FileButton>
        <Button size="xs" variant="default" onClick={() => saveFile(`${base}/people/export.csv`, 'contacts.csv', 'text/csv').catch(fail)}>Export CSV</Button></Group></Group>
      <Text size="sm" c="dimmed">Private to you. Nothing is scraped or messaged automatically.</Text>
      {up.data && <Paper withBorder p="sm"><Group gap="xs">
        {up.data.dates.map((d: any, i: number) => <Badge key={i} color="grape" variant="light">{d.name}: {d.label.toLowerCase()} · {d.nxt ?? ''}</Badge>)}
        {up.data.followUps.map((f: any) => <Badge key={f.id} color="orange" variant="light">Follow up with {f.name}: {f.followUp}</Badge>)}
        {up.data.reconnect.map((r: any) => <Badge key={r.id} color="blue" variant="light">Reconnect with {r.name}</Badge>)}
        {up.data.dates.length + up.data.followUps.length + up.data.reconnect.length === 0 && <Text size="sm" c="dimmed">Nothing coming up.</Text>}</Group></Paper>}
      <Tabs defaultValue="contacts"><Tabs.List><Tabs.Tab value="contacts">Contacts</Tabs.Tab><Tabs.Tab value="interactions">Interactions and follow-ups</Tabs.Tab><Tabs.Tab value="dates">Important dates</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="contacts" pt="md"><input aria-label="Search contacts" placeholder="Search contacts" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 8 }} />
          <ResourceTable path="/people/contacts" storyType="contact" filter={q ? `q=${encodeURIComponent(q)}` : undefined} fields={[
            { key: 'name', label: 'Name', required: true }, { key: 'category', label: 'Category' }, { key: 'organization', label: 'Organisation' }, { key: 'email', label: 'Email', table: false }, { key: 'phone', label: 'Phone', table: false }, { key: 'birthday', label: 'Birthday', type: 'date' }, { key: 'anniversary', label: 'Anniversary', type: 'date', table: false },
            { key: 'reconnectEveryDays', label: 'Reconnect every (days)', type: 'number', table: false }, { key: 'tags', label: 'Tags', type: 'tags', table: false }, { key: 'giftIdeas', label: 'Gift ideas', type: 'longtext', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }]} /></Tabs.Panel>
        <Tabs.Panel value="interactions" pt="md"><ResourceTable path="/people/interactions" defaults={{ onDate: today() }} fields={[{ key: 'contactId', label: 'Person', type: 'ref', refPath: '/people/contacts', required: true, table: false }, { key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'kind', label: 'How', type: 'select', options: ['chat', 'call', 'meeting', 'message', 'email', 'gift', 'memory'] }, { key: 'note', label: 'Note', type: 'longtext' }, { key: 'followUp', label: 'Follow-up' }, { key: 'followUpDue', label: 'Follow-up due', type: 'date' }, { key: 'followUpDone', label: 'Done', type: 'bool' }]} /></Tabs.Panel>
        <Tabs.Panel value="dates" pt="md"><ResourceTable path="/people/dates" fields={[{ key: 'contactId', label: 'Person', type: 'ref', refPath: '/people/contacts', required: true, table: false }, { key: 'label', label: 'What', required: true }, { key: 'onDate', label: 'Date', type: 'date', required: true }, { key: 'yearly', label: 'Every year', type: 'bool' }]} /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
