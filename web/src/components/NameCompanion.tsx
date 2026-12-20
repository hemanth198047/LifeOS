import { Button, Group, Paper, Text, TextInput } from '@mantine/core';
import { useState } from 'react';

const KEY = 'lifeos.namePrompt';
const IDEAS = ['Sage', 'Nova', 'Aria', 'Milo', 'Zara', 'Kiran', 'Sunny', 'Ivy'];
const valid = (n: string) => n.trim().length > 0 && n.trim().length <= 24 && /^[\p{L}\p{N} '_-]+$/u.test(n.trim());
export const needsName = (name: string) => { try { return name === 'Lumi' && localStorage.getItem(KEY) !== 'done'; } catch { return false; } };

/** Shown until the person has chosen a name for their companion (or kept the first one on purpose). Always changeable later in Settings. */
export function NameCompanion({ name, onSave, onDone }: { name: string; onSave: (n: string) => void; onDone: () => void }) {
  const [v, setV] = useState('');
  const done = (n?: string) => { try { localStorage.setItem(KEY, 'done'); } catch { /* ignore */ } if (n) onSave(n.trim()); onDone(); };
  return (
    <Paper withBorder p="md" radius="md" data-testid="name-companion">
      <Text fw={600}>Give your companion a name</Text>
      <Text size="sm" c="dimmed" mb="xs">Pick any name you like. It is only a name: your companion is always an AI. You can change it any time in Settings.</Text>
      <Group align="flex-end" gap="xs" wrap="wrap">
        <TextInput label="Name" maxLength={24} value={v} onChange={(e) => setV(e.currentTarget.value)} placeholder="For example Nova" error={v && !valid(v) ? 'Letters, numbers, spaces, - _ \' only (up to 24)' : undefined} style={{ flex: 1, minWidth: 180 }} onKeyDown={(e) => { if (e.key === 'Enter' && valid(v)) done(v); }} />
        <Button disabled={!valid(v)} onClick={() => done(v)}>Save name</Button>
        <Button variant="subtle" onClick={() => done()}>Keep {name}</Button>
      </Group>
      <Group gap={6} mt="xs" role="group" aria-label="Name ideas">{IDEAS.map((n) => <Button key={n} size="compact-xs" variant="light" onClick={() => setV(n)}>{n}</Button>)}</Group>
    </Paper>
  );
}
