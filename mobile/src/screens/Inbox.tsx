import React from 'react';
import { FlatList, View } from 'react-native';
import { Appbar, Button, Text } from 'react-native-paper';
import { PageHeader } from '../ui/kit';
import { Card3D as Card } from '../alive/Card3D';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { parseCapture } from '../core/util';
import { Empty } from '../components/ui';

export function InboxScreen({ navigation }: any) {
  const { store } = useApp(); const items = useLive((s) => s.list('inbox_items', { where: `${col('status')} = 'pending'`, order: 'local_updated_at desc' })) ?? [];
  const done = (id: string, status = 'processed') => store.update('inbox_items', id, { status, processed_at: new Date().toISOString() });
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Inbox" /></PageHeader>
      <FlatList data={items} keyExtractor={(i) => i.id} ListEmptyComponent={<Empty text="Inbox zero." />} contentContainerStyle={{ padding: 12, gap: 8 }}
        renderItem={({ item }) => <Card><Card.Content><Text>{item.raw_text}</Text></Card.Content><Card.Actions>
          <Button onPress={async () => { const p = parseCapture(item.raw_text); await store.create('tasks', { title: p.title || item.raw_text, status: 'todo', priority: p.priority, due_date: p.due_date }); await done(item.id); }}>To task</Button>
          <Button onPress={async () => { await store.create('notes', { title: item.raw_text.slice(0, 60), body: item.raw_text, body_text: item.raw_text, kind: 'note', format: 'text', pinned: 0, locked: 0 }); await done(item.id); }}>To note</Button>
          <Button onPress={() => done(item.id, 'dismissed')}>Dismiss</Button></Card.Actions></Card>} />
    </View>
  );
}
