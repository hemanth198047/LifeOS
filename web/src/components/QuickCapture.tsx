import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Group, Modal, Stack, Text, Textarea } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../api';
import { parseQuickAdd, describeRule } from '../lib/parse';
import { useWorkspaces } from '../workspace';
import { RefSelect } from '../lib/ResourceTable';

/** Quick capture: type naturally, see the interpretation, then add as a task or drop in the inbox. */
export function QuickCapture({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [why, setWhy] = useState<string | null>(null); const [who, setWho] = useState<string | null>(null); const [where, setWhere] = useState<string | null>(null); const [ctx, setCtx] = useState(false);
  const [dups, setDups] = useState<{ id: string; title: string }[]>([]);
  const lines = text.split('\n').filter((l) => l.trim());
  const multi = lines.length > 1;
  const parsed = useMemo(() => (lines[0] ? parseQuickAdd(lines[0]) : null), [text]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = `/workspaces/${current?.id}`;
  const done = (msg: string) => { qc.invalidateQueries({ queryKey: ['tasks'] }); qc.invalidateQueries({ queryKey: ['inbox'] }); qc.invalidateQueries({ queryKey: ['tags'] }); notifications.show({ message: msg }); setWhy(null); setWho(null); setWhere(null); setText(''); setDups([]); onClose(); };
  const onError = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });

  const addTask = useMutation({
    mutationFn: () => api(`${base}/tasks`, 'POST', {
      title: parsed!.title, dueDate: parsed!.dueDate, dueTime: parsed!.dueTime, priority: parsed!.priority, tags: parsed!.tags,
      recurrenceRrule: parsed!.recurrenceRrule, reminders: parsed!.reminders, estimateMinutes: parsed!.estimateMinutes,
      dueTz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
    onSuccess: async (r: any) => {
      for (const [t, id, role] of [['goal', why, 'why'], ['contact', who, 'who'], ['place', where, 'where']] as const) if (id) await api(`${base}/links`, 'POST', { fromType: 'task', fromId: r.id, toType: t, toId: id, role }).catch(() => notifications.show({ color: 'yellow', message: `Could not link the ${role}` }));
      if (r.possibleDuplicates?.length) notifications.show({ color: 'yellow', title: 'Possible duplicate', message: r.possibleDuplicates.map((d: any) => d.title).join(', ') }); done('Task added'); },
    onError,
  });
  const toInbox = useMutation({
    mutationFn: () => multi ? api(`${base}/inbox/batch`, 'POST', { lines }) : api(`${base}/inbox`, 'POST', { rawText: lines[0], parsed: JSON.stringify(parsed), source: 'quick-capture' }),
    onSuccess: () => done(multi ? `${lines.length} items sent to inbox` : 'Saved to inbox'), onError,
  });
  async function checkDup() { if (parsed) setDups(await api(`${base}/tasks/duplicates?title=${encodeURIComponent(parsed.title)}`).catch(() => [])); }

  return (
    <Modal opened={opened} onClose={onClose} title="Quick capture" size="lg" trapFocus returnFocus>
      <Stack>
        <Textarea autosize minRows={2} data-autofocus value={text} onChange={(e) => setText(e.currentTarget.value)} onBlur={checkDup}
          placeholder={'Call the electrician tomorrow at 5 PM and remind me 30 minutes before\n(one item per line to capture several at once)'}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && parsed && !multi) addTask.mutate(); }} />
        {parsed && !multi && (
          <Group gap="xs" aria-label="Interpretation">
            <Text size="sm" fw={600}>{parsed.title}</Text>
            {parsed.dueDate && <Badge variant="light">{parsed.dueDate}{parsed.dueTime ? ` ${parsed.dueTime}` : ''}</Badge>}
            {parsed.recurrenceRrule && <Badge variant="light" color="teal">{describeRule(parsed.recurrenceRrule)}</Badge>}
            {parsed.priority && <Badge variant="light" color="orange">priority {parsed.priority}</Badge>}
            {parsed.estimateMinutes && <Badge variant="light" color="gray">{parsed.estimateMinutes} min</Badge>}
            {parsed.reminders.map((m) => <Badge key={m} variant="light" color="grape">remind {m} min before</Badge>)}
            {parsed.tags.map((t) => <Badge key={t} variant="outline" color="gray">#{t}</Badge>)}
          </Group>
        )}
        {dups.length > 0 && <Alert color="yellow" title="Similar open tasks">{dups.map((d) => d.title).join(' · ')}</Alert>}
        {!multi && <div><Button variant="subtle" size="compact-xs" onClick={() => setCtx(!ctx)}>{ctx ? 'Hide' : 'Add'} who, where, why</Button>
          {ctx && <Group grow align="end"><RefSelect label="Why (goal)" path="/goals" labelKey="title" value={why} onChange={setWhy} /><RefSelect label="Who (contact)" path="/people/contacts" labelKey="name" value={who} onChange={setWho} /><RefSelect label="Where (place)" path="/places" labelKey="name" value={where} onChange={setWhere} /></Group>}</div>}
        <Text size="xs" c="dimmed">Tip: use #tags, p1–p4 for priority, ~30m for an estimate, “every Friday” to repeat. You can correct everything after adding.</Text>
        <Group justify="flex-end">
          <Button variant="default" disabled={!lines.length} loading={toInbox.isPending} onClick={() => toInbox.mutate()}>{multi ? `Send ${lines.length} to inbox` : 'Send to inbox'}</Button>
          <Button disabled={!parsed || multi} loading={addTask.isPending} onClick={() => addTask.mutate()}>Add task</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
