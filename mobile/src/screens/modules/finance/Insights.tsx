import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, List, Switch, Text, TextInput, useTheme } from '../../../ui/paper';
import { useAct, useGet } from '../../../online';
import { money } from '../../../components/forms';
import { Stat } from '../../../components/ui';
import { Bar, OUT } from './common';

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
const perMonth: Record<string, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };

export function Insights({ currency, rev, onChanged }: { currency: string; rev: number; onChanged: () => void }) {
  const th = useTheme(); const { data: d, error } = useGet<any>(`/finance/insights?currency=${currency}`, [rev, currency]); const { data: bills } = useGet<any[]>('/finance/recurring', [rev]); const { data: budgets } = useGet<any[]>('/finance/budgets', [rev]);
  const { data: cfg, reload: reloadCfg } = useGet<{ aiEnabled: boolean }>('/finance/settings'); const { act, banner } = useAct();
  const [extra, setExtra] = useState(''); const [plan, setPlan] = useState<any>(null); const [ai, setAi] = useState<any>(null); const [busy, setBusy] = useState(false);
  if (!d) return <Text style={{ margin: 16 }}>{error ?? 'Working it out…'}</Text>;
  const f = d.forecast; const mine = (bills ?? []).filter((b) => b.active && b.currency?.trim() === currency);
  const committed = mine.reduce((s, b) => s + Number(b.amount ?? 0) * (perMonth[b.cycle] ?? 0), 0);
  const upcoming = mine.filter((b) => b.nextDue).sort((a, b) => a.nextDue.localeCompare(b.nextDue)).slice(0, 12);
  const have = new Set((budgets ?? []).filter((b) => b.period === 'monthly' && b.currency?.trim() === currency).map((b) => b.category.toLowerCase()));
  const toBudget = Object.entries(d.suggestedBudgets as Record<string, number>).filter(([c]) => !have.has(c.toLowerCase()));
  const save = async (path: string, body: any, ok: string) => { if (await act('POST', path, body, ok)) onChanged(); };
  const setAllowed = async (on: boolean) => { if (await act('PUT', '/finance/settings', { aiEnabled: on })) { reloadCfg(); setAi(null); } };
  const toggleAi = (on: boolean) => (on ? Alert.alert('Use AI for finance?', 'When you ask for a summary, your totals by month and category and your budgets are sent to the AI provider you chose in AI settings. Account names, notes and receipts are not sent. You can turn this off at any time.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Allow', onPress: () => setAllowed(true) }]) : setAllowed(false));
  return (<View>
    {banner}
    <Stat><Text variant="titleSmall">This month is heading to</Text><Text variant="headlineSmall">{money(f.projectedExpense, currency)}</Text>
      <Text>Spent so far {money(f.spentSoFar)}{f.monthsUsed ? ` · usual month ${money(f.averageExpense)}` : ''}</Text>
      {f.savingsRatePercent != null && <Text>You usually keep {f.savingsRatePercent}% of what comes in.</Text>}
      {Number(d.emergencyFund) > 0 && d.emergencyMonths != null && <Text>Emergency fund covers {d.emergencyMonths} months of usual spending.</Text>}
      <Text variant="bodySmall" style={{ color: th.colors.onSurfaceVariant }}>{f.formula}</Text></Stat>
    {d.rising.length > 0 && <Stat><Text variant="titleSmall">Higher than usual</Text>{d.rising.map((r: any) => <Bar key={r.category} label={r.category} value={Number(r.now)} max={Math.max(...d.rising.map((x: any) => Number(x.now)))} color={OUT} right={`${money(r.now)} (usual ${money(r.usual)})`} />)}</Stat>}
    {d.duplicates.length > 0 && <Stat><Text variant="titleSmall">Possibly entered twice</Text>{d.duplicates.map((x: any) => <Text key={x.ids[0]}>{x.date}: {cap(x.name)} {money(x.amount)} × {x.ids.length}</Text>)}<Text variant="bodySmall">Check them under Entries and delete the extra one.</Text></Stat>}
    {d.repeating.length > 0 && <Stat><Text variant="titleSmall">Repeating payments found</Text>{d.repeating.map((r: any) => { const added = (bills ?? []).some((b) => b.name.toLowerCase() === r.name); return (
      <List.Item key={r.name} title={`${cap(r.name)} · ${money(r.amount)}`} description={`${r.cycle}, next about ${r.nextExpected}`} right={() => (added ? <Text style={{ alignSelf: 'center' }}>In bills</Text> : <Button compact onPress={() => save('/finance/recurring', { kind: 'subscription', name: cap(r.name), amount: r.amount, currency, cycle: r.cycle, nextDue: r.nextExpected, category: r.category }, 'Added to bills')}>Remind me</Button>)} />); })}</Stat>}
    {toBudget.length > 0 && <Stat><Text variant="titleSmall">Suggested monthly budgets</Text><Text variant="bodySmall">Your recent monthly average, rounded up.</Text>{toBudget.map(([c, a]) => <List.Item key={c} title={`${c} · ${money(a)}`} right={() => <Button compact onPress={() => save('/finance/budgets', { category: c, amount: a, period: 'monthly', currency }, 'Budget added')}>Use</Button>} />)}</Stat>}
    <Stat><Text variant="titleSmall">Money calendar</Text>{upcoming.length === 0 ? <Text>Add bills and renewals under Bills to see them here.</Text> : <>{upcoming.map((b) => <Text key={b.id}>{b.nextDue} · {b.name}{b.amount ? ` · ${money(b.amount)}` : ''}</Text>)}<Text style={{ marginTop: 6 }}>Repeating commitments: about {money(committed, currency)} a month.</Text></>}</Stat>
    <Stat><Text variant="titleSmall">Pay off loans sooner</Text><TextInput label={`Extra each month (${currency})`} keyboardType="decimal-pad" value={extra} onChangeText={setExtra} style={{ marginVertical: 4 }} />
      <Button mode="outlined" onPress={async () => setPlan(await act('POST', '/finance/debt-plan', { currency, extra: Number(extra) || 0 }) ?? null)}>Compare plans</Button>
      {plan && <>{[['highestRateFirst', 'Highest interest first'], ['smallestFirst', 'Smallest balance first']].map(([k, label]) => <View key={k} style={{ marginTop: 8 }}><Text variant="labelLarge">{label}</Text><Text>{plan[k].finishes ? `Debt free in ${plan[k].months} months, interest ${money(plan[k].totalInterest, currency)}` : 'These payments do not cover the interest.'}</Text><Text variant="bodySmall">{plan[k].order.join(' → ')}</Text></View>)}<Text variant="bodySmall" style={{ marginTop: 6 }}>{plan.note}</Text></>}</Stat>
    <Stat><List.Item title="Use AI for finance" description="Off unless you turn it on" right={() => <Switch value={!!cfg?.aiEnabled} onValueChange={toggleAi} />} />
      {cfg?.aiEnabled && <Button mode="outlined" icon="creation" loading={busy} disabled={busy} onPress={async () => { setBusy(true); setAi(await act('POST', '/finance/ai-summary', { currency }) ?? null); setBusy(false); }}>Explain my month</Button>}
      {ai && <><Text style={{ marginTop: 8 }}>{ai.text}</Text><Text variant="bodySmall">Written by {ai.provider}. Check the numbers against your entries.</Text></>}</Stat>
    <Text variant="bodySmall" style={{ margin: 12 }}>{d.disclaimer}</Text>
  </View>);
}
