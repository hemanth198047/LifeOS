import { Link } from 'react-router-dom';
import { useState } from 'react';
import { Anchor, Alert, Button, PasswordInput, TextInput, Badge, Card, Group, Select, SimpleGrid, Slider, Stack, Switch, Text, Title, UnstyledButton, ColorSwatch, SegmentedControl, useMantineTheme, useMantineColorScheme, NumberInput } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { MODES, THEMES, guardianShown, useExperience, type Prefs } from '../experience';
import { Pop } from '../components/Motion';

type Safety = { safe_mode: boolean; guardian_consent: boolean; allow_external_links: boolean; allow_group_study: boolean; session_nudge_minutes: number; locked: boolean; minor: boolean; note: string };

/** A parent or the server admin types their own sign-in to make this an adult account. */
function AdultConfirm() {
  const qc = useQueryClient(); const [open, setOpen] = useState(false); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const confirm = useMutation({ mutationFn: () => api('/me/age-group/confirm', 'POST', { email, password }), onSuccess: () => { setPassword(''); setOpen(false); qc.invalidateQueries(); notifications.show({ message: 'This account is now set to 18 or over.' }); }, onError: (e) => { setPassword(''); notifications.show({ color: 'red', message: (e as ApiError).message }); } });
  if (!open) return <Button variant="light" w="fit-content" onClick={() => setOpen(true)}>Ask a parent or admin to confirm 18 or over</Button>;
  return (
    <Stack gap="xs" maw={360}>
      <Text size="sm">Parent or server admin: enter your own email and password.</Text>
      <TextInput label="Email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.currentTarget.value)} />
      <PasswordInput label="Password" autoComplete="off" value={password} onChange={(e) => setPassword(e.currentTarget.value)} />
      <Group><Button loading={confirm.isPending} disabled={!email || !password} onClick={() => confirm.mutate()}>Confirm</Button><Button variant="subtle" onClick={() => { setPassword(''); setOpen(false); }}>Cancel</Button></Group>
    </Stack>
  );
}

