import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, Snackbar, Text, TextInput } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet } from '../../online';
import { AvatarPicker } from '../../alive/AvatarPicker';
import { CompanionAvatar, type AvatarKind } from '../../alive/parts';
import { isVideo, useAvatars } from '../../alive/avatarManifest';
import { DEFAULT_LOOK, PRESETS, type Look } from '../../alive/personAvatar';
import { Panel, SectionTitle, useTokens } from '../../ui/kit';

type Profile = { name: string; avatar: AvatarKind; look?: Look; role: string };

/** One place for everything about the companion's face and name, plus links to voice, themes and AI providers. */
export function CompanionStudioScreen() {
  const nav = useNavigation<any>(); const k = useTokens(); const prof = useGet<Profile>('/me/companion'); const { act, banner, msg, setMsg } = useAct(); const { list, base } = useAvatars();
  const [name, setName] = useState<string | null>(null); const [more, setMore] = useState(false); const p = prof.data;
  const save = async (b: Partial<Profile>) => { const before = prof.data; prof.setData((old) => ({ ...(old as Profile), ...b })); const r = await act<Profile>('PUT', '/me/companion', b, 'Saved'); if (r) prof.setData((old) => ({ ...(old as Profile), ...r })); else prof.setData(before); };
  const clips = (list ?? []).filter(isVideo); const cur: Required<Look> = { ...DEFAULT_LOOK, ...(p?.look ?? {}) };
  const ring = (on: boolean) => ({ borderRadius: 40, padding: 3, borderWidth: 3, borderColor: on ? k.primary : 'transparent' });
  const link = (icon: string, title: string, desc: string, go: () => void) => (
    <Pressable key={title} accessibilityRole="button" onPress={go} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 14, marginTop: 10, padding: 14, borderRadius: 20, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: k.soft(0.18), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={icon as any} size={23} color={k.primary} /></View>
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: k.ink }}>{title}</Text><Text style={{ color: k.muted, fontSize: 12 }}>{desc}</Text></View><MaterialCommunityIcons name="chevron-right" size={22} color={k.muted} /></Pressable>);
  return (
    <OnlineScreen title="AI Companion & Appearance">
      {!p ? <Text style={{ margin: 16 }}>Loading…</Text> : <View>
        {banner}
        <LinearGradient colors={[k.primary, k.accent]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ marginHorizontal: 14, marginTop: 8, borderRadius: 26, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ borderRadius: 50, padding: 4, backgroundColor: 'rgba(255,255,255,0.85)' }}><CompanionAvatar look={p.look} kind={p.avatar} state="happy" size={84} label={`${p.name}, AI companion`} /></View>
          <View style={{ flex: 1 }}><Text style={{ color: '#fff', fontWeight: '800', fontSize: 20 }}>{p.name}</Text><Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12.5 }}>Your AI companion. Pick a face below; it is only a picture, and your companion is always an AI.</Text></View>
        </LinearGradient>
        <SectionTitle>Companion avatar</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 14, marginTop: 8 }}>
          {clips.map((m) => { const on = p.avatar === 'person' && cur.model === m.id; return (
            <Pressable key={m.id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Use ${m.name}, an animated character`} onPress={() => save({ avatar: 'person', look: { ...cur, model: m.id } })} style={{ alignItems: 'center', gap: 4, width: 72 }}>
              <View style={ring(on)}>{m.poster ? <Image source={{ uri: `${base}/avatars/${m.poster}` }} style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: k.soft(0.2) }} /> : <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: k.soft(0.2) }} />}</View>
              <Text style={{ fontSize: 12, fontWeight: on ? '800' : '600', color: on ? k.primary : k.ink }}>{m.name}</Text></Pressable>); })}
          {PRESETS.slice(0, 8).map((pr) => { const on = p.avatar === 'person' && cur.model === 'none' && JSON.stringify({ ...DEFAULT_LOOK, ...pr.look, model: 'none' }) === JSON.stringify({ ...cur }); return (
            <Pressable key={pr.name} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Use the illustrated look ${pr.name}`} onPress={() => save({ avatar: 'person', look: { ...pr.look, model: 'none' } })} style={{ alignItems: 'center', gap: 4, width: 72 }}>
              <View style={ring(on)}><CompanionAvatar kind="person" look={{ ...pr.look, model: 'none' }} size={60} label={pr.name} /></View>
              <Text style={{ fontSize: 12, fontWeight: on ? '800' : '600', color: on ? k.primary : k.ink }}>{pr.name}</Text></Pressable>); })}
        </View>
        <Button mode="outlined" icon={more ? 'chevron-up' : 'tune-variant'} style={{ marginHorizontal: 14, marginTop: 12 }} onPress={() => setMore(!more)}>{more ? 'Hide' : 'Customize avatar appearance'}</Button>
        {more ? <Panel><AvatarPicker avatar={p.avatar} look={p.look} onSave={(b) => save(b as any)} /></Panel> : null}
        <SectionTitle>Name</SectionTitle>
        <Panel><TextInput mode="outlined" label="Companion name" maxLength={24} value={name ?? p.name} onChangeText={setName} onEndEditing={() => name !== null && name.trim() && name !== p.name && save({ name: name.trim() })} /></Panel>
        <SectionTitle>More settings</SectionTitle>
        {link('microphone-outline', 'Voice, personality and greetings', 'Voice, speed, your own voice, how often your companion greets you', () => nav.navigate('Companion', { tab: 'settings' }))}
        {link('palette-outline', 'Style, theme and text size', 'Colours, dark mode, motion and safety', () => nav.navigate('Appearance'))}
        {link('robot-outline', 'AI providers and models', 'Which AI answers, free options first', () => nav.navigate('AiSettings'))}
      </View>}
      <Snackbar visible={!!msg} onDismiss={() => setMsg(null)} duration={5000} action={{ label: 'OK', onPress: () => setMsg(null) }}>{msg}</Snackbar>
    </OnlineScreen>
  );
}
