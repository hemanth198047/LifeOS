import { useState } from 'react';
import { Button, FileButton, Group, Modal, NumberInput, Paper, Select, SimpleGrid, Stack, Switch, Table, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError, authedFetch } from '../api';
import { useBase, useList } from '../lib/common';

export const money = (v: any, c?: string) => `${c ? c + ' ' : ''}${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as Error).message });
const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** Preview a bank statement saved as CSV, choose the account, then add only the new lines. */
export function StatementImport() {
  const { base } = useBase(); const qc = useQueryClient(); const accounts = useList<any[]>('fin-acc', '/finance/accounts');
  const [stmt, setStmt] = useState<{ csv: string; preview: any } | null>(null); const [account, setAccount] = useState<string | null>(null); const [currency, setCurrency] = useState('INR'); const [busy, setBusy] = useState(false);
  const pick = async (f: File | null) => {
    if (!f) return; try { const csv = await f.text(); setStmt({ csv, preview: await api(`${base}/finance/statement?dryRun=true`, 'POST', { csv, currency }) }); setAccount(null); } catch (e) { fail(e); }
  };
  const add = async () => {
    setBusy(true);
    try { const r = await api(`${base}/finance/statement`, 'POST', { csv: stmt!.csv, currency: (accounts.data ?? []).find((a) => a.id === account)?.currency?.trim() ?? currency, accountId: account }); notifications.show({ message: `Added ${r.added} entries` }); setStmt(null); qc.invalidateQueries(); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (<>
    <FileButton accept=".csv,.txt,.tsv,text/csv" onChange={pick}>{(p) => <Button size="xs" variant="default" {...p}>Import bank statement</Button>}</FileButton>
    <Modal opened={!!stmt} onClose={() => setStmt(null)} size="xl" title="Check before adding">{stmt && <Stack>
      <Text size="sm">{stmt.preview.new} new entries, {stmt.preview.alreadyRecorded} already recorded.</Text>
      {stmt.preview.errors.map((x: string) => <Text key={x} size="sm" c="red">{x}</Text>)}
      <Group grow><Select label="Account this statement is for" clearable data={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.name }))} value={account} onChange={setAccount} />
        <Select label="Currency (without an account)" data={['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']} value={currency} onChange={(c) => setCurrency(c ?? 'INR')} /></Group>
      <Table><Table.Thead><Table.Tr><Table.Th>Date</Table.Th><Table.Th>Amount</Table.Th><Table.Th>Category</Table.Th><Table.Th>Details</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>{stmt.preview.preview.slice(0, 12).map((r: any, i: number) => <Table.Tr key={i}><Table.Td>{r.date}</Table.Td><Table.Td c={r.type === 'income' ? 'teal' : 'red'}>{money(r.amount)}</Table.Td><Table.Td>{r.category}</Table.Td><Table.Td>{r.note}</Table.Td></Table.Tr>)}</Table.Tbody></Table>
      <Button loading={busy} disabled={!stmt.preview.new} onClick={add}>Add {stmt.preview.new} entries</Button></Stack>}</Modal>
  </>);
}

/** Attach a photo or PDF to an entry or bill (kept as an encrypted document), or open the one already there. */
export function Receipt({ row, resource, title, refresh }: { row: any; resource: 'transactions' | 'recurring'; title: string; refresh: () => void }) {
  const { base } = useBase();
  const attach = async (f: File | null) => {
    if (!f) return;
    try {
      const doc = await api(`${base}/documents`, 'POST', { title, category: 'receipt' }); const fd = new FormData(); fd.append('file', f);
      const res = await authedFetch(`${base}/documents/${doc.id}/files`, { method: 'POST', body: fd });
      if (!res.ok) { await api(`${base}/documents/${doc.id}`, 'DELETE'); throw new ApiError(res.status, 'Upload failed'); }
      await api(`${base}/finance/${resource}/${row.id}`, 'PATCH', { documentId: doc.id }); refresh();
    } catch (e) { fail(e); }
  };
  const open = async () => {
    try {
      const file = (await api<any[]>(`${base}/documents?limit=2000&archived=true`)).find((d) => d.id === row.documentId)?.files?.[0]; if (!file) throw new Error('The attached file is no longer in Documents.');
      const res = await authedFetch(`${base}/documents/files/${file.id}`); if (!res.ok) throw new Error('Download failed');
      const u = URL.createObjectURL(await res.blob()); const a = document.createElement('a'); a.href = u; a.download = file.originalName; a.click(); URL.revokeObjectURL(u);
    } catch (e) { fail(e); }
  };
  if (row.documentId) return <Button size="compact-xs" variant="subtle" onClick={open}>Receipt</Button>;
  return <FileButton accept="image/*,application/pdf" onChange={attach}>{(p) => <Button size="compact-xs" variant="subtle" color="gray" {...p}>Attach</Button>}</FileButton>;
}

export function Insights() {
  const { base } = useBase(); const qc = useQueryClient(); const [currency, setCurrency] = useState('INR');
  const q = useList<any>('fin-insights', `/finance/insights?currency=${currency}`); const bills = useList<any[]>('fin-bills', '/finance/recurring'); const budgets = useList<any[]>('fin-budgets', '/finance/budgets'); const cfg = useList<any>('fin-ai', '/finance/settings');
  const [extra, setExtra] = useState<number | string>(0); const [plan, setPlan] = useState<any>(null); const [ai, setAi] = useState<any>(null); const [busy, setBusy] = useState(false);
  const d = q.data; if (!d) return <Text c="dimmed">{q.error ? (q.error as Error).message : 'Working it out…'}</Text>;
  const f = d.forecast;
  const post = async (path: string, body: any, ok: string) => { try { await api(`${base}${path}`, 'POST', body); notifications.show({ message: ok }); qc.invalidateQueries(); } catch (e) { fail(e); } };
  const have = new Set((budgets.data ?? []).filter((b) => b.period === 'monthly' && b.currency?.trim() === currency).map((b) => b.category.toLowerCase()));
  const toBudget = Object.entries(d.suggestedBudgets as Record<string, number>).filter(([c]) => !have.has(c.toLowerCase()));
  const allow = async (on: boolean) => {
    if (on && !confirm('When you ask for a summary, your totals by month and category and your budgets are sent to the AI provider you chose in AI settings. Account names, notes and receipts are not sent. Allow?')) return;
    try { await api(`${base}/finance/settings`, 'PUT', { aiEnabled: on }); setAi(null); cfg.refetch(); } catch (e) { fail(e); }
  };
  return (<Stack>
    <Group justify="flex-end"><Select aria-label="Currency" w={110} data={['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD']} value={currency} onChange={(c) => { setCurrency(c ?? 'INR'); setPlan(null); setAi(null); }} /></Group>
    <SimpleGrid cols={{ base: 1, md: 2 }}>
      <Paper withBorder p="md"><Text fw={600}>This month is heading to</Text><Text fz={28} fw={700}>{money(f.projectedExpense, currency)}</Text><Text size="sm">Spent so far {money(f.spentSoFar)}{f.monthsUsed ? ` · usual month ${money(f.averageExpense)}` : ''}</Text>
        {f.savingsRatePercent != null && <Text size="sm">You usually keep {f.savingsRatePercent}% of what comes in.</Text>}{Number(d.emergencyFund) > 0 && d.emergencyMonths != null && <Text size="sm">Emergency fund covers {d.emergencyMonths} months of usual spending.</Text>}<Text size="xs" c="dimmed">{f.formula}</Text></Paper>
      <Paper withBorder p="md"><Text fw={600}>Higher than usual</Text>{d.rising.length === 0 ? <Text size="sm" c="dimmed">Nothing stands out.</Text> : d.rising.map((r: any) => <Group key={r.category} justify="space-between"><Text size="sm">{r.category}</Text><Text size="sm">{money(r.now)} (usual {money(r.usual)})</Text></Group>)}
        {d.duplicates.length > 0 && <><Text fw={600} mt="sm">Possibly entered twice</Text>{d.duplicates.map((x: any) => <Text key={x.ids[0]} size="sm">{x.date}: {cap(x.name)} {money(x.amount)} × {x.ids.length}</Text>)}</>}</Paper>
      <Paper withBorder p="md"><Text fw={600}>Repeating payments found</Text>{d.repeating.length === 0 && <Text size="sm" c="dimmed">Needs at least three similar payments.</Text>}{d.repeating.map((r: any) => <Group key={r.name} justify="space-between"><Text size="sm">{cap(r.name)} · {money(r.amount)} · {r.cycle}</Text>
        {(bills.data ?? []).some((b) => b.name.toLowerCase() === r.name) ? <Text size="xs" c="dimmed">In bills</Text> : <Button size="compact-xs" variant="light" onClick={() => post('/finance/recurring', { kind: 'subscription', name: cap(r.name), amount: r.amount, currency, cycle: r.cycle, nextDue: r.nextExpected, category: r.category }, 'Added to bills')}>Remind me</Button>}</Group>)}</Paper>
      <Paper withBorder p="md"><Text fw={600}>Suggested monthly budgets</Text>{toBudget.length === 0 && <Text size="sm" c="dimmed">Nothing to suggest yet.</Text>}{toBudget.map(([c, a]) => <Group key={c} justify="space-between"><Text size="sm">{c} · {money(a)}</Text><Button size="compact-xs" variant="light" onClick={() => post('/finance/budgets', { category: c, amount: a, period: 'monthly', currency }, 'Budget added')}>Use</Button></Group>)}</Paper>
      <Paper withBorder p="md"><Text fw={600}>Pay off loans sooner</Text><Group align="flex-end"><NumberInput label="Extra each month" min={0} value={extra} onChange={setExtra} /><Button variant="default" onClick={async () => { try { setPlan(await api(`${base}/finance/debt-plan`, 'POST', { currency, extra: Number(extra) || 0 })); } catch (e) { fail(e); } }}>Compare plans</Button></Group>
        {plan && <>{[['highestRateFirst', 'Highest interest first'], ['smallestFirst', 'Smallest balance first']].map(([k, label]) => <Text key={k} size="sm" mt="xs"><b>{label}:</b> {plan[k].finishes ? `debt free in ${plan[k].months} months, interest ${money(plan[k].totalInterest, currency)} (${plan[k].order.join(' → ')})` : 'these payments do not cover the interest.'}</Text>)}<Text size="xs" c="dimmed" mt="xs">{plan.note}</Text></>}</Paper>
      <Paper withBorder p="md"><Switch label="Use AI for finance (off unless you turn it on)" checked={!!cfg.data?.aiEnabled} onChange={(e) => allow(e.currentTarget.checked)} />
        {cfg.data?.aiEnabled && <Button mt="sm" variant="default" loading={busy} onClick={async () => { setBusy(true); try { setAi(await api(`${base}/finance/ai-summary`, 'POST', { currency })); } catch (e) { fail(e); } setBusy(false); }}>Explain my month</Button>}
        {ai && <><Text size="sm" mt="sm" style={{ whiteSpace: 'pre-wrap' }}>{ai.text}</Text><Text size="xs" c="dimmed">Written by {ai.provider}. Check the numbers against your entries.</Text></>}</Paper>
    </SimpleGrid>
    <Text size="xs" c="dimmed">{d.disclaimer}</Text>
  </Stack>);
}
