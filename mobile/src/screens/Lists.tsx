import React, { useState } from 'react';
import { FlatList, View } from 'react-native';
import { Appbar, Button, Dialog, List, Portal, TextInput } from '../ui/paper';
import { PillFab, PageHeader , ScreenTop } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { Empty } from '../components/ui';
import { StorySection } from '../components/Story';
type Row = Record<string, any>;

/** People and Places: the "who" and "where" of the story. Simple name + details, edited in a dialog. */
function Simple({ navigation, table, type, title, fields, defaults }: { navigation: any; table: 'contacts' | 'places'; type: string; title: string; fields: [string, string][]; defaults: Row }) {
  const { store } = useApp(); const rows = useLive((s) => s.list(table, { where: table === 'contacts' ? `${col('archived_at')} is null` : undefined, order: `${col('name')} collate nocase` })) ?? [];
  const [edit, setEdit] = useState<Row | null>(null);
  const save = async () => { if (!edit || !String(edit.name ?? '').trim()) return; const d: Row = { name: String(edit.name).trim() }; fields.forEach(([k]) => { d[k] = edit[k] || null; });
    if (edit.id) await store.update(table, edit.id, d); else await store.create(table, { ...defaults, ...d }); setEdit(null); };
  return (
    <View style={{ flex: 1 }}>
      <ScreenTop title={title} onBack={() => navigation.goBack()} />
      <FlatList data={rows} keyExtractor={(r) => r.id} ListEmptyComponent={<Empty emoji={table === 'contacts' ? '🧑‍🤝‍🧑' : '📍'} text={`No ${title.toLowerCase()} yet.`} actionLabel={`Add ${title === 'People' ? 'person' : 'place'}`} onAction={() => setEdit({ name: '' })} />} contentContainerStyle={{ paddingBottom: 96 }}
        renderItem={({ item }) => <List.Item title={item.name} description={fields.map(([k]) => item[k]).filter(Boolean).join(' · ') || undefined} onPress={() => setEdit(item)} />} />
      <PillFab label="Add" onPress={() => setEdit({ name: '' })} />
      <Portal><Dialog visible={!!edit} onDismiss={() => setEdit(null)} style={{ maxHeight: '85%' }}>
        <Dialog.Title>{edit?.id ? 'Edit' : 'New'}</Dialog.Title>
        <Dialog.ScrollArea><View style={{ padding: 12, gap: 8 }}>
          <TextInput label="Name" value={edit?.name ?? ''} onChangeText={(v) => setEdit({ ...edit, name: v })} />
          {fields.map(([k, l]) => <TextInput key={k} label={l} value={edit?.[k] ?? ''} onChangeText={(v) => setEdit({ ...edit, [k]: v })} />)}
          {edit?.id && <StorySection type={type} id={edit.id} />}</View></Dialog.ScrollArea>
        <Dialog.Actions>{edit?.id && <Button textColor="red" onPress={async () => { await store.remove(table, edit.id); setEdit(null); }}>Delete</Button>}<Button onPress={() => setEdit(null)}>Cancel</Button><Button onPress={save}>Save</Button></Dialog.Actions>
      </Dialog></Portal>
    </View>
  );
}
export const PeopleScreen = ({ navigation }: any) => <Simple navigation={navigation} table="contacts" type="contact" title="People" fields={[['phone', 'Phone'], ['email', 'Email'], ['notes', 'Notes']]} defaults={{ category: 'friend' }} />;
export const PlacesScreen = ({ navigation }: any) => <Simple navigation={navigation} table="places" type="place" title="Places" fields={[['address', 'Address'], ['notes', 'Notes']]} defaults={{ kind: 'other' }} />;
