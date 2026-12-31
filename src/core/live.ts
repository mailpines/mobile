import { fetch as streamFetch } from "expo/fetch";
import { Platform } from "react-native";
import { ApiError, type Backend, type LiveStatus } from "./backend";
import { API_ORIGIN } from "./config";
import { backoff, sseParser } from "./sse";
import type { Credentials, Draft } from "./types";

const AGENT = `MailPines Mobile/0.1.0 (${Platform.OS === "ios" ? "iOS" : "Android"})`;
const UNREACHABLE = "Can't reach MailPines. Check your connection and try again.";

export function basicAuth(user: string, password: string): string {
  const bytes = new TextEncoder().encode(`${user}:${password}`);
  let raw = "";
  bytes.forEach((b) => (raw += String.fromCharCode(b)));
  return "Basic " + btoa(raw);
}

type Options = { token?: string; mailbox?: Credentials; body?: object; timeout?: number };

function headers({ token, mailbox, body }: Options): Record<string, string> {
  const h: Record<string, string> = { "User-Agent": AGENT };
  if (body) h["Content-Type"] = "application/json";
  if (token) h.Authorization = `Bearer ${token}`;
  if (mailbox) {
    h.Authorization = `Bearer ${mailbox.token}`;
    h["X-Mailbox-Auth"] = basicAuth(mailbox.mailbox, mailbox.password);
  }
  return h;
}

export async function call(path: string, options: Options) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), options.timeout ?? 25000);
  try {
    const res = await streamFetch(API_ORIGIN + path, {
      method: options.body ? "POST" : "GET",
      headers: headers(options),
      body: options.body ? JSON.stringify(options.body) : undefined,
      // The app authenticates with explicit headers only; never with cookies.
      credentials: "omit",
      signal: abort.signal,
    });
    if (!res.ok) {
      const problem = await res.json().catch(() => ({}));
      throw new ApiError(res.status, problem.error || "Something went wrong. Please try again.", !!problem.totpRequired);
    }
    // Read the body inside the timeout as well.
    return path === "/mail" && (options.body as { action?: string }).action === "download"
      ? new Uint8Array(await res.arrayBuffer())
      : await res.json();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, UNREACHABLE);
  } finally {
    clearTimeout(timer);
  }
}

const mail = (c: Credentials, action: string, fields: object = {}, timeout?: number) =>
  call("/mail", { mailbox: c, body: { action, mailbox: c.mailbox, ...fields }, timeout });

const outgoing = (d: Draft) => ({
  from: d.from,
  to: d.to,
  subject: d.subject,
  body: d.body,
  ...(d.reply ? { reply: d.reply } : {}),
  ...(d.file ? { data: d.file.base64, fileName: d.file.name } : {}),
});

type PushList = { available: boolean; mailboxes: { id: string; mailbox: string }[] };
/** Alerts for a closed app. Only the live server has them. */
export const pushApi = {
  list: (token: string): Promise<PushList> => call("/api/push", { token }),
  /** The mailbox password is checked once by the server and not kept there. */
  register: (c: Credentials, pushToken: string): Promise<{ id: string }> =>
    call("/api/push/register", { mailbox: c, body: { token: pushToken } }),
  /** Without an address, stops every mailbox on this phone. */
  remove: async (token: string, address?: string): Promise<void> => {
    await call("/api/push/remove", { token, body: address ? { address } : {} });
  },
};

export const live: Backend = {
  async signIn(email, password, code) {
    const r = await call("/api/desktop/login", { body: { email, password, ...(code ? { code } : {}) } });
    if (typeof r.token !== "string" || r.token.length < 32) throw new ApiError(502, "Sign-in failed. Please try again.");
    return r.token;
  },
  async signOut(token) {
    await call("/api/desktop/logout", { token, body: {}, timeout: 8000 });
  },
  async workspace(token) {
    const r = await call("/api/state", { token });
    return r.user ? r : null;
  },
  async setDisplayName(token, address, name) {
    return (await call("/api/addresses/name", { token, body: { address, name } })).displayName ?? "";
  },
  async sessions(token) {
    return (await call("/api/sessions", { token })).sessions;
  },
  async revokeSession(token, id) {
    await call("/api/sessions/revoke", { token, body: { id } });
  },
  list: (c, q) => mail(c, "list", q),
  read: (c, id, markSeen) => mail(c, "read", { id, markSeen }),
  star: (c, id, value) => mail(c, "star", { id, value }),
  seen: (c, id, value) => mail(c, "seen", { id, value }),
  move: (c, id, folder) => mail(c, "move", { id, folder }),
  send: (c, d) => mail(c, "send", outgoing(d), 60000),
  saveDraft: (c, d) => mail(c, "draft", outgoing(d), 60000),
  download: (c, blob, fileName) => mail(c, "download", { blob, fileName }, 60000),
  listen(c, onChange, onStatus) {
    let stopped = false;
    let attempt = 0;
    let abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const say = (s: LiveStatus) => !stopped && onStatus(s);
    async function connect() {
      say("connecting");
      abort = new AbortController();
      try {
        const res = await streamFetch(`${API_ORIGIN}/mail/events?mailbox=${encodeURIComponent(c.mailbox)}`, {
          headers: { ...headers({ mailbox: c }), Accept: "text/event-stream" },
          credentials: "omit",
          signal: abort.signal,
        });
        // A rejected credential will not fix itself; list requests surface it.
        if (res.status === 401 || res.status === 403) return say("offline");
        if (!res.ok || !res.body) throw new Error("stream unavailable");
        say("live");
        if (attempt > 0) onChange();
        attempt = 0;
        const feed = sseParser((event) => event !== "ping" && onChange());
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done || stopped) break;
          feed(decoder.decode(value, { stream: true }));
        }
      } catch {
        /* Reconnect below. */
      }
      if (stopped) return;
      say("offline");
      timer = setTimeout(connect, backoff(attempt++));
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      abort.abort();
    };
  },
};
