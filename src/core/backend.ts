import type { Credentials, DeviceSession, Draft, ListScope, MailPage, Message, Workspace } from "./types.ts";

export class ApiError extends Error {
  status: number;
  totpRequired: boolean;
  constructor(status: number, message: string, totpRequired = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.totpRequired = totpRequired;
  }
}

export type LiveStatus = "connecting" | "live" | "offline";

/** Everything the app needs from a server. Implemented by `live` and `demo`. */
export interface Backend {
  signIn(email: string, password: string, code?: string): Promise<string>;
  signOut(token: string): Promise<void>;
  /** Null when the session is no longer valid. */
  workspace(token: string): Promise<Workspace | null>;
  setDisplayName(token: string, address: string, name: string): Promise<string>;
  sessions(token: string): Promise<DeviceSession[]>;
  /** Pass "others" to sign out every other device. */
  revokeSession(token: string, id: string): Promise<void>;

  list(c: Credentials, q: { folder: ListScope; search: string; offset: number }): Promise<MailPage>;
  read(c: Credentials, id: string, markSeen: boolean): Promise<Message>;
  star(c: Credentials, id: string, value: boolean): Promise<void>;
  seen(c: Credentials, id: string, value: boolean): Promise<void>;
  move(c: Credentials, id: string, folder: string): Promise<void>;
  send(c: Credentials, draft: Draft): Promise<void>;
  saveDraft(c: Credentials, draft: Draft): Promise<void>;
  download(c: Credentials, blob: string, fileName: string): Promise<Uint8Array>;
  /** Calls `onChange` when the mailbox changes. Returns a function that stops listening. */
  listen(c: Credentials, onChange: () => void, onStatus: (s: LiveStatus) => void): () => void;
}
