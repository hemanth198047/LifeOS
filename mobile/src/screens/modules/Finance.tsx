import { Purpose, TabPills } from '../../ui/kit';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from '../../ui/paper';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Field, money, ResourceList } from '../../components/forms';
import { Stat } from '../../components/ui';
import { shareText } from '../../platform/files';
import { today } from '../../core/util';
import { attachFile, Bar, CashFlowChart, ChipRow, Entry, IN, nice, openAttachment, OUT } from './finance/common';
import { EntryDialog } from './finance/EntryDialog';
import { Entries } from './finance/Entries';
import { Insights } from './finance/Insights';

const CUR: Field = { key: 'currency', label: 'Currency (e.g. INR)' };
const budgets: Field[] = [{ key: 'category', label: 'Category', required: true }, { key: 'period', label: 'Period', type: 'select', options: ['monthly', 'annual'], required: true }, { key: 'amount', label: 'Amount', type: 'number', required: true }, CUR];
const recurring: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['bill', 'emi', 'subscription', 'insurance', 'tax', 'other'] }, { key: 'amount', label: 'Amount', type: 'number' }, { key: 'cycle', label: 'Repeats', type: 'select', options: ['once', 'weekly', 'monthly', 'quarterly', 'yearly'] }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'remindDaysBefore', label: 'Remind (days before)', type: 'number' }, { key: 'active', label: 'Active', type: 'bool' }, CUR];
const accounts: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['bank', 'cash', 'card', 'investment', 'property', 'other_asset', 'loan', 'other_liability'] }, { key: 'balance', label: 'Balance today (owed, for cards and loans)', type: 'number' }, CUR];
const fgoals: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['savings', 'emergency', 'debt', 'purchase', 'wishlist'] }, { key: 'target', label: 'Target', type: 'number', required: true }, { key: 'saved', label: 'Saved', type: 'number' }, { key: 'targetDate', label: 'By', type: 'date' }, { key: 'done', label: 'Done', type: 'bool' }, CUR];
const loans: Field[] = [{ key: 'name', label: 'Loan', required: true }, { key: 'principal', label: 'Principal', type: 'number', required: true }, { key: 'annualRate', label: 'Rate % a year', type: 'number' }, { key: 'tenureMonths', label: 'Months', type: 'number', required: true }, { key: 'startDate', label: 'Start', type: 'date', required: true }, { key: 'paidMonths', label: 'Paid months', type: 'number' }, CUR];

function Overview({ o, currency }: { o: any; currency: string }) {
  const mine = (l: any[]) => (l ?? []).filter((x) => x.currency === currency);
  const sum = (t: string) => Number(mine(o.totals).find((x: any) => x.type === t)?.total ?? 0); const income = sum('income'), spent = sum('expense');
  const cats = mine(o.byCategory), budget = mine(o.budgetVariance), flow = mine(o.cashFlow), worth = mine(o.netWorth)[0];
  const report = () => shareText(`money-${o.month}.txt`, [`Money report ${o.month} (${currency})`, `In: ${money(income)}`, `Out: ${money(spent)}`, `Left: ${money(income - spent)}`, '', 'Spending:', ...cats.map((c: any) => `- ${c.category}: ${money(c.spent)}`), '', 'Budgets:', ...budget.map((b: any) => `- ${b.category} (${b.period}): ${money(b.spent)} of ${money(b.budget)}`)].join('\n'));
  return (<View>
    <Stat><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {([['In', income, IN], ['Out', spent, OUT], ['Left', income - spent, undefined]] as const).map(([l, v, c]) => <View key={l} style={{ flex: 1, alignItems: 'center' }}><Text variant="labelMedium">{l}</Text><Text variant="titleMedium" style={{ color: c }}>{money(v)}</Text></View>)}</View></Stat>
    {cats.length > 0 && <Stat><Text variant="titleSmall">Where it went</Text>{cats.slice(0, 8).map((c: any) => <Bar key={c.category} label={c.category} value={Number(c.spent)} max={Number(cats[0].spent)} />)}</Stat>}
    {budget.length > 0 && <Stat><Text variant="titleSmall">Budgets</Text>{budget.map((b: any) => { const p = Number(b.spent) / Number(b.budget); return <Bar key={b.period + b.category} label={`${b.category}${b.period === 'annual' ? ' (year)' : ''}`} value={Number(b.spent)} max={Number(b.budget)} color={p > 1 ? OUT : p > 0.8 ? '#d97706' : IN} right={p > 1 ? `over by ${money(Number(b.spent) - Number(b.budget))}` : `${money(Number(b.budget) - Number(b.spent))} left`} />; })}</Stat>}
    {(o.dueSoon ?? []).length > 0 && <Stat><Text variant="titleSmall">Due in the next 30 days</Text>{o.dueSoon.map((d: any) => <Text key={d.id}>{d.nextDue} · {d.name}{d.amount ? ` · ${money(d.amount)}` : ''}</Text>)}</Stat>}
    {flow.length > 0 && <Stat><Text variant="titleSmall">Last 6 months: in (green) and out (red)</Text><CashFlowChart rows={flow} /></Stat>}
    <Stat><Text variant="titleSmall">Net worth</Text>{worth ? <><Text variant="headlineSmall">{money(worth.net, currency)}</Text><Text>Owned {money(worth.assets)} · Owed {money(worth.liabilities)}</Text></> : <Text>Add your accounts under Accounts to see this.</Text>}</Stat>
    <Button icon="share-variant" onPress={report}>Share this month</Button>
    <Text variant="bodySmall" style={{ margin: 12 }}>{o.disclaimer}</Text></View>);
}

