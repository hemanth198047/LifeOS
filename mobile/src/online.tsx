import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Appbar, Banner, Button, Text, useTheme } from './ui/paper';
import { Pressable } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { metaFor, useTokens } from './ui/kit';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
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
/** Screens that hold private data: no AI shortcut there (journal, money, contacts, wellbeing, documents are never sent to AI). */
const PRIVATE = /journal|financ|people|wellbeing|document|vault|guardian|contact|health|mood|ai settings|settings|data|privacy/i;
export function OnlineScreen({ title, children, actions, scroll = true, back = true }: { title: string; children: React.ReactNode; actions?: React.ReactNode; scroll?: boolean; back?: boolean }) {
  const o = useOnline(); const nav = useNavigation<any>(); const t = useTheme(); const here = useRoute().name;
  const showBack = back && here !== 'Buddy' && here !== 'Play';   // those two are bottom-bar pages
  const body = !o.ready ? (
    <View style={{ padding: 24, gap: 12 }}><Text variant="titleMedium">Connect your server to use {title}</Text>
      <Text style={{ color: t.colors.onSurfaceVariant }}>This module lives on your Livoriyo server. Tasks, notes, goals, habits, inbox, people and places work offline; everything else needs a connection.</Text>
      <Button mode="contained" onPress={() => nav.navigate('Settings')}>Open Settings and sync</Button></View>) : children;
  const k = useTokens(); const m = metaFor(title, k.primary);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 12, paddingBottom: 8 }}>
        {showBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => nav.goBack()} hitSlop={8} style={{ padding: 4 }}><MaterialCommunityIcons name="arrow-left" size={26} color={k.ink} /></Pressable> : null}
        <View style={{ width: 42, height: 42, borderRadius: 15, backgroundColor: m.hue, alignItems: 'center', justifyContent: 'center', shadowColor: m.hue, shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 }}><MaterialCommunityIcons name={m.icon as any} size={23} color="#fff" /></View>
        <View style={{ flex: 1 }}><Text accessibilityRole="header" numberOfLines={1} style={[k.heading, { fontSize: 21, color: k.ink }]}>{title}</Text>{m.blurb ? <Text numberOfLines={1} style={{ fontSize: 12, color: k.muted }}>{m.blurb}</Text> : null}</View>
        {o.ready ? actions : null}
        {o.ready && !PRIVATE.test(title) && title !== 'Assistant' ? <Pressable accessibilityRole="button" accessibilityLabel={`Ask your AI companion for help with ${title}`} onPress={() => nav.navigate('Companion', { prompt: `Help me with ${title}: what should I do first?` })} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: k.tint(k.primary, 0.16), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name="creation" size={20} color={k.primary} /></Pressable> : null}
      </View>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: 96 }} keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}
    </View>
  );
}
