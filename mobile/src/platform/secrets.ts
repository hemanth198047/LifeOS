import * as SecureStore from 'expo-secure-store';
import type { Secrets } from '../core/types';

export const secrets: Secrets = {
  get: (k) => SecureStore.getItemAsync(k),
  set: (k, v) => SecureStore.setItemAsync(k, v),
  del: (k) => SecureStore.deleteItemAsync(k),
};
