import * as Crypto from "expo-crypto";
import { useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { ApiError } from "./backend";
import { pushApi } from "./live";
import { phone } from "./push-phone";
import { syncPush } from "./push-sync";
import { usePrefs } from "./prefs";
import { credentialsFor, getToken, handleUnauthorized, onSignOut, primaryMailboxes, useSession } from "./session";

export type PushStatus =
  | "loading"
  /** This build or device can't receive alerts; see `note`. */
  | "unsupported"
  /** The server doesn't send alerts. */
  | "unavailable"
  | "off"
  | "on"
  /** Blocked in the phone's own settings. */
  | "denied"
  /** Wanted, but not working yet; see `note`. */
  | "problem";

export const usePush = create<{ status: PushStatus; note?: string }>()(() => ({ status: "loading" }));
const say = (status: PushStatus, note?: string) => usePush.setState({ status, note });

const AGAIN_MS = 60_000;
const FRESH_MS = 10 * 60_000;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
let checked = 0;

const isLive = () => {
  const s = useSession.getState();
  return s.status === "ready" && s.mode === "live";
};
/** Alerts already on screen need no banner: that inbox updates by itself. */
const showInApp = (id: string) => usePrefs.getState().pushIds[id] !== useSession.getState().mailbox;

/** Unlocked mailboxes that still belong to the workspace. */
function wanted(): string[] {
  const { workspace, unlocked } = useSession.getState();
  if (!workspace) return unlocked;
  const own = primaryMailboxes(workspace).map((a) => a.address);
  return unlocked.filter((a) => own.includes(a));
}

async function once() {
  clearTimeout(timer);
  if (!isLive() || !usePrefs.persist.hasHydrated()) return;
  if (phone.unsupported) return say("unsupported", phone.unsupported);
  const session = getToken();
  // Signing out or switching accounts mid-way makes every later answer worthless.
  const stale = () => !isLive() || getToken() !== session;
  try {
    if (!usePrefs.getState().pushOn) {
      const { available, mailboxes } = await pushApi.list(session);
      if (mailboxes.length) await pushApi.remove(session);
      if (stale()) return;
      usePrefs.getState().set({ pushIds: {}, pushMark: "" });
      checked = Date.now();
      return say(available ? "off" : "unavailable");
    }
    await phone.prepare(showInApp);
    if ((await phone.permission()) !== "granted") {
      await pushApi.remove(session);
      return stale() ? undefined : say("denied");
    }
    let token: string;
    try {
      token = await phone.token();
    } catch {
      timer = setTimeout(checkPush, AGAIN_MS);
      return say("problem", "This phone couldn't sign up for alerts. Check your connection. MailPines will try again.");
    }
    const mark = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
    const result = await syncPush(
      {
        list: () => pushApi.list(session),
        register: (mailbox) => pushApi.register({ ...credentialsFor(mailbox), token: session }, token),
        remove: (mailbox) => pushApi.remove(session, mailbox),
      },
      wanted(),
      mark !== usePrefs.getState().pushMark,
    );
    if (stale()) return;
    usePrefs.getState().set({ pushIds: result.ids, pushMark: result.retry ? "" : mark });
    checked = Date.now();
    for (const mailbox of result.rejected) await handleUnauthorized(mailbox);
    if (!result.available) return say("unavailable");
    if (!result.retry) return say("on");
    timer = setTimeout(checkPush, AGAIN_MS);
    say("problem", "Not every inbox is set up yet. MailPines will try again.");
  } catch (e) {
    if (stale()) return;
    if (e instanceof ApiError && e.status === 401) return void useSession.getState().refresh().catch(() => {});
    // Offline is ordinary: what was registered before still works.
    if (usePush.getState().status !== "on") say("problem", "Can't reach MailPines. It will try again when you're connected.");
    timer = setTimeout(checkPush, AGAIN_MS);
  }
}

/** Brings the server in line with this phone. Calls made meanwhile share one more pass. */
export function checkPush(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await once();
    } while (again);
  })().finally(() => (running = null));
  return running;
}

/** Asks for permission if needed. Resolves to the status that follows. */
export async function turnOnPush(): Promise<PushStatus> {
  await phone.prepare(showInApp);
  // Ask first: once `pushOn` is set, an unanswered question would look like a refusal.
  if ((await phone.permission()) === "ask") await phone.ask();
  usePrefs.getState().set({ pushOn: true, pushAsked: true });
  await checkPush();
  return usePush.getState().status;
}

export async function turnOffPush(): Promise<void> {
  usePrefs.getState().set({ pushOn: false, pushAsked: true });
  await checkPush();
}

onSignOut(() => {
  clearTimeout(timer);
  const { pushOn, pushAsked, set } = usePrefs.getState();
  // The server forgets this phone with the session. Offline, the phone must do it alone.
  if (pushOn) phone.forget().catch(() => {});
  if (pushOn || pushAsked) set({ pushOn: false, pushAsked: false, pushMark: "", pushIds: {} });
  say("loading");
});

/** Keeps alerts in step with sign-in, unlocked mailboxes and the phone's settings. Mount once. */
export function usePushSync() {
  const hydrated = useSyncExternalStore(
    (changed) => usePrefs.persist.onFinishHydration(changed),
    () => usePrefs.persist.hasHydrated(),
    () => false,
  );
  const live = useSession((s) => s.status === "ready" && s.mode === "live");
  const mailbox = useSession((s) => s.mailbox);
  const boxes = useSession((s) => s.unlocked.join());
  const pushOn = usePrefs((s) => s.pushOn);
  const ids = usePrefs((s) => s.pushIds);

  useEffect(() => {
    if (hydrated && live) void checkPush();
  }, [hydrated, live, boxes, pushOn]);

  useEffect(() => phone.onTokenChange(() => void checkPush()), []);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      const { status } = usePush.getState();
      // Coming back from the phone's settings must show the new answer at once.
      if (status === "denied" || status === "problem" || Date.now() - checked > FRESH_MS) void checkPush();
    });
    return () => sub.remove();
  }, []);

  // Alerts for the inbox on screen have done their job.
  useEffect(() => {
    const clear = () => {
      const own = Object.keys(ids).filter((id) => ids[id] === mailbox);
      if (own.length) phone.dismiss(own).catch(() => {});
    };
    if (AppState.currentState === "active") clear();
    const sub = AppState.addEventListener("change", (s) => s === "active" && clear());
    return () => sub.remove();
  }, [ids, mailbox]);
}
