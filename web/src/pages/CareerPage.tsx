import { Badge, Group, Paper, Stack, Tabs, Text, Title } from '@mantine/core';
import { useList } from '../lib/common';
import { ResourceTable, type Field } from '../lib/ResourceTable';

const common: Field[] = [{ key: 'title', label: 'Title', required: true }, { key: 'organization', label: 'Organisation' }];
const TABS: Record<string, { label: string; fields: Field[] }> = {
  roadmap: { label: 'Roadmap and goals', fields: [...common, { key: 'status', label: 'Status', type: 'select', options: ['idea', 'planned', 'in_progress', 'done'] }, { key: 'dueDate', label: 'Target', type: 'date' }, { key: 'body', label: 'Details', type: 'longtext', table: false }] },
  achievement: { label: 'Accomplishments', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Impact', type: 'longtext' }] },
  application: { label: 'Applications', fields: [...common, { key: 'status', label: 'Stage', type: 'select', options: ['saved', 'applied', 'screening', 'interview', 'offer', 'rejected', 'withdrawn'] }, { key: 'onDate', label: 'Applied', type: 'date' }, { key: 'url', label: 'Link', table: false }, { key: 'body', label: 'Notes', type: 'longtext', table: false }] },
  interview: { label: 'Interview prep', fields: [...common, { key: 'onDate', label: 'Interview date', type: 'date' }, { key: 'body', label: 'Questions and stories', type: 'longtext', table: false }] },
  certification: { label: 'Certifications', fields: [...common, { key: 'status', label: 'Status', type: 'select', options: ['planned', 'in_progress', 'obtained'] }, { key: 'onDate', label: 'Obtained', type: 'date' }, { key: 'expiresOn', label: 'Expires', type: 'date' }] },
  networking: { label: 'Networking', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Notes', type: 'longtext' }] },
  review_prep: { label: 'Performance review', fields: [...common, { key: 'onDate', label: 'Review date', type: 'date' }, { key: 'body', label: 'Evidence and talking points', type: 'longtext', table: false }] },
  portfolio: { label: 'Portfolio and resume', fields: [...common, { key: 'url', label: 'Link' }, { key: 'body', label: 'Description', type: 'longtext', table: false }] },
  reflection: { label: 'Reflection', fields: [...common, { key: 'onDate', label: 'Date', type: 'date' }, { key: 'body', label: 'Reflection', type: 'longtext' }] },
};
export function CareerPage() {
  const o = useList<any>('career-overview', '/career/overview').data;
  return (
    <Stack>
      <Title order={3}>Career</Title>
      <Text size="sm" c="dimmed">Private to you. Use a separate workspace per employer or client, and keep confidential employer material out of here.</Text>
      {o && <Paper withBorder p="sm"><Group gap="xs"><Badge variant="light">{o.achievementsThisYear} accomplishments this year</Badge>{o.applications.map((a: any) => <Badge key={a.status} variant="light" color="blue">{a.n} {a.status}</Badge>)}{o.certificationsExpiring.map((c: any) => <Badge key={c.id} color="orange" variant="light">{c.title} expires {c.expiresOn}</Badge>)}</Group></Paper>}
      <Tabs defaultValue="roadmap" keepMounted={false}><Tabs.List>{Object.entries(TABS).map(([k, t]) => <Tabs.Tab key={k} value={k}>{t.label}</Tabs.Tab>)}</Tabs.List>
        {Object.entries(TABS).map(([k, t]) => <Tabs.Panel key={k} value={k} pt="md"><ResourceTable path="/career/records" storyType="career_record" filter={`kind=${k === 'roadmap' ? 'roadmap' : k}`} defaults={{ kind: k }} fields={t.fields} /></Tabs.Panel>)}
      </Tabs>
    </Stack>
  );
}
