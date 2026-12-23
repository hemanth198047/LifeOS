import React, { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Appbar, Button, Checkbox, Chip, Dialog, FAB, IconButton, List, Portal, Searchbar, Switch, Text, TextInput, useTheme } from '../ui/paper';
import { useAct, useGet, useOnline } from '../online';
import { DateField, TimeField } from './ui';
import { OnlineStory } from './OnlineStory';

export type Field = { key: string; label: string; type?: 'text' | 'longtext' | 'number' | 'date' | 'time' | 'datetime' | 'select' | 'bool' | 'tags' | 'ref'; options?: string[]; refPath?: string; refLabel?: string; table?: boolean; required?: boolean; unit?: string };

/** Pick one option from a list (used for selects and references). */
export function PickField({ label, value, options, onChange, clearable = true, onClose }: { label: string; value: string | null | undefined; options: { value: string; label: string }[]; onChange: (v: string | null) => void; clearable?: boolean; onClose?: () => void }) {
  // With onClose the list opens at once and there is no button of its own.
  const [own, setOpen] = useState(false); const open = onClose ? true : own; const close = () => { setOpen(false); onClose?.(); }; const [q, setQ] = useState(''); const cur = options.find((o) => o.value === value);
  return (
    <View style={{ marginVertical: 4 }}>
      {onClose ? null : <Button mode="outlined" onPress={() => setOpen(true)} contentStyle={{ justifyContent: 'flex-start' }}>{label}: {cur?.label ?? (value ? String(value) : 'none')}</Button>}
      <Portal><Dialog visible={open} onDismiss={close} style={{ maxHeight: '80%' }}><Dialog.Title>{label}</Dialog.Title>
        <Dialog.ScrollArea>{options.length > 8 && <Searchbar placeholder="Search" value={q} onChangeText={setQ} style={{ marginVertical: 8 }} />}
          <ScrollView>{options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())).map((o) => <List.Item key={o.value} title={o.label} onPress={() => { onChange(o.value); close(); setQ(''); }} right={() => (o.value === value ? <List.Icon icon="check" /> : null)} />)}</ScrollView></Dialog.ScrollArea>
        <Dialog.Actions>{clearable && value ? <Button onPress={() => { onChange(null); close(); }}>Clear</Button> : null}<Button onPress={close}>Close</Button></Dialog.Actions></Dialog></Portal>
    </View>
  );
}
export function RefField({ label, path, labelKey, value, onChange }: { label: string; path: string; labelKey: string; value: string | null; onChange: (v: string | null) => void }) {
  const { data } = useGet<any[]>(path);
  return <PickField label={label} value={value} onChange={onChange} options={(data ?? []).map((r) => ({ value: r.id, label: String(r[labelKey] ?? r.title ?? r.name ?? r.id) }))} />;
}
export function Tags({ label, value, onChange }: { label: string; value: string[]; onChange: (v: string[]) => void }) {
  const [t, setT] = useState('');
  return (<View style={{ marginVertical: 4 }}><TextInput label={`${label} (add with +)`} value={t} onChangeText={setT} right={<TextInput.Icon icon="plus" onPress={() => { if (t.trim()) { onChange([...(value ?? []), t.trim()]); setT(''); } }} />} onSubmitEditing={() => { if (t.trim()) { onChange([...(value ?? []), t.trim()]); setT(''); } }} />
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>{(value ?? []).map((x, i) => <Chip key={i} onClose={() => onChange(value.filter((_, j) => j !== i))}>{x}</Chip>)}</View></View>);
}
export function dtParts(v?: string | null) { if (!v) return { d: null, t: null }; const x = new Date(v); const p = (n: number) => String(n).padStart(2, '0'); return { d: `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`, t: `${p(x.getHours())}:${p(x.getMinutes())}` }; }
export function DateTimeField({ label, value, onChange }: { label: string; value?: string | null; onChange: (v: string | null) => void }) {
  const { d, t } = dtParts(value);
  return (<View><DateField label={label} value={d} onChange={(nd) => onChange(nd ? new Date(`${nd}T${t ?? '09:00'}:00`).toISOString() : null)} />{d ? <TimeField label="Time" value={t} onChange={(nt) => onChange(new Date(`${d}T${nt ?? '09:00'}:00`).toISOString())} /> : null}</View>);
}

export function FieldInput({ f, value, set }: { f: Field; value: any; set: (v: any) => void }) {
  const label = f.label + (f.required ? ' *' : '');
  switch (f.type) {
    case 'longtext': return <TextInput label={label} multiline value={value ?? ''} onChangeText={set} style={{ marginVertical: 4 }} />;
    case 'number': return <TextInput label={label} keyboardType="decimal-pad" value={value == null ? '' : String(value)} onChangeText={(x) => set(x === '' ? null : x.replace(',', '.'))} style={{ marginVertical: 4 }} />;
    case 'date': return <DateField label={label} value={value} onChange={set} />;
    case 'time': return <TimeField label={label} value={value} onChange={set} />;
    case 'datetime': return <DateTimeField label={label} value={value} onChange={set} />;
    case 'select': return <PickField label={label} value={value} onChange={set} options={(f.options ?? []).map((o) => ({ value: o, label: o.replace(/_/g, ' ') }))} />;
    case 'bool': return <List.Item title={label} right={() => <Switch value={!!value} onValueChange={set} />} />;
    case 'tags': return <Tags label={label} value={value ?? []} onChange={set} />;
    case 'ref': return <RefField label={label} path={f.refPath!} labelKey={f.refLabel ?? 'name'} value={value ?? null} onChange={set} />;
    default: return <TextInput label={label} value={value ?? ''} onChangeText={set} style={{ marginVertical: 4 }} />;
  }
}

