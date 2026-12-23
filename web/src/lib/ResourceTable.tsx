import { useState, type ReactNode } from 'react';
import { ActionIcon, Button, Checkbox, Group, Modal, NumberInput, Paper, Select, Stack, Table, TagsInput, Text, TextInput, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IconPencil, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { StoryButton } from '../components/StoryPanel';
import { useBase, useList } from './common';

/** Declarative field for the generic record editor. */
export type Field = { key: string; label: string; type?: 'text' | 'longtext' | 'number' | 'date' | 'datetime' | 'select' | 'bool' | 'tags' | 'ref'; options?: string[]; refPath?: string; refLabel?: string; table?: boolean; required?: boolean; width?: number; render?: (row: any) => ReactNode };

/** Generic list + add/edit modal over a `Res` endpoint (e.g. /family/chores). Avoids hand-writing a page per simple record type. */
export function ResourceTable({ path, fields, title, extra, filter, defaults, rowActions, empty, storyType, root }: { root?: boolean; storyType?: string; path: string; fields: Field[]; title?: string; extra?: ReactNode; filter?: string; defaults?: Record<string, unknown>; rowActions?: (row: any, refresh: () => void) => ReactNode; empty?: string }) {
  const ws = useBase(); const base = root ? '' : ws.base; const qc = useQueryClient();
  const full = `${path}${filter ? (path.includes('?') ? '&' : '?') + filter : ''}`;
  const q = useQuery({ queryKey: ['res:' + path, base, full], enabled: root || ws.ready, queryFn: () => api<any[]>(`${base}${full}`) }); const rows = q.data ?? [];
  const [edit, setEdit] = useState<any | null>(null); const [isNew, setIsNew] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['res:' + path] });
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const save = async () => {
    const body: Record<string, unknown> = {}; for (const f of fields) { const v = edit[f.key]; if (v === undefined) continue; body[f.key] = v === '' ? null : v; }
    try { isNew ? await api(`${base}${path}`, 'POST', { ...defaults, ...body }) : await api(`${base}${path}/${edit.id}`, 'PATCH', body); setEdit(null); refresh(); } catch (e) { fail(e); }
  };
  const input = (f: Field) => {
    const v = edit?.[f.key]; const set = (x: unknown) => setEdit({ ...edit, [f.key]: x }); const label = f.label + (f.required ? ' *' : '');
    switch (f.type) {
      case 'longtext': return <Textarea key={f.key} label={label} autosize minRows={3} value={v ?? ''} onChange={(e) => set(e.currentTarget.value)} />;
      case 'number': return <NumberInput key={f.key} label={label} value={v ?? ''} onChange={(x) => set(x === '' ? null : x)} />;
      case 'date': return <TextInput key={f.key} type="date" label={label} value={v ?? ''} onChange={(e) => set(e.currentTarget.value)} />;
      case 'datetime': return <TextInput key={f.key} type="datetime-local" label={label} value={v ? String(v).slice(0, 16) : ''} onChange={(e) => set(e.currentTarget.value ? new Date(e.currentTarget.value).toISOString() : null)} />;
      case 'select': return <Select key={f.key} label={label} data={f.options ?? []} value={v ?? null} onChange={set} clearable />;
      case 'bool': return <Checkbox key={f.key} label={label} checked={!!v} onChange={(e) => set(e.currentTarget.checked)} />;
      case 'tags': return <TagsInput key={f.key} label={label} value={v ?? []} onChange={set} />;
      case 'ref': return <RefSelect key={f.key} label={label} path={f.refPath!} labelKey={f.refLabel ?? 'name'} value={v ?? null} onChange={set} />;
      default: return <TextInput key={f.key} label={label} value={v ?? ''} onChange={(e) => set(e.currentTarget.value)} />;
    }
  };
  const show = fields.filter((f) => f.table !== false);
  const missing = fields.some((f) => f.required && (edit?.[f.key] == null || edit?.[f.key] === ''));
  return (
    <Stack gap="xs">
      <Group justify="space-between">{title ? <Text fw={600}>{title}</Text> : <span />}<Group gap="xs">{extra}<Button size="xs" onClick={() => { setIsNew(true); setEdit({}); }}>Add</Button></Group></Group>
      {rows.length === 0 ? <Text c="dimmed" size="sm">{empty ?? 'Nothing here yet.'}</Text> :
        <Paper withBorder><Table striped verticalSpacing={6}><Table.Thead><Table.Tr>{show.map((f) => <Table.Th key={f.key}>{f.label}</Table.Th>)}<Table.Th /></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.id}>{show.map((f) => <Table.Td key={f.key}>{f.render ? f.render(r) : f.type === 'bool' ? (r[f.key] ? '✓' : '') : Array.isArray(r[f.key]) ? r[f.key].join(', ') : String(r[f.key] ?? '')}</Table.Td>)}
              <Table.Td><Group gap={2} justify="flex-end" wrap="nowrap">{storyType && <StoryButton type={storyType} id={r.id} />}{rowActions?.(r, refresh)}
                <ActionIcon variant="subtle" aria-label="Edit" onClick={() => { setIsNew(false); setEdit({ ...r }); }}><IconPencil size={16} /></ActionIcon>
                <ActionIcon variant="subtle" color="red" aria-label="Delete" onClick={async () => { if (confirm('Delete this item?')) try { await api(`${base}${path}/${r.id}`, 'DELETE'); refresh(); } catch (e) { fail(e); } }}><IconTrash size={16} /></ActionIcon></Group></Table.Td></Table.Tr>))}</Table.Tbody></Table></Paper>}
      <Modal opened={!!edit} onClose={() => setEdit(null)} title={isNew ? 'Add' : 'Edit'}>
        <Stack>{edit && fields.map(input)}<Button disabled={missing} onClick={save}>Save</Button></Stack></Modal>
    </Stack>
  );
}

export function RefSelect({ label, path, labelKey, value, onChange }: { label: string; path: string; labelKey: string; value: string | null; onChange: (v: string | null) => void }) {
  const q = useList<any[]>('ref:' + path, path);
  return <Select label={label} searchable clearable data={(q.data ?? []).map((r) => ({ value: r.id, label: r[labelKey] ?? r.title ?? r.name }))} value={value} onChange={onChange} />;
}
