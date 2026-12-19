import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Checkbox, Group, Select, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api';

type Room = { id: string; name: string; kind: string; topic?: string; status: string; role: string; my_status: string; members: number; silent: boolean };
export const KINDS = [['group', 'Group study'], ['individual', 'Study on my own'], ['ai_costudent', 'With an AI study buddy'], ['ai_teacher', 'With an AI teacher'], ['revision', 'Guided revision'], ['exam', 'Exam preparation'], ['focus', 'Focus room'], ['discussion', 'Discussion'], ['problem', 'Problem solving']].map(([value, label]) => ({ value, label }));
const err = (e: unknown) => notifications.show({ color: 'red', message: (e as ApiError).message ?? 'Something went wrong' });

export function RoomsPage() {
  const qc = useQueryClient(); const nav = useNavigate(); const [params] = useSearchParams();
  const rooms = useQuery({ queryKey: ['rooms'], queryFn: () => api<Room[]>('/me/rooms'), refetchInterval: 15000 });
  const [name, setName] = useState(''); const [kind, setKind] = useState<string | null>('group'); const [topic, setTopic] = useState(''); const [objective, setObjective] = useState(''); const [silent, setSilent] = useState(false); const [code, setCode] = useState(params.get('code') ?? '');
  useEffect(() => { const c = params.get('code'); if (c) setCode(c); }, [params]);
  const create = useMutation({ mutationFn: () => api<{ id: string }>('/me/rooms', 'POST', { name, kind, topic: topic || null, objective: objective || null, silent }), onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['rooms'] }); nav(`/rooms/${r.id}`); }, onError: err });
  const join = useMutation({ mutationFn: () => api<{ id: string; status: string; message?: string }>('/me/rooms/join', 'POST', { code }), onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['rooms'] }); if (r.message) notifications.show({ message: r.message }); nav(`/rooms/${r.id}`); }, onError: err });
  return (
    <Stack maw={900}>
      <Title order={2}>Study rooms</Title>
      <Text c="dimmed">Private places to study alone or with people you invite. Rooms cannot be found or browsed: someone needs the invite code. Children need the owner's approval to join.</Text>
      <Card withBorder><Stack gap="xs"><Title order={4}>Join with a code</Title>
        <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) join.mutate(); }}><Group align="flex-end"><TextInput label="Invite code" value={code} onChange={(e) => setCode(e.currentTarget.value)} maxLength={20} /><Button type="submit" loading={join.isPending} disabled={!code.trim()}>Join</Button></Group></form></Stack></Card>
      <Card withBorder><Stack gap="xs"><Title order={4}>Start a room</Title>
        <TextInput label="Room name" value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={80} />
        <Select label="Type" data={KINDS} value={kind} onChange={setKind} allowDeselect={false} />
        <TextInput label="Topic" value={topic} onChange={(e) => setTopic(e.currentTarget.value)} maxLength={200} />
        <Textarea label="What do you want to get done?" value={objective} onChange={(e) => setObjective(e.currentTarget.value)} maxLength={500} autosize minRows={2} />
        <Checkbox label="Silent room (no chat and no AI, just a shared timer, notes and board)" checked={silent} onChange={(e) => setSilent(e.currentTarget.checked)} />
        <Group><Button loading={create.isPending} disabled={!name.trim()} onClick={() => create.mutate()}>Create room</Button></Group></Stack></Card>
      <Title order={4}>Your rooms</Title>
      {rooms.data?.length === 0 && <Alert color="blue">No rooms yet.</Alert>}
      {rooms.data?.map((r) => (
        <Card key={r.id} withBorder><Group justify="space-between"><div><Text component={Link} to={`/rooms/${r.id}`} fw={600} style={{ textDecoration: 'underline' }}>{r.name}</Text><Text size="sm" c="dimmed">{[KINDS.find((k) => k.value === r.kind)?.label, r.topic, `${r.members} in the room`].filter(Boolean).join(' · ')}</Text></div>
          <Group gap={6}>{r.status === 'closed' && <Badge variant="default">closed</Badge>}{r.my_status === 'pending' && <Badge variant="default">waiting for approval</Badge>}{r.silent && <Badge variant="default">silent</Badge>}</Group></Group></Card>
      ))}
    </Stack>
  );
}
