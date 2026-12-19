import { useState } from 'react';
import { ActionIcon, Badge, Button, Group, NumberInput, Paper, Select, Stack, Switch, Table, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import { IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useBase, useList } from '../lib/common';

const TRIGGERS = [{ value: 'task_created', label: 'a task is created' }, { value: 'task_completed', label: 'a task is completed' }, { value: 'task_overdue', label: 'a task becomes overdue' }];
const ACTIONS = [{ value: 'create_task', label: 'create a task' }, { value: 'notify', label: 'send me a notification' }, { value: 'webhook', label: 'call a web address (webhook)' }];

export function AutomationsPage() {
  const { base } = useBase(); const qc = useQueryClient(); const rules = useList<any[]>('automations', '/automations');
  const [name, setName] = useState(''); const [trigger, setTrigger] = useState<string | null>('task_completed'); const [action, setAction] = useState<string | null>('create_task');
  const [text, setText] = useState(''); const [prio, setPrio] = useState<number | string>(0);
  const fail = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message });
  const refresh = () => qc.invalidateQueries({ queryKey: ['automations'] });
  const add = async () => { try { await api(`${base}/automations`, 'POST', { name: name || 'Rule', trigger, action, conditions: Number(prio) > 0 ? { priorityMin: Number(prio) } : {}, params: action === 'webhook' ? { url: text } : action === 'notify' ? { message: text } : { title: text } }); setName(''); setText(''); refresh(); } catch (e) { fail(e); } };
  return (
    <Stack maw={950}>
      <Title order={3}>Automations</Title>
      <Text size="sm" c="dimmed">Simple rules: when something happens to a task, do something. Each rule fires once per task, checks run about once a minute, and tasks made by a rule never trigger other rules. Use {'{task}'} in text to insert the task title.</Text>
      <Paper withBorder p="md"><Stack gap="xs">
        <TextInput label="Name" value={name} onChange={(e) => setName(e.currentTarget.value)} />
        <Group grow align="end"><Select label="When" data={TRIGGERS} value={trigger} onChange={setTrigger} allowDeselect={false} /><Select label="Then" data={ACTIONS} value={action} onChange={setAction} allowDeselect={false} /><NumberInput label="Only priority at least" min={0} max={4} value={prio} onChange={setPrio} /></Group>
        <TextInput label={action === 'webhook' ? 'Address (https only)' : action === 'notify' ? 'Message' : 'New task title'} value={text} onChange={(e) => setText(e.currentTarget.value)} placeholder={action === 'create_task' ? 'Follow up: {task}' : ''} />
        <Group><Button size="xs" onClick={add}>Add rule</Button><Button size="xs" variant="default" onClick={async () => { try { const r = await api(`${base}/automations/run-now`, 'POST'); notifications.show({ message: `${r.fired} action(s) run` }); refresh(); } catch (e) { fail(e); } }}>Run checks now</Button></Group>
      </Stack></Paper>
      {(rules.data ?? []).length === 0 ? <Text c="dimmed">No rules yet.</Text> :
        <Table withTableBorder><Table.Thead><Table.Tr><Table.Th>Rule</Table.Th><Table.Th>When → Then</Table.Th><Table.Th>Runs</Table.Th><Table.Th>On</Table.Th><Table.Th /></Table.Tr></Table.Thead><Table.Tbody>
          {rules.data!.map((r) => <Table.Tr key={r.id}><Table.Td>{r.name}</Table.Td><Table.Td>{TRIGGERS.find((t) => t.value === r.trigger)?.label} → {ACTIONS.find((a) => a.value === r.action)?.label}</Table.Td><Table.Td>{r.runs}{Number(r.failures) > 0 && <Badge ml={6} color="red" variant="light">{r.failures} failed</Badge>}</Table.Td>
            <Table.Td><Switch checked={r.enabled} aria-label={`Enable ${r.name}`} onChange={async (e) => { try { await api(`${base}/automations/${r.id}`, 'PATCH', { enabled: e.currentTarget.checked }); refresh(); } catch (x) { fail(x); } }} /></Table.Td>
            <Table.Td><ActionIcon variant="subtle" color="red" aria-label="Delete rule" onClick={async () => { if (confirm('Delete this rule?')) { try { await api(`${base}/automations/${r.id}`, 'DELETE'); refresh(); } catch (x) { fail(x); } } }}><IconTrash size={14} /></ActionIcon></Table.Td></Table.Tr>)}
        </Table.Tbody></Table>}
    </Stack>
  );
}
