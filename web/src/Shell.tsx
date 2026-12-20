import type { ReactNode } from 'react';
import { ActionIcon, AppShell, ThemeIcon, Box, Burger, Group, NavLink, ScrollArea, Select, Text, Button, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { NavLink as RouterLink, useLocation } from 'react-router-dom';
import { IconSun, IconCategory, IconLogout, IconInbox, IconChecklist, IconPlus, IconCalendar, IconLayoutList, IconFolders, IconTarget, IconSparkles, IconFlame, IconListCheck, IconClockPlay, IconStopwatch, IconNotebook, IconBook2, IconHeartbeat, IconClipboardCheck, IconChartBar, IconTrophy, IconTemplate, IconSearch, IconHome, IconUsers, IconWallet, IconSchool, IconBriefcase, IconFileText, IconPlane, IconTopologyStar3, IconRobot, IconMessageChatbot, IconBolt, IconDatabase, IconPalette, IconUserCog, IconMoodSmile, IconSitemap, IconCalendarStats, IconPuzzle, IconHeartHandshake, IconBooks, IconUsersGroup, IconShieldCheck, IconChartDots } from '@tabler/icons-react';
import { useHotkeys } from '@mantine/hooks';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { NotificationBell } from './components/NotificationBell';
import { SearchSpotlight, openSearch } from './components/SearchSpotlight';
import { QuickCapture } from './components/QuickCapture';
import { logout } from './api';
import { Logo } from './components/Logo';
import { Reveal } from './components/Motion';
import { CompanionDock } from './components/CompanionDock';
import { navAllowed, useExperience } from './experience';
import { useWorkspaces } from './workspace';

// Only implemented destinations are listed (no dead links). More arrive per docs/DEVELOPMENT_BATCHES.md.
const NAV = [
  { to: '/', label: 'Today', icon: IconSun },
  { to: '/inbox', label: 'Inbox', icon: IconInbox },
  { to: '/tasks', label: 'Tasks', icon: IconChecklist },
  { to: '/calendar', label: 'Calendar', icon: IconCalendar },
  { to: '/planner', label: 'Planner', icon: IconLayoutList },
  { to: '/projects', label: 'Projects', icon: IconFolders },
  { to: '/goals', label: 'Goals', icon: IconTarget },
  { to: '/vision', label: 'Vision', icon: IconSparkles },
  { to: '/habits', label: 'Habits', icon: IconFlame },
  { to: '/routines', label: 'Routines', icon: IconListCheck },
  { to: '/focus', label: 'Focus', icon: IconClockPlay },
  { to: '/time', label: 'Time', icon: IconStopwatch, IconNotebook, IconBook2, IconHeartbeat, IconClipboardCheck, IconChartBar, IconTrophy, IconTemplate, IconSearch },
  { to: '/notes', label: 'Notes', icon: IconNotebook },
  { to: '/journal', label: 'Journal', icon: IconBook2 },
  { to: '/wellbeing', label: 'Wellbeing', icon: IconHeartbeat },
  { to: '/reviews', label: 'Reviews', icon: IconClipboardCheck },
  { to: '/analytics', label: 'Analytics', icon: IconChartBar },
  { to: '/progress', label: 'Progress', icon: IconTrophy },
  { to: '/templates', label: 'Templates', icon: IconTemplate },
  { to: '/family', label: 'Family', icon: IconHome },
  { to: '/people', label: 'People', icon: IconUsers },
  { to: '/finance', label: 'Finance', icon: IconWallet },
  { to: '/learning', label: 'Learning', icon: IconSchool },
  { to: '/curriculum', label: 'Curriculum', icon: IconSitemap },
  { to: '/study-plan', label: 'Study plan', icon: IconCalendarStats },
  { to: '/games', label: 'Games', icon: IconPuzzle },
  { to: '/visuals', label: 'Maths pictures', icon: IconChartDots },
  { to: '/guardian', label: 'Guardians', icon: IconShieldCheck },
  { to: '/rooms', label: 'Study rooms', icon: IconUsersGroup },
  { to: '/library', label: 'Library', icon: IconBooks },
  { to: '/insights', label: 'Insights', icon: IconHeartHandshake },
  { to: '/career', label: 'Career', icon: IconBriefcase },
  { to: '/documents', label: 'Documents', icon: IconFileText },
  { to: '/travel', label: 'Travel', icon: IconPlane },
  { to: '/story', label: 'Story', icon: IconTopologyStar3 },
  { to: '/companion', label: 'Companion', icon: IconMoodSmile },
  { to: '/assistant', label: 'Assistant', icon: IconMessageChatbot },
  { to: '/settings/ai', label: 'AI settings', icon: IconRobot },
  { to: '/automations', label: 'Automations', icon: IconBolt },
  { to: '/settings/data', label: 'Data & admin', icon: IconDatabase },
  { to: '/life-areas', label: 'Life Areas', icon: IconCategory },
  { to: '/settings/appearance', label: 'Appearance', icon: IconPalette },
  { to: '/settings/learning-profile', label: 'Learner profile', icon: IconUserCog },
];

const NAV_COLORS = ['indigo', 'teal', 'pink', 'orange', 'cyan', 'violet', 'grape', 'blue', 'red', 'green'];
export function Shell({ children }: { children: ReactNode }) {
  const [opened, { toggle }] = useDisclosure();
  const [capture, { open: openCapture, close: closeCapture }] = useDisclosure();
  useHotkeys([['q', openCapture], ['mod+shift+A', openCapture]]);
  const { pathname } = useLocation();
  const { workspaces, current, setCurrent } = useWorkspaces();
  const { prefs } = useExperience();
  const inbox = useQuery({ queryKey: ['inbox', current?.id], enabled: !!current, queryFn: () => api<unknown[]>(`/workspaces/${current!.id}/inbox`) });
  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }} padding="lg">
      <AppShell.Header>
        <Group h="100%" px={{ base: "xs", sm: "md" }} justify="space-between" wrap="nowrap">
          <Group wrap="nowrap" gap="xs">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <Box visibleFrom="xs"><Logo height={30} /></Box><Box hiddenFrom="xs"><Logo variant="mark" height={28} /></Box>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <Button visibleFrom="sm" variant="default" size="xs" leftSection={<IconSearch size={14} />} onClick={openSearch} aria-label="Search (Ctrl+K)">Search</Button>
            <ActionIcon hiddenFrom="sm" variant="default" size="lg" onClick={openSearch} aria-label="Search"><IconSearch size={16} /></ActionIcon>
            <NotificationBell />
            <Button visibleFrom="sm" size="xs" leftSection={<IconPlus size={14} />} onClick={openCapture} aria-keyshortcuts="q">Capture</Button>
            <ActionIcon hiddenFrom="sm" size="lg" onClick={openCapture} aria-label="Quick capture"><IconPlus size={16} /></ActionIcon>
            <Select aria-label="Workspace" size="xs" w={{ base: 76, sm: 180 }} allowDeselect={false}
              data={workspaces.map((w) => ({ value: w.id, label: w.name }))} value={current?.id ?? null} onChange={(v) => v && setCurrent(v)} />
            <Button visibleFrom="sm" variant="subtle" size="xs" leftSection={<IconLogout size={14} />} onClick={() => logout()}>Sign out</Button>
            <ActionIcon hiddenFrom="sm" variant="subtle" size="lg" onClick={() => logout()} aria-label="Sign out"><IconLogout size={16} /></ActionIcon>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="sm">
        <AppShell.Section grow component={ScrollArea} type="auto" offsetScrollbars aria-label="Main navigation">
        {NAV.filter((n) => navAllowed(prefs.experience_mode, n.to)).map((n) => (
          <NavLink key={n.to} component={RouterLink} to={n.to} label={n.label} rightSection={n.to === '/inbox' && (inbox.data?.length ?? 0) > 0 ? <Text size="xs" fw={700} c="indigo">{inbox.data!.length}</Text> : undefined} active={n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)}
            leftSection={<ThemeIcon variant="light" color={NAV_COLORS[NAV.indexOf(n) % NAV_COLORS.length]} size={28} radius="md" className="nav-icon"><n.icon size={16} /></ThemeIcon>} onClick={() => opened && toggle()} />
        ))}
        </AppShell.Section>
      </AppShell.Navbar>
      <AppShell.Main className="alive-main"><Reveal k={pathname}>{children}</Reveal><SearchSpotlight /><QuickCapture opened={capture} onClose={closeCapture} /><CompanionDock /></AppShell.Main>
    </AppShell>
  );
}
