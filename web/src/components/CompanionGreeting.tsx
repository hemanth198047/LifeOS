import { useState } from 'react';
import { ActionIcon, Anchor, Card, Group, Text } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useWorkspaces } from '../workspace';
import { CompanionAvatar, type AvatarKind } from './CompanionAvatar';
import { useExperience } from '../experience';

type Greeting = { show: boolean; frequency: string; text: string; companion: string; avatar: AvatarKind; date: string; type: string };

/** One short, context-aware greeting from the companion. Dismissal is remembered per day on this device. Spoken greetings arrive with voice in A3. */
export function CompanionGreeting() {
  const { current } = useWorkspaces(); const { prefs } = useExperience();
  const q = useQuery({ queryKey: ['companion', 'greeting', current?.id], enabled: !!current, queryFn: () => api<Greeting>(`/workspaces/${current!.id}/companion/greeting`), staleTime: 5 * 60_000 });
  const [session, setSession] = useState(false);   // dismissed in this visit (needed for 'every visit')
  const g = q.data; if (!g || !g.show || session) return null;
  let saw = false; try { saw = localStorage.getItem(`lifeos.greeting.${g.date}`) === '1'; } catch { /* optional */ }
  if (saw && g.frequency === 'daily') return null;
  const dismiss = () => { setSession(true); try { localStorage.setItem(`lifeos.greeting.${g.date}`, '1'); } catch { /* optional */ } };
  return (
    <Card withBorder padding="sm" className="alive-reveal">
      <Group wrap="nowrap" align="center">
        <CompanionAvatar kind={g.avatar} state={prefs.focus_mode ? 'idle' : 'happy'} size={prefs.experience_mode === 'child' ? 72 : 52} label={`${g.companion}, AI companion`} />
        <div style={{ flex: 1 }}>
          <Text fw={600} size="sm">{g.companion} <Text span size="xs" c="dimmed">· AI companion</Text></Text>
          <Text size="sm">{g.text}</Text>
          <Anchor component={Link} to="/companion" size="sm">Talk to {g.companion}</Anchor>
        </div>
        <ActionIcon variant="subtle" color="gray" aria-label="Dismiss greeting" onClick={dismiss}><IconX size={16} /></ActionIcon>
      </Group>
    </Card>
  );
}
