import { useState } from 'react';
import { Badge, Button, FileButton, Group, Paper, SimpleGrid, Stack, Switch, Table, Text, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, authedFetch } from '../api';
import { useBase } from '../lib/common';

const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
async function saveBlob(path: string, filename: string) {
  const r = await authedFetch(path); if (!r.ok) throw new ApiError(r.status, 'Download failed');
  const u = URL.createObjectURL(await r.blob()); const a = document.createElement('a'); a.href = u; a.download = filename; a.click(); URL.revokeObjectURL(u);
}

function Admin() {
  const qc = useQueryClient(); const me = useQuery({ queryKey: ['admin', 'me'], queryFn: () => api<{ admin: boolean }>('/admin/me') }); const ov = useQuery({ queryKey: ['admin', 'overview'], enabled: !!me.data?.admin, retry: false, queryFn: () => api<any>('/admin/overview') }); const us = useQuery({ queryKey: ['admin', 'users'], enabled: ov.isSuccess, queryFn: () => api<any[]>('/admin/users') });
  if (!ov.data) return null; const o = ov.data;
  const set = async (id: string, patch: any) => { try { await api(`/admin/users/${id}`, 'PATCH', patch); qc.invalidateQueries({ queryKey: ['admin'] }); } catch (e) { fail(e); } };
  return (
    <Stack>
      <Title order={4}>Administration</Title>
      <SimpleGrid cols={{ base: 2, sm: 4 }}>{[['Accounts', o.users], ['Workspaces', o.workspaces], ['Tasks', o.tasks], ['Database', `${(o.databaseBytes / 1048576).toFixed(1)} MB`], ['AI requests (24h)', o.aiRequests24h], ['Automation failures (24h)', o.automationFailures24h]].map(([l, v]) => <Paper withBorder p="xs" key={l as string}><Text size="xs" c="dimmed">{l}</Text><Text fw={600}>{v as any}</Text></Paper>)}</SimpleGrid>
      <Text size="xs" c="dimmed">Administrators see accounts and totals, never anyone's content.</Text>
      <Table withTableBorder><Table.Thead><Table.Tr><Table.Th>Account</Table.Th><Table.Th>Created</Table.Th><Table.Th>Admin</Table.Th><Table.Th>Disabled</Table.Th></Table.Tr></Table.Thead><Table.Tbody>
        {(us.data ?? []).map((u) => <Table.Tr key={u.id}><Table.Td>{u.displayName} <Text span size="xs" c="dimmed">{u.email}</Text></Table.Td><Table.Td>{new Date(u.createdAt).toLocaleDateString()}</Table.Td>
          <Table.Td><Switch checked={u.isAdmin} aria-label="Administrator" onChange={(e) => set(u.id, { isAdmin: e.currentTarget.checked })} /></Table.Td>
          <Table.Td><Switch color="red" checked={!!u.disabledAt} aria-label="Disabled" onChange={(e) => set(u.id, { disabled: e.currentTarget.checked })} /></Table.Td></Table.Tr>)}
      </Table.Tbody></Table>
    </Stack>
  );
}

export function DataPage() {
  const { base } = useBase(); const [csv, setCsv] = useState(''); const [res, setRes] = useState<any>(null);
  const load = async (f: File | null) => { if (f) setCsv(await f.text()); };
  const run = async (dryRun: boolean) => { try { const r = await api<any>(`${base}/tasks/import`, 'POST', { csv, dryRun }); setRes(r); if (!dryRun && r.imported) notifications.show({ message: `${r.imported} tasks imported` }); } catch (e) { fail(e); } };
  return (
    <Stack maw={950}>
      <Title order={3}>Your data</Title>
      <Paper withBorder p="md"><Stack gap="xs"><Text fw={600}>Export</Text><Text size="sm" c="dimmed">A full JSON backup of this workspace (file contents not included), and your tasks as a spreadsheet-friendly CSV.</Text>
        <Group><Button size="xs" onClick={() => saveBlob(`${base}/export`, 'lifeos-export.json').catch(fail)}>Download full backup (JSON)</Button><Button size="xs" variant="default" onClick={() => saveBlob(`${base}/tasks/export.csv`, 'tasks.csv').catch(fail)}>Download tasks (CSV)</Button></Group></Stack></Paper>
      <Paper withBorder p="md"><Stack gap="xs"><Text fw={600}>Import tasks from CSV</Text><Text size="sm" c="dimmed">Columns: title (required), description, status, priority (0-4), due_date (YYYY-MM-DD), estimate_minutes. Nothing is imported unless every row is valid.</Text>
        <Group><FileButton onChange={load} accept=".csv,text/csv">{(p) => <Button size="xs" variant="default" {...p}>Choose a CSV file</Button>}</FileButton></Group>
        <Textarea autosize minRows={3} maxRows={10} value={csv} onChange={(e) => setCsv(e.currentTarget.value)} placeholder="or paste CSV here" />
        <Group><Button size="xs" variant="default" disabled={!csv} onClick={() => run(true)}>Check</Button><Button size="xs" disabled={!csv} onClick={() => run(false)}>Import</Button></Group>
        {res && <Group gap="xs"><Badge color={res.errors.length ? 'red' : 'teal'}>{res.valid} valid</Badge>{res.errors.slice(0, 5).map((e: string) => <Text key={e} size="xs" c="red">{e}</Text>)}</Group>}</Stack></Paper>
      <Admin />
    </Stack>
  );
}
