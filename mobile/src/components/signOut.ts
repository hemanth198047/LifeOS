import { Alert } from 'react-native';

/** Asks first, then signs out and opens the sign-in form. Data on the phone is kept. */
export function confirmSignOut(app: { session: any; store: any; refreshAuth: () => void }, navigation: any) {
  Alert.alert('Sign out?', 'Your data stays on this phone. It just stops syncing.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: async () => { await app.session.signOut(); await app.store.detach(); app.refreshAuth(); navigation.navigate('Settings'); } },
  ]);
}
