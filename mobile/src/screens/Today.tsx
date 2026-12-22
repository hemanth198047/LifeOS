import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Snackbar, Text } from '../ui/paper';
import { useApp } from '../app';
import { useGet } from '../online';
import { useTokens } from '../ui/kit';
import { CaptureSheet } from '../components/CaptureSheet';
import { dayLabel, hourWord, useWeather } from '../alive/Landing';
import { DayPath } from '../alive/DayPath';
import { useAttention } from '../alive/attentionData';

/** Home: today as a path, what needs you, and one place to say or type anything. Fits one screen. */
export function TodayScreen({ navigation }: any) {
  const { syncing, syncNow, signedIn } = useApp(); const k = useTokens(); const wx = useWeather();
  const [cap, setCap] = useState<'type' | 'voice' | null>(null); const [msg, setMsg] = useState('');
  const me = useGet<any>('/me'); const nudges = useGet<any[]>('/nudges'); const tips = useGet<any[]>('/tips'); const { now } = useAttention();
  const tip = nudges.data?.[0]?.text ?? tips.data?.[0]?.body;
  const icon = (name: string, label: string, onPress: () => void, dot = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={{ padding: 5 }}>
      <MaterialCommunityIcons name={name as any} size={23} color={k.ink} />{dot ? <View style={{ position: 'absolute', right: 7, top: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: k.fab }} /> : null}</Pressable>);
  return (
    <View style={{ flex: 1, backgroundColor: k.page }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingTop: 10 }}>
        <Image source={require('../../assets/splash-icon.png')} style={{ width: 44, height: 44 }} accessibilityLabel="Livoriyo" />
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[k.heading, { fontSize: k.child ? 20 : 17.5, color: k.ink }]}>{k.child ? 'Hi' : hourWord()}{me.data?.displayName ? `, ${String(me.data.displayName).split(' ')[0]}` : ''}{k.child ? '!' : ''}</Text>
          <Text numberOfLines={1} style={{ fontSize: 12.5, color: k.muted }}>{dayLabel()}{wx ? `  ·  ${wx}` : ''}</Text>
        </View>
        {signedIn ? icon(syncing ? 'sync-circle' : 'sync', 'Sync now', () => { syncNow(); }) : null}
        {icon('bell-outline', 'Notifications', () => navigation.navigate('Notifications'), now.length > 0)}
      </View>

      <DayPath navigation={navigation} onAdd={() => setCap('type')} />

      {now.length ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${now.length} things need you today. View`} onPress={() => navigation.navigate('NeedsAttention')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginTop: 8, padding: 10, borderRadius: 18, backgroundColor: k.dark ? '#3A2420' : '#FBE3DA' }}>
          <View style={{ minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 6, backgroundColor: '#A83C1E', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '800' }}>{now.length}</Text></View>
          <Text numberOfLines={1} style={{ flex: 1, fontWeight: '700', color: k.dark ? '#FFD9CC' : '#7E2B14' }}>{now.length === 1 ? 'thing needs' : 'things need'} you today</Text>
          <Text style={{ fontWeight: '800', color: k.dark ? '#FFD9CC' : '#7E2B14' }}>View</Text>
        </Pressable>
      ) : tip ? (
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Companion')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginTop: 8, padding: 10, borderRadius: 18, backgroundColor: k.tint(k.primary, 0.1) }}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={k.primary} /><Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: k.ink }}>{tip}</Text>
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 14, marginVertical: 8, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, borderRadius: 30, backgroundColor: k.card, borderWidth: k.child ? 3 : 1, borderColor: k.line }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Type something to remember" onPress={() => setCap('type')} style={{ flex: 1, paddingVertical: 8 }}>
          <Text numberOfLines={1} style={{ color: k.muted }}>{k.child ? 'Tell me something to remember…' : 'Say or type anything…'}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Speak something to remember" onPress={() => setCap('voice')} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: k.primary, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="microphone" size={23} color={k.onPrimary} /></Pressable>
      </View>

      <CaptureSheet visible={!!cap} voice={cap === 'voice'} onClose={() => setCap(null)} onSaved={setMsg} />
      <Snackbar visible={!!msg} onDismiss={() => setMsg('')} duration={2500}>{msg}</Snackbar>
    </View>
  );
}
