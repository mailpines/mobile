import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

/**
 * Secrets live only in the iOS Keychain / Android Keystore, are readable only
 * while the phone is unlocked, and never move to another device or a backup.
 */
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  keychainService: "mailpines",
};
const KEY = "mailpines.secrets.v1";
const INSTALLED = "mailpines.installed";

export type Secrets = { token: string; mailboxes: Record<string, string>; active?: string };

export async function readSecrets(): Promise<Secrets | null> {
  // iOS keeps Keychain items after an app is deleted. Start clean on reinstall.
  if (!(await AsyncStorage.getItem(INSTALLED))) {
    await SecureStore.deleteItemAsync(KEY, options);
    await AsyncStorage.setItem(INSTALLED, "1");
    return null;
  }
  try {
    const raw = await SecureStore.getItemAsync(KEY, options);
    return raw ? (JSON.parse(raw) as Secrets) : null;
  } catch {
    // The Keystore key can be invalidated by the system. Signing in again recovers.
    await SecureStore.deleteItemAsync(KEY, options).catch(() => {});
    return null;
  }
}

// Writes are chained so an older value can never land after a newer one.
let queue: Promise<unknown> = Promise.resolve();
export function writeSecrets(value: Secrets | null): Promise<void> {
  const next = queue.then(() =>
    value ? SecureStore.setItemAsync(KEY, JSON.stringify(value), options) : SecureStore.deleteItemAsync(KEY, options),
  );
  queue = next.catch(() => {});
  return next;
}
