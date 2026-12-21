import { Purpose } from '../../ui/kit';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, ProgressBar, Text } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Field, money, ResourceList } from '../../components/forms';
import { Chips, Stat, Tabbed } from '../../components/ui';
import { pickText, shareText } from '../../platform/files';
import { today } from '../../core/util';

const CUR: Field = { key: 'currency', label: 'Currency' };
const txn: Field[] = [{ key: 'txnDate', label: 'Date', type: 'date', required: true }, { key: 'type', label: 'Type', type: 'select', options: ['income', 'expense'], required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, { key: 'category', label: 'Category' }, { key: 'note', label: 'Note' }, { key: 'accountId', label: 'Account', type: 'ref', refPath: '/finance/accounts' }, CUR];
const budgets: Field[] = [{ key: 'category', label: 'Category', required: true }, { key: 'period', label: 'Period', type: 'select', options: ['monthly', 'annual'], required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, CUR];
const recurring: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['bill', 'emi', 'subscription', 'insurance', 'tax', 'other'] }, { key: 'amount', label: 'Amount', type: 'number' }, { key: 'cycle', label: 'Repeats', type: 'select', options: ['once', 'weekly', 'monthly', 'quarterly', 'yearly'] }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'remindDaysBefore', label: 'Remind (days before)', type: 'number' }, { key: 'active', label: 'Active', type: 'bool' }, CUR];
const accounts: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['bank', 'cash', 'card', 'investment', 'property', 'other_asset', 'loan', 'other_liability'] }, { key: 'balance', label: 'Balance (owed, for loans)', type: 'number' }, CUR];
const fgoals: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['savings', 'emergency', 'debt', 'purchase', 'wishlist'] }, { key: 'target', label: 'Target', type: 'number', required: true }, { key: 'saved', label: 'Saved', type: 'number' }, { key: 'targetDate', label: 'By', type: 'date' }, { key: 'done', label: 'Done', type: 'bool' }, CUR];
const loans: Field[] = [{ key: 'name', label: 'Loan', required: true }, { key: 'principal', label: 'Principal', type: 'number', required: true }, { key: 'annualRate', label: 'Rate % a year', type: 'number' }, { key: 'tenureMonths', label: 'Months', type: 'number', required: true }, { key: 'startDate', label: 'Start', type: 'date', required: true }, { key: 'paidMonths', label: 'Paid months', type: 'number' }, CUR];

function Overview({ month }: { month: string }) {
  const { data: o } = useGet<any>(`/finance/overview?month=${month}`, [month]); if (!o) return <Text style={{ margin: 16 }}>Loading…</Text>;
  return (<View>
    <Stat><Text variant="titleSmall">{o.month}</Text>{o.totals.length === 0 && <Text>No transactions this month.</Text>}{o.totals.map((t: any) => <Text key={t.currency + t.type}>{t.type} ({t.currency}): {money(t.total)}</Text>)}</Stat>
    <Stat><Text variant="titleSmall">Net worth</Text>{o.netWorth.length === 0 && <Text>Add accounts, loans and assets.</Text>}{o.netWorth.map((n: any) => <Text key={n.currency}>{n.currency}: assets {money(n.assets)}, owed {money(n.liabilities)}, net {money(n.net)}</Text>)}</Stat>
    <Stat><Text variant="titleSmall">Budget vs spent</Text>{o.budgetVariance.length === 0 && <Text>No budgets yet.</Text>}{o.budgetVariance.map((b: any, i: number) => { const p = Number(b.budget) ? Number(b.spent) / Number(b.budget) : 0; return <View key={i} style={{ marginVertical: 4 }}><Text>{b.category}: {money(b.spent)} of {money(b.budget)}</Text><ProgressBar progress={Math.min(1, p)} color={p > 1 ? 'red' : undefined} /></View>; })}</Stat>
    <Stat><Text variant="titleSmall">Due in the next 30 days</Text>{o.dueSoon.length === 0 ? <Text>Nothing due.</Text> : <Chips items={o.dueSoon.map((d: any) => ({ key: d.id, label: `${d.name} · ${d.nextDue}` }))} />}</Stat>
    {o.byCategory.length > 0 && <Stat><Text variant="titleSmall">Spending by category</Text>{o.byCategory.map((c: any, i: number) => <Text key={i}>{c.category} ({c.currency}): {money(c.spent)}</Text>)}</Stat>}
    {(o.cashFlow ?? []).length > 0 && <Stat><Text variant="titleSmall">Cash flow (last 6 months)</Text>{o.cashFlow.map((r: any, i: number) => <Text key={i}>{r.month} {r.currency}: +{money(r.income)} / -{money(r.expense)}</Text>)}</Stat>}
    <Text variant="bodySmall" style={{ margin: 12 }}>{o.disclaimer ?? 'Planning aid only. Not financial, tax or investment advice. Amounts are never converted between currencies. Never enter bank passwords here.'}</Text></View>);
}

