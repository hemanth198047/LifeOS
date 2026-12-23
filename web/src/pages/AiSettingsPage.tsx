import { useState } from 'react';
import { ActionIcon, Alert, Anchor, Badge, Button, Card, Checkbox, Group, NumberInput, Paper, PasswordInput, Select, SegmentedControl, SimpleGrid, Stack, Switch, Table, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';

const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
const TIER: Record<string, string> = { free: 'teal.9', local: 'grape.9', paid: 'orange.9' };

function Connect({ preset, onDone }: { preset: any; onDone: () => void }) {
  const [key, setKey] = useState(''); const [url, setUrl] = useState(preset.baseUrl); const [model, setModel] = useState(''); const [busy, setBusy] = useState(false);
  const custom = preset.id === 'custom';
  const add = async () => { setBusy(true); try { const r = await api('/me/ai/providers', 'POST', { preset: preset.id, apiKey: key, baseUrl: url, model: model || undefined, tier: custom ? (key ? 'paid' : 'local') : undefined }); notifications.show({ message: `${preset.name} added${r.model ? ` using ${r.model}` : ''}` }); onDone(); } catch (e) { fail(e); } finally { setBusy(false); } };
  return (
    <Stack gap="xs" mt="xs">
      {preset.publicService && <Alert color="yellow" p="xs">Public service: your prompts leave your device and may be logged. Do not use it for private data.</Alert>}
      {preset.needsKey && <PasswordInput label="API key" description={preset.keyUrl ? <Anchor href={preset.keyUrl} target="_blank" rel="noreferrer" size="xs">Get a key</Anchor> : undefined} value={key} onChange={(e) => setKey(e.currentTarget.value)} autoComplete="off" />}
      {(custom || preset.id === 'ollama') && <TextInput label="Base URL" value={url} onChange={(e) => setUrl(e.currentTarget.value)} />}
      {custom && <TextInput label="Model" value={model} onChange={(e) => setModel(e.currentTarget.value)} placeholder="e.g. gpt-4o-mini" />}
      <Button size="xs" loading={busy} disabled={preset.needsKey && !key} onClick={add}>Connect</Button>
    </Stack>
  );
}

export function AiSettingsPage() {
  const qc = useQueryClient(); const refresh = () => { qc.invalidateQueries({ queryKey: ['ai'] }); };
  const settings = useQuery({ queryKey: ['ai', 'settings'], queryFn: () => api<any>('/me/ai') });
  const providers = useQuery({ queryKey: ['ai', 'providers'], queryFn: () => api<any[]>('/me/ai/providers') });
  const catalog = useQuery({ queryKey: ['ai', 'catalog'], queryFn: () => api<any[]>('/me/ai/catalog') });
  const activity = useQuery({ queryKey: ['ai', 'activity'], queryFn: () => api<any[]>('/me/ai/activity?limit=30') });
  const [open, setOpen] = useState<string | null>(null); const [models, setModels] = useState<Record<string, string[]>>({}); const [testing, setTesting] = useState<string | null>(null); const [finding, setFinding] = useState<string | null>(null);
  const s = settings.data; const list = providers.data ?? [];
  const save = async (patch: any) => { try { await api('/me/ai', 'PUT', patch); refresh(); } catch (e) { fail(e); } };
  const patchP = async (id: string, patch: any) => { try { await api(`/me/ai/providers/${id}`, 'PATCH', patch); refresh(); } catch (e) { fail(e); } };
  const move = async (i: number, d: number) => { const a = list[i], b = list[i + d]; if (!a || !b || a.tier !== b.tier) return; await patchP(a.id, { priority: b.priority }); await patchP(b.id, { priority: a.priority === b.priority ? a.priority + d : a.priority }); };
  const test = async (id: string) => { setTesting(id); try { const r = await api<any>(`/me/ai/providers/${id}/test`, 'POST'); notifications.show({ color: r.ok ? 'teal' : 'red', message: r.ok ? `Works (${r.latencyMs} ms)` : r.message }); refresh(); } catch (e) { fail(e); } finally { setTesting(null); } };
  const findBest = async (id: string) => { setFinding(id); try { const r = await api<any>(`/me/ai/providers/${id}/auto-select`, 'POST'); notifications.show({ color: r.ok ? 'teal' : 'red', message: r.ok ? `Using ${r.model}` : r.message }); refresh(); } catch (e) { fail(e); } finally { setFinding(null); } };
  const loadModels = async (id: string) => { try { setModels({ ...models, [id]: await api<string[]>(`/me/ai/providers/${id}/models`) }); } catch (e) { fail(e); } };
  const connected = new Set(list.map((p) => p.preset));
  return (
    <Stack maw={1000}>
      <Title order={3}>AI</Title>
      <Paper withBorder p="md"><Stack gap="sm">
        <Switch label="Turn AI features on" description="Off by default. When on, the text you ask about (and the records picked as context) is sent to the provider you choose. Everything else in Livoriyo works without AI." checked={!!s?.enabled} onChange={(e) => save({ enabled: e.currentTarget.checked })} />
        <Select label="How AI is used" description="Never spends money silently. Paid providers are used only in Premium or Balanced mode with a monthly budget above 0." allowDeselect={false} value={s?.usageMode ?? 'free_first'} onChange={(v) => v && save({ usageMode: v })}
          data={[{ value: 'free_first', label: 'Free first — local and free providers (default)' }, { value: 'local_only', label: 'Local only — nothing leaves your computer' }, { value: 'balanced', label: 'Balanced — local, then free, then paid within budget' }, { value: 'premium', label: 'Premium — paid first, within budget' }, { value: 'manual', label: 'Manual — one provider I choose' }, { value: 'child_safe', label: 'Child-safe — no public or training-risk providers, never paid' }]} />
        {s?.usageMode === 'manual' && <Select label="Provider to use" placeholder="Pick one" data={list.map((p: any) => ({ value: p.id, label: `${p.name} (${p.tier})` }))} value={s?.manualProviderId ?? null} onChange={(v) => save({ manualProviderId: v })} clearable />}
        <NumberInput label="Monthly budget for paid AI (US$, 0 = none set)" description="Paid providers pause when estimated spend reaches this. Estimates need prices set on the provider." min={0} max={100000} decimalScale={2} value={Number(s?.monthlyCostLimitUsd ?? 0)} onChange={(v) => v !== '' && save({ monthlyCostLimitUsd: v })} w={320} />
        <Select label="Companion uses" description="Override the mode for the companion only." clearable placeholder="Same as above" value={s?.moduleModes?.companion ?? null} onChange={(v) => save({ moduleModes: v ? { ...(s?.moduleModes ?? {}), companion: v } : Object.fromEntries(Object.entries(s?.moduleModes ?? {}).filter(([k]) => k !== 'companion')) })}
          data={[{ value: 'free_first', label: 'Free first' }, { value: 'local_only', label: 'Local only' }, { value: 'balanced', label: 'Balanced' }, { value: 'premium', label: 'Premium' }, { value: 'child_safe', label: 'Child-safe' }]} />
        <div><Text size="sm" fw={500} mb={4}>Which providers first?</Text>
          <SegmentedControl value={s?.mode ?? 'free_first'} onChange={(v) => save({ mode: v })} data={[{ value: 'free_first', label: 'Free first (recommended)' }, { value: 'paid_first', label: 'Paid first' }]} />
          <Text size="xs" c="dimmed" mt={4}>Free providers are tried in the order below; if one is rate-limited or down, the next is used automatically. Paid keys are used first only for requests where you choose "Full power" (or if you pick Paid first).</Text></div>
        <Checkbox label="If every free provider is unavailable, fall back to my paid key" checked={!!s?.paidFallback} onChange={(e) => save({ paidFallback: e.currentTarget.checked })} />
        <Checkbox label="Allow the assistant to read the text of my notes as context" checked={!!s?.ctxNotes} onChange={(e) => save({ ctxNotes: e.currentTarget.checked })} />
        <Text size="xs" c="dimmed">Journal, contacts, wellbeing and document files are never sent to AI. Finance totals are sent only if you allow it in Finance.</Text>
        <Group><NumberInput label="Requests per day" min={0} max={100000} value={s?.dailyRequestLimit ?? 200} onChange={(v) => v !== '' && save({ dailyRequestLimit: v })} w={160} />
          <NumberInput label="Tokens per month (0 = no limit)" min={0} step={100000} value={s?.monthlyTokenLimit ?? 0} onChange={(v) => v !== '' && save({ monthlyTokenLimit: v })} w={240} /></Group>
        {s && <Text size="xs" c="dimmed">Today: {s.usage.requestsToday} requests · This month: {Number(s.usage.tokensMonth).toLocaleString()} tokens{Number(s.usage.costMonth) > 0 ? ` · about ${Number(s.usage.costMonth).toFixed(2)} spent (estimate)` : ''}</Text>}
      </Stack></Paper>

      <Title order={5}>Your providers</Title>
      {list.length === 0 ? <Text c="dimmed" size="sm">None yet. Connect a free one below. It takes a minute and needs no card.</Text> :
        <Table withTableBorder><Table.Thead><Table.Tr><Table.Th>Provider</Table.Th><Table.Th>Model</Table.Th><Table.Th>Status</Table.Th><Table.Th>On</Table.Th><Table.Th /></Table.Tr></Table.Thead><Table.Tbody>
          {list.map((p, i) => (
            <Table.Tr key={p.id}>
              <Table.Td><Group gap={6}><Text size="sm" fw={500}>{p.name}</Text><Badge size="xs" color={TIER[p.tier]} variant="light">{p.tier}</Badge></Group><Text size="xs" c="dimmed">{p.hasKey ? `key ${p.keyHint}` : 'no key'}</Text></Table.Td>
              <Table.Td>
                {models[p.id] ? <Select size="xs" searchable data={models[p.id]} value={p.model || null} onChange={(v) => v && patchP(p.id, { model: v, autoModel: false })} w={220} aria-label="Model" />
                  : <Group gap={4}><Text size="xs">{p.model || '–'}</Text><Anchor size="xs" component="button" type="button" onClick={() => loadModels(p.id)}>change</Anchor></Group>}
                <Group gap={6} mt={4} wrap="nowrap">
                  <Switch size="xs" checked={!!p.autoModel} onChange={(e) => patchP(p.id, { autoModel: e.currentTarget.checked })} label="Pick the best available" aria-label={`Pick the best available model for ${p.name}`} />
                  <Button size="compact-xs" variant="light" loading={finding === p.id} onClick={() => findBest(p.id)}>Find now</Button>
                </Group>
              </Table.Td>
              <Table.Td>{p.cooldownUntil && new Date(p.cooldownUntil) > new Date() ? <Badge color="yellow" variant="light">resting</Badge> : p.lastError ? <Badge color="red" variant="light">error</Badge> : p.lastOkAt ? <Badge color="teal" variant="light">ok</Badge> : <Badge color="gray" variant="light">untested</Badge>}{p.lastError && <Text size="xs" c="dimmed">{p.lastError}</Text>}</Table.Td>
              <Table.Td><Switch checked={p.enabled} onChange={(e) => patchP(p.id, { enabled: e.currentTarget.checked })} aria-label={`Enable ${p.name}`} /></Table.Td>
              <Table.Td><Group gap={2} wrap="nowrap">
                <Button size="compact-xs" variant="default" loading={testing === p.id} onClick={() => test(p.id)}>Test</Button>
                <Tooltip label="Try earlier"><ActionIcon variant="subtle" disabled={i === 0 || list[i - 1].tier !== p.tier} onClick={() => move(i, -1)} aria-label="Move up"><IconArrowUp size={14} /></ActionIcon></Tooltip>
                <Tooltip label="Try later"><ActionIcon variant="subtle" disabled={i === list.length - 1 || list[i + 1].tier !== p.tier} onClick={() => move(i, 1)} aria-label="Move down"><IconArrowDown size={14} /></ActionIcon></Tooltip>
                <ActionIcon variant="subtle" color="red" aria-label="Remove" onClick={async () => { if (confirm(`Remove ${p.name} and its stored key?`)) { try { await api(`/me/ai/providers/${p.id}`, 'DELETE'); refresh(); } catch (e) { fail(e); } } }}><IconTrash size={14} /></ActionIcon></Group></Table.Td>
            </Table.Tr>))}
        </Table.Tbody></Table>}

      <Title order={5}>Add a provider</Title>
      <Text size="xs" c="dimmed">Free tiers and limits change often, so treat these as guidance and use Test. Your keys are stored encrypted and are never shown again.</Text>
      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        {(catalog.data ?? []).map((c) => (
          <Card withBorder key={c.id} padding="sm">
            <Group justify="space-between"><Text fw={600} size="sm">{c.name}</Text><Group gap={4}>{connected.has(c.id) && <Badge size="xs" variant="outline">added</Badge>}<Badge size="xs" color={TIER[c.tier]} variant="light">{c.tier === 'paid' ? 'serious work' : c.tier}</Badge></Group></Group>
            <Text size="xs" c="dimmed" mt={4}>{c.note}</Text>
            {open === c.id ? <Connect preset={c} onDone={() => { setOpen(null); refresh(); }} /> : <Button mt="xs" size="compact-xs" variant="light" onClick={() => setOpen(c.id)}>Set up</Button>}
          </Card>))}
      </SimpleGrid>

      <Group justify="space-between"><Title order={5}>Activity</Title><Button size="compact-xs" variant="subtle" color="red" onClick={async () => { await api('/me/ai/activity', 'DELETE'); refresh(); }}>Clear</Button></Group>
      <Text size="xs" c="dimmed">What was sent where, and how much. Your prompts and the answers are not stored.</Text>
      {(activity.data ?? []).length === 0 ? <Text c="dimmed" size="sm">Nothing yet.</Text> :
        <Table withTableBorder><Table.Thead><Table.Tr><Table.Th>When</Table.Th><Table.Th>What</Table.Th><Table.Th>Provider</Table.Th><Table.Th>Tokens</Table.Th><Table.Th>Result</Table.Th></Table.Tr></Table.Thead><Table.Tbody>
          {activity.data!.map((a) => <Table.Tr key={a.id}><Table.Td>{new Date(a.createdAt).toLocaleString()}</Table.Td><Table.Td>{a.task}{a.detail ? ` (${a.detail})` : ''}</Table.Td><Table.Td>{a.providerName}</Table.Td><Table.Td>{a.promptTokens + a.completionTokens}{a.estimated ? '~' : ''}</Table.Td><Table.Td>{a.ok ? 'ok' : a.errorKind}</Table.Td></Table.Tr>)}
        </Table.Tbody></Table>}
    </Stack>
  );
}
