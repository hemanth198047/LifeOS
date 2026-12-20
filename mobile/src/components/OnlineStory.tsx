import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, IconButton, List, Searchbar, Text, useTheme } from 'react-native-paper';
import { Card3D as Card } from '../alive/Card3D';
import { useAct, useGet, useOnline } from '../online';

const FACETS: [string, string, string][] = [['who', 'Who', 'People involved'], ['what', 'What', 'The work and things'], ['when', 'When', 'Dates and timing'], ['where', 'Where', 'Places'], ['why', 'Why', 'Goals and purpose'], ['how', 'How', 'Projects, routines and methods'], ['related', 'Related', 'Related']];
const ROLES = ['who', 'what', 'when', 'where', 'why', 'how'];

/** Who/What/When/Where/Why/How for server-side records (projects, events, trips, family, finance goals, vision…). Same API as the web Story panel. */
export function OnlineStory({ type, id }: { type: string; id: string }) {
  const th = useTheme(); const o = useOnline(); const { data, reload } = useGet<any>(`/story/${type}/${id}`); const { act, banner } = useAct();
  const [q, setQ] = useState(''); const hits = useGet<any[]>(q.trim().length >= 2 ? `/search?q=${encodeURIComponent(q.trim())}&limit=8` : null, [q]); const [role, setRole] = useState<string | null>(null);
  if (!o.ready) return null; const s = data?.story;
  return (
    <Card style={{ marginTop: 12 }}><Card.Title title="The story" subtitle="Who, what, when, where, why, how" /><Card.Content>
      {banner}
      {s && FACETS.filter(([k]) => k !== 'related' || s[k]?.length).map(([k, l, h]) => (
        <View key={k} style={{ marginBottom: 8 }}><Text variant="titleSmall">{l} <Text variant="bodySmall" style={{ color: th.colors.onSurfaceVariant }}>· {h}</Text></Text>
          {s[k].length === 0 ? <Text variant="bodySmall" style={{ color: th.colors.onSurfaceVariant }}>Nothing linked.</Text> : s[k].map((x: any, i: number) => (
            <List.Item key={i} title={x.title} description={[x.type, x.date, x.note].filter(Boolean).join(' · ')} style={{ paddingVertical: 0 }} right={() => x.linkId ? <IconButton icon="link-off" size={18} accessibilityLabel="Remove link" onPress={async () => { await act('DELETE', `/links/${x.linkId}`); reload(); }} /> : null} />))}</View>))}
      <Searchbar placeholder="Search to link something" value={q} onChangeText={setQ} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 }}>{ROLES.map((r) => <Chip key={r} selected={role === r} onPress={() => setRole(role === r ? null : r)}>{r}</Chip>)}</View>
      {(hits.data ?? []).filter((h) => h.type !== 'journal' && h.type !== 'review' && !(h.type === type && h.id === id)).map((h) => (
        <List.Item key={h.type + h.id} title={h.title} description={h.type} onPress={async () => { await act('POST', '/links', { fromType: type, fromId: id, toType: h.type, toId: h.id, ...(role ? { role } : {}) }); setQ(''); reload(); }} left={(p) => <List.Icon {...p} icon="link-plus" />} />))}
    </Card.Content></Card>
  );
}
