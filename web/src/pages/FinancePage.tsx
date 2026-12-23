import { useState } from 'react';
import { Alert, Badge, Button, FileButton, Group, Paper, Progress, SegmentedControl, SimpleGrid, Stack, Tabs, Text, Title } from '@mantine/core';
import { BarChart } from '@mantine/charts';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { saveFile, today, useBase, useList } from '../lib/common';
import { ResourceTable } from '../lib/ResourceTable';
import { Insights, Receipt, StatementImport } from './FinanceExtras';

const money = (v: any, c?: string) => `${c ? c + ' ' : ''}${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const CUR = { key: 'currency', label: 'Currency' };

export function FinancePage() {
  const { base } = useBase(); const qc = useQueryClient(); const [month, setMonth] = useState(today().slice(0, 7));
  const ov = useList<any>('fin-overview', `/finance/overview?month=${month}`); const o = ov.data;
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const cash = (() => { const m: Record<string, any> = {}; (o?.cashFlow ?? []).forEach((r: any) => { (m[r.month] ??= { month: r.month })[`income ${r.currency}`] = Number(r.income ?? 0); m[r.month][`expense ${r.currency}`] = Number(r.expense ?? 0); }); return Object.values(m); })();
  const series = Array.from(new Set((o?.cashFlow ?? []).flatMap((r: any) => [`income ${r.currency}`, `expense ${r.currency}`]))).map((n: any) => ({ name: n, color: n.startsWith('income') ? 'teal.6' : 'red.6' }));
  const refresh = () => qc.invalidateQueries({ queryKey: ['fin-overview'] });
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Finance</Title>
        <input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></Group>
      <Alert variant="light" color="gray">{o?.disclaimer ?? 'Planning aid only. Not financial, tax or investment advice. Amounts are never converted between currencies. Never enter bank passwords here.'}</Alert>
      <Tabs defaultValue="overview" onChange={refresh}><Tabs.List><Tabs.Tab value="overview">Overview</Tabs.Tab><Tabs.Tab value="transactions">Transactions</Tabs.Tab><Tabs.Tab value="insights">Insights</Tabs.Tab><Tabs.Tab value="budgets">Budgets</Tabs.Tab><Tabs.Tab value="recurring">Bills and subscriptions</Tabs.Tab><Tabs.Tab value="accounts">Accounts and net worth</Tabs.Tab><Tabs.Tab value="goals">Savings and wishlist</Tabs.Tab><Tabs.Tab value="loans">Loans</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="overview" pt="md">{!o ? <Text c="dimmed">Loading…</Text> : <SimpleGrid cols={{ base: 1, md: 2 }}>
          <Paper withBorder p="md"><Text fw={600}>{o.month}</Text>{o.totals.length === 0 && <Text size="sm" c="dimmed">No transactions this month.</Text>}{o.totals.map((t: any) => <Group key={t.currency + t.type} justify="space-between"><Text size="sm" tt="capitalize">{t.type} ({t.currency})</Text><Text fw={600} c={t.type === 'income' ? 'teal' : 'red'}>{money(t.total)}</Text></Group>)}</Paper>
          <Paper withBorder p="md"><Text fw={600}>Net worth</Text>{o.netWorth.length === 0 && <Text size="sm" c="dimmed">Add accounts, loans and assets.</Text>}{o.netWorth.map((n: any) => <Group key={n.currency} justify="space-between"><Text size="sm">{n.currency}: assets {money(n.assets)}, owed {money(n.liabilities)}</Text><Text fw={700}>{money(n.net)}</Text></Group>)}</Paper>
          <Paper withBorder p="md"><Text fw={600} mb="xs">Budget vs spent</Text>{o.budgetVariance.length === 0 && <Text size="sm" c="dimmed">No budgets yet.</Text>}{o.budgetVariance.map((b: any, i: number) => { const pct = Number(b.budget) ? (Number(b.spent) / Number(b.budget)) * 100 : 0; return <div key={i}><Group justify="space-between"><Text size="sm">{b.category} ({b.period}, {b.currency})</Text><Text size="xs" c={pct > 100 ? 'red' : 'dimmed'}>{money(b.spent)} / {money(b.budget)}</Text></Group><Progress value={Math.min(pct, 100)} color={pct > 100 ? 'red' : pct > 80 ? 'yellow' : 'teal'} mb="xs" /></div>; })}</Paper>
          <Paper withBorder p="md"><Text fw={600}>Due in the next 30 days</Text>{o.dueSoon.length === 0 && <Text size="sm" c="dimmed">Nothing due.</Text>}<Group gap="xs" mt="xs">{o.dueSoon.map((d: any) => <Badge key={d.id} variant="light" color={d.kind === 'insurance' || d.kind === 'tax' ? 'orange' : 'blue'}>{d.name} · {d.nextDue}</Badge>)}</Group></Paper>
          {cash.length > 0 && <Paper withBorder p="md" style={{ gridColumn: '1 / -1' }}><Text fw={600}>Cash flow (last 6 months)</Text><BarChart h={220} data={cash as any} dataKey="month" series={series as any} /></Paper>}
          {o.byCategory.length > 0 && <Paper withBorder p="md"><Text fw={600}>Spending by category</Text>{o.byCategory.map((c: any, i: number) => <Group key={i} justify="space-between"><Text size="sm">{c.category} ({c.currency})</Text><Text size="sm">{money(c.spent)}</Text></Group>)}</Paper>}
        </SimpleGrid>}</Tabs.Panel>
        <Tabs.Panel value="transactions" pt="md"><ResourceTable path="/finance/transactions" defaults={{ txnDate: today() }} rowActions={(r, again) => <Receipt row={r} resource="transactions" title={`Receipt ${r.category} ${r.txnDate}`} refresh={again} />} extra={<>
          <StatementImport />
          <FileButton accept=".csv,text/csv" onChange={async (f) => { if (!f) return; try { const csv = await f.text(); const p = await api(`${base}/finance/transactions/import?dryRun=true`, 'POST', { csv }); if (confirm(`${p.valid} valid rows${p.errors.length ? `, ${p.errors.length} with problems (${p.errors.slice(0, 3).join('; ')})` : ''}. Import the valid rows?`)) { const r = await api(`${base}/finance/transactions/import`, 'POST', { csv }); notifications.show({ message: `Imported ${r.imported}` }); qc.invalidateQueries(); } } catch (e) { fail(e); } }}>{(p) => <Button size="xs" variant="default" {...p}>Import CSV</Button>}</FileButton>
          <Button size="xs" variant="default" onClick={() => saveFile(`${base}/finance/transactions/export.csv`, 'transactions.csv', 'text/csv').catch(fail)}>Export CSV</Button></>}
          fields={[{ key: 'txnDate', label: 'Date', type: 'date', required: true }, { key: 'type', label: 'Type', type: 'select', options: ['income', 'expense', 'transfer'], required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, CUR, { key: 'category', label: 'Category' }, { key: 'note', label: 'Note' }, { key: 'accountId', label: 'Account', type: 'ref', refPath: '/finance/accounts', table: false }, { key: 'toAccountId', label: 'To account (transfers)', type: 'ref', refPath: '/finance/accounts', table: false }]} /></Tabs.Panel>
        <Tabs.Panel value="insights" pt="md"><Insights /></Tabs.Panel>
        <Tabs.Panel value="budgets" pt="md"><ResourceTable path="/finance/budgets" fields={[{ key: 'period', label: 'Period', type: 'select', options: ['monthly', 'annual'], required: true }, { key: 'category', label: 'Category', required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, CUR]} /></Tabs.Panel>
        <Tabs.Panel value="recurring" pt="md"><ResourceTable path="/finance/recurring" empty="Add bills, EMIs, subscriptions, insurance and tax deadlines to get reminders." fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['bill', 'emi', 'subscription', 'insurance', 'tax', 'other'] }, { key: 'name', label: 'Name', required: true }, { key: 'amount', label: 'Amount', type: 'number' }, CUR, { key: 'cycle', label: 'Repeats', type: 'select', options: ['once', 'weekly', 'monthly', 'quarterly', 'yearly'] }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'remindDaysBefore', label: 'Remind (days before)', type: 'number', table: false }, { key: 'active', label: 'Active', type: 'bool', table: false }]}
          rowActions={(r, refresh) => <><Receipt row={r} resource="recurring" title={`Bill ${r.name}`} refresh={refresh} /><Button size="compact-xs" variant="light" onClick={async () => { try { await api(`${base}/finance/recurring/${r.id}/paid?record=${confirm('Also record it as an expense?')}`, 'POST'); refresh(); } catch (e) { fail(e); } }}>Paid</Button></>} /></Tabs.Panel>
        <Tabs.Panel value="accounts" pt="md"><ResourceTable path="/finance/accounts" fields={[{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['bank', 'cash', 'card', 'investment', 'property', 'other_asset', 'loan', 'other_liability'] }, { key: 'balance', label: 'Balance today (owed, for cards and loans)', type: 'number' }, CUR]} /></Tabs.Panel>
        <Tabs.Panel value="goals" pt="md"><ResourceTable storyType="fin_goal" path="/finance/goals" fields={[{ key: 'kind', label: 'Type', type: 'select', options: ['savings', 'emergency', 'debt', 'purchase', 'wishlist'] }, { key: 'name', label: 'Name', required: true }, { key: 'target', label: 'Target', type: 'number', required: true }, { key: 'saved', label: 'Saved', type: 'number' }, CUR, { key: 'targetDate', label: 'By', type: 'date' }, { key: 'done', label: 'Done', type: 'bool' }]} /></Tabs.Panel>
        <Tabs.Panel value="loans" pt="md"><Loans /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}

function Loans() {
  const { base } = useBase(); const [sch, setSch] = useState<any>(null);
  return (<Stack>
    <ResourceTable path="/finance/loans" fields={[{ key: 'name', label: 'Loan', required: true }, { key: 'principal', label: 'Principal', type: 'number', required: true }, { key: 'annualRate', label: 'Rate % a year', type: 'number' }, { key: 'tenureMonths', label: 'Months', type: 'number', required: true }, { key: 'startDate', label: 'Start', type: 'date', required: true }, { key: 'paidMonths', label: 'Paid months', type: 'number' }, CUR, { key: 'emi', label: 'EMI', render: (r) => money(r.emi) }]}
      rowActions={(r) => <Button size="compact-xs" variant="light" onClick={async () => setSch(await api(`${base}/finance/loans/${r.id}/schedule`))}>Schedule</Button>} />
    {sch && <Paper withBorder p="md"><Text fw={600}>EMI {money(sch.emi)} · total interest {money(sch.totalInterest)} · remaining principal {money(sch.remainingPrincipal)}</Text><Text size="xs" c="dimmed">{sch.note}</Text>
      <Text size="xs" mt="xs">{sch.schedule.slice(0, 6).map((s: any) => `#${s.n} ${s.date}: principal ${money(s.principal)}, interest ${money(s.interest)}, balance ${money(s.balance)}`).join(' | ')} …</Text></Paper>}
  </Stack>);
}
