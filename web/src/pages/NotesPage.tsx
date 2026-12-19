import { useEffect, useState } from 'react';
import { ActionIcon, Badge, Button, Group, Menu, Paper, ScrollArea, Select, Stack, Switch, Text, TextInput, Title, Modal, TagsInput, Anchor } from '@mantine/core';
import { RichTextEditor } from '@mantine/tiptap';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { notifications } from '@mantine/notifications';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { IconDots, IconPin, IconLock, IconPlus } from '@tabler/icons-react';
import { useSearchParams } from 'react-router-dom';
import { StoryButton } from '../components/StoryPanel';
import { api, ApiError } from '../api';
import { saveFile, useBase, useList } from '../lib/common';

function Editor({ note, onSave }: { note: any; onSave: (body: string) => void }) {
  const editor = useEditor({ extensions: [StarterKit, Placeholder.configure({ placeholder: 'Write something. Link notes with [[Title]].' })], content: note.body, editable: !note.locked, onUpdate: ({ editor }) => setDirty(editor.getHTML()) }, [note.id, note.locked]);
  const [dirty, setDirty] = useState<string | null>(null);
  useEffect(() => { if (dirty == null) return; const t = setTimeout(() => { onSave(dirty); setDirty(null); }, 1200); return () => clearTimeout(t); }, [dirty]);
  return (
    <RichTextEditor editor={editor}>
      {!note.locked && <RichTextEditor.Toolbar sticky stickyOffset={56}>
        <RichTextEditor.ControlsGroup><RichTextEditor.Bold /><RichTextEditor.Italic /><RichTextEditor.Underline /><RichTextEditor.Strikethrough /><RichTextEditor.Code /></RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup><RichTextEditor.H1 /><RichTextEditor.H2 /><RichTextEditor.H3 /></RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup><RichTextEditor.BulletList /><RichTextEditor.OrderedList /><RichTextEditor.Blockquote /><RichTextEditor.Hr /></RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup><RichTextEditor.Link /><RichTextEditor.Unlink /></RichTextEditor.ControlsGroup>
        <RichTextEditor.ControlsGroup><RichTextEditor.Undo /><RichTextEditor.Redo /></RichTextEditor.ControlsGroup>
      </RichTextEditor.Toolbar>}
      <RichTextEditor.Content mih={300} />
      {dirty != null && <Text size="xs" c="dimmed" p="xs">Saving…</Text>}
    </RichTextEditor>
  );
}