function Loans() {
  const { act } = useAct(); const [sch, setSch] = useState<any>(null);
  return (<View><ResourceList path="/finance/loans" fields={[...loans, { key: 'emi', label: 'EMI' }]} rowActions={(r) => <Button compact onPress={async () => setSch(await act('GET', `/finance/loans/${r.id}/schedule`))}>Schedule</Button>} />
    {sch && <Stat><Text variant="titleSmall">EMI {money(sch.emi)} · interest {money(sch.totalInterest)} · remaining {money(sch.remainingPrincipal)}</Text><Text variant="bodySmall">{sch.note}</Text>{sch.schedule.slice(0, 12).map((s: any) => <Text key={s.n} variant="bodySmall">#{s.n} {s.date}: principal {money(s.principal)}, interest {money(s.interest)}, balance {money(s.balance)}</Text>)}</Stat>}</View>);
}

export function FinanceScreen() {
  const o = useOnline(); const [month, setMonth] = useState(today().slice(0, 7)); const { act, banner, setMsg } = useAct(); const [rev, setRev] = useState(0);
  const shift = (n: number) => { const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  return (<OnlineScreen title="Finance">{banner}
    <Purpose title="Your money, in one place" icon="wallet-outline" hue="#f59e0b">Track spending and income, set budgets, never miss a bill and watch savings goals grow. This stays private: your finance records are never sent to AI.</Purpose>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }}><Button icon="chevron-left" onPress={() => shift(-1)}>Prev</Button><Text variant="titleMedium">{month}</Text><Button icon="chevron-right" contentStyle={{ flexDirection: 'row-reverse' }} onPress={() => shift(1)}>Next</Button></View>
    <Tabbed key={rev} tabs={[
      { key: 'ov', label: 'Overview', render: () => <Overview month={month} /> },
      { key: 'tx', label: 'Transactions', render: () => <ResourceList path="/finance/transactions" fields={txn} defaults={{ txnDate: today() }} headerExtra={<><Button compact onPress={async () => { const f = await pickText(['text/csv', 'text/comma-separated-values', '*/*']); if (!f) return; const p = await act('POST', '/finance/transactions/import?dryRun=true', { csv: f.text }); if (p) { const done = await act('POST', '/finance/transactions/import', { csv: f.text }, 'Imported'); if (done) setRev((x) => x + 1); } }}>Import CSV</Button><Button compact onPress={async () => { try { await shareText('transactions.csv', await o.session.text(`${o.base}/finance/transactions/export.csv`), 'text/csv'); } catch (e: any) { setMsg(e?.message ?? 'Export failed'); } }}>Export</Button></>} /> },
      { key: 'bud', label: 'Budgets', render: () => <ResourceList path="/finance/budgets" fields={budgets} /> },
      { key: 'rec', label: 'Bills and renewals', render: () => <ResourceList path="/finance/recurring" fields={recurring} empty="Add bills, EMIs, subscriptions, insurance and tax deadlines to get reminders." rowActions={(r, rl) => <Button compact onPress={async () => { await act('POST', `/finance/recurring/${r.id}/paid?record=true`, undefined, 'Marked paid and recorded as an expense'); rl(); }}>Paid</Button>} /> },
      { key: 'acc', label: 'Accounts', render: () => <ResourceList path="/finance/accounts" fields={accounts} /> },
      { key: 'goal', label: 'Savings goals', render: () => <ResourceList path="/finance/goals" storyType="fin_goal" fields={fgoals} /> },
      { key: 'loan', label: 'Loans', render: () => <Loans /> },
    ]} /></OnlineScreen>);
}
