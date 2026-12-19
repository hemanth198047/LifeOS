import { useState } from 'react';
import { Alert, Badge, Button, FileButton, Group, Modal, Paper, Select, Stack, TagsInput, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { StoryButton } from '../components/StoryPanel';
import { api, ApiError, authedFetch } from '../api';
import { useBase, useList } from '../lib/common';

async function downloadFile(path: string, name: string) {
  const res = await authedFetch(path); if (!res.ok) throw new ApiError(res.status, `HTTP ${res.status}`);
  const u = URL.createObjectURL(await res.blob()); const a = document.createElement('a'); a.href = u; a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, '_'); a.click(); URL.revokeObjectURL(u);
}
async function upload(path: string, file: File) {
  const fd = new FormData(); fd.append('file', file); const res = await authedFetch(path, { method: 'POST', body: fd });
  if (!res.ok) { const b = await res.json().catch(() => null); throw new ApiError(res.status, b?.error ?? (res.status === 413 ? 'File is too large (max 25 MB)' : `HTTP ${res.status}`)); }
}
const CATS = ['identity', 'passport', 'driving', 'insurance', 'education', 'employment', 'medical', 'property', 'vehicle', 'warranty', 'receipt', 'agreement', 'tax', 'emergency', 'travel', 'financial', 'other'];

export function DocumentsPage() {
  const { base } = useBase(); const qc = useQueryClient(); const [q, setQ] = useState(''); const [cat, setCat] = useState<string | null>(null);
  const list = useList<any[]>('documents', `/documents?${new URLSearchParams({ ...(q ? { q } : {}), ...(cat ? { category: cat } : {}) })}`);
  const [edit, setEdit] = useState<any | null>(null);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message }); const refresh = () => qc.invalidateQueries({ queryKey: ['documents'] });
  const save = async () => { try { const b = { title: edit.title, category: edit.category ?? 'other', expiresOn: edit.expiresOn || null, remindDaysBefore: edit.remindDaysBefore ?? 30, tags: edit.tags ?? [], notes: edit.notes ?? null }; edit.id ? await api(`${base}/documents/${edit.id}`, 'PATCH', b) : await api(`${base}/documents`, 'POST', b); setEdit(null); refresh(); } catch (e) { fail(e); } };
  return (
    <Stack>
      <Group justify="space-between"><Title order={3}>Documents</Title><Button size="xs" onClick={() => setEdit({ category: 'other' })}>Add document</Button></Group>
      <Alert variant="light" color="gray">Private to you. Files are encrypted on the server and downloaded only as attachments. Reminders show just the title you give. This is not a password manager; do not store passwords here.</Alert>
      <Group><TextInput placeholder="Search documents" aria-label="Search documents" value={q} onChange={(e) => setQ(e.currentTarget.value)} style={{ flex: 1 }} /><Select placeholder="All categories" clearable data={CATS} value={cat} onChange={setCat} aria-label="Category" /></Group>
      {(list.data ?? []).length === 0 && <Text c="dimmed">No documents yet.</Text>}
      {(list.data ?? []).map((d) => {
        const expired = d.expiresOn && d.expiresOn < new Date().toISOString().slice(0, 10);
        return <Paper key={d.id} withBorder p="md"><Group justify="space-between" align="flex-start"><Stack gap={2}>
          <Group gap="xs"><Text fw={600}>{d.title}</Text><Badge size="xs" variant="light">{d.category}</Badge>{d.expiresOn && <Badge size="xs" color={expired ? 'red' : 'orange'} variant="light">{expired ? 'Expired' : 'Expires'} {d.expiresOn}</Badge>}{(d.tags ?? []).map((t: string) => <Badge key={t} size="xs" variant="outline">{t}</Badge>)}</Group>
          {d.notes && <Text size="sm" c="dimmed">{d.notes}</Text>}
          {d.files.map((f: any) => <Group key={f.id} gap="xs"><Text size="xs">v{f.version} · {f.originalName} · {(f.sizeBytes / 1024).toFixed(0)} KB</Text><Button size="compact-xs" variant="subtle" onClick={() => downloadFile(`${base}/documents/files/${f.id}`, f.originalName).catch(fail)}>Download</Button>
            <Button size="compact-xs" variant="subtle" color="red" onClick={async () => { if (confirm('Delete this file version?')) { await api(`${base}/documents/files/${f.id}`, 'DELETE'); refresh(); } }}>Delete</Button></Group>)}</Stack>
          <Group gap="xs"><FileButton onChange={async (f) => { if (f) try { await upload(`${base}/documents/${d.id}/files`, f); refresh(); } catch (e) { fail(e); } }}>{(p) => <Button size="compact-xs" variant="light" {...p}>{d.files.length ? 'New version' : 'Upload file'}</Button>}</FileButton>
            <StoryButton type="document" id={d.id} /><Button size="compact-xs" variant="default" onClick={() => setEdit({ ...d })}>Edit</Button>
            <Button size="compact-xs" variant="subtle" color="red" onClick={async () => { if (confirm('Delete this document and all its files permanently?')) { await api(`${base}/documents/${d.id}`, 'DELETE'); refresh(); } }}>Delete</Button></Group></Group></Paper>;
      })}
      <Modal opened={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit document' : 'Add document'}>{edit && <Stack>
        <TextInput label="Title" value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.currentTarget.value })} data-autofocus />
        <Select label="Category" data={CATS} value={edit.category} onChange={(v) => setEdit({ ...edit, category: v })} allowDeselect={false} />
        <TextInput type="date" label="Expiry date" value={edit.expiresOn ?? ''} onChange={(e) => setEdit({ ...edit, expiresOn: e.currentTarget.value })} />
        <TextInput type="number" label="Remind me (days before expiry)" value={edit.remindDaysBefore ?? 30} onChange={(e) => setEdit({ ...edit, remindDaysBefore: Number(e.currentTarget.value) })} />
        <TagsInput label="Tags" value={edit.tags ?? []} onChange={(tags) => setEdit({ ...edit, tags })} /><Textarea label="Notes (avoid ID numbers)" value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.currentTarget.value })} />
        <Button disabled={!edit.title?.trim()} onClick={save}>Save</Button></Stack>}</Modal>
    </Stack>
  );
}
