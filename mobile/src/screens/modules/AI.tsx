import { MicButton } from '../../alive/Composer';
import React, { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Badge, Button, Checkbox, Chip, IconButton, List, SegmentedButtons, Switch, Text, TextInput } from '../../ui/paper';
import { Card3D as Card } from '../../alive/Card3D';
import { useNavigation } from '@react-navigation/native';
import { OnlineScreen, useAct, useGet, useOnline } from '../../online';
import { ConfirmButton, PickField } from '../../components/forms';
import { Stat, Tabbed, Empty } from '../../components/ui';
import { pickText, shareText } from '../../platform/files';

type Msg = { role: 'user' | 'assistant'; content: string; meta?: string; citations?: any[]; error?: string; fallback?: any };

export function AssistantScreen() {
  const nav = useNavigation<any>(); const o = useOnline(); const st = useGet<any>('/ai/status'); const [msgs, setMsgs] = useState<Msg[]>([]); const [text, setText] = useState(''); const [power, setPower] = useState(false); const [busy, setBusy] = useState(false);
  const [proposal, setProposal] = useState<any>(null); const [keep, setKeep] = useState<number[]>([]); const [ask, setAsk] = useState<{ task: string; label: string } | null>(null); const [askText, setAskText] = useState(''); const { act, banner, setMsg } = useAct(); const sv = useRef<any>(null);
  const s = st.data;
  const send = async () => { const q = text.trim(); if (!q || busy) return; setText(''); const history = msgs.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })); setMsgs((m) => [...m, { role: 'user', content: q }]); setBusy(true);
    try { const r = await o.send('POST', '/ai/chat', { message: q, history, power }); setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, citations: r.citations, meta: `${r.provider} · ${r.model}${r.paid ? ' · paid' : ''}` } : { role: 'assistant', content: '', error: r.error, fallback: r.fallback }]); }
    catch (e: any) { setMsgs((m) => [...m, { role: 'assistant', content: '', error: e?.message ?? String(e) }]); } finally { setBusy(false); setTimeout(() => sv.current?.scrollToEnd(), 80); } };
  const run = async (task: string, input?: string) => { setBusy(true); try { const r = await o.send('POST', '/ai/run', { task, input, power });
      if (r.proposal) { setProposal(r.proposal); setKeep(r.proposal.tasks.map((_: any, i: number) => i)); } else setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.text, meta: r.cached ? 'cached' : `${r.provider} · ${r.model}` } : { role: 'assistant', content: '', error: r.error, fallback: r.fallback }]);
    } catch (e: any) { setMsg(e?.message ?? String(e)); } finally { setBusy(false); setTimeout(() => sv.current?.scrollToEnd(), 80); } };
  const decide = async (approve: boolean) => { const r = await act('POST', `/ai/proposals/${proposal.id}/decision`, { decision: approve ? 'approve' : 'reject', keep: approve ? (keep.length ? keep : [-1]) : undefined }, approve ? 'Tasks created' : 'Discarded'); if (r) setProposal(null); };
  return (<OnlineScreen title="Assistant" scroll={false}>{banner}
    <ScrollView ref={sv} contentContainerStyle={{ padding: 12, gap: 8 }}>
      {s && !s.ready && <Card><Card.Content><Text>{s.enabled ? 'No provider connected yet. Connect a free one.' : 'AI is off. Turn it on and connect a free provider (no card needed).'}</Text><Button onPress={() => nav.navigate('AiSettings')}>Open AI settings</Button><Text variant="bodySmall">The rest of Livoriyo works without AI.</Text></Card.Content></Card>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Button compact mode="outlined" disabled={!s?.ready || busy} onPress={() => run('plan_day')}>Plan my day</Button><Button compact mode="outlined" disabled={!s?.ready || busy} onPress={() => run('weekly_summary')}>Weekly summary</Button>
        <Button compact mode="outlined" disabled={!s?.ready || busy} onPress={() => setAsk({ task: 'decompose', label: 'Break down which goal or task?' })}>Break something down</Button><Button compact mode="outlined" disabled={!s?.ready || busy} onPress={() => setAsk({ task: 'extract_actions', label: 'Paste text to pull action items from' })}>Find action items</Button></View>
      {ask && <Card><Card.Content><TextInput label={ask.label} multiline value={askText} onChangeText={setAskText} /><View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" disabled={!askText.trim()} onPress={() => { const a = ask; setAsk(null); const t = askText; setAskText(''); run(a.task, t); }}>Run</Button><Button onPress={() => setAsk(null)}>Cancel</Button></View></Card.Content></Card>}
      {proposal && <Card><Card.Title title={proposal.title} subtitle="Nothing is created until you approve" /><Card.Content>{proposal.tasks.map((t: any, i: number) => <List.Item key={i} title={t.title} description={[t.estimateMinutes ? `${t.estimateMinutes}m` : '', t.dueDate ?? ''].filter(Boolean).join(' · ')} left={() => <Checkbox status={keep.includes(i) ? 'checked' : 'unchecked'} onPress={() => setKeep(keep.includes(i) ? keep.filter((x) => x !== i) : [...keep, i])} />} />)}
        <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" disabled={keep.length === 0} onPress={() => decide(true)}>Create {keep.length} task(s)</Button><Button onPress={() => decide(false)}>Discard</Button></View></Card.Content></Card>}
      {msgs.length === 0 && <Text variant="bodySmall">Ask about your tasks, goals, projects or notes. Answers cite the records they came from.</Text>}
      {msgs.map((m, i) => m.error ? <Card key={i} style={{ backgroundColor: '#fff3cd' }}><Card.Title title="AI is unavailable right now" /><Card.Content><Text>{m.error}</Text>{m.fallback && <><Text variant="labelLarge" style={{ marginTop: 6 }}>Meanwhile, from your tasks:</Text>{[...m.fallback.overdue.map((t: any) => `Overdue: ${t.title}`), ...m.fallback.dueToday.map((t: any) => `Today: ${t.title}`)].map((l: string, k: number) => <Text key={k}>• {l}</Text>)}</>}</Card.Content></Card>
        : <View key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%' }}><Card style={{ backgroundColor: m.role === 'user' ? '#d6e4ff' : undefined }}><Card.Content><Text selectable>{m.content}</Text></Card.Content></Card>
          {m.citations?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 2 }}>{m.citations.map((c: any) => <Chip key={c.n} compact>[{c.n}] {String(c.title).slice(0, 36)}</Chip>)}</View> : null}{m.meta ? <Text variant="labelSmall">{m.meta}</Text> : null}</View>)}
      {busy && <Text>Thinking…</Text>}
    </ScrollView>
    <View style={{ padding: 8 }}><TextInput label="Ask something…" multiline value={text} onChangeText={setText} /><MicButton onText={(t) => setText((v) => (v ? v + ' ' : '') + t)} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}><Switch value={power} disabled={!s?.hasPaid} onValueChange={setPower} /><Text variant="bodySmall" style={{ flex: 1, marginLeft: 6 }}>{s?.hasPaid ? 'Full power (paid key first)' : 'Full power (add a paid key in AI settings)'}</Text></View><Button mode="contained" loading={busy} disabled={!text.trim() || !s?.ready} onPress={send}>Send</Button></View></View>
  </OnlineScreen>);
}

