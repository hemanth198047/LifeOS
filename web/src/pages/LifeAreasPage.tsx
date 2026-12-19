import { useState } from 'react';
import { ActionIcon, Button, ColorInput, Group, Modal, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconArchive, IconPencil, IconPlus } from '@tabler/icons-react';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';

type Area = { id: string; name: string; color: string; description: string | null };

export function LifeAreasPage() {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const [opened, { open, close }] = useDisclosure();
  const [editing, setEditing] = useState<Area | null>(null);
  const key = ['areas', current?.id];
  const areas = useQuery({ queryKey: key, enabled: !!current, queryFn: () => api<Area[]>(`/workspaces/${current!.id}/life-areas`) });
  const form = useForm({ initialValues: { name: '', color: '#0D9488', description: '' }, validate: { name: (v) => (v.trim() ? null : 'Required') } });

  const save = useMutation({
    mutationFn: (v: typeof form.values) => editing
      ? api(`/workspaces/${current!.id}/life-areas/${editing.id}`, 'PUT', { ...v, description: v.description || null })
      : api(`/workspaces/${current!.id}/life-areas`, 'POST', { ...v, description: v.description || null }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: key }); close(); },
    onError: (e: ApiError) => notifications.show({ color: 'red', message: e.message }),
  });
  const archive = useMutation({
    mutationFn: (id: string) => api(`/workspaces/${current!.id}/life-areas/${id}`, 'DELETE'),
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e: ApiError) => notifications.show({ color: 'red', message: e.message }),
  });

  const openEditor = (a: Area | null) => { setEditing(a); form.setValues({ name: a?.name ?? '', color: a?.color ?? '#0D9488', description: a?.description ?? '' }); form.clearErrors(); open(); };
  const canEdit = current && current.role !== 'viewer';

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={2}>Life Areas</Title>
        {canEdit && <Button leftSection={<IconPlus size={16} />} onClick={() => openEditor(null)}>New area</Button>}
      </Group>
      <Text c="dimmed" size="sm">Areas are specific to the “{current?.name}” workspace and are never shared with your other workspaces.</Text>
      <Table highlightOnHover>
        <Table.Tbody>
          {(areas.data ?? []).map((a) => (
            <Table.Tr key={a.id}>
              <Table.Td w={8} style={{ background: a.color, padding: 0 }} />
              <Table.Td>{a.name}<Text size="xs" c="dimmed">{a.description}</Text></Table.Td>
              <Table.Td w={90}>
                {canEdit && <Group gap={4} justify="flex-end">
                  <ActionIcon variant="subtle" aria-label={`Edit ${a.name}`} onClick={() => openEditor(a)}><IconPencil size={16} /></ActionIcon>
                  <ActionIcon variant="subtle" color="red" aria-label={`Archive ${a.name}`} onClick={() => archive.mutate(a.id)}><IconArchive size={16} /></ActionIcon>
                </Group>}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Modal opened={opened} onClose={close} title={editing ? 'Edit life area' : 'New life area'}>
        <form onSubmit={form.onSubmit((v) => save.mutate(v))}>
          <Stack>
            <TextInput label="Name" data-autofocus {...form.getInputProps('name')} />
            <ColorInput label="Colour" {...form.getInputProps('color')} />
            <TextInput label="Description (optional)" {...form.getInputProps('description')} />
            <Button type="submit" loading={save.isPending}>Save</Button>
          </Stack>
        </form>
      </Modal>
    </Stack>
  );
}
