import type { ReactNode } from 'react';
import { AppShell, Burger, Group, NavLink, Select, Text, Button, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { NavLink as RouterLink, useLocation } from 'react-router-dom';
import { IconSun, IconCategory, IconLogout } from '@tabler/icons-react';
import { logout } from './api';
import { useWorkspaces } from './workspace';

// Only implemented destinations are listed (no dead links). More arrive per docs/DEVELOPMENT_BATCHES.md.
const NAV = [
  { to: '/', label: 'Today', icon: IconSun },
  { to: '/life-areas', label: 'Life Areas', icon: IconCategory },
];

export function Shell({ children }: { children: ReactNode }) {
  const [opened, { toggle }] = useDisclosure();
  const { pathname } = useLocation();
  const { workspaces, current, setCurrent } = useWorkspaces();
  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 240, breakpoint: 'sm', collapsed: { mobile: !opened } }} padding="lg">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group>
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <Title order={4} c="indigo.6">LifeOS</Title>
          </Group>
          <Group>
            <Select aria-label="Workspace" size="xs" w={180} allowDeselect={false}
              data={workspaces.map((w) => ({ value: w.id, label: w.name }))} value={current?.id ?? null} onChange={(v) => v && setCurrent(v)} />
            <Button variant="subtle" size="xs" leftSection={<IconLogout size={14} />} onClick={() => logout()}>Sign out</Button>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="sm">
        {NAV.map((n) => (
          <NavLink key={n.to} component={RouterLink} to={n.to} label={n.label} active={pathname === n.to}
            leftSection={<n.icon size={18} />} onClick={() => opened && toggle()} />
        ))}
        <Text size="xs" c="dimmed" mt="auto" p="xs">More modules arrive in upcoming batches.</Text>
      </AppShell.Navbar>
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell>
  );
}