const TIERC: Record<string, string> = { free: '#0f766e', local: '#6b21a8', paid: '#c2410c' };
function Connect({ preset, onDone }: { preset: any; onDone: () => void }) {
  const [key, setKey] = useState(''); const [url, setUrl] = useState(preset.baseUrl ?? ''); const [model, setModel] = useState(''); const { act, banner } = useAct(); const custom = preset.id === 'custom';
  return (<View>{banner}{preset.publicService && <Text style={{ color: '#a16207', marginVertical: 4 }}>Public service: your prompts leave your device and may be logged. Do not use it for private data.</Text>}
    {preset.needsKey && <TextInput label="API key" secureTextEntry autoCapitalize="none" autoComplete="off" value={key} onChangeText={setKey} right={undefined} />}{preset.keyUrl ? <Text variant="bodySmall">Get a key: {preset.keyUrl}</Text> : null}
    {(custom || preset.id === 'ollama') && <TextInput label="Base URL" autoCapitalize="none" value={url} onChangeText={setUrl} />}{custom && <TextInput label="Model" autoCapitalize="none" value={model} onChangeText={setModel} />}
    <Button mode="contained" disabled={preset.needsKey && !key} onPress={async () => { const r = await act('POST', '/me/ai/providers', { preset: preset.id, apiKey: key, baseUrl: url, model: model || undefined, tier: custom ? (key ? 'paid' : 'local') : undefined }, `${preset.name} added`); if (r) onDone(); }}>Connect</Button></View>);
}
export function AiSettingsScreen() {
  const s = useGet<any>('/me/ai'); const providers = useGet<any[]>('/me/ai/providers'); const catalog = useGet<any[]>('/me/ai/catalog'); const activity = useGet<any[]>('/me/ai/activity?limit=30'); const { act, banner } = useAct();
  const [open, setOpen] = useState<string | null>(null); const [models, setModels] = useState<Record<string, string[]>>({}); const list = providers.data ?? []; const d = s.data; const refresh = () => { s.reload(); providers.reload(); activity.reload(); };
  const save = async (patch: any) => { await act('PUT', '/me/ai', patch); refresh(); }; const patchP = async (id: string, patch: any) => { await act('PATCH', `/me/ai/providers/${id}`, patch); refresh(); };
  const move = async (i: number, dir: number) => { const a = list[i], b = list[i + dir]; if (!a || !b || a.tier !== b.tier) return; await patchP(a.id, { priority: b.priority }); await patchP(b.id, { priority: a.priority === b.priority ? a.priority + dir : a.priority }); };
  const connected = new Set(list.map((p) => p.preset));
  return (<OnlineScreen title="AI settings">{banner}<Tabbed tabs={[
    { key: 'g', label: 'General', render: () => <View style={{ padding: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Switch value={!!d?.enabled} onValueChange={(v) => save({ enabled: v })} /><Text style={{ flex: 1, marginLeft: 8 }}>Turn AI features on (off by default; the text you ask about is sent to your chosen provider)</Text></View>
      <Text variant="labelLarge">Which providers first?</Text><SegmentedButtons value={d?.mode ?? 'free_first'} onValueChange={(v) => save({ mode: v })} buttons={[{ value: 'free_first', label: 'Free first' }, { value: 'paid_first', label: 'Paid first' }]} />
      <Text variant="bodySmall">Free providers are tried in order; if one is rate-limited or down, the next is used. Paid keys are used first only when you choose Full power (or Paid first).</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Switch value={!!d?.paidFallback} onValueChange={(v) => save({ paidFallback: v })} /><Text style={{ flex: 1, marginLeft: 8 }}>If every free provider is unavailable, fall back to my paid key</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}><Switch value={!!d?.ctxNotes} onValueChange={(v) => save({ ctxNotes: v })} /><Text style={{ flex: 1, marginLeft: 8 }}>Allow the assistant to read note text as context</Text></View>
      <Text variant="bodySmall">Journal, contacts, wellbeing and document files are never sent to AI. Finance totals are sent only if you allow it in Finance.</Text>
      <TextInput label="Requests per day" keyboardType="number-pad" defaultValue={String(d?.dailyRequestLimit ?? 200)} key={'r' + d?.dailyRequestLimit} onEndEditing={(e) => save({ dailyRequestLimit: Number(e.nativeEvent.text) || 0 })} />
      <TextInput label="Tokens per month (0 = no limit)" keyboardType="number-pad" defaultValue={String(d?.monthlyTokenLimit ?? 0)} key={'t' + d?.monthlyTokenLimit} onEndEditing={(e) => save({ monthlyTokenLimit: Number(e.nativeEvent.text) || 0 })} />
      {d && <Text variant="bodySmall">Today: {d.usage.requestsToday} requests · This month: {Number(d.usage.tokensMonth).toLocaleString()} tokens{Number(d.usage.costMonth) > 0 ? ` · about ${Number(d.usage.costMonth).toFixed(2)} (estimate)` : ''}</Text>}</View> },
    { key: 'p', label: 'Providers', render: () => <View style={{ padding: 12 }}>
      {list.length === 0 && <Text>None yet. Connect a free one in "Add".</Text>}
      {list.map((p, i) => <Card key={p.id} style={{ marginBottom: 8 }}><Card.Title title={p.name} subtitle={`${p.tier} · ${p.hasKey ? 'key ' + p.keyHint : 'no key'}`} right={() => <Switch value={p.enabled} onValueChange={(v) => patchP(p.id, { enabled: v })} />} />
        <Card.Content><Text style={{ color: p.cooldownUntil && new Date(p.cooldownUntil) > new Date() ? '#a16207' : p.lastError ? '#b91c1c' : p.lastOkAt ? '#0f766e' : '#666' }}>{p.cooldownUntil && new Date(p.cooldownUntil) > new Date() ? 'resting' : p.lastError ? `error: ${p.lastError}` : p.lastOkAt ? 'ok' : 'untested'}</Text>
          <Text style={{ marginTop: 6 }}>Model: {p.model || 'none yet'}</Text>
          {p.tier !== 'paid' ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}><Text style={{ flex: 1 }} variant="bodySmall">Update the model automatically</Text><Switch value={!!p.autoModel} onValueChange={async (v) => { await patchP(p.id, { autoModel: v }); if (v && await act('POST', `/me/ai/providers/${p.id}/auto-select`)) refresh(); }} accessibilityLabel={`Update ${p.name} model automatically`} /></View> : null}
          {models[p.id] && <PickField label={`${p.name} model`} clearable={false} value={p.model} onClose={() => setModels((m: any) => ({ ...m, [p.id]: undefined }))} onChange={(v) => v && patchP(p.id, { model: v, autoModel: false })} options={models[p.id].map((m: string) => ({ value: m, label: m }))} />}</Card.Content>
        <View style={{ paddingHorizontal: 12, paddingBottom: 12, paddingTop: 10, gap: 4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Button mode="outlined" compact style={{ flexGrow: 1 }} onPress={async () => { const r = await act('POST', `/me/ai/providers/${p.id}/test`); if (r) { await act('GET', '/me/ai').catch(() => 0); } refresh(); }}>Test</Button>
            <Button mode="outlined" compact style={{ flexGrow: 1 }} onPress={async () => { const r = await act('POST', `/me/ai/providers/${p.id}/auto-select`); if (r) refresh(); }}>Best model</Button>
            <Button mode="outlined" compact style={{ flexGrow: 1 }} onPress={async () => { const m = await act('GET', `/me/ai/providers/${p.id}/models`); if (m) setModels({ ...models, [p.id]: m }); }}>Change model</Button>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <IconButton icon="arrow-up" size={20} accessibilityLabel={`Use ${p.name} earlier`} disabled={i === 0 || list[i - 1].tier !== p.tier} onPress={() => move(i, -1)} />
            <IconButton icon="arrow-down" size={20} accessibilityLabel={`Use ${p.name} later`} disabled={i === list.length - 1 || list[i + 1].tier !== p.tier} onPress={() => move(i, 1)} />
            <View style={{ flex: 1 }} />
            <ConfirmButton label="Remove" onConfirm={async () => { await act('DELETE', `/me/ai/providers/${p.id}`); refresh(); }} />
          </View>
        </View></Card>)}</View> },
    { key: 'a', label: 'Add', render: () => <View style={{ padding: 12 }}><Text variant="bodySmall">Free tiers and limits change often; use Test. Keys are stored encrypted and never shown again.</Text>
      {(catalog.data ?? []).map((c) => <Card key={c.id} style={{ marginVertical: 6 }}><Card.Title title={c.name} subtitle={c.tier === 'paid' ? 'serious work' : c.tier} right={() => connected.has(c.id) ? <Chip compact>added</Chip> : null} /><Card.Content><Text variant="bodySmall">{c.note}</Text>
        {open === c.id ? <Connect preset={c} onDone={() => { setOpen(null); refresh(); }} /> : <Button onPress={() => setOpen(c.id)}>Set up</Button>}</Card.Content></Card>)}</View> },
    { key: 'l', label: 'Activity', render: () => <View style={{ padding: 12 }}><Text variant="bodySmall">What was sent where, and how much. Prompts and answers are not stored.</Text>
      <ConfirmButton label="Clear activity" onConfirm={async () => { await act('DELETE', '/me/ai/activity'); activity.reload(); }} />
      {(activity.data ?? []).map((a) => <List.Item key={a.id} title={`${a.task}${a.detail ? ` (${a.detail})` : ''} → ${a.providerName}`} description={`${new Date(a.createdAt).toLocaleString()} · ${a.promptTokens + a.completionTokens}${a.estimated ? '~' : ''} tokens · ${a.ok ? 'ok' : a.error ?? 'failed'}`} />)}</View> },
  ]} /></OnlineScreen>);
}

const TRIGGERS = [{ value: 'task_created', label: 'a task is created' }, { value: 'task_completed', label: 'a task is completed' }, { value: 'task_overdue', label: 'a task becomes overdue' }];
const ACTIONS = [{ value: 'create_task', label: 'create a task' }, { value: 'notify', label: 'send me a notification' }, { value: 'webhook', label: 'call a web address (webhook)' }];
export function AutomationsScreen() {
  const rules = useGet<any[]>('/automations'); const { act, banner } = useAct(); const [name, setName] = useState(''); const [trigger, setTrigger] = useState<string | null>('task_completed'); const [action, setAction] = useState<string | null>('create_task'); const [text, setText] = useState(''); const [prio, setPrio] = useState('0');
  return (<OnlineScreen title="Automations">{banner}<View style={{ padding: 12, gap: 6 }}>
    <Text variant="bodySmall">Simple rules: when something happens to a task, do something. Each rule fires once per task, checks run about once a minute, and tasks made by a rule never trigger other rules. Use {'{task}'} to insert the task title.</Text>
    <TextInput label="Name" value={name} onChangeText={setName} /><PickField label="When" clearable={false} value={trigger} onChange={setTrigger} options={TRIGGERS} /><PickField label="Then" clearable={false} value={action} onChange={setAction} options={ACTIONS} />
    <TextInput label="Only priority at least (0-4)" keyboardType="number-pad" value={prio} onChangeText={setPrio} /><TextInput label={action === 'webhook' ? 'Address (https only)' : action === 'notify' ? 'Message' : 'New task title'} autoCapitalize="none" value={text} onChangeText={setText} placeholder={action === 'create_task' ? 'Follow up: {task}' : ''} />
    <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="contained" onPress={async () => { const r = await act('POST', '/automations', { name: name || 'Rule', trigger, action, conditions: Number(prio) > 0 ? { priorityMin: Number(prio) } : {}, params: action === 'webhook' ? { url: text } : action === 'notify' ? { message: text } : { title: text } }, 'Rule added'); if (r) { setName(''); setText(''); rules.reload(); } }}>Add rule</Button>
      <Button mode="outlined" onPress={async () => { const r = await act('POST', '/automations/run-now'); if (r) { rules.reload(); } }}>Run checks now</Button></View></View>
    {(rules.data ?? []).length === 0 ? <Empty emoji="⚙️" text="No rules yet." /> : (rules.data ?? []).map((r) => <List.Item key={r.id} title={r.name} description={`${TRIGGERS.find((t) => t.value === r.trigger)?.label} → ${ACTIONS.find((a) => a.value === r.action)?.label} · ${r.runs} runs${Number(r.failures) > 0 ? ` · ${r.failures} failed` : ''}`} descriptionNumberOfLines={3}
      right={() => <View style={{ flexDirection: 'row', alignItems: 'center' }}><Switch value={r.enabled} onValueChange={async (v) => { await act('PATCH', `/automations/${r.id}`, { enabled: v }); rules.reload(); }} /><ConfirmButton label="Delete" onConfirm={async () => { await act('DELETE', `/automations/${r.id}`); rules.reload(); }} /></View>} />)}
  </OnlineScreen>);
}

export function DataScreen() {
  const o = useOnline(); const { act, banner, setMsg } = useAct(); const [csv, setCsv] = useState(''); const [res, setRes] = useState<any>(null);
  const admin = useGet<{ admin: boolean }>('/admin/me'); const ov = useGet<any>(admin.data?.admin ? '/admin/overview' : null, [admin.data?.admin]); const us = useGet<any[]>(admin.data?.admin ? '/admin/users' : null, [admin.data?.admin]);
  const dl = async (path: string, name: string, mime: string) => { try { await shareText(name, await o.session.text(`${o.base}${path}`), mime); } catch (e: any) { setMsg(e?.message ?? 'Download failed'); } };
  const run = async (dryRun: boolean) => { const r = await act('POST', '/tasks/import', { csv, dryRun }, dryRun ? undefined : 'Imported'); if (r) setRes(r); };
  return (<OnlineScreen title="Your data">{banner}<View style={{ padding: 12, gap: 8 }}>
    <Card><Card.Title title="Export" /><Card.Content><Text variant="bodySmall">A full JSON backup of this workspace (file contents not included), and your tasks as CSV.</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}><Button mode="contained" onPress={() => dl('/export', 'lifeos-export.json', 'application/json')}>Full backup (JSON)</Button><Button mode="outlined" onPress={() => dl('/tasks/export.csv', 'tasks.csv', 'text/csv')}>Tasks (CSV)</Button></View></Card.Content></Card>
    <Card><Card.Title title="Import tasks from CSV" /><Card.Content><Text variant="bodySmall">Columns: title (required), description, status, priority (0-4), due_date (YYYY-MM-DD), estimate_minutes. Nothing is imported unless every row is valid.</Text>
      <Button mode="outlined" onPress={async () => { const f = await pickText(['text/csv', 'text/comma-separated-values', 'text/plain', '*/*']); if (f) setCsv(f.text); }}>Choose a CSV file</Button><TextInput label="or paste CSV here" multiline value={csv} onChangeText={setCsv} />
      <View style={{ flexDirection: 'row', gap: 8 }}><Button mode="outlined" disabled={!csv} onPress={() => run(true)}>Check</Button><Button mode="contained" disabled={!csv} onPress={() => run(false)}>Import</Button></View>
      {res && <><Text style={{ color: res.errors.length ? '#b91c1c' : '#0f766e' }}>{res.valid} valid{res.imported ? ` · ${res.imported} imported` : ''}</Text>{res.errors.slice(0, 5).map((e: string) => <Text key={e} style={{ color: '#b91c1c' }}>{e}</Text>)}</>}</Card.Content></Card>
    {ov.data && <Card><Card.Title title="Administration" subtitle="Administrators see accounts and totals, never anyone's content." /><Card.Content>
      {[['Accounts', ov.data.users], ['Workspaces', ov.data.workspaces], ['Tasks', ov.data.tasks], ['Database', `${(ov.data.databaseBytes / 1048576).toFixed(1)} MB`], ['AI requests (24h)', ov.data.aiRequests24h], ['Automation failures (24h)', ov.data.automationFailures24h]].map(([l, v]) => <Text key={l as string}>{l}: {String(v)}</Text>)}
      {(us.data ?? []).map((u) => <List.Item key={u.id} title={`${u.displayName}`} description={`${u.email} · ${new Date(u.createdAt).toLocaleDateString()}`} right={() => <View style={{ alignItems: 'flex-end' }}><View style={{ flexDirection: 'row', alignItems: 'center' }}><Text variant="labelSmall">Admin</Text><Switch value={u.isAdmin} onValueChange={async (v) => { await act('PATCH', `/admin/users/${u.id}`, { isAdmin: v }); us.reload(); }} /></View><View style={{ flexDirection: 'row', alignItems: 'center' }}><Text variant="labelSmall">Disabled</Text><Switch value={!!u.disabledAt} onValueChange={async (v) => { await act('PATCH', `/admin/users/${u.id}`, { disabled: v }); us.reload(); }} /></View></View>} />)}</Card.Content></Card>}
  </View></OnlineScreen>);
}
