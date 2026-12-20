import { useEffect } from 'react';
import { Alert, Button, Card, Group, NumberInput, Select, SimpleGrid, Stack, TagsInput, Text, TextInput, Textarea, Title, ActionIcon } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { api, ApiError } from '../api';

type Exam = { name: string; date: string };
type Profile = { grade?: string; standard?: string; class_name?: string; board?: string; country?: string; curriculum?: string; academic_year?: string; explanation_language?: string; goals?: string; notes?: string; weekly_study_minutes?: number | null; subjects?: string[]; languages?: string[]; preferred_activities?: string[]; accessibility?: string[]; exams?: Exam[] };

const BOARDS = ['CBSE', 'ICSE', 'ISC', 'State board (India)', 'Cambridge (IGCSE/A-Level)', 'International Baccalaureate', 'GCSE / A-Level (UK)', 'US K-12', 'University', 'Professional certification', 'Homeschooling', 'Self-directed', 'Custom'];

export function LearnerProfilePage() {
  const qc = useQueryClient(); const q = useQuery({ queryKey: ['learner-profile'], queryFn: () => api<Profile>('/me/learner-profile') });
  const form = useForm<Profile>({ initialValues: { subjects: [], languages: [], preferred_activities: [], accessibility: [], exams: [], weekly_study_minutes: null } });
  useEffect(() => { if (q.data) form.setValues({ subjects: [], languages: [], preferred_activities: [], accessibility: [], exams: [], ...q.data }); }, [q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  const save = useMutation({ mutationFn: (b: Profile) => api<Profile>('/me/learner-profile', 'PUT', b), onSuccess: (d) => { qc.setQueryData(['learner-profile'], d); notifications.show({ message: 'Learner profile saved' }); }, onError: (e) => notifications.show({ color: 'red', message: (e as ApiError).message }) });
  const del = useMutation({ mutationFn: () => api('/me/learner-profile', 'DELETE'), onSuccess: () => { qc.setQueryData(['learner-profile'], {}); form.reset(); notifications.show({ message: 'Learner profile deleted' }); } });
  const v = form.values; const exams = v.exams ?? [];
  const txt = (k: keyof Profile, label: string, ph?: string) => <TextInput label={label} placeholder={ph} {...form.getInputProps(k)} value={(v[k] as string) ?? ''} />;
  return (
    <Stack maw={860}>
      <Title order={2}>Learner profile</Title>
      <Text c="dimmed">Tell Livoriyo what and how you study so plans and explanations fit you. Every field is optional. This stays in your account, is never used for advertising, and you can delete it any time.</Text>
      <Alert color="gray">Nothing here labels you as strong or weak. Later updates will use it to suggest what to practise next.</Alert>
      <form onSubmit={form.onSubmit((x) => save.mutate({ ...x, weekly_study_minutes: x.weekly_study_minutes ?? null }))}>
        <Stack>
          <Card withBorder><Stack gap="sm"><Title order={4}>School or course</Title>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Select label="Board or system" data={BOARDS} searchable clearable value={v.board ?? null} onChange={(x) => form.setFieldValue('board', x ?? '')} placeholder="Pick or type" />
              {txt('country', 'Country')}
              {txt('grade', 'Grade or year', 'e.g. 8')}
              {txt('standard', 'Standard / level')}
              {txt('class_name', 'Class or section')}
              {txt('academic_year', 'Academic year', '2026-27')}
            </SimpleGrid>
            {txt('curriculum', 'Curriculum or syllabus', 'e.g. NCERT, or upload later')}
            <TagsInput label="Subjects" placeholder="Type and press Enter" {...form.getInputProps('subjects')} />
          </Stack></Card>
          <Card withBorder><Stack gap="sm"><Title order={4}>Languages and accessibility</Title>
            <TagsInput label="Languages I know" {...form.getInputProps('languages')} />
            {txt('explanation_language', 'Preferred language for explanations')}
            <TagsInput label="Accessibility needs" description="For example: larger text, dyslexia-friendly, screen reader, colour-blind safe" {...form.getInputProps('accessibility')} />
          </Stack></Card>
          <Card withBorder><Stack gap="sm"><Title order={4}>Goals and time</Title>
            <Textarea label="Learning goals" autosize minRows={2} {...form.getInputProps('goals')} value={v.goals ?? ''} />
            <NumberInput label="Study time per week (minutes)" min={0} max={10080} step={30} w={260} value={v.weekly_study_minutes ?? ''} onChange={(x) => form.setFieldValue('weekly_study_minutes', typeof x === 'number' ? x : null)} />
            <TagsInput label="Ways I like to learn" description="Reading, videos, practice questions, games, discussion..." {...form.getInputProps('preferred_activities')} />
            <Stack gap={6}><Group justify="space-between"><Text size="sm" fw={500}>Upcoming exams</Text>
              <Button size="xs" variant="light" leftSection={<IconPlus size={14} />} onClick={() => form.setFieldValue('exams', [...exams, { name: '', date: '' }])}>Add exam</Button></Group>
              {exams.map((e, i) => (
                <Group key={i} wrap="nowrap" align="flex-end">
                  <TextInput label={i === 0 ? 'Name' : undefined} aria-label="Exam name" placeholder="JEE Main, Unit test..." value={e.name} onChange={(ev) => form.setFieldValue('exams', exams.map((x, j) => j === i ? { ...x, name: ev.currentTarget.value } : x))} style={{ flex: 1 }} />
                  <TextInput label={i === 0 ? 'Date' : undefined} aria-label="Exam date" type="date" value={e.date} onChange={(ev) => form.setFieldValue('exams', exams.map((x, j) => j === i ? { ...x, date: ev.currentTarget.value } : x))} />
                  <ActionIcon color="red" variant="subtle" aria-label="Remove exam" onClick={() => form.setFieldValue('exams', exams.filter((_, j) => j !== i))}><IconTrash size={16} /></ActionIcon>
                </Group>))}
            </Stack>
            <Textarea label="Anything else" autosize minRows={2} {...form.getInputProps('notes')} value={v.notes ?? ''} />
          </Stack></Card>
          <Group>
            <Button type="submit" loading={save.isPending}>Save profile</Button>
            <Button color="red" variant="subtle" onClick={() => { if (window.confirm('Delete your learner profile? This removes everything on this page and cannot be undone.')) del.mutate(); }}>Delete my profile</Button>
          </Group>
        </Stack>
      </form>
    </Stack>
  );
}