export function AppearancePage() {
  const { prefs, save } = useExperience(); const theme = useMantineTheme(); const { colorScheme, setColorScheme } = useMantineColorScheme(); const qc = useQueryClient();
  const set = (patch: Partial<Prefs>) => save.mutate(patch, { onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const safety = useQuery({ queryKey: ['safety'], queryFn: () => api<Safety>('/me/safety') });
  const saveSafety = useMutation({ mutationFn: (b: Partial<Safety>) => api<Safety>('/me/safety', 'PUT', b), onSuccess: (d) => qc.setQueryData(['safety'], d), onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const s = safety.data;
  const changeMode = (m: string | null) => { if (!m) return; const mm = MODES[m as keyof typeof MODES]; set({ experience_mode: m as Prefs['experience_mode'], theme: mm.theme, text_scale: mm.scale }); };
  const changeAge = (a: string | null) => { if (a) set({ age_group: a as Prefs['age_group'], ...(a !== 'adult' && prefs.experience_mode === 'professional' ? { experience_mode: 'teen', theme: MODES.teen.theme, text_scale: 100 } : {}) }); };
  return (
    <Stack maw={860}>
      <Title order={2}>Appearance and experience</Title>
      <Text c="dimmed">Pick how Livoriyo looks and feels. Your age group does not limit what you can do; a style is just a starting point and you can change any part of it.</Text>

      <Card withBorder><Stack gap="sm">
        <Title order={4}>Experience</Title>
        <Select label="Style" description="Sets a friendly default theme, text size and a simpler menu for younger users. Changing it resets the theme and text size to match." allowDeselect={false}
          data={Object.entries(MODES).map(([v, m]) => ({ value: v, label: `${m.label} — ${m.blurb}` }))} value={prefs.experience_mode} onChange={changeMode} />
        <Select label="Age group (self-declared)" description="Used for safety defaults only. It is not verified." allowDeselect={false} value={prefs.age_group} onChange={changeAge}
          data={[{ value: 'under13', label: 'Under 13' }, { value: 'teen', label: '13 to 17' }, { value: 'adult', label: '18 or over' }]} />
        {prefs.age_group !== 'adult' && <Alert color="blue">Safe mode is on for your age group. It cannot be switched off from this account.</Alert>}
        {prefs.age_group !== 'adult' && <AdultConfirm />}
      </Stack></Card>

      <Card withBorder><Stack gap="sm">
        <Title order={4}>Theme</Title>
        <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }}>
          {(Object.entries(THEMES) as [keyof typeof THEMES, (typeof THEMES)[keyof typeof THEMES]][]).map(([id, t]) => (
            <UnstyledButton key={id} onClick={() => set({ theme: id })} aria-pressed={prefs.theme === id} aria-label={`${t.label} theme`}>
              <Card withBorder padding="sm" style={{ borderColor: prefs.theme === id ? `var(--mantine-color-${t.color}-${t.shade})` : undefined, borderWidth: prefs.theme === id ? 2 : 1 }}>
                <Group gap="xs" wrap="nowrap"><ColorSwatch color={theme.colors[t.color][t.shade]} size={22} /><Text fw={600} size="sm">{t.label}</Text></Group>
                <Text size="xs" c="dimmed" mt={4}>{t.blurb}</Text>
                {prefs.theme === id && <Pop><Badge size="xs" mt={6}>In use</Badge></Pop>}
              </Card>
            </UnstyledButton>
          ))}
        </SimpleGrid>
        <Group grow align="flex-start">
          <Stack gap={4}><Text size="sm" fw={500}>Light or dark</Text>
            <SegmentedControl value={prefs.day_night ? 'auto' : colorScheme} onChange={(v) => { if (v === 'auto') set({ day_night: true }); else { set({ day_night: false }); setColorScheme(v as 'light' | 'dark'); } }}
              data={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'auto', label: 'Day and night' }]} />
            <Text size="xs" c="dimmed">Day and night turns dark between 7 pm and 6 am.</Text></Stack>
          <Stack gap={4}><Text size="sm" fw={500}>Text size ({prefs.text_scale}%)</Text>
            <Slider min={80} max={150} step={5} value={prefs.text_scale} onChangeEnd={(v) => set({ text_scale: v })} label={(v) => `${v}%`} aria-label="Text size" thumbLabel="Text size" /></Stack>
        </Group>
      </Stack></Card>

      <Card withBorder><Stack gap="sm">
        <Title order={4}>Motion and focus</Title>
        <Select label="Animation" allowDeselect={false} value={prefs.motion} onChange={(v) => v && set({ motion: v as Prefs['motion'] })}
          data={[{ value: 'auto', label: 'Follow my device setting (recommended)' }, { value: 'full', label: 'Full' }, { value: 'reduced', label: 'Reduced (fades only)' }, { value: 'off', label: 'Off' }]} />
        <Stack gap={4}><Text size="sm" fw={500}>Animation intensity</Text>
          <Slider min={1} max={3} step={1} marks={[{ value: 1, label: 'Gentle' }, { value: 2, label: 'Normal' }, { value: 3, label: 'Lively' }]} value={prefs.intensity} onChangeEnd={(v) => set({ intensity: v })} label={null} aria-label="Animation intensity" thumbLabel="Animation intensity" mb="md" /></Stack>
        <Switch label="Distraction-free mode" description="No decorative animation, no coloured background and no celebrations. Good for deep study or work." checked={prefs.focus_mode} onChange={(e) => set({ focus_mode: e.currentTarget.checked })} />
      </Stack></Card>

      <Card withBorder><Stack>
        <Title order={4}>Family accounts</Title>
        <Switch label="Parent and child accounts (optional)" description={prefs.age_group !== 'adult' ? 'Always available for under-18 accounts.' : prefs.guardian_linked ? 'On because this account is linked to another one. Remove the link first to hide it.' : 'Link a parent and a child account to set limits and share a weekly summary. Leave this off if you do not need it.'}
          checked={guardianShown(prefs)} disabled={prefs.age_group !== 'adult' || !!prefs.guardian_linked} onChange={(e) => set({ family_controls: e.currentTarget.checked })} />
        {guardianShown(prefs) && <Anchor component={Link} to="/guardian">Open guardians and safety</Anchor>}
      </Stack></Card>
      <Card withBorder><Stack gap="sm">
        <Group justify="space-between"><Title order={4}>Safety</Title>{s?.safe_mode && <Badge color="green">Safe mode on</Badge>}</Group>
        {s && <>
          <Switch label="Safe mode" description="Keeps AI to local or no-training providers and never uses public free AI services. Always on for under-18 age groups." checked={s.safe_mode} disabled={s.locked} onChange={(e) => saveSafety.mutate({ safe_mode: e.currentTarget.checked })} />
          <Switch label="Allow links to outside websites" checked={s.allow_external_links} disabled={s.locked} onChange={(e) => saveSafety.mutate({ allow_external_links: e.currentTarget.checked })} />
          <Switch label="Allow group study" checked={s.allow_group_study} disabled={s.locked} onChange={(e) => saveSafety.mutate({ allow_group_study: e.currentTarget.checked })} />
          <NumberInput label="Gentle break reminder (minutes, 0 = off)" min={0} max={240} step={5} value={s.session_nudge_minutes} onChange={(v) => typeof v === 'number' && saveSafety.mutate({ session_nudge_minutes: v })} w={260} />
          <Text size="xs" c="dimmed">{s.note}</Text>
        </>}
      </Stack></Card>
    </Stack>
  );
}