/** Generic list + add/edit over a server resource, driven by the same field definitions as the web app. */
export function ResourceList({ path, fields, title, filter, defaults, storyType, rowActions, empty, headerExtra }: {
  path: string; fields: Field[]; title?: string; filter?: string; defaults?: Record<string, unknown>; storyType?: string; empty?: string;
  rowActions?: (r: any, reload: () => void) => React.ReactNode; headerExtra?: React.ReactNode;
}) {
  const full = `${path}${filter ? (path.includes('?') ? '&' : '?') + filter : ''}`; const { data, reload, error } = useGet<any[]>(full); const { act, banner } = useAct(); const o = useOnline();
  const [edit, setEdit] = useState<any | null>(null); const [isNew, setIsNew] = useState(false); const shown = fields.filter((f) => f.table !== false); const th = useTheme();
  const missing = edit ? fields.some((f) => f.required && (edit[f.key] == null || edit[f.key] === '')) : false;
  const save = async () => {
    const body: Record<string, unknown> = {}; for (const f of fields) { const v = edit[f.key]; if (v === undefined) continue; body[f.key] = v === '' ? null : f.type === 'number' && v != null ? Number(v) : v; }
    const r = isNew ? await act('POST', path, { ...defaults, ...body }) : await act('PATCH', `${path}/${edit.id}`, body); if (r) { setEdit(null); reload(); }
  };
  const line = (r: any) => shown.slice(1, 4).map((f) => (f.type === 'bool' ? (r[f.key] ? f.label : '') : Array.isArray(r[f.key]) ? r[f.key].join(', ') : f.unit && r[f.key] != null ? `${Number(r[f.key])} ${f.unit}` : f.type === 'time' && r[f.key] ? String(r[f.key]).slice(0, 5) : String(r[f.key] ?? ''))).filter(Boolean).join(' · ');
  return (
    <View>
      {banner}
      {(title || headerExtra) && <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 }}>{title ? <Text variant="titleMedium">{title}</Text> : <View />}<View style={{ flexDirection: 'row' }}>{headerExtra}<Button icon="plus" onPress={() => { setIsNew(true); setEdit({}); }}>Add</Button></View></View>}
      {!title && !headerExtra && <View style={{ alignItems: 'flex-end', paddingHorizontal: 8 }}><Button icon="plus" onPress={() => { setIsNew(true); setEdit({}); }}>Add</Button></View>}
      {error ? <Text style={{ margin: 16, color: th.colors.error }}>{error}</Text> : null}
      {(data ?? []).length === 0 ? <Text style={{ margin: 16, color: th.colors.onSurfaceVariant }}>{empty ?? 'Nothing here yet.'}</Text> :
        data!.map((r) => <List.Item key={r.id} title={String(r[shown[0].key] ?? '(untitled)')} description={line(r) || undefined} descriptionNumberOfLines={2}
          onPress={() => { setIsNew(false); setEdit({ ...r }); }} right={() => <View style={{ flexDirection: 'row', alignItems: 'center' }}>{rowActions?.(r, reload)}</View>} />)}
      <Portal><Dialog visible={!!edit} onDismiss={() => setEdit(null)} style={{ maxHeight: '90%' }}>
        <Dialog.Title>{isNew ? 'Add' : 'Edit'}</Dialog.Title>
        <Dialog.ScrollArea><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 8 }}>
          {edit && fields.map((f) => <FieldInput key={f.key} f={f} value={edit[f.key]} set={(v) => setEdit({ ...edit, [f.key]: v })} />)}
          {edit && !isNew && storyType && <OnlineStory type={storyType} id={edit.id} />}</ScrollView></Dialog.ScrollArea>
        <Dialog.Actions>{!isNew && <Button textColor={th.colors.error} onPress={async () => { if (await act('DELETE', `${path}/${edit.id}`)) { setEdit(null); reload(); } }}>Delete</Button>}<Button onPress={() => setEdit(null)}>Cancel</Button><Button disabled={missing} onPress={save}>Save</Button></Dialog.Actions>
      </Dialog></Portal>
    </View>
  );
}

/** Simple confirm-then-do helper for destructive buttons. */
export function ConfirmButton({ label, onConfirm, ...rest }: { label: string; onConfirm: () => void; [k: string]: any }) {
  const [open, setOpen] = useState(false);
  return (<><Button {...rest} onPress={() => setOpen(true)}>{label}</Button><Portal><Dialog visible={open} onDismiss={() => setOpen(false)}><Dialog.Title>{label}?</Dialog.Title><Dialog.Actions><Button onPress={() => setOpen(false)}>No</Button><Button onPress={() => { setOpen(false); onConfirm(); }}>Yes</Button></Dialog.Actions></Dialog></Portal></>);
}
export const money = (v: any, c?: string) => `${c ? c + ' ' : ''}${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
export const fmtMin = (m?: number | null) => (m == null ? '–' : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`);
