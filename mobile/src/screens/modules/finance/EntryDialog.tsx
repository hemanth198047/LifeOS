import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Button, Dialog, Portal, SegmentedButtons, Text, TextInput, useTheme } from '../../../ui/paper';
import { useGet, useOnline } from '../../../online';
import { DateField } from '../../../components/ui';
import { today } from '../../../core/util';
import { attachFile, ChipRow, Entry, openAttachment } from './common';

/** Add or edit one entry: amount first, then a tap on a category. Pass {} to add, an entry to edit, null to hide. */
export function EntryDialog({ entry, currency, onClose, onSaved }: { entry: Partial<Entry> | null; currency: string; onClose: () => void; onSaved: () => void }) {
  return entry ? <Form entry={entry} currency={currency} onClose={onClose} onSaved={onSaved} /> : null;
}

function Form({ entry, currency, onClose, onSaved }: { entry: Partial<Entry>; currency: string; onClose: () => void; onSaved: () => void }) {
  const o = useOnline(); const th = useTheme(); const { data: accounts } = useGet<any[]>('/finance/accounts'); const { data: cats } = useGet<{ expense: string[]; income: string[] }>('/finance/categories');
  const [v, setV] = useState<any>({ type: 'expense', txnDate: today(), ...entry, amount: entry.amount == null ? '' : String(entry.amount) });
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [all, setAll] = useState(false);
  const set = (k: string, x: any) => setV((p: any) => ({ ...p, [k]: x }));
  const list = (v.type === 'income' ? cats?.income : cats?.expense) ?? [];
  const shown = all ? list : list.slice(0, 8).concat(v.category && !list.slice(0, 8).includes(v.category) && list.includes(v.category) ? [v.category] : []);
  const accountItems = (accounts ?? []).map((a) => ({ value: a.id, label: a.name }));
  const amount = Number(String(v.amount).replace(',', '.'));
  const ready = amount > 0 && (v.type !== 'transfer' || (v.accountId && v.toAccountId && v.accountId !== v.toAccountId));
  const run = async (what: () => Promise<void>) => { setBusy(true); setError(''); try { await what(); } catch (e: any) { setError(e?.message ?? 'Failed'); } finally { setBusy(false); } };
  const save = () => run(async () => {
    const acc = (accounts ?? []).find((a) => a.id === v.accountId);
    const body = { type: v.type, amount, txnDate: v.txnDate || today(), note: v.note || null, accountId: v.accountId || null, toAccountId: v.type === 'transfer' ? v.toAccountId : null,
      category: v.type === 'transfer' ? 'Transfer' : v.category || 'Uncategorised', currency: (acc?.currency ?? v.currency ?? currency).trim(), documentId: v.documentId || null };
    await o.send(entry.id ? 'PATCH' : 'POST', entry.id ? `/finance/transactions/${entry.id}` : '/finance/transactions', body); onSaved(); onClose();
  });
  const remove = () => Alert.alert('Delete this entry?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(async () => { await o.send('DELETE', `/finance/transactions/${entry.id}`); onSaved(); onClose(); }) }]);
  return (<Portal><Dialog visible onDismiss={onClose} style={{ maxHeight: '90%' }}>
    <Dialog.Title>{entry.id ? 'Edit entry' : 'Add entry'}</Dialog.Title>
    <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8 }}>
      <SegmentedButtons value={v.type} onValueChange={(t: string) => setV((p: any) => ({ ...p, type: t, category: null }))} buttons={[{ value: 'expense', label: 'Spent' }, { value: 'income', label: 'Got' }, { value: 'transfer', label: 'Move' }]} />
      <TextInput label={`Amount (${currency})`} keyboardType="decimal-pad" autoFocus={!entry.id} value={v.amount} onChangeText={(x: string) => set('amount', x)} style={{ marginTop: 8 }} />
      {v.type !== 'transfer' && <><ChipRow items={shown.map((c) => ({ value: c, label: c }))} value={v.category} onChange={(c) => set('category', c)} />{list.length > 8 && <Button compact onPress={() => setAll(!all)}>{all ? 'Fewer categories' : 'More categories'}</Button>}
        <TextInput label="Or type a category" value={v.category ?? ''} onChangeText={(x: string) => set('category', x)} style={{ marginVertical: 4 }} /></>}
      {accountItems.length > 0 && <><Text variant="labelLarge" style={{ marginTop: 6 }}>{v.type === 'transfer' ? 'From account' : 'Account'}</Text><ChipRow items={accountItems} value={v.accountId} onChange={(a) => set('accountId', v.accountId === a ? null : a)} /></>}
      {v.type === 'transfer' && (accountItems.length < 2 ? <Text>Add two accounts first to move money between them.</Text> : <><Text variant="labelLarge" style={{ marginTop: 6 }}>To account</Text><ChipRow items={accountItems} value={v.toAccountId} onChange={(a) => set('toAccountId', a)} /></>)}
      <DateField label="Date" value={v.txnDate} onChange={(d) => set('txnDate', d)} />
      <TextInput label="Note (shop, person, reason)" value={v.note ?? ''} onChangeText={(x: string) => set('note', x)} style={{ marginVertical: 4 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
        {v.documentId ? <><Button mode="outlined" icon="file-eye-outline" disabled={busy} onPress={() => run(() => openAttachment(o, v.documentId))}>Receipt</Button><Button onPress={() => set('documentId', null)}>Unlink</Button></>
          : <Button mode="outlined" icon="paperclip" disabled={busy} onPress={() => run(async () => { const id = await attachFile(o, `Receipt ${v.note || v.category || ''} ${v.txnDate}`.replace(/\s+/g, ' ')); if (id) set('documentId', id); })}>Attach receipt</Button>}
      </View>
      {error ? <Text style={{ color: th.colors.error, marginTop: 6 }}>{error}</Text> : null}
    </ScrollView></Dialog.ScrollArea>
    <Dialog.Actions>{entry.id ? <Button textColor={th.colors.error} onPress={remove}>Delete</Button> : null}<Button onPress={onClose}>Cancel</Button><Button mode="contained" disabled={!ready || busy} loading={busy} onPress={save}>Save</Button></Dialog.Actions>
  </Dialog></Portal>);
}
