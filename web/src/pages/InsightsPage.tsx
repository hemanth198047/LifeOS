import { useState } from 'react';
import { Alert, Badge, Button, Card, Chip, Group, List, Progress, SegmentedControl, Select, Stack, Switch, Tabs, Text, Textarea, TextInput, Title, ActionIcon } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';

type Dim = { id: string; label: string; status: string; score?: number | null; previous?: number | null; change?: number | null; summary: string; formula: string; why: string };
type Scores = { mode: string; note: string; dimensions?: Dim[]; from?: string; to?: string };
type Prefs = { mode: string; tips_frequency: string; tip_categories: string[]; nudges_enabled: boolean; all_categories: string[] };
type Support = { crisis?: boolean; message?: string; acknowledgement?: string; small_steps?: string[]; reflection_prompts?: string[]; support?: string; strengths?: string[]; note?: string };
const KINDS = [['setback', 'I had a setback'], ['overwhelmed', 'I feel overwhelmed'], ['low_motivation', 'I have no motivation'], ['exam_anxiety', 'I am nervous about an exam'], ['comparison', 'I am comparing myself to others'], ['goal_recovery', 'I missed a goal'], ['other', 'Something else']].map(([value, label]) => ({ value, label }));
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });

export function InsightsPage() {
  const qc = useQueryClient(); const { current } = useWorkspaces(); const ws = current?.id;
  const [period, setPeriod] = useState('week');
  const prefs = useQuery({ queryKey: ['scales'], queryFn: () => api<Prefs>('/me/scales') });
  const scores = useQuery({ queryKey: ['scores', ws, period, prefs.data?.mode], enabled: !!ws, queryFn: () => api<Scores>(`/workspaces/${ws}/scores?period=${period}`) });
  const ach = useQuery({ queryKey: ['learning-ach', ws], enabled: !!ws, queryFn: () => api<{ achievements: { id: string; name: string; progress: number; goal: number; unlocked: boolean }[]; note: string }>(`/workspaces/${ws}/progress/learning`) });
  const exc = useQuery({ queryKey: ['scale-exc'], queryFn: () => api<{ id: string; exc_date: string; reason: string }[]>('/me/scales/exceptions') });
  const save = useMutation({ mutationFn: (b: Partial<Prefs>) => api<Prefs>('/me/scales', 'PUT', b), onSuccess: (d) => { qc.setQueryData(['scales'], d); qc.invalidateQueries({ queryKey: ['scores'] }); qc.invalidateQueries({ queryKey: ['tips'] }); qc.invalidateQueries({ queryKey: ['nudges'] }); }, onError: err });
  const [day, setDay] = useState(''); const [reason, setReason] = useState<string | null>('rest');
  const addExc = useMutation({ mutationFn: () => api('/me/scales/exceptions', 'POST', { date: day, reason }), onSuccess: () => { setDay(''); qc.invalidateQueries({ queryKey: ['scale-exc'] }); qc.invalidateQueries({ queryKey: ['scores'] }); }, onError: err });
  const delExc = useMutation({ mutationFn: (id: string) => api(`/me/scales/exceptions/${id}`, 'DELETE'), onSuccess: () => { qc.invalidateQueries({ queryKey: ['scale-exc'] }); qc.invalidateQueries({ queryKey: ['scores'] }); }, onError: err });
  const [kind, setKind] = useState<string | null>('setback'); const [text, setText] = useState(''); const [sup, setSup] = useState<Support | null>(null);
  const help = useMutation({ mutationFn: () => api<Support>(`/workspaces/${ws}/resilience`, 'POST', { kind, situation: text }), onSuccess: setSup, onError: err });
  const p = prefs.data; const s = scores.data;

  return (
    <Stack maw={900}>
      <Title order={2}>Insights</Title>
      <Text c="dimmed">Honest, optional feedback on how things are going. Nothing here measures intelligence or worth, rest is never penalised, and everything can be switched off.</Text>
      <Tabs defaultValue="scores">
        <Tabs.List><Tabs.Tab value="scores">How it is going</Tabs.Tab><Tabs.Tab value="support">When things feel hard</Tabs.Tab><Tabs.Tab value="settings">Settings</Tabs.Tab></Tabs.List>

        <Tabs.Panel value="scores" pt="md"><Stack>
          <SegmentedControl data={[{ value: 'today', label: 'Today' }, { value: 'week', label: 'Past 7 days' }, { value: 'month', label: 'Past 30 days' }]} value={period} onChange={setPeriod} aria-label="Period" />
          {s?.mode === 'off' && <Alert color="gray">{s.note}</Alert>}
          {s?.dimensions && s.dimensions.map((d) => (
            <Card key={d.id} withBorder><Stack gap={6}>
              <Group justify="space-between"><Text fw={600}>{d.label}</Text>
                {s.mode === 'numeric' && d.score != null ? <Text fw={700}>{d.score}/100{d.change != null && d.change !== 0 ? <Text span size="sm" c="dimmed"> ({d.change > 0 ? '+' : ''}{d.change} vs before)</Text> : null}</Text> : <Badge variant="default">{d.summary}</Badge>}</Group>
              {s.mode === 'numeric' && d.score != null && <Progress value={d.score} aria-label={`${d.label} ${d.score} out of 100`} />}
              {d.status === 'insufficient_data' && <Text size="sm" c="dimmed">Not enough recorded activity to say anything fair yet. That is not a low score.</Text>}
              <details><summary>How this is worked out</summary><Text size="sm" mt={4}>{d.formula}</Text><Text size="sm" mt={4}>What counted: {d.why}</Text></details>
            </Stack></Card>
          ))}
          {s?.dimensions && <Text size="xs" c="dimmed">{s.note}</Text>}
          <Card withBorder><Stack gap="xs"><Title order={4}>Achievements for learning</Title>
            {(ach.data?.achievements ?? []).map((a) => <Group key={a.id} justify="space-between"><Text size="sm">{a.name}</Text>{a.unlocked ? <Badge>done</Badge> : <Text size="xs" c="dimmed">{a.progress} of {a.goal}</Text>}</Group>)}
            <Text size="xs" c="dimmed">{ach.data?.note}</Text></Stack></Card>
        </Stack></Tabs.Panel>

        <Tabs.Panel value="support" pt="md"><Stack>
          <Alert color="blue" title="Not therapy">This is general guidance, not medical or mental health care. If you feel unsafe or think about hurting yourself, contact a local emergency number or crisis line now, or tell a trusted adult.</Alert>
          <Select label="What is going on?" data={KINDS} value={kind} onChange={setKind} allowDeselect={false} />
          <Textarea label="Anything you want to add (optional, not saved)" maxLength={2000} minRows={3} autosize value={text} onChange={(e) => setText(e.currentTarget.value)} />
          <Group><Button loading={help.isPending} onClick={() => help.mutate()}>Show me small steps</Button></Group>
          {sup?.crisis && <Alert color="red" title="You matter. Please reach out now"><Text style={{ whiteSpace: 'pre-wrap' }}>{sup.message}</Text></Alert>}
          {sup?.acknowledgement && <Card withBorder><Stack gap="xs" aria-live="polite"><Text>{sup.acknowledgement}</Text>
            <Text fw={600}>Small steps</Text><List type="ordered" size="sm">{sup.small_steps!.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
            <Text fw={600}>Questions to think about</Text><List size="sm">{sup.reflection_prompts!.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
            <Text fw={600}>Getting support</Text><Text size="sm">{sup.support}</Text>
            <Text fw={600}>Your strengths</Text><List size="sm">{sup.strengths!.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>
            <Text size="xs" c="dimmed">{sup.note}</Text></Stack></Card>}
        </Stack></Tabs.Panel>

        <Tabs.Panel value="settings" pt="md"><Stack>
          {p && <>
            <Select label="Scores" description="Choose numbers, words only, or nothing. Children always see words." data={[{ value: 'numeric', label: 'Numbers (0 to 100)' }, { value: 'descriptive', label: 'Words only' }, { value: 'off', label: 'Off' }]} value={p.mode} onChange={(v) => v && save.mutate({ mode: v })} allowDeselect={false} />
            <Select label="Tips" data={[{ value: 'off', label: 'Off' }, { value: 'low', label: 'One a day' }, { value: 'normal', label: 'A couple a day' }]} value={p.tips_frequency} onChange={(v) => v && save.mutate({ tips_frequency: v })} allowDeselect={false} />
            <div><Text size="sm" fw={500} mb={4}>Tip topics (none selected means all)</Text><Chip.Group multiple value={p.tip_categories} onChange={(v) => save.mutate({ tip_categories: v })}><Group gap="xs">{p.all_categories.map((c) => <Chip key={c} value={c}>{c}</Chip>)}</Group></Chip.Group></div>
            <Switch label="Show gentle reminders on Today (study sessions, revision, exam dates)" checked={p.nudges_enabled} onChange={(e) => save.mutate({ nudges_enabled: e.currentTarget.checked })} />
            <Text size="xs" c="dimmed">Reminders and tips follow your quiet hours from the companion page and never pressure you to open the app.</Text>
          </>}
          <Card withBorder><Stack gap="xs"><Title order={4}>Rest and exception days</Title><Text size="sm" c="dimmed">Mark days for rest, illness, family or travel. They are left out of every score so they never count against you.</Text>
            <Group align="flex-end"><TextInput label="Date" type="date" value={day} onChange={(e) => setDay(e.currentTarget.value)} /><Select label="Reason" data={['rest', 'illness', 'family', 'travel', 'other']} value={reason} onChange={setReason} allowDeselect={false} w={150} /><Button disabled={!day} loading={addExc.isPending} onClick={() => addExc.mutate()}>Add</Button></Group>
            {(exc.data ?? []).map((e) => <Group key={e.id} justify="space-between"><Text size="sm">{e.exc_date}: {e.reason}</Text><ActionIcon variant="subtle" color="red" aria-label={`Remove ${e.exc_date}`} onClick={() => delExc.mutate(e.id)}><IconTrash size={16} /></ActionIcon></Group>)}</Stack></Card>
        </Stack></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
