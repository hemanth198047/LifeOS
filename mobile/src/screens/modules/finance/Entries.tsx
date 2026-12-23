import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Dialog, List, Portal, Searchbar, Text, useTheme } from '../../../ui/paper';
import { useAct, useGet, useOnline } from '../../../online';
import { money } from '../../../components/forms';
import { pickText, shareText } from '../../../platform/files';
import { ChipRow, Entry, IN, OUT } from './common';

export function Entries({ month, currency, rev, onEdit, onChanged }: { month: string; currency: string; rev: number; onEdit: (e: Partial<Entry>) => void; onChanged: () => void }) {
  const o = useOnline(); const th = useTheme(); const [q, setQ] = useState(''); const [type, setType] = useState('all'); const [scope, setScope] = useState('month');
  const { data, error } = useGet<Entry[]>(`/finance/transactions?limit=2000${q.trim() ? `&q=${encodeURIComponent(q.trim())}` : ''}`, [rev, q]); const { data: accounts } = useGet<any[]>('/finance/accounts', [rev]);
  const rows = (data ?? []).filter((e) => (type === 'all' || e.type === type) && (scope === 'all' || q.trim() !== '' || e.txnDate.startsWith(month)));
  const name = (id?: string | null) => (accounts ?? []).find((a) => a.id === id)?.name;
  const { act, banner, setMsg } = useAct();
  const [stmt, setStmt] = useState<{ csv: string; preview: any; accountId: string | null } | null>(null); const [busy, setBusy] = useState(false);
  const importStatement = async () => {
    const f = await pickText(['text/csv', 'text/comma-separated-values', 'text/plain', '*/*']); if (!f) return;
    const preview = await act('POST', '/finance/statement?dryRun=true', { csv: f.text, currency }); if (preview) setStmt({ csv: f.text, preview, accountId: null });
  };
  const confirm = async () => {
    if (!stmt) return; setBusy(true);
    const r = await act<any>('POST', '/finance/statement', { csv: stmt.csv, currency, accountId: stmt.accountId }); setBusy(false);
    if (r) { setStmt(null); setMsg(`Added ${r.added} entries`); onChanged(); }
  };
  let day = '';
  return (<View>
    {banner}
    <Searchbar placeholder="Search note or category" value={q} onChangeText={setQ} style={{ marginHorizontal: 12, marginVertical: 6 }} />
    <View style={{ paddingHorizontal: 12 }}>
      <ChipRow items={[{ value: 'all', label: 'All' }, { value: 'expense', label: 'Spent' }, { value: 'income', label: 'Got' }, { value: 'transfer', label: 'Moved' }]} value={type} onChange={setType} />
      <ChipRow items={[{ value: 'month', label: 'This month' }, { value: 'all', label: 'All time' }]} value={scope} onChange={setScope} />
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', paddingHorizontal: 8 }}>
      <Button compact icon="bank-transfer-in" onPress={importStatement}>Import statement</Button>
      <Button compact icon="export-variant" onPress={async () => { try { await shareText('transactions.csv', await o.session.text(`${o.base}/finance/transactions/export.csv`), 'text/csv'); } catch (e: any) { setMsg(e?.message ?? 'Export failed'); } }}>Export</Button>
    </View>
    {error ? <Text style={{ margin: 16, color: th.colors.error }}>{error}</Text> : null}
    {rows.length === 0 && <Text style={{ margin: 16, color: th.colors.onSurfaceVariant }}>No entries here. Tap “Add entry” or import your bank statement.</Text>}
    {rows.slice(0, 300).map((e) => {
      const head = e.txnDate !== day ? (day = e.txnDate) : null;
      return (<View key={e.id}>
        {head ? <List.Subheader>{new Date(head + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</List.Subheader> : null}
        <List.Item title={e.type === 'transfer' ? `${name(e.accountId) ?? 'Account'} → ${name(e.toAccountId) ?? 'Account'}` : e.category} description={[e.note, e.type === 'transfer' ? '' : name(e.accountId)].filter(Boolean).join(' · ') || undefined} descriptionNumberOfLines={2} onPress={() => onEdit(e)}
          left={() => <List.Icon icon={e.documentId ? 'paperclip' : e.type === 'income' ? 'arrow-down-circle-outline' : e.type === 'expense' ? 'arrow-up-circle-outline' : 'swap-horizontal'} />}
          right={() => <Text style={{ alignSelf: 'center', color: e.type === 'income' ? IN : e.type === 'expense' ? OUT : th.colors.onSurfaceVariant }}>{e.type === 'income' ? '+' : e.type === 'expense' ? '−' : ''}{money(e.amount)}{e.currency.trim() === currency ? '' : ` ${e.currency.trim()}`}</Text>} />
      </View>);
    })}
    {rows.length > 300 && <Text style={{ margin: 16 }}>Showing the newest 300. Search to find older entries.</Text>}
    <Portal><Dialog visible={!!stmt} onDismiss={() => setStmt(null)} style={{ maxHeight: '90%' }}>
      <Dialog.Title>Check before adding</Dialog.Title>
      {stmt && <Dialog.ScrollArea><ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
        <Text>{stmt.preview.new} new {currency} entries, {stmt.preview.alreadyRecorded} already recorded.</Text>
        {stmt.preview.errors.map((x: string) => <Text key={x} style={{ color: th.colors.error }}>{x}</Text>)}
        {(accounts ?? []).length > 0 && <><Text variant="labelLarge" style={{ marginTop: 8 }}>Which account is this statement for?</Text><ChipRow items={(accounts ?? []).map((a) => ({ value: a.id, label: a.name }))} value={stmt.accountId} onChange={(a) => setStmt({ ...stmt, accountId: stmt.accountId === a ? null : a })} /></>}
        {stmt.preview.preview.slice(0, 15).map((r: any, i: number) => <Text key={i} variant="bodySmall" style={{ marginTop: 4 }}>{r.date} · {r.type === 'income' ? '+' : '−'}{money(r.amount)} · {r.category} · {r.note}</Text>)}
        {stmt.preview.new > 15 && <Text variant="bodySmall">…and {stmt.preview.new - 15} more.</Text>}
      </ScrollView></Dialog.ScrollArea>}
      <Dialog.Actions><Button onPress={() => setStmt(null)}>Cancel</Button><Button mode="contained" disabled={busy || !stmt?.preview.new} loading={busy} onPress={confirm}>Add {stmt?.preview.new ?? 0}</Button></Dialog.Actions>
    </Dialog></Portal>
  </View>);
}
