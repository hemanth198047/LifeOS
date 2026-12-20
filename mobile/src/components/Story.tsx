import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, Dialog, IconButton, List, Portal, Searchbar, Text, useTheme } from 'react-native-paper';
import { Card3D as Card } from '../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { useApp, useLive } from '../app';
import { buildStory, DEFAULT_ROLE, missing, ROLE_HELP } from '../core/story';
import { LINK_TYPE, TABLE_OF_TYPE } from '../core/store';
import type { Role, Row } from '../core/types';

const SCREEN: Record<string, string> = { task: 'TaskEdit', goal: 'GoalEdit', note: 'NoteEdit', habit: 'HabitEdit' };
const KINDS: [string, string][] = [['goal', 'Goal (why)'], ['contact', 'Person (who)'], ['place', 'Place (where)'], ['task', 'Task'], ['note', 'Note'], ['habit', 'Habit (how)']];
const ORDER: Role[] = ['who', 'what', 'when', 'where', 'why', 'how', 'related'];

/** Who / What / When / Where / Why / How for one record, with links that can be added or removed. Same model as the web app. */
export function StorySection({ type, id }: { type: string; id: string }) {
  const { store } = useApp(); const nav = useNavigation<any>(); const theme = useTheme(); const [adding, setAdding] = useState(false);
  const story = useLive((s) => buildStory(s, type, id), [type, id]);
  if (!story) return null; const miss = missing(story);
  return (
    <Card style={{ marginTop: 16 }}>
      <Card.Title title="The story" subtitle="Who, what, when, where, why, how" />
      <Card.Content>
        {ORDER.filter((r) => r !== 'related' || story.related.length > 0).map((role) => (
          <View key={role} style={{ marginBottom: 8 }}>
            <Text variant="titleSmall">{role[0].toUpperCase() + role.slice(1)} <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>· {ROLE_HELP[role]}</Text></Text>
            {story[role].length === 0 ? <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Nothing linked.</Text> : story[role].map((it) => (
              <List.Item key={it.type + it.id + (it.linkId ?? '')} title={it.title} description={it.type} style={{ paddingVertical: 0 }}
                onPress={() => SCREEN[it.type] && nav.push(SCREEN[it.type], { id: it.id })}
                right={() => it.linkId ? <IconButton icon="link-off" size={18} onPress={() => store.remove('entity_links', it.linkId!)} accessibilityLabel="Remove link" /> : null} />
            ))}
          </View>))}
        {miss.length > 0 && <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>Not yet answered: {miss.join(', ')}</Text>}
        <Button icon="link-plus" mode="outlined" onPress={() => setAdding(true)} style={{ marginTop: 8 }}>Link something</Button>
      </Card.Content>
      <LinkDialog visible={adding} onDismiss={() => setAdding(false)} type={type} id={id} />
    </Card>
  );
}

function LinkDialog({ visible, onDismiss, type, id }: { visible: boolean; onDismiss: () => void; type: string; id: string }) {
  const { store } = useApp(); const [kind, setKind] = useState('goal'); const [q, setQ] = useState('');
  const rows = useLive(async (s) => { const tbl = TABLE_OF_TYPE[kind]; return tbl ? s.list(tbl, { order: 'local_updated_at desc', limit: 200 }) : []; }, [kind]) ?? [];
  const label = (r: Row) => r.title ?? r.name ?? '';
  const shown = rows.filter((r) => !(kind === type && r.id === id) && label(r).toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  const link = async (r: Row) => { await store.create('entity_links', { from_type: type, from_id: id, to_type: kind, to_id: r.id, role: DEFAULT_ROLE[kind] ?? 'related' }); setQ(''); onDismiss(); };
  return (
    <Portal><Dialog visible={visible} onDismiss={onDismiss} style={{ maxHeight: '80%' }}>
      <Dialog.Title>Link to…</Dialog.Title>
      <Dialog.ScrollArea style={{ paddingHorizontal: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>{KINDS.filter(([k]) => LINK_TYPE[TABLE_OF_TYPE[k]]).map(([k, l]) => <Chip key={k} selected={kind === k} onPress={() => setKind(k)}>{l}</Chip>)}</View>
        <Searchbar placeholder="Search" value={q} onChangeText={setQ} style={{ marginBottom: 8 }} />
        {shown.length === 0 ? <Text style={{ margin: 12 }}>Nothing to link yet. Create one first (People and Places are under More).</Text> : shown.map((r) => <List.Item key={r.id} title={label(r)} onPress={() => link(r)} />)}
      </Dialog.ScrollArea>
      <Dialog.Actions><Button onPress={onDismiss}>Cancel</Button></Dialog.Actions>
    </Dialog></Portal>
  );
}
