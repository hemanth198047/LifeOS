import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Checkbox, Chip, List, Switch, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { Tabbed } from '../../components/ui';

/** ALIVE on the phone. These screens talk to the server, so they need a connection. Nothing here is stored offline. */
const Note = ({ children }: { children: React.ReactNode }) => <Text variant="bodySmall" style={{ marginHorizontal: 12, marginVertical: 6, opacity: 0.8 }}>{children}</Text>;

/* ---------------- Study today ---------------- */
export function StudyTodayScreen() {
  const plan = useGet<{ today: any[]; tomorrow: any[] }>('/me/study-plans/today'); const nudges = useGet<{ nudges: any[] }>('/nudges'); const tips = useGet<{ tips: any[] }>('/tips'); const { act, banner } = useAct();
  const set = async (id: string, status: string) => { await act('PATCH', `/me/study-plans/items/${id}`, { status }); plan.reload(); };
  const row = (i: any) => <List.Item key={i.id} title={i.title} description={`${i.minutes} min · ${i.kind}${i.status !== 'planned' ? ' · ' + i.status : ''}`} right={() => i.status === 'planned' ? <View style={{ flexDirection: 'row' }}><Button compact onPress={() => set(i.id, 'done')} accessibilityLabel={`Mark ${i.title} done`}>Done</Button><Button compact onPress={() => set(i.id, 'skipped')} accessibilityLabel={`Skip ${i.title}`}>Skip</Button></View> : null} />;
  return (<OnlineScreen title="Study today">{banner}<Note>Needs a connection. Your plan is made on the web app or here once you have a curriculum.</Note>
    {(nudges.data?.nudges ?? []).map((n) => <Card key={n.kind} style={{ margin: 12 }}><Card.Content><Text>{n.text}</Text></Card.Content></Card>)}
    <List.Subheader>Today</List.Subheader>{plan.data?.today.length ? plan.data.today.map(row) : <Text style={{ marginHorizontal: 16 }}>Nothing planned for today.</Text>}
    {!!plan.data?.tomorrow.length && <><List.Subheader>Tomorrow</List.Subheader>{plan.data.tomorrow.map(row)}</>}
    {tips.data?.tips?.[0] && <Note>Tip: {tips.data.tips[0].text}</Note>}</OnlineScreen>);
}

/* ---------------- Insights and support ---------------- */
const KINDS: [string, string][] = [['setback', 'I had a setback'], ['overwhelmed', 'I feel overwhelmed'], ['low_motivation', 'I have no motivation'], ['exam_anxiety', 'Nervous about an exam'], ['comparison', 'Comparing myself to others'], ['goal_recovery', 'I missed a goal']];
