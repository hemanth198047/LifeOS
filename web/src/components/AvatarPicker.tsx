import { Button, Group, Select, SimpleGrid, Stack, Text, UnstyledButton } from '@mantine/core';
import { CompanionAvatar, type AvatarKind } from './CompanionAvatar';
import { isVideo, useAvatars } from './avatarManifest';
import { DEFAULT_LOOK, HAIR, IDENTITIES, OPTIONS, OUTFIT, PRESETS, PRONOUNS, SKIN, randomLook, type Look } from './personAvatar';

const Swatches = ({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (i: string) => void }) => (
  <div><Text size="sm" fw={500} mb={4}>{label}</Text><Group gap={6}>{colors.map((c, i) => <UnstyledButton key={i} onClick={() => onPick(String(i + 1))} aria-label={`${label} ${i + 1} of ${colors.length}`} aria-pressed={value === String(i + 1)} style={{ width: 28, height: 28, borderRadius: '50%', background: c, outline: value === String(i + 1) ? '3px solid var(--mantine-primary-color-filled)' : '1px solid #9ca3af', outlineOffset: 1 }} />)}</Group></div>);

/** Pick the companion's picture: a simple shape, or a person you design. Appearance never changes what the companion is: an AI. */
export function AvatarPicker({ avatar, look, onSave }: { avatar: AvatarKind; look?: Look; onSave: (b: { avatar?: AvatarKind; look?: Look }) => void }) {
  const cur: Required<Look> = { ...DEFAULT_LOOK, ...(look ?? {}) };
  const all = useAvatars() ?? []; const clips = all.filter(isVideo), models = all.filter((e) => !isVideo(e));
  const set = (k: keyof Look, v: string) => onSave({ avatar: 'person', look: { ...cur, [k]: v } });
  return (
    <Stack gap="sm">
      {clips.length > 0 && <div><Text size="sm" fw={500} mb={4}>Animated characters</Text><Group>{clips.map((m) => <UnstyledButton key={m.id} onClick={() => onSave({ avatar: 'person', look: { ...cur, model: m.id } })} aria-label={`Use the animated character ${m.name}`} aria-pressed={cur.model === m.id} style={{ textAlign: 'center', outline: cur.model === m.id ? '2px solid var(--mantine-primary-color-filled)' : undefined, borderRadius: 12, padding: 4 }}><CompanionAvatar kind="person" look={{ ...cur, model: m.id }} size={72} label={m.name} /><Text size="xs">{m.name}</Text></UnstyledButton>)}{cur.model !== 'none' && <Button size="xs" variant="subtle" onClick={() => onSave({ avatar: 'person', look: { ...cur, model: 'none' } })}>Use a flat illustration instead</Button>}</Group></div>}
      {models.length > 0 && <div><Text size="sm" fw={500} mb={4}>Realistic 3D</Text><Group>{models.map((m) => <UnstyledButton key={m.id} onClick={() => onSave({ avatar: 'person', look: { ...cur, model: m.id } })} aria-label={`Use the realistic 3D avatar ${m.name}`} aria-pressed={cur.model === m.id} style={{ textAlign: 'center', outline: cur.model === m.id ? '2px solid var(--mantine-primary-color-filled)' : undefined, borderRadius: 12, padding: 4 }}><CompanionAvatar kind="person" look={{ ...cur, model: m.id }} size={72} label={m.name} /><Text size="xs">{m.name}</Text></UnstyledButton>)}{clips.length === 0 && cur.model !== 'none' && <Button size="xs" variant="subtle" onClick={() => onSave({ avatar: 'person', look: { ...cur, model: 'none' } })}>Use a flat illustration instead</Button>}</Group></div>}
      <div><Text size="sm" fw={500} mb={4}>Simple shapes</Text><Group>{(['orb', 'star', 'leaf', 'cloud'] as AvatarKind[]).map((k) => (<Button key={k} variant={avatar === k ? 'light' : 'default'} onClick={() => onSave({ avatar: k })} aria-pressed={avatar === k} aria-label={`${k} look`} h="auto" p="xs"><CompanionAvatar kind={k} size={44} label={k} /></Button>))}</Group></div>
      <div><Text size="sm" fw={500} mb={4}>A person (pick one, then change anything)</Text>
        <SimpleGrid cols={{ base: 4, sm: 8 }} spacing={6}>{PRESETS.map((p) => <UnstyledButton key={p.name} onClick={() => onSave({ avatar: 'person', look: p.look })} aria-label={`Use the look called ${p.name}`} style={{ textAlign: 'center' }}><CompanionAvatar kind="person" look={p.look} size={52} label={p.name} /><Text size="xs">{p.name}</Text></UnstyledButton>)}</SimpleGrid>
        <Group mt="xs"><Button size="xs" variant="light" onClick={() => onSave({ avatar: 'person', look: { ...randomLook(), identity: cur.identity, pronouns: cur.pronouns } })}>Surprise me</Button></Group></div>
      {avatar === 'person' && <Stack gap="sm" data-testid="avatar-editor">
        <Group wrap="nowrap" align="flex-start"><CompanionAvatar kind="person" look={cur} size={96} state="happy" label="Preview" /><Stack gap="sm" style={{ flex: 1 }}>
          <Swatches label="Skin tone" colors={SKIN} value={cur.skin} onPick={(v) => set('skin', v)} />
          <Swatches label="Hair colour" colors={Object.values(HAIR)} value={String(Object.keys(HAIR).indexOf(cur.hair_color) + 1)} onPick={(v) => set('hair_color', Object.keys(HAIR)[Number(v) - 1])} />
          <Swatches label="Clothes" colors={OUTFIT} value={String((parseInt(cur.outfit, 10) || 0) + 1)} onPick={(v) => set('outfit', String(Number(v) - 1))} /></Stack></Group>
        <SimpleGrid cols={{ base: 2, sm: 4 }}>{OPTIONS.map((o) => <Select key={o.key} label={o.label} allowDeselect={false} value={String(cur[o.key])} data={o.values.map(([value, label]) => ({ value, label }))} onChange={(v) => v && set(o.key, v)} />)}</SimpleGrid>
        <SimpleGrid cols={{ base: 1, sm: 2 }}><Select label="How I'm pictured (just a label)" allowDeselect={false} value={cur.identity} data={IDENTITIES.map(([value, label]) => ({ value, label }))} onChange={(v) => v && set('identity', v)} />
          <Select label="Pronouns for my companion" allowDeselect={false} value={cur.pronouns} data={PRONOUNS.map(([value, label]) => ({ value, label }))} onChange={(v) => v && set('pronouns', v)} /></SimpleGrid>
        <Text size="xs" c="dimmed">Every choice can be mixed with any other. Looks and labels are only a picture; your companion is always an AI.</Text></Stack>}
    </Stack>
  );
}
