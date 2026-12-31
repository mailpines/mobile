import { ApiError } from "./backend.ts";

export type PushIO = {
  list: () => Promise<{ available: boolean; mailboxes: { id: string; mailbox: string }[] }>;
  register: (mailbox: string) => Promise<{ id: string }>;
  remove: (mailbox?: string) => Promise<void>;
};
export type PushResult = {
  available: boolean;
  /** Opaque notification ID to mailbox. */
  ids: Record<string, string>;
  /** Mailboxes whose saved password the server refused. */
  rejected: string[];
  /** Something was left undone; try again later. */
  retry: boolean;
};

/**
 * Makes the server follow exactly the `wanted` mailboxes. `tokenChanged` means
 * the phone has a new push token: registering any one mailbox moves them all.
 */
export async function syncPush(io: PushIO, wanted: string[], tokenChanged: boolean): Promise<PushResult> {
  const { available, mailboxes } = await io.list();
  const result: PushResult = { available, ids: {}, rejected: [], retry: false };
  const known = new Map(mailboxes.map((m) => [m.mailbox, m.id]));
  if (!available || !wanted.length) {
    if (known.size) await io.remove();
    return result;
  }
  for (const mailbox of [...known.keys()]) {
    if (wanted.includes(mailbox)) continue;
    await io.remove(mailbox);
    known.delete(mailbox);
  }
  const listed = new Set(known.keys());
  let current = !tokenChanged;
  // One after another: the server refuses parallel registrations.
  for (const mailbox of wanted) {
    // Mailboxes already followed only matter until one of them has carried the new token over.
    if (listed.has(mailbox) && current) continue;
    for (let attempt = 0; ; attempt++) {
      try {
        known.set(mailbox, (await io.register(mailbox)).id);
        current = true;
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        // The mailbox password changed during the call. A second try gives a clear answer.
        if (status === 409 && attempt === 0) continue;
        if (status === 401) result.rejected.push(mailbox);
        // 403: the mailbox left this workspace. Nothing to follow any more.
        else if (status !== 403) result.retry = true;
      }
      break;
    }
    if (result.retry) break;
  }
  for (const [mailbox, id] of known) result.ids[id] = mailbox;
  return result;
}

/** The mailbox ID in a notification, or null when it isn't one of ours. */
export function pushMailboxId(data: unknown): string | null {
  const id = data && typeof data === "object" ? (data as { mailbox?: unknown }).mailbox : null;
  return typeof id === "string" && /^[A-Za-z0-9-]{8,64}$/.test(id) ? id : null;
}
