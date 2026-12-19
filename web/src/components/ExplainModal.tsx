import { useState } from 'react';
import { Alert, Badge, Button, Group, List, Menu, Modal, SegmentedControl, Stack, Tabs, Text, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronDown, IconDownload, IconDeviceFloppy } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';

type Check = { expression: string; claimed: string; correct: boolean; exact: string };
type Explain = { ok: boolean; level: string; text?: string; error?: string; provider?: string; crisis?: boolean; math_checks?: Check[]; math_warning?: string; outline: { what?: string; builds_on?: string[]; leads_to?: string[] } };
type Teach = { ok: boolean; feedback?: string; error?: string; covered_terms: string[]; not_yet_mentioned: string[]; note: string; crisis?: boolean };
const LEVELS = [{ value: 'simple', label: 'Simple' }, { value: 'standard', label: 'Standard' }, { value: 'deep', label: 'Deeper' }, { value: 'exam', label: 'Exam' }];
const REASONS: [string, string][] = [['too_hard', 'That was too hard'], ['need_example', 'I need an example'], ['different_way', 'Explain it another way'], ['too_easy', 'That was too easy']];
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });

export function download(name: string, text: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' })); a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, '') + '.md'; a.click(); URL.revokeObjectURL(a.href); }

/** Explain a topic at a chosen level, re-teach on "I did not understand", then teach it back. Numbers in replies are re-checked exactly on the server. */
export function ExplainModal({ nodeId, title, onClose }: { nodeId: string; title: string; onClose: () => void }) {
  const { current } = useWorkspaces(); const qc = useQueryClient(); const ws = current?.id;
  const [level, setLevel] = useState('standard'); const [res, setRes] = useState<Explain | null>(null); const [mine, setMine] = useState(''); const [tb, setTb] = useState<Teach | null>(null);
  const explain = useMutation({ mutationFn: (reason?: string) => api<Explain>(`/workspaces/${ws}/explain`, 'POST', { nodeId, level: reason === 'too_hard' || reason === 'too_easy' ? (res?.level ?? level) : level, notUnderstood: reason, previous: reason ? res?.text : undefined }), onSuccess: (d) => { setRes(d); setLevel(d.level); }, onError: err });
  const teach = useMutation({ mutationFn: () => api<Teach>(`/workspaces/${ws}/teachback`, 'POST', { nodeId, text: mine }), onSuccess: setTb, onError: err });
  const save = useMutation({ mutationFn: (kind: string) => api('/me/materials', 'POST', { nodeId, kind, title: kind === 'explanation' ? `${title} (${res?.level})` : `${title}: my explanation`, body: kind === 'explanation' ? res?.text : `${mine}\n\n---\n${tb?.feedback ?? ''}`, level: res?.level }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['materials'] }); notifications.show({ message: 'Saved to your library' }); }, onError: err });
  return (
    <Modal opened onClose={onClose} title={`Explain: ${title}`} size="xl" centered closeButtonProps={{ 'aria-label': 'Close dialog' }}>
      <Tabs defaultValue="explain">
        <Tabs.List><Tabs.Tab value="explain">Explain it to me</Tabs.Tab><Tabs.Tab value="teach">I'll explain it</Tabs.Tab></Tabs.List>
        <Tabs.Panel value="explain" pt="md"><Stack>
          <SegmentedControl data={LEVELS} value={level} onChange={setLevel} aria-label="Explanation level" />
          <Group><Button loading={explain.isPending} onClick={() => explain.mutate(undefined)}>{res ? 'Explain again' : 'Explain'}</Button>
            {res?.text && <Menu><Menu.Target><Button variant="light" rightSection={<IconChevronDown size={14} />}>I didn't understand</Button></Menu.Target>
              <Menu.Dropdown>{REASONS.map(([k, l]) => <Menu.Item key={k} onClick={() => explain.mutate(k)}>{l}</Menu.Item>)}</Menu.Dropdown></Menu>}</Group>
          {res && !res.ok && (
            <Alert color="gray" title="AI explanation not available">
              <Text size="sm">{res.error} Here is what the syllabus says in the meantime:</Text>
              <List size="sm" mt="xs">{res.outline.what && <List.Item>{res.outline.what}</List.Item>}{(res.outline.builds_on ?? []).length > 0 && <List.Item>Builds on: {res.outline.builds_on!.join(', ')}</List.Item>}{(res.outline.leads_to ?? []).length > 0 && <List.Item>Leads to: {res.outline.leads_to!.join(', ')}</List.Item>}</List>
            </Alert>
          )}
          {res?.text && (
            <Stack aria-live="polite">
              <Group gap="xs"><Badge variant="default">{LEVELS.find((l) => l.value === res.level)?.label}</Badge>{res.provider && <Text size="xs" c="dimmed">via {res.provider}</Text>}</Group>
              <Text style={{ whiteSpace: 'pre-wrap' }}>{res.text}</Text>
              {res.math_warning && <Alert color="red" title="Check the maths">{res.math_warning}<List size="sm" mt="xs">{res.math_checks!.filter((c) => !c.correct).map((c) => <List.Item key={c.expression}>{c.expression} is {c.exact}, not {c.claimed}</List.Item>)}</List></Alert>}
              {!res.math_warning && (res.math_checks ?? []).length > 0 && <Text size="xs" c="dimmed">{res.math_checks!.length} calculation(s) in this explanation were re-checked exactly and are correct.</Text>}
              {!res.crisis && <Group><Button size="xs" variant="light" leftSection={<IconDeviceFloppy size={14} />} loading={save.isPending} onClick={() => save.mutate('explanation')}>Save</Button>
                <Button size="xs" variant="subtle" leftSection={<IconDownload size={14} />} onClick={() => download(`${title} (${res.level})`, `# ${title}\n\n${res.text}\n`)}>Download</Button></Group>}
            </Stack>
          )}
        </Stack></Tabs.Panel>
        <Tabs.Panel value="teach" pt="md"><Stack>
          <Text size="sm" c="dimmed">Explain {title} in your own words, as if to a friend. You get feedback on what worked and one thing to think about. No score.</Text>
          <Textarea aria-label="Your explanation" minRows={5} autosize maxLength={4000} value={mine} onChange={(e) => setMine(e.currentTarget.value)} />
          <Group><Button disabled={mine.trim().length < 20} loading={teach.isPending} onClick={() => teach.mutate()}>Get feedback</Button></Group>
          {tb && (
            <Stack aria-live="polite">
              {tb.feedback ? <Alert color="blue" title="Feedback"><Text size="sm" style={{ whiteSpace: 'pre-wrap' }}>{tb.feedback}</Text></Alert> : <Alert color="gray">{tb.error}</Alert>}
              {!tb.crisis && <><Text size="sm">Key ideas you used: {tb.covered_terms.length ? tb.covered_terms.join(', ') : 'none yet'}</Text>
                <Text size="sm">Not mentioned yet: {tb.not_yet_mentioned.length ? tb.not_yet_mentioned.join(', ') : 'nothing'}</Text><Text size="xs" c="dimmed">{tb.note}</Text>
                <Group><Button size="xs" variant="light" leftSection={<IconDeviceFloppy size={14} />} onClick={() => save.mutate('teachback')}>Save</Button></Group></>}
            </Stack>
          )}
        </Stack></Tabs.Panel>
      </Tabs>
    </Modal>
  );
}
