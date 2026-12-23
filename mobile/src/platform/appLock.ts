import * as Auth from 'expo-local-authentication';

/** Optional screen lock for the Health screen, using the phone's own fingerprint, face or PIN. */
let held = 0;
export const lockHeld = () => held > 0;
/** System dialogs (permissions, camera, share sheet) put the app in the background; don't re-lock for those. */
export async function whileSystemDialog<T>(run: () => Promise<T>): Promise<T> {
  held++;
  try { return await run(); } finally { setTimeout(() => held--, 800); }
}
export const phoneHasLock = async () => (await Auth.getEnrolledLevelAsync()) !== Auth.SecurityLevel.NONE;
export async function unlock(): Promise<boolean> {
  if (!(await phoneHasLock())) return true;   // the phone lock was removed: don't shut the person out of their own records
  return (await Auth.authenticateAsync({ promptMessage: 'Unlock Health' })).success;
}
