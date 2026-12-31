import { create } from "zustand";
import { ApiError, type Backend } from "./backend";
import { demo, DEMO_MAILBOX } from "./demo";
import { googleToken } from "./google";
import { live } from "./live";
import type { Address, Credentials, Workspace } from "./types";
import { readSecrets, writeSecrets, type Secrets } from "./vault";

type Status = "loading" | "signedOut" | "ready";
type SessionState = {
  status: Status;
  mode: "live" | "demo";
  workspace: Workspace | null;
  /** The mailbox currently on screen. */
  mailbox: string | null;
  /** Mailboxes whose password is held in the device vault. */
  unlocked: string[];
  restore: () => Promise<void>;
  /** Throws ApiError; check `totpRequired` to ask for a code. */
  signIn: (email: string, password: string, code?: string) => Promise<void>;
  /** Opens the system browser. False when the person closes it. */
  signInWithGoogle: () => Promise<boolean>;
  startDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  /** Verifies the mailbox password with the server before saving it. */
  unlock: (address: string, password: string) => Promise<void>;
  /** Forgets the saved password for one mailbox. */
  lock: (address: string) => Promise<void>;
  selectMailbox: (address: string) => void;
  setDisplayName: (address: string, name: string) => Promise<void>;
};

// Secrets stay out of the store so they cannot reach a component by accident.
let secrets: Secrets | null = null;
const signOutHooks = new Set<() => void>();
export const onSignOut = (fn: () => void) => void signOutHooks.add(fn);

const EMPTY: Pick<SessionState, "status" | "mode" | "workspace" | "mailbox" | "unlocked"> = {
  status: "signedOut",
  mode: "live",
  workspace: null,
  mailbox: null,
  unlocked: [],
};

export const primaryMailboxes = (w: Workspace | null): Address[] =>
  w?.addresses.filter((a) => !a.target && a.ready !== false) ?? [];

function pickMailbox(w: Workspace | null, preferred?: string | null): string | null {
  const boxes = primaryMailboxes(w).map((a) => a.address);
  const open = boxes.filter((a) => secrets?.mailboxes[a]);
  if (preferred && (w === null || boxes.includes(preferred))) return preferred;
  return open[0] ?? boxes[0] ?? null;
}

export const useSession = create<SessionState>()((set, get) => {
  const save = () => (get().mode === "demo" ? Promise.resolve() : writeSecrets(secrets));
  function begin(token: string, mode: "live" | "demo", workspace: Workspace, mailboxes: Record<string, string> = {}) {
    secrets = { token, mailboxes };
    const mailbox = pickMailbox(workspace);
    secrets.active = mailbox ?? undefined;
    set({ status: "ready", mode, workspace, mailbox, unlocked: Object.keys(mailboxes) });
  }
  async function adopt(token: string) {
    const workspace = await live.workspace(token);
    if (!workspace) throw new ApiError(401, "Sign-in failed. Please try again.");
    begin(token, "live", workspace);
    await save();
  }
  async function clear() {
    secrets = null;
    signOutHooks.forEach((fn) => fn());
    set(EMPTY);
    await writeSecrets(null);
  }
  return {
    ...EMPTY,
    status: "loading",
    async restore() {
      secrets = await readSecrets();
      if (!secrets) return set(EMPTY);
      set({
        status: "ready",
        mode: "live",
        mailbox: secrets.active ?? null,
        unlocked: Object.keys(secrets.mailboxes),
      });
      // Being offline must not sign anyone out.
      await get().refresh().catch(() => {});
    },
    async signIn(email, password, code) {
      await adopt(await live.signIn(email.trim().toLowerCase(), password, code?.trim()));
    },
    async signInWithGoogle() {
      const token = await googleToken();
      if (!token) return false;
      await adopt(token);
      return true;
    },
    async startDemo() {
      const token = await demo.signIn("", "");
      begin(token, "demo", (await demo.workspace(token))!, { [DEMO_MAILBOX]: "demo" });
    },
    async signOut() {
      const token = secrets?.token;
      const backend = getBackend();
      await clear();
      if (token) await backend.signOut(token).catch(() => {});
    },
    async refresh() {
      const token = secrets?.token;
      if (!token) return;
      const workspace = await getBackend().workspace(token);
      if (secrets?.token !== token) return;
      if (!workspace) return clear();
      const mailbox = pickMailbox(workspace, get().mailbox);
      set({ workspace, mailbox });
      if (secrets.active !== (mailbox ?? undefined)) {
        secrets.active = mailbox ?? undefined;
        await save();
      }
    },
    async unlock(address, password) {
      const token = secrets?.token;
      if (!token) throw new ApiError(401, "Sign in to your workspace.");
      await getBackend().list({ token, mailbox: address, password }, { folder: "inbox", search: "", offset: 0 });
      if (secrets?.token !== token) return;
      secrets.mailboxes[address] = password;
      secrets.active = address;
      set({ mailbox: address, unlocked: Object.keys(secrets.mailboxes) });
      await save();
    },
    async lock(address) {
      if (!secrets) return;
      delete secrets.mailboxes[address];
      set({ unlocked: Object.keys(secrets.mailboxes) });
      await save();
    },
    selectMailbox(address) {
      if (!secrets) return;
      secrets.active = address;
      set({ mailbox: address });
      save().catch(() => {});
    },
    async setDisplayName(address, name) {
      const displayName = await getBackend().setDisplayName(getToken(), address, name.trim());
      const workspace = get().workspace;
      if (workspace)
        set({
          workspace: {
            ...workspace,
            addresses: workspace.addresses.map((a) => (a.address === address ? { ...a, displayName } : a)),
          },
        });
    },
  };
});

export const getBackend = (): Backend => (useSession.getState().mode === "demo" ? demo : live);

export function getToken(): string {
  if (!secrets) throw new ApiError(401, "Sign in to your workspace.");
  return secrets.token;
}

export function credentialsFor(mailbox: string): Credentials {
  const password = secrets?.mailboxes[mailbox];
  if (!secrets || !password) throw new ApiError(401, "Unlock this inbox to continue.");
  return { token: secrets.token, mailbox, password };
}

/**
 * A 401 from mail means either the session was revoked or the mailbox
 * password changed. Ask the server which, and clear only what is stale.
 */
export async function handleUnauthorized(mailbox: string) {
  const state = useSession.getState();
  await state.refresh().catch(() => {});
  if (useSession.getState().status === "ready") await useSession.getState().lock(mailbox);
}

/** Addresses the active mailbox may send from: itself, then its aliases. */
export function useIdentities(): Address[] {
  const workspace = useSession((s) => s.workspace);
  const mailbox = useSession((s) => s.mailbox);
  const all = workspace?.addresses ?? [];
  const own = all.find((a) => a.address === mailbox);
  return [
    ...(own ? [own] : mailbox ? [{ address: mailbox, mb: 0 }] : []),
    ...all.filter((a) => a.target === mailbox && a.ready !== false),
  ];
}
