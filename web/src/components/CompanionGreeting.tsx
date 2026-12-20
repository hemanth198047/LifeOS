import { useEffect, useRef, useState } from 'react';
import { voiceKind } from '../voiceGender';
import { ActionIcon, Anchor, Card, Group, Text } from '@mantine/core';
import { IconX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useWorkspaces } from '../workspace';
import type { Look } from './personAvatar';
import { CompanionAvatar, type AvatarKind } from './CompanionAvatar';
import { effectiveMotion, useExperience } from '../experience';
import { ttsSupported, useSpeaker } from '../voice';
import { IconVolume } from '@tabler/icons-react';

type Greeting = { speak: boolean; show: boolean; frequency: string; text: string; companion: string; avatar: AvatarKind; look?: Look; date: string; type: string };

/** One short, context-aware greeting from the companion. Dismissal is remembered per day on this device. Spoken greetings arrive with voice in A3. */
export function CompanionGreeting() {
  const { current } = useWorkspaces(); const { prefs } = useExperience();
  const q = useQuery({ queryKey: ['companion', 'greeting', current?.id], enabled: !!current, queryFn: () => api<Greeting>(`/workspaces/${current!.id}/companion/greeting`), staleTime: 5 * 60_000 });
  const sp = useSpeaker(); const prof = useQuery({ queryKey: ['companion', 'profile'], queryFn: () => api<any>('/me/companion'), staleTime: 60_000 }); const auto = useRef(false);
  const vo = { polite: true, voice: prof.data?.tts_voice, rate: prof.data?.tts_rate, pitch: prof.data?.tts_pitch, gender: voiceKind(prof.data), cloned: prof.data?.voice_source === 'cloned', lipSync: effectiveMotion(prefs) !== 'off' };
  useEffect(() => { const g = q.data; if (g?.show && g.speak && prof.data?.tts_enabled && ttsSupported() && !auto.current) { auto.current = true; try { sp.speak(g.text, vo); } catch { /* the browser may require a click first */ } } }, [q.data, prof.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [session, setSession] = useState(false);   // dismissed in this visit (needed for 'every visit')
  const g = q.data; if (!g || !g.show || session) return null;
  let saw = false; try { saw = localStorage.getItem(`lifeos.greeting.${g.date}`) === '1'; } catch { /* optional */ }
  if (saw && g.frequency === 'daily') return null;
  const dismiss = () => { setSession(true); try { localStorage.setItem(`lifeos.greeting.${g.date}`, '1'); } catch { /* optional */ } };
  return (
    <Card withBorder padding="sm" className="alive-reveal">
      <Group wrap="nowrap" align="center">
        <CompanionAvatar look={g.look} kind={g.avatar} state={sp.speaking ? 'speaking' : prefs.focus_mode ? 'idle' : 'happy'} viseme={sp.speaking && vo.lipSync ? sp.viseme : undefined} size={prefs.experience_mode === 'child' ? 72 : 52} label={`${g.companion}, AI companion`} />
        <div style={{ flex: 1 }}>
          <Text fw={600} size="sm">{g.companion} <Text span size="xs" c="dimmed">· AI companion</Text></Text>
          <Text size="sm">{g.text}</Text>
          <Group gap="sm"><Anchor component={Link} to="/companion" size="sm">Talk to {g.companion}</Anchor>{ttsSupported() && <Anchor component="button" type="button" size="sm" onClick={() => (sp.speaking ? sp.stop() : sp.speak(g.text, vo))}><IconVolume size={14} style={{ verticalAlign: 'text-bottom' }} /> {sp.speaking ? 'Stop' : 'Listen'}</Anchor>}</Group>
        </div>
        <ActionIcon variant="subtle" color="gray" aria-label="Dismiss greeting" onClick={dismiss}><IconX size={16} /></ActionIcon>
      </Group>
    </Card>
  );
}
