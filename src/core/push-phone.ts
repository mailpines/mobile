import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import type * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { pushMailboxId } from "./push-sync";

export type PushPermission = "granted" | "denied" | "ask";
/** What the phone itself does for alerts. */
export type PushPhone = {
  /** Why alerts can't work in this build, or null. */
  unsupported: string | null;
  /** `showInApp` decides whether an alert appears while the app is open. */
  prepare: (showInApp: (id: string) => boolean) => Promise<void>;
  permission: () => Promise<PushPermission>;
  ask: () => Promise<PushPermission>;
  token: () => Promise<string>;
  onTokenChange: (fn: () => void) => () => void;
  /** The mailbox ID of a tapped alert, until `clearTap` is called. */
  useTap: () => string | null;
  clearTap: () => void;
  /** Clears alerts for these mailbox IDs from the notification list. */
  dismiss: (ids: string[]) => Promise<void>;
  /** Stops alerts on the phone itself, even when the server can't be reached. */
  forget: () => Promise<void>;
};

const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
const unsupported = isRunningInExpoGo()
  ? "Needs the installed MailPines app. Expo Go can't receive alerts."
  : !projectId
    ? "This build isn't set up for alerts."
    : null;

// Loading the module inside Expo Go already warns, so only load it where it works.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const N: typeof Notifications = unsupported ? (null as never) : require("expo-notifications");

const idOf = (n: Notifications.Notification) => pushMailboxId(n.request.content.data);
const read = (p: { granted: boolean; canAskAgain: boolean }): PushPermission =>
  p.granted ? "granted" : p.canAskAgain ? "ask" : "denied";

const working: PushPhone = {
  unsupported,
  async prepare(showInApp) {
    N.setNotificationHandler({
      handleNotification: async (n) => {
        const id = idOf(n);
        const show = !id || showInApp(id);
        return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
      },
    });
    // Android shows nothing, not even the permission question, without its channel.
    if (Platform.OS === "android") {
      await N.setNotificationChannelAsync("mail", { name: "New mail", importance: N.AndroidImportance.HIGH });
    }
  },
  permission: async () => read(await N.getPermissionsAsync()),
  ask: async () => {
    const answer = read(await N.requestPermissionsAsync());
    return answer === "granted" ? answer : "denied";
  },
  token: async () => (await N.getExpoPushTokenAsync({ projectId })).data,
  onTokenChange(fn) {
    const sub = N.addPushTokenListener(fn);
    return () => sub.remove();
  },
  useTap() {
    const last = N.useLastNotificationResponse();
    return last?.actionIdentifier === N.DEFAULT_ACTION_IDENTIFIER ? idOf(last.notification) : null;
  },
  clearTap: () => void N.clearLastNotificationResponseAsync().catch(() => {}),
  async dismiss(ids) {
    for (const n of await N.getPresentedNotificationsAsync()) {
      if (ids.includes(idOf(n) ?? "")) await N.dismissNotificationAsync(n.request.identifier);
    }
  },
  async forget() {
    await N.dismissAllNotificationsAsync();
    await N.unregisterForNotificationsAsync();
  },
};

/** Stands in where alerts can't work, so callers need no special cases. */
export const noPush = (reason: string): PushPhone => ({
  unsupported: reason,
  prepare: async () => {},
  permission: async () => "denied",
  ask: async () => "denied",
  token: async () => Promise.reject(new Error(reason)),
  onTokenChange: () => () => {},
  useTap: () => null,
  clearTap: () => {},
  dismiss: async () => {},
  forget: async () => {},
});

export const phone: PushPhone = unsupported ? noPush(unsupported) : working;
