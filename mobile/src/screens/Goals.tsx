import React, { useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { Appbar, Button, Chip, FAB, List, ProgressBar, Text, TextInput } from 'react-native-paper';
import { PageHeader } from '../ui/kit';
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { DateField, Empty } from '../components/ui';
import { StorySection } from '../components/Story';

const pct = (g: any) => { const s = Number(g.start_value ?? 0), t = Number(g.target_value), c = Number(g.current_value ?? s); return t && t !== s ? Math.max(0, Math.min(1, (c - s) / (t - s))) : null; };

export function GoalsScreen({ navigation }: any) {
  const goals = useLive((s) => s.list('goals', { where: `${col('status')} in ('active','paused')`, order: 'local_updated_at desc' })) ?? [];
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Goals" /></PageHeader>
      <FlatList data={goals} keyExtractor={(g) => g.id} ListEmptyComponent={<Empty text="No goals yet. A goal is the 'why' for your tasks." />} contentContainerStyle={{ paddingBottom: 96 }}
        renderItem={({ item }) => { const p = pct(item); return <List.Item title={item.title} description={() => <View>{item.purpose ? <Text variant="bodySmall" numberOfLines={2}>{item.purpose}</Text> : null}{p !== null && <ProgressBar progress={p} style={{ marginTop: 6 }} />}</View>} onPress={() => navigation.navigate('GoalEdit', { id: item.id })} />; }} />
      <FAB icon="plus" label="Goal" style={{ position: 'absolute', right: 16, bottom: 16 }} onPress={() => navigation.navigate('GoalEdit', {})} />
    </View>
  );
}

export function GoalEditScreen({ route, navigation }: any) {
  const { store } = useApp(); const id: string | undefined = route.params?.id;
  const existing = useLive(async (s) => (id ? s.get('goals', id) : null), [id]); const [f, setF] = useState<any>(null);
  if (id && !existing) return <View style={{ flex: 1 }}><PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title="Goal" /></PageHeader></View>;
  const cur = f ?? existing ?? { title: '', purpose: '', target_date: null, target_value: null, current_value: null, unit: '', status: 'active' }; const set = (k: string, v: any) => setF({ ...cur, [k]: v });
  const num = (v: any) => (v === '' || v == null ? null : Number(v));
  const save = async () => {
    if (!String(cur.title).trim()) return;
    const data = { title: String(cur.title).trim(), purpose: cur.purpose || null, target_date: cur.target_date || null, target_value: num(cur.target_value), current_value: num(cur.current_value), unit: cur.unit || null };
    if (id) await store.update('goals', id, data); else await store.create('goals', { ...data, horizon: 'annual', framework: 'simple', status: 'active', start_value: 0 });
    navigation.goBack();
  };
  return (
    <View style={{ flex: 1 }}>
      <PageHeader><Appbar.BackAction onPress={() => navigation.goBack()} /><Appbar.Content title={id ? 'Goal' : 'New goal'} />
        {id && <Appbar.Action icon="delete" accessibilityLabel="Delete" onPress={async () => { await store.remove('goals', id); navigation.goBack(); }} />}</PageHeader>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64 }} keyboardShouldPersistTaps="handled">
        <TextInput label="Goal" value={cur.title} onChangeText={(v) => set('title', v)} autoFocus={!id} />
        <TextInput label="Why does this matter? (purpose)" value={cur.purpose ?? ''} onChangeText={(v) => set('purpose', v)} multiline style={{ marginTop: 8 }} />
        <DateField label="Target date" value={cur.target_date} onChange={(v) => set('target_date', v)} />
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          <TextInput style={{ flex: 1 }} label="Current" keyboardType="decimal-pad" value={cur.current_value == null ? '' : String(cur.current_value)} onChangeText={(v) => set('current_value', v)} />
          <TextInput style={{ flex: 1 }} label="Target" keyboardType="decimal-pad" value={cur.target_value == null ? '' : String(cur.target_value)} onChangeText={(v) => set('target_value', v)} />
          <TextInput style={{ flex: 1 }} label="Unit" value={cur.unit ?? ''} onChangeText={(v) => set('unit', v)} /></View>
        {id && <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}><Chip icon="check" onPress={async () => { await store.update('goals', id, { status: 'achieved', completed_at: new Date().toISOString() }); navigation.goBack(); }}>Mark achieved</Chip></View>}
        <Button mode="contained" onPress={save} style={{ marginTop: 16 }}>Save</Button>
        {id && <StorySection type="goal" id={id} />}
      </ScrollView>
    </View>
  );
}
