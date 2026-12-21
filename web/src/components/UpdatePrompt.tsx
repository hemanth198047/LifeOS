import { useEffect, useState } from 'react';
import { Button, Group, Paper, Text } from '@mantine/core';

declare const __BUILD_ID__: string;

/** Tells people when a newer version of Livoriyo is on the server and lets them update with one tap. Checks every 5 minutes and whenever the tab comes back to the front. Never reloads by itself, so nothing typed is lost. */
export function UpdatePrompt() {
  const [next, setNext] = useState<string | null>(null); const [later, setLater] = useState<string | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let live = true;
    const check = async () => { try { const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return; const j = await r.json(); if (live && j.build && j.build !== __BUILD_ID__) setNext(j.build); } catch { /* offline: try again later */ } };
    const t = setInterval(check, 5 * 60_000); const vis = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', vis); void check();
    return () => { live = false; clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  if (!next || later === next) return null;
  const update = async () => { try { const regs = await navigator.serviceWorker?.getRegistrations?.(); await Promise.all((regs ?? []).map((r) => r.update())); } catch { /* reload anyway */ } location.reload(); };
  return (
    <Paper role="status" aria-live="polite" shadow="md" radius="lg" p="sm" withBorder style={{ position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 400, maxWidth: 460, marginInline: 'auto' }}>
      <Group justify="space-between" wrap="nowrap">
        <Text size="sm" fw={600}>A new version of Livoriyo is ready.</Text>
        <Group gap="xs" wrap="nowrap"><Button size="compact-sm" variant="subtle" color="gray" onClick={() => setLater(next)}>Later</Button><Button size="compact-sm" onClick={update}>Update</Button></Group>
      </Group>
    </Paper>
  );
}
