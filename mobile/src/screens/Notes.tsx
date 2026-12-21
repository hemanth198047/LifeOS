import React, { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Appbar, Banner, FAB, List, Searchbar, TextInput } from 'react-native-paper';
import { PageHeader } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { plainPreview } from '../core/util';
import { Empty } from '../components/ui';
import { StorySection } from '../components/Story';

export function NotesScreen({ navigation }: any) {
  const [q, setQ] = useState('');
  const notes = useLive((s) => s.list('notes', { where: `${col('archived_at')} is null`, order: `${col('pinned')} desc, local_updated_at desc`, limit: 300 })) ?? [];
  const shown = notes.filter((n) => !q || `${n.title} ${n.body_text ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.Content title="Notes" /></PageHeader>
      <Searchbar placeholder="Search notes" value={q} onChangeText={setQ} style={{ margin: 12 }} />
      <FlatList data={shown} keyExtractor={(n) => n.id} ListEmptyComponent={<Empty text="No notes yet." />} contentContainerStyle={{ paddingBottom: 96 }}
        renderItem={({ item }) => <List.Item title={item.title || '(untitled)'} description={plainPreview(item.body_text || item.body || '', 90)} descriptionNumberOfLines={2} left={(p) => <List.Icon {...p} icon={item.pinned ? 'pin' : 'note-text-outline'} />} onPress={() => navigation.navigate('NoteEdit', { id: item.id })} />} />
      <FAB icon="plus" label="Note" style={{ position: 'absolute', right: 16, bottom: 16 }} onPress={() => navigation.navigate('NoteEdit', {})} />
    </View>
  );
}

export function NoteEditScreen({ route, navigation }: any) {
  const { store } = useApp(); const id: string | undefined = route.params?.id;
  const existing = useLive(async (s) => (id ? s.get('notes', id) : null), [id]);
  const [f, setF] = useState<{ title?: string; text?: string } | null>(null);
  if (id && !existing) return <View style={{ flex: 1 }}><PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Note" /></PageHeader></View>;
  const html = existing?.format === 'html'; const locked = !!existing?.locked;
  const title = f?.title ?? existing?.title ?? ''; const text = f?.text ?? (html ? plainPreview(existing?.body_text ?? '', 100000) : existing?.body ?? '');
  const save = async () => {
    if (html || locked) { if (f?.title !== undefined && id) await store.update('notes', id, { title: f.title }); navigation.goBack(); return; }
    if (!title.trim() && !text.trim()) { navigation.goBack(); return; }
    const data = { title: title.trim() || text.trim().split('\n')[0].slice(0, 60), body: text, body_text: text };
    if (id) await store.update('notes', id, data); else await store.create('notes', { ...data, kind: 'note', format: 'text', pinned: 0, locked: 0 });
    navigation.goBack();
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.BackAction onPress={save} /><Appbar.Content title={id ? 'Note' : 'New note'} />
        {id && <Appbar.Action icon={existing?.pinned ? 'pin-off' : 'pin'} accessibilityLabel="Pin" onPress={() => store.update('notes', id, { pinned: existing?.pinned ? 0 : 1 })} />}
        {id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('notes', id); navigation.goBack(); }} />}</PageHeader>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64 }} keyboardShouldPersistTaps="handled">
        {(html || locked) && <Banner visible icon="information">{locked ? 'This note is locked.' : 'This note has rich formatting. It is read-only here; edit it on the web so nothing is lost.'}</Banner>}
        <TextInput label="Title" value={title} onChangeText={(v) => setF({ ...f, title: v })} />
        <TextInput label="Note" value={text} onChangeText={(v) => setF({ ...f, text: v })} multiline editable={!html && !locked} style={{ marginTop: 8, minHeight: 240 }} />
        {id && <StorySection type="note" id={id} />}
      </ScrollView>
    </View>
  );
}
