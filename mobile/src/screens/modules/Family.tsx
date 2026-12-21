import { Purpose } from '../../ui/kit';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, List, Text, TextInput } from '../../ui/paper';
import { OnlineScreen, useAct, useGet } from '../../online';
import { Field, PickField, ResourceList } from '../../components/forms';
import { addDays, today } from '../../core/util';
import { Chips, Stat, Tabbed } from '../../components/ui';

function Shopping() {
  const lists = useGet<any[]>('/family/shopping-lists'); const [sel, setSel] = useState<string | null>(null); const cur = sel ?? lists.data?.[0]?.id ?? null;
  const items = useGet<any[]>(cur ? `/family/shopping-items?listId=${cur}` : null, [cur]); const { act, banner } = useAct(); const [name, setName] = useState(''); const [ln, setLn] = useState('');
  return (<View>{banner}
    <View style={{ padding: 12 }}><PickField label="List" value={cur} clearable={false} onChange={setSel} options={(lists.data ?? []).map((l) => ({ value: l.id, label: l.name }))} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><TextInput style={{ flex: 1 }} label="New list" value={ln} onChangeText={setLn} /><Button disabled={!ln.trim()} onPress={async () => { const r = await act('POST', '/family/shopping-lists', { name: ln }); if (r) { setLn(''); setSel(r.id); lists.reload(); } }}>Create</Button></View>
      {cur && <Button onPress={async () => { await act('DELETE', `/family/shopping-lists/${cur}/checked`); items.reload(); }}>Clear checked</Button>}</View>
    {cur && <>{(items.data ?? []).map((i) => <List.Item key={i.id} title={`${i.name}${i.quantity ? ' · ' + i.quantity : ''}`} left={() => <Checkbox status={i.checked ? 'checked' : 'unchecked'} onPress={async () => { await act('PATCH', `/family/shopping-items/${i.id}`, { checked: !i.checked }); items.reload(); }} />} />)}
      <View style={{ paddingHorizontal: 12 }}><TextInput label="Add item" value={name} onChangeText={setName} onSubmitEditing={async () => { if (name.trim()) { await act('POST', '/family/shopping-items', { listId: cur, name }); setName(''); items.reload(); } }} right={<TextInput.Icon icon="plus" onPress={async () => { if (name.trim()) { await act('POST', '/family/shopping-items', { listId: cur, name }); setName(''); items.reload(); } }} />} /></View></>}
  </View>);
}

const chores: Field[] = [{ key: 'title', label: 'Chore', required: true }, { key: 'assigneeId', label: 'Assigned to', type: 'ref', refPath: '/family/members' }, { key: 'everyDays', label: 'Repeat every (days)', type: 'number' }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }];
const meals: Field[] = [{ key: 'mealDate', label: 'Date', type: 'date', required: true }, { key: 'slot', label: 'Meal', type: 'select', options: ['breakfast', 'lunch', 'dinner', 'snack'] }, { key: 'title', label: 'What', required: true }, { key: 'recipeId', label: 'Recipe', type: 'ref', refPath: '/family/recipes', refLabel: 'title' }];
const recipes: Field[] = [{ key: 'title', label: 'Recipe', required: true }, { key: 'servings', label: 'Serves', type: 'number' }, { key: 'ingredients', label: 'Ingredients (one per line)', type: 'longtext', table: false }, { key: 'steps', label: 'Steps', type: 'longtext', table: false }, { key: 'tags', label: 'Tags', type: 'tags', table: false }];
const maint: Field[] = [{ key: 'name', label: 'Item', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['household', 'vehicle', 'appliance'] }, { key: 'everyDays', label: 'Every (days)', type: 'number' }, { key: 'nextDue', label: 'Next due', type: 'date' }, { key: 'warrantyUntil', label: 'Warranty until', type: 'date' }, { key: 'vendor', label: 'Vendor', table: false }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }];
const members: Field[] = [{ key: 'name', label: 'Name', required: true }, { key: 'relation', label: 'Relationship', type: 'select', options: ['Mother', 'Father', 'Spouse or partner', 'Son', 'Daughter', 'Brother', 'Sister', 'Grandparent', 'Grandchild', 'Uncle or aunt', 'Cousin', 'In-law', 'Friend', 'Other'] }, { key: 'birthday', label: 'Birthday', type: 'date' }, { key: 'phone', label: 'Phone', table: false }, { key: 'emergency', label: 'Emergency contact', type: 'bool' }, { key: 'notes', label: 'Notes', type: 'longtext', table: false }];
const fnotes: Field[] = [{ key: 'title', label: 'Title', required: true }, { key: 'kind', label: 'Type', type: 'select', options: ['meeting', 'school', 'activity', 'appointment', 'vacation', 'document'] }, { key: 'noteDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Details', type: 'longtext', table: false }];

