import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Appbar, Banner, Button, Text, useTheme } from 'react-native-paper';
import { PageHeader } from './ui/kit';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useApp, useLive } from './app';
import { LOCAL } from './core/store';

/** Online-only modules talk to the server directly. They need sign-in; the offline core (tasks, notes, goals, habits…) does not. */
export function useOnline() {
  const { session, signedIn, syncNow } = useApp(); const ws = useLive((s) => s.workspaceId());
  const ready = signedIn && !!ws && ws !== LOCAL; const base = ready ? `/workspaces/${ws}` : null;
  const send = useCallback(<T = any,>(method: string, path: string, body?: any): Promise<T> => session.request<T>(method, (path.startsWith('/me') || path.startsWith('/admin') ? '' : base) + path, body), [session, base]);
  return { ready, base, ws, session, send, syncNow, get: <T = any,>(path: string) => send<T>('GET', path) };
}

/** Loads a server path, reloads when the screen regains focus or `reload()` is called. */
export function useGet<T = any>(path: string | null, deps: any[] = []) {
  const o = useOnline(); const focused = useIsFocused(); const [data, setData] = useState<T | undefined>(); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(false); const seq = useRef(0);
  const reload = useCallback(async () => {
    if (!path || !o.ready) return; const my = ++seq.current; setLoading(true);
    try { const r = await o.send<T>('GET', path); if (my === seq.current) { setData(r); setError(null); } } catch (e: any) { if (my === seq.current) setError(e?.message ?? 'Failed'); } finally { if (my === seq.current) setLoading(false); }
  }, [path, o.ready, o.base, ...deps]);    // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (focused) reload(); }, [focused, reload]);
  return { data, error, loading, reload, setData };
}

/** Run a write; shows the server's message on failure. */
export function useAct() {
  const o = useOnline(); const [msg, setMsg] = useState<string | null>(null);
  const act = useCallback(async <T = any,>(method: string, path: string, body?: any, ok?: string): Promise<T | undefined> => {
    try { const r = await o.send<T>(method, path, body); if (ok) setMsg(ok); return (r ?? ({} as T)); } catch (e: any) { setMsg(e?.message ?? 'Failed'); return undefined; }
  }, [o.send]);   // eslint-disable-line react-hooks/exhaustive-deps
  const banner = <Banner visible={!!msg} actions={[{ label: 'OK', onPress: () => setMsg(null) }]}>{msg}</Banner>;
  return { act, msg, setMsg, banner };
}

/** Screen scaffold for online modules: header, back button, sign-in gate, error banner. */
export function OnlineScreen({ title, children, actions, scroll = true, back = true }: { title: string; children: React.ReactNode; actions?: React.ReactNode; scroll?: boolean; back?: boolean }) {
  const o = useOnline(); const nav = useNavigation<any>(); const t = useTheme();
  const body = !o.ready ? (
    <View style={{ padding: 24, gap: 12 }}><Text variant="titleMedium">Connect your server to use {title}</Text>
      <Text style={{ color: t.colors.onSurfaceVariant }}>This module lives on your Livoriyo server. Tasks, notes, goals, habits, inbox, people and places work offline; everything else needs a connection.</Text>
      <Button mode="contained" onPress={() => nav.navigate('Settings')}>Open Settings and sync</Button></View>) : children;
  return (
    <View style={{ flex: 1 }}>
      <PageHeader>{back && <Appbar.BackAction onPress={() => nav.goBack()} />}<Appbar.Content title={title} />{o.ready ? actions : null}</PageHeader>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: 150 }} keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}
    </View>
  );
}
