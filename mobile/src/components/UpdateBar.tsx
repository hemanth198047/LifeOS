import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Updates from 'expo-updates';

/** Over-the-air updates (EAS Update). The app looks for a newer version when it opens; this bar lets the person download it and restart on their own terms. Hidden in development and in builds without updates. */
export function UpdateBar() {
  const { isUpdateAvailable, isUpdatePending, isDownloading } = Updates.useUpdates(); const [later, setLater] = useState(false); const [err, setErr] = useState<string | null>(null); const inset = useSafeAreaInsets();
  if (!Updates.isEnabled || later || (!isUpdateAvailable && !isUpdatePending)) return null;
  const go = async () => { setErr(null); try { if (!isUpdatePending) await Updates.fetchUpdateAsync(); await Updates.reloadAsync(); } catch (e: any) { setErr(e?.message ?? 'Could not update. Try again later.'); } };
  return (
    <Surface elevation={4} accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, top: inset.top + 8, borderRadius: 18, padding: 12, zIndex: 50 }}>
      <Text variant="titleSmall" style={{ fontWeight: '700' }}>A new version of Livoriyo is ready</Text>
      <Text variant="bodySmall">{isUpdatePending ? 'It is downloaded. Restart to start using it.' : 'Download it now; the app restarts when it is done.'}</Text>
      {!!err && <Text variant="bodySmall" accessibilityRole="alert" style={{ color: '#b91c1c' }}>{err}</Text>}
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
        <Button compact onPress={() => setLater(true)}>Later</Button>
        <Button compact mode="contained" loading={isDownloading} disabled={isDownloading} onPress={go}>{isUpdatePending ? 'Restart now' : 'Update'}</Button>
      </View>
    </Surface>
  );
}

/** Manual check for Settings. Says plainly when updates are not available in this build. */
export async function checkForUpdateNow(): Promise<string> {
  if (!Updates.isEnabled) return 'Updates are only available in the installed app, not in development.';
  try { const r = await Updates.checkForUpdateAsync(); if (!r.isAvailable) return 'You have the latest version.'; await Updates.fetchUpdateAsync(); return 'A new version was downloaded. Use the Restart button at the top.'; } catch (e: any) { return e?.message ?? 'Could not check for updates.'; }
}
