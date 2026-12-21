import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Button, Chip, Text } from 'react-native-paper';
import { CompanionAvatar, type AvatarKind } from './parts';
import { isVideo, useAvatars } from './avatarManifest';
import { DEFAULT_LOOK, HAIR, IDENTITIES, OPTIONS, OUTFIT, PRESETS, PRONOUNS, SKIN, randomLook, type Look } from './personAvatar';

const Swatches = ({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (i: string) => void }) => (
  <View><Text variant="labelLarge">{label}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 4 }}>{colors.map((c, i) => <Pressable key={i} onPress={() => onPick(String(i + 1))} accessibilityRole="button" accessibilityLabel={`${label} ${i + 1} of ${colors.length}`} accessibilityState={{ selected: value === String(i + 1) }} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c, borderWidth: value === String(i + 1) ? 4 : 1, borderColor: value === String(i + 1) ? '#4f46e5' : '#9ca3af' }} />)}</View></View>);
const Row = ({ label, values, value, onPick }: { label: string; values: [string, string][]; value: string; onPick: (v: string) => void }) => (
  <View><Text variant="labelLarge">{label}</Text><ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>{values.map(([v, l]) => <Chip key={v} selected={value === v} onPress={() => onPick(v)} accessibilityLabel={`${label}: ${l}`}>{l}</Chip>)}</ScrollView></View>);

/** Same choices as the web picker. Appearance is only a picture; the companion is always an AI. */
export function AvatarPicker({ avatar, look, onSave }: { avatar: AvatarKind; look?: Look; onSave: (b: { avatar?: AvatarKind; look?: Look }) => void }) {
  const clips = (useAvatars().list ?? []).filter(isVideo); const cur: Required<Look> = { ...DEFAULT_LOOK, ...(look ?? {}) }; const set = (k: keyof Look, v: string) => onSave({ avatar: 'person', look: { ...cur, [k]: v } });
  return (
    <View style={{ gap: 8 }}>
      {clips.length > 0 && <><Text variant="labelLarge">Animated characters</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{clips.map((m) => <Pressable key={m.id} onPress={() => onSave({ avatar: 'person', look: { ...cur, model: m.id } })} accessibilityRole="button" accessibilityLabel={`Use the animated character ${m.name}`} accessibilityState={{ selected: cur.model === m.id }} style={{ alignItems: 'center', padding: 4, borderRadius: 12, borderWidth: cur.model === m.id ? 2 : 0 }}><CompanionAvatar kind="person" look={{ ...cur, model: m.id }} size={64} label={m.name} /><Text variant="labelSmall">{m.name}</Text></Pressable>)}
          {cur.model !== 'none' && <Button compact onPress={() => onSave({ avatar: 'person', look: { ...cur, model: 'none' } })}>Use a flat illustration instead</Button>}</View></>}
      <Text variant="labelLarge">Simple shapes</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>{(['orb', 'star', 'leaf', 'cloud'] as AvatarKind[]).map((k) => <Button key={k} mode={avatar === k ? 'contained-tonal' : 'outlined'} onPress={() => onSave({ avatar: k })} accessibilityLabel={`${k} look`}><CompanionAvatar kind={k} size={32} state="happy" /></Button>)}</View>
      <Text variant="labelLarge">A person (pick one, then change anything)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{PRESETS.map((p) => <Pressable key={p.name} onPress={() => onSave({ avatar: 'person', look: p.look })} accessibilityRole="button" accessibilityLabel={`Use the look called ${p.name}`} style={{ alignItems: 'center', width: 64 }}><CompanionAvatar kind="person" look={p.look} size={52} label={p.name} /><Text variant="labelSmall">{p.name}</Text></Pressable>)}</View>
      <Button mode="outlined" compact style={{ alignSelf: 'flex-start' }} onPress={() => onSave({ avatar: 'person', look: { ...randomLook(), identity: cur.identity, pronouns: cur.pronouns } })}>Surprise me</Button>
      {avatar === 'person' && <View style={{ gap: 8 }}>
        <View style={{ alignItems: 'center' }}><CompanionAvatar kind="person" look={cur} size={96} state="happy" label="Preview" /></View>
        <Swatches label="Skin tone" colors={SKIN} value={cur.skin} onPick={(v) => set('skin', v)} />
        <Swatches label="Hair colour" colors={Object.values(HAIR)} value={String(Object.keys(HAIR).indexOf(cur.hair_color) + 1)} onPick={(v) => set('hair_color', Object.keys(HAIR)[Number(v) - 1])} />
        <Swatches label="Clothes" colors={OUTFIT} value={String((parseInt(cur.outfit, 10) || 0) + 1)} onPick={(v) => set('outfit', String(Number(v) - 1))} />
        {OPTIONS.map((o) => <Row key={o.key} label={o.label} values={o.values} value={String(cur[o.key])} onPick={(v) => set(o.key, v)} />)}
        <Row label="How I'm pictured (just a label)" values={IDENTITIES} value={cur.identity} onPick={(v) => set('identity', v)} />
        <Row label="Pronouns for my companion" values={PRONOUNS} value={cur.pronouns} onPick={(v) => set('pronouns', v)} />
        <Text variant="bodySmall">Every choice can be mixed with any other. Looks and labels are only a picture; your companion is always an AI.</Text></View>}
    </View>
  );
}