export function FamilyScreen() {
  const up = useGet<any>('/family/upcoming'); const lists = useGet<any[]>('/family/shopping-lists'); const { act, banner } = useAct(); const u = up.data;
  const chips = u ? [...u.chores.map((c: any) => ({ key: 'c' + c.id, label: `Chore: ${c.title} · ${c.nextDue}` })), ...u.maintenance.map((c: any) => ({ key: 'm' + c.id, label: `${c.name} · ${c.nextDue}` })), ...u.warranties.map((c: any) => ({ key: 'w' + c.id, label: `Warranty: ${c.name} · ${c.warrantyUntil}` })), ...u.birthdays.map((c: any) => ({ key: 'b' + c.id, label: `${c.name}'s birthday` }))] : [];
  return (<OnlineScreen title="Family and household">{banner}
    {(u?.chores?.length ?? 0) === 0 && <View style={{ marginHorizontal: 12 }}><Button icon="playlist-plus" mode="outlined" onPress={async () => { for (const c of [['Take out the rubbish', 2], ['Do the laundry', 3], ['Water the plants', 4], ['Clean the kitchen', 1]] as const) await act('POST', '/family/chores', { title: c[0], everyDays: c[1], nextDue: addDays(today(), 1) }); up.reload(); }}>Add example chores to get started</Button></View>}
    <Purpose title="Run the household together" icon="home-heart" hue="#ec4899">Chores, shopping lists, meals, maintenance and the people in your family. Shared with members of this workspace; your journal, finances, documents and contacts are never shown here.</Purpose>
    {chips.length > 0 && <Stat><Text variant="titleSmall">Coming up (30 days)</Text><Chips items={chips} /></Stat>}
    <Tabbed tabs={[
      { key: 'chores', label: 'Chores', render: () => <ResourceList path="/family/chores" fields={chores} rowActions={(r, rl) => <Button compact onPress={async () => { await act('POST', `/family/chores/${r.id}/done`); rl(); up.reload(); }}>Done</Button>} /> },
      { key: 'shop', label: 'Shopping', render: () => <Shopping /> },
      { key: 'meals', label: 'Meals', render: () => <ResourceList path="/family/meals" fields={meals} /> },
      { key: 'recipes', label: 'Recipes', render: () => <ResourceList path="/family/recipes" fields={recipes} rowActions={(r) => (lists.data ?? []).length ? <Button compact onPress={async () => { const x = await act('POST', `/family/recipes/${r.id}/to-list?listId=${lists.data![0].id}`, undefined, 'Added to your shopping list'); void x; }}>To list</Button> : null} /> },
      { key: 'maint', label: 'Maintenance', render: () => <ResourceList path="/family/maintenance" storyType="maintenance" fields={maint} rowActions={(r, rl) => <Button compact onPress={async () => { await act('POST', `/family/maintenance/${r.id}/done`); rl(); }}>Done</Button>} /> },
      { key: 'members', label: 'Members', render: () => <ResourceList path="/family/members" storyType="family_member" fields={members} /> },
      { key: 'notes', label: 'Notes', render: () => <ResourceList path="/family/notes" fields={fnotes} /> },
    ]} /></OnlineScreen>);
}
