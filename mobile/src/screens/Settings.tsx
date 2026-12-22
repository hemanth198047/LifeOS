import React, { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Appbar, Button, Divider, HelperText, List, SegmentedButtons, Switch, Text, TextInput } from '../ui/paper';
import { PageHeader , ScreenTop, Panel, SectionTitle } from '../ui/kit';
import { useApp, useLive } from '../app';
import { ensurePermission, rescheduleReminders } from '../platform/reminders';
import { LOCAL } from '../core/store';
import { LoginCast } from '../alive/LoginCast';
import { checkForUpdateNow } from '../components/UpdateBar';
import Constants from 'expo-constants';

export function SettingsScreen({ navigation }: any) {
  const [upd, setUpd] = React.useState<string | null>(null);
  const { store, session, syncer, syncNow, syncing, signedIn, refreshAuth } = useApp();
  const info = useLive(async (s) => ({ last: await s.kvGet('last_sync'), err: await s.kvGet('last_error'), pending: await s.pendingCount(), log: await s.recentLog(15), reminders: (await s.kvGet('reminders')) !== '0', ws: await s.workspaceId() }));
  const [url, setUrl] = useState(session.serverUrl); const [email, setEmail] = useState(session.email); const [pw, setPw] = useState(''); const [name, setName] = useState(''); const [mode, setMode] = useState('login');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);

  const connect = async () => {
    setBusy(true); setErr(null);
    try {
      await session.serverInfo(url); await session.signIn(url, email.trim(), pw, mode === 'register', name); setPw('');
      const wss: any[] = await session.get('/workspaces'); const ws = wss.find((w) => w.type === 'personal') ?? wss[0]; if (!ws) throw new Error('No workspace on the server');
      const cur = await store.workspaceId();
      if (cur !== ws.id) await store.adoptLocal(ws.id);   // phone data is kept and uploaded into this workspace
      refreshAuth(); const m = await syncNow(); if (m) setErr(m);
    } catch (e: any) { setErr(e?.message ?? 'Failed'); } finally { setBusy(false); }
  };
  const signOut = () => Alert.alert('Sign out?', 'Your data stays on this phone. It just stops syncing.', [{ text: 'Cancel' }, { text: 'Sign out', onPress: async () => { await session.signOut(); await store.detach(); refreshAuth(); } }]);
  const toggleRem = async (on: boolean) => { if (on && !(await ensurePermission())) { setErr('Notification permission was not granted'); return; } await store.kvSet('reminders', on ? '1' : '0'); await rescheduleReminders(store); };

  return (
    <View style={{ flex: 1 }}>
      <ScreenTop title="Settings and sync" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 96 }} keyboardShouldPersistTaps="handled">
        <SectionTitle>Companion, look and AI</SectionTitle>
        <List.Item title="AI Companion & Appearance" description="Change your companion's avatar, name and voice" left={(p) => <List.Icon {...p} icon="face-woman-shimmer-outline" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => navigation.navigate('CompanionStudio')} />
        <List.Item title="Style, theme and text size" description="Colours, dark mode, motion, safety" left={(p) => <List.Icon {...p} icon="palette-outline" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => navigation.navigate('Appearance')} />
        <List.Item title="AI providers and models" description="Choose the AI, free options first" left={(p) => <List.Icon {...p} icon="robot-outline" />} right={(p) => <List.Icon {...p} icon="chevron-right" />} onPress={() => navigation.navigate('AiSettings')} />
        <SectionTitle>Sync with your Livoriyo server</SectionTitle>
        <Panel>
        <Text variant="bodySmall" style={{ marginBottom: 8 }}>The app works fully without a server. Connect one to keep this phone and the web app in step.</Text>
        {signedIn ? (<>
          <List.Item title={session.email} style={{ marginHorizontal: 0, borderWidth: 0, shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent', marginVertical: 0 }}  description={session.serverUrl} left={(p) => <List.Icon {...p} icon="cloud-check-outline" />} />
          <List.Item title="Last sync" style={{ marginHorizontal: 0, borderWidth: 0, shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent', marginVertical: 0 }}  description={info?.last ? new Date(info.last).toLocaleString() : 'Never'} />
          <List.Item title="Waiting to upload" style={{ marginHorizontal: 0, borderWidth: 0, shadowOpacity: 0, elevation: 0, backgroundColor: 'transparent', marginVertical: 0 }}  description={String(info?.pending ?? 0)} />
          {info?.err ? <HelperText type="error" visible>{info.err}</HelperText> : null}
          <Button mode="contained" icon="sync" loading={syncing} onPress={async () => { const m = await syncNow(); setErr(m); }} style={{ marginVertical: 8 }}>Sync now</Button>
          <Button onPress={signOut}>Sign out</Button>
        </>) : (<>
          <LoginCast />
          <SegmentedButtons value={mode} onValueChange={setMode} buttons={[{ value: 'login', label: 'Sign in' }, { value: 'register', label: 'Create account' }]} style={{ marginBottom: 8 }} />
          <TextInput label="Server address" placeholder="https://lifeos.example.com" autoCapitalize="none" autoCorrect={false} keyboardType="url" value={url} onChangeText={setUrl} />
          {mode === 'register' && <TextInput label="Your name" value={name} onChangeText={setName} style={{ marginTop: 8 }} />}
          <TextInput label="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} style={{ marginTop: 8 }} />
          <TextInput label="Password" secureTextEntry value={pw} onChangeText={setPw} style={{ marginTop: 8 }} />
          <HelperText type="info" visible>Use https. Plain http works only on a trusted home network.</HelperText>
          <Button mode="contained" loading={busy} disabled={busy || !url || !email || pw.length < 6} onPress={connect}>{mode === 'register' ? 'Create account and sync' : 'Sign in and sync'}</Button>
        </>)}
        {err ? <HelperText type="error" visible>{err}</HelperText> : null}
        </Panel>
        <SectionTitle>Reminders</SectionTitle>
        <List.Item title="Reminders" description="Phone notifications when tasks are due (and 15 minutes before timed ones) and for habits. Only titles are used." right={() => <Switch value={!!info?.reminders} onValueChange={toggleRem} />} />
        <SectionTitle>App updates</SectionTitle>
        <Panel>
        <Text variant="bodySmall">Version {Constants.expoConfig?.version ?? '1.0.0'}. The app looks for a new version each time it opens.</Text>
        <Button mode="outlined" compact style={{ alignSelf: 'flex-start', marginTop: 6 }} onPress={async () => setUpd(await checkForUpdateNow())}>Check for updates</Button>
        {upd ? <Text variant="bodySmall" accessibilityLiveRegion="polite" style={{ marginTop: 4 }}>{upd}</Text> : null}
        </Panel>
        <SectionTitle>Recent sync activity</SectionTitle>
        <Panel>
        {(info?.log ?? []).length === 0 ? <Text variant="bodySmall">Nothing yet.</Text> : info!.log.map((l: any, i: number) => <Text key={i} variant="bodySmall" style={{ marginTop: 4 }}>{new Date(l.at).toLocaleTimeString()} · {l.message}</Text>)}
        </Panel>
        <Text variant="bodySmall" style={{ marginTop: 16, marginHorizontal: 18 }}>{info?.ws === LOCAL ? 'Data is stored on this phone only.' : 'Data is stored on this phone and in your server workspace.'}</Text>
      </ScrollView>
    </View>
  );
}
