import { Alert } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Updates from 'expo-updates';
import { File, Paths } from 'expo-file-system';
import { secrets } from '../platform/secrets';

type App = { session: any; store: any; syncer: any; syncNow: (quiet?: boolean) => Promise<string | null>; refreshAuth: () => void };

/** Asks first. "Sign out" keeps the data on the phone; "Remove data" also clears it, for a phone that someone else will use. */
export function confirmSignOut(app: App, navigation: any) {
  Alert.alert('Sign out?', 'Keep your data if this phone is only yours. Remove it if someone else will sign in here: otherwise it is uploaded into their account.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove data', style: 'destructive', onPress: () => { removeAndSignOut(app, navigation); } },
    { text: 'Sign out', onPress: async () => { await app.store.kvSet('health_alerts', '[]'); await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {}); await app.session.signOut(); await app.store.detach(); app.refreshAuth(); navigation.navigate('Settings'); } },
  ]);
}

/** Lets a sync that is already running finish, so it cannot put data back after the clean-up. */
async function settle(syncer: any) { for (let i = 0; i < 100 && syncer.busy; i++) await new Promise((r) => setTimeout(r, 200)); }

async function removeAndSignOut(app: App, navigation: any) {
  await settle(app.syncer); await app.syncNow(true); await settle(app.syncer);
  const unsent = await app.store.pendingCount();
  if (!unsent) return remove(app, navigation);
  Alert.alert('Some changes are not saved yet', `${unsent} change(s) have not reached your server and will be lost for good.`, [
    { text: 'Cancel', style: 'cancel' }, { text: 'Remove anyway', style: 'destructive', onPress: () => { remove(app, navigation); } },
  ]);
}

async function remove(app: App, navigation: any) {
  try {
    await app.session.signOut(); await settle(app.syncer);
    await app.store.wipe();
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});   // reminders show task titles
    await secrets.del('lifeos.experience').catch(() => {});                      // style and age group of the last person
    try { for (const f of Paths.cache.list()) if (f instanceof File) f.delete(); } catch { /* exports and voice clips */ }
  } catch (e: any) { Alert.alert('Could not remove everything', e?.message ?? 'Please try again.'); return; }
  app.refreshAuth();
  // Restart so nothing from the last person stays in memory; if that is not possible, just show the sign-in form.
  try { await Updates.reloadAsync(); } catch { navigation.navigate('Settings'); }
}