export function NotesPage() {
  const { base, wsId } = useBase(); const qc = useQueryClient(); const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(''); const [folder, setFolder] = useState<string | null>(null); const [archived, setArchived] = useState(false);
  const sel = params.get('id');
  const qs = new URLSearchParams(); if (q) qs.set('q', q); if (folder) qs.set('folder', folder); if (archived) qs.set('archived', 'true');
  const list = useList<any[]>('notes', `/notes?${qs}`); const folders = useList<any[]>('note-folders', '/notes/folders');
  const detail = useQuery({ queryKey: ['note', wsId, sel], enabled: !!sel && !!wsId, queryFn: () => api<any>(`${base}/notes/${sel}`) });
  const [title, setTitle] = useState(''); const [versions, setVersions] = useState(false); const [newFolder, setNewFolder] = useState(false); const [fname, setFname] = useState('');
  const n = detail.data;
  useEffect(() => { setTitle(n?.title ?? ''); }, [n?.id]);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const refresh = () => { qc.invalidateQueries({ queryKey: ['notes'] }); qc.invalidateQueries({ queryKey: ['note'] }); };
  const open = (id: string) => setParams({ id });
  const create = async (body: any = {}) => { try { const r = await api(`${base}/notes`, 'POST', { title: 'Untitled', body: '<p></p>', folderId: folder, ...body }); refresh(); open(r.id); } catch (e) { fail(e); } };
  const patch = async (b: any) => { try { await api(`${base}/notes/${n.id}`, 'PATCH', b); refresh(); } catch (e) { fail(e); } };
  return (
    <Group align="flex-start" wrap="nowrap" gap="md">
      <Stack w={300} style={{ flexShrink: 0 }}>
        <Group justify="space-between"><Title order={3}>Notes</Title>
          <Menu><Menu.Target><Button size="xs" leftSection={<IconPlus size={14} />}>New</Button></Menu.Target><Menu.Dropdown>
            <Menu.Item onClick={() => create()}>Blank note</Menu.Item>
            <Menu.Item onClick={async () => { try { const r = await api(`${base}/notes/daily`, 'POST'); refresh(); open(r.id); } catch (e) { fail(e); } }}>Today's daily note</Menu.Item>
            <Menu.Item onClick={() => create({ title: 'Meeting notes', kind: 'meeting' })}>Meeting note</Menu.Item>
            <Menu.Item onClick={() => setNewFolder(true)}>New folder</Menu.Item></Menu.Dropdown></Menu></Group>
        <TextInput placeholder="Search notes" value={q} onChange={(e) => setQ(e.currentTarget.value)} aria-label="Search notes" />
        <Group gap="xs"><Select size="xs" placeholder="All folders" clearable data={(folders.data ?? []).map((f) => ({ value: f.id, label: f.name }))} value={folder} onChange={setFolder} aria-label="Folder" style={{ flex: 1 }} />
          <Switch size="xs" label="Archived" checked={archived} onChange={(e) => setArchived(e.currentTarget.checked)} /></Group>
        <ScrollArea h="calc(100vh - 260px)"><Stack gap={4}>
          {(list.data ?? []).map((x) => (
            <Paper key={x.id} withBorder p="xs" onClick={() => open(x.id)} style={{ cursor: 'pointer', borderColor: sel === x.id ? 'var(--mantine-color-indigo-5)' : undefined }}>
              <Group gap={6} wrap="nowrap">{x.pinned && <IconPin size={12} />}{x.locked && <IconLock size={12} />}<Text size="sm" fw={500} lineClamp={1}>{x.title}</Text></Group>
              <Text size="xs" c="dimmed" lineClamp={2}>{x.snippet ?? x.bodyText}</Text>
              <Group gap={4}>{x.kind !== 'note' && <Badge size="xs" variant="light">{x.kind}</Badge>}{(x.tags ?? []).map((t: string) => <Badge key={t} size="xs" variant="outline">{t}</Badge>)}</Group>
            </Paper>))}
          {(list.data ?? []).length === 0 && <Text c="dimmed" size="sm">No notes yet.</Text>}
        </Stack></ScrollArea>
      </Stack>
      <Stack style={{ flex: 1, minWidth: 0 }}>
        {!n ? <Text c="dimmed">Select or create a note.</Text> : <>
          <Group justify="space-between" wrap="nowrap">
            <TextInput variant="unstyled" size="xl" fw={700} value={title} disabled={n.locked} aria-label="Note title" style={{ flex: 1 }} onChange={(e) => setTitle(e.currentTarget.value)} onBlur={() => title !== n.title && title.trim() && patch({ title })} />
            <Menu position="bottom-end"><Menu.Target><ActionIcon variant="subtle" aria-label="Note actions"><IconDots size={18} /></ActionIcon></Menu.Target><Menu.Dropdown>
              <Menu.Item onClick={() => patch({ pinned: !n.pinned })}>{n.pinned ? 'Unpin' : 'Pin'}</Menu.Item>
              <Menu.Item onClick={() => patch({ locked: !n.locked })}>{n.locked ? 'Unlock for editing' : 'Lock (read-only)'}</Menu.Item>
              <Menu.Item onClick={() => setVersions(true)}>Version history</Menu.Item>
              <Menu.Item onClick={async () => { const r = await api(`${base}/notes/${n.id}/duplicate`, 'POST'); refresh(); open(r.id); }}>Duplicate</Menu.Item>
              <Menu.Item onClick={() => saveFile(`${base}/notes/${n.id}/export.md`, `${n.title}.md`, 'text/markdown').catch(fail)}>Export Markdown</Menu.Item>
              <Menu.Item onClick={async () => { await api(`${base}/notes/${n.id}/archive?on=${!n.archivedAt}`, 'POST'); refresh(); }}>{n.archivedAt ? 'Restore from archive' : 'Archive'}</Menu.Item>
              <Menu.Item color="red" onClick={async () => { try { await api(`${base}/notes/${n.id}`, 'DELETE'); setParams({}); refresh(); } catch (e) { fail(e); } }}>Delete</Menu.Item></Menu.Dropdown></Menu>
          </Group>
          <StoryButton type="note" id={n.id} /><TagsInput size="xs" placeholder="Tags" value={n.tags ?? []} onChange={(tags) => patch({ tags })} aria-label="Tags" />
          <Editor key={n.id + n.locked} note={n} onSave={(body) => patch({ body })} />
          <Group align="flex-start" grow>
            <Paper withBorder p="sm"><Text fw={600} size="sm">Backlinks</Text>{(n.backlinks ?? []).length === 0 ? <Text size="xs" c="dimmed">None yet. Another note can link here with [[{n.title}]].</Text> : n.backlinks.map((b: any) => <Anchor key={b.id} size="sm" display="block" onClick={() => open(b.id)}>{b.title}</Anchor>)}</Paper>
            <Paper withBorder p="sm"><Text fw={600} size="sm">Links from this note</Text>{(n.links ?? []).length === 0 ? <Text size="xs" c="dimmed">None.</Text> : n.links.map((b: any) => <Anchor key={b.id} size="sm" display="block" onClick={() => open(b.id)}>{b.title}</Anchor>)}</Paper>
          </Group>
        </>}
      </Stack>
      <Modal opened={versions} onClose={() => setVersions(false)} title="Version history">
        <Stack>{(n?.versions ?? []).length === 0 && <Text c="dimmed" size="sm">No earlier versions yet.</Text>}
          {(n?.versions ?? []).map((v: any) => <Group key={v.id} justify="space-between"><Text size="sm">{new Date(v.savedAt).toLocaleString()} · {v.title}</Text>
            <Button size="compact-xs" variant="light" onClick={async () => { try { await api(`${base}/notes/${n.id}/versions/${v.id}/restore`, 'POST'); refresh(); setVersions(false); } catch (e) { fail(e); } }}>Restore</Button></Group>)}</Stack>
      </Modal>
      <Modal opened={newFolder} onClose={() => setNewFolder(false)} title="New folder"><Stack><TextInput label="Name" value={fname} onChange={(e) => setFname(e.currentTarget.value)} data-autofocus />
        <Button onClick={async () => { try { await api(`${base}/notes/folders`, 'POST', { name: fname, parentId: folder }); setFname(''); setNewFolder(false); qc.invalidateQueries({ queryKey: ['note-folders'] }); } catch (e) { fail(e); } }}>Create</Button></Stack></Modal>
    </Group>
  );
}
