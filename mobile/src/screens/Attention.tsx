import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button, Text } from '../ui/paper';
import { useApp } from '../app';
import { useAct } from '../online';
import { ConfirmButton } from '../components/forms';
import { EmptyState, ScreenHeader, SectionTitle, useTokens } from '../ui/kit';
import { useAttention } from '../alive/attentionData';
import { NudgeCard } from '../alive/parts';
import { toggleTask } from './Tasks';
import type { Item } from '../core/attention';

const OPEN: Record<Item['kind'], string> = { task: 'TaskEdit', bill: 'Finance', document: 'Documents', birthday: 'Family', chore: 'Family', upkeep: 'Family', inbox: 'Inbox' };

export function AttentionScreen({ navigation }: any) {
  const k = useTokens(); const { store } = useApp(); const { now, soon, reload } = useAttention(); const { act, banner } = useAct();
  const open = (i: Item) => navigation.navigate(OPEN[i.kind], i.kind === 'task' ? { id: i.id } : undefined);
  const done = async (i: Item) => { const t = (await store.list('tasks', { where: 'id = ?', params: [i.id] }))[0]; if (t) await toggleTask(store, t); };
  const row = (i: Item) => (
    <View key={i.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 10, padding: 12, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${i.tag.toLowerCase()}, ${i.title}, ${i.meta}`} onPress={() => open(i)} style={{ flex: 1 }}>
        <Text style={{ fontSize: 11, fontWeight: '800', color: i.on < new Date().toISOString().slice(0, 10) ? '#B4432A' : k.primary }}>{i.tag}</Text>
        <Text style={{ fontWeight: '700', fontSize: 15, color: k.ink }}>{i.title}</Text>
        <Text style={{ fontSize: 12, color: k.muted }}>{i.meta}</Text>
      </Pressable>
      {i.kind === 'task' ? <Button mode="outlined" compact onPress={() => done(i)}>Done</Button>
        : i.kind === 'bill' ? <ConfirmButton label="Paid" onConfirm={async () => { await act('POST', `/finance/recurring/${i.id}/paid`); reload(); }} />
          : <Button mode="outlined" compact onPress={() => open(i)}>Open</Button>}
    </View>);
  return (
    <View style={{ flex: 1, backgroundColor: k.page }}>
      <ScreenHeader title="Needs attention" subtitle={`${now.length} now · ${soon.length} coming up`} onBack={() => navigation.goBack()} />
      {banner}
      <ScrollView contentContainerStyle={{ paddingBottom: 96 }}>
        {!now.length && !soon.length ? <EmptyState emoji="🌿" title="Nothing needs you" text="Overdue tasks, bills, expiring papers and birthdays show up here." /> : null}
        {now.length ? <SectionTitle>Now</SectionTitle> : null}{now.map(row)}
        {soon.length ? <SectionTitle>Coming up</SectionTitle> : null}{soon.map(row)}
        <NudgeCard />
        <Button style={{ marginTop: 6 }} onPress={() => navigation.navigate('Notifications')}>Reminder history</Button>
      </ScrollView>
    </View>
  );
}