function Loans() {
  const { act } = useAct(); const [sch, setSch] = useState<any>(null);
  return (<View><ResourceList title="Loans and EMI" path="/finance/loans" fields={[...loans, { key: 'emi', label: 'EMI' }]} empty="Add a loan to see its EMI and repayment schedule." rowActions={(r) => <Button compact onPress={async () => setSch(await act('GET', `/finance/loans/${r.id}/schedule`))}>Schedule</Button>} />
    {sch && <Stat><Text variant="titleSmall">EMI {money(sch.emi)} · interest {money(sch.totalInterest)} · remaining {money(sch.remainingPrincipal)}</Text><Text variant="bodySmall">{sch.note}</Text>{sch.schedule.slice(0, 12).map((s: any) => <Text key={s.n} variant="bodySmall">#{s.n} {s.date}: principal {money(s.principal)}, interest {money(s.interest)}, balance {money(s.balance)}</Text>)}</Stat>}</View>);
}

function Bills() {
  const o = useOnline(); const { act, banner, setMsg } = useAct();
  return (<View>
    {banner}
    <ResourceList path="/finance/recurring" fields={recurring} empty="Add bills, EMIs, subscriptions, insurance and tax deadlines to get reminders." rowActions={(r, reload) => (<>
      <Button compact icon={r.documentId ? 'file-eye-outline' : 'paperclip'} onPress={async () => { try { if (r.documentId) await openAttachment(o, r.documentId); else { const id = await attachFile(o, `Bill ${r.name}`); if (id && await act('PATCH', `/finance/recurring/${r.id}`, { documentId: id }, 'File attached')) reload(); } } catch (e: any) { setMsg(e?.message ?? 'Failed'); } }}>{r.documentId ? 'File' : 'Attach'}</Button>
      <Button compact onPress={async () => { await act('POST', `/finance/recurring/${r.id}/paid?record=true`, undefined, 'Marked paid and recorded as an expense'); reload(); }}>Paid</Button></>)} />
  </View>);
}

function Plan() {
  const [part, setPart] = useState('bud');
  return (<View>
    <View style={{ paddingHorizontal: 12 }}><ChipRow items={[{ value: 'bud', label: 'Budgets' }, { value: 'goal', label: 'Goals and wishlist' }, { value: 'loan', label: 'Loans' }]} value={part} onChange={setPart} /></View>
    {part === 'bud' && <ResourceList key="bud" path="/finance/budgets" fields={budgets} empty="Set a limit per category, monthly or yearly." />}
    {part === 'goal' && <ResourceList key="goal" path="/finance/goals" storyType="fin_goal" fields={fgoals} empty="Savings goals, an emergency fund, planned purchases and your wishlist." />}
    {part === 'loan' && <Loans />}
  </View>);
}

export function FinanceScreen() {
  const [month, setMonth] = useState(today().slice(0, 7)); const [tab, setTab] = useState('ov'); const [rev, setRev] = useState(0); const [entry, setEntry] = useState<Partial<Entry> | null>(null); const [picked, setPicked] = useState<string | null>(null);
  const { data: o, error } = useGet<any>(`/finance/overview?month=${month}`, [month, rev, tab]);
  const currencies: string[] = [...new Set<string>([...(o?.totals ?? []), ...(o?.netWorth ?? [])].map((x: any) => x.currency))];
  const currency = picked && currencies.includes(picked) ? picked : currencies.includes('INR') || !currencies.length ? 'INR' : currencies[0];
  const changed = () => setRev((x) => x + 1);
  const shift = (n: number) => { const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  return (<OnlineScreen title="Finance">
    <Purpose title="Your money, in one place" icon="wallet-outline" hue="#f59e0b">Record spending and income, keep budgets and bills, and see where the month is heading. Your records are not sent to AI unless you turn that on under Insights.</Purpose>
    <Button mode="contained" icon="plus" style={{ marginHorizontal: 12, marginBottom: 6 }} onPress={() => setEntry({})}>Add entry</Button>
    <TabPills value={tab} onChange={setTab} items={[{ value: 'ov', label: 'Overview' }, { value: 'tx', label: 'Entries' }, { value: 'in', label: 'Insights' }, { value: 'bills', label: 'Bills' }, { value: 'plan', label: 'Plan' }, { value: 'acc', label: 'Accounts' }]} />
    {(tab === 'ov' || tab === 'tx') && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 }}><Button icon="chevron-left" onPress={() => shift(-1)}>Prev</Button><Text variant="titleMedium">{new Date(month + '-15').toLocaleString(undefined, { month: 'long', year: 'numeric' })}</Text><Button icon="chevron-right" contentStyle={{ flexDirection: 'row-reverse' }} onPress={() => shift(1)}>Next</Button></View>}
    {currencies.length > 1 && <View style={{ paddingHorizontal: 12 }}><ChipRow items={currencies.map((c) => ({ value: c, label: nice(c) }))} value={currency} onChange={setPicked} /></View>}
    {tab === 'ov' && (o ? <Overview o={o} currency={currency} /> : <Text style={{ margin: 16 }}>{error ?? 'Loading…'}</Text>)}
    {tab === 'tx' && <Entries month={month} currency={currency} rev={rev} onEdit={setEntry} onChanged={changed} />}
    {tab === 'in' && <Insights currency={currency} rev={rev} onChanged={changed} />}
    {tab === 'bills' && <Bills />}
    {tab === 'plan' && <Plan />}
    {tab === 'acc' && <ResourceList key={rev} path="/finance/accounts" fields={accounts} empty="Add bank, cash, card, investment, property or loan accounts. The balance then follows entries you add, dated from the day you typed it." />}
    <EntryDialog entry={entry} currency={currency} onClose={() => setEntry(null)} onSaved={changed} />
  </OnlineScreen>);
}
