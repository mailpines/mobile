/** Checks everything the message page sends back before the app acts on it. */
import type { Attachment } from "../../core/types.ts";

export type PageMessage =
  | { kind: "height"; height: number }
  | { kind: "content"; blocked: number; styled: boolean }
  | { kind: "failed" }
  | { kind: "cids"; cids: string[] }
  | { kind: "link"; href: string; text: string };

const within = (n: unknown, max: number): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

export function parsePageMessage(raw: unknown): PageMessage | null {
  if (typeof raw !== "string" || raw.length > 200_000) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const m = value as Record<string, unknown>;
  if (m.failed === true) return { kind: "failed" };
  if (within(m.height, 100000)) return { kind: "height", height: Math.ceil(m.height) };
  if (within(m.blocked, 100000) && typeof m.styled === "boolean") return { kind: "content", blocked: Math.floor(m.blocked), styled: m.styled };
  if (Array.isArray(m.cids)) {
    const cids = m.cids.filter((c): c is string => typeof c === "string" && c.length > 0 && c.length <= 998).slice(0, 100);
    return { kind: "cids", cids };
  }
  if (typeof m.link === "string" && m.link.length <= 8192 && typeof m.text === "string" && m.text.length <= 600)
    return { kind: "link", href: m.link, text: m.text };
  return null;
}

export const MAX_INLINE_BYTES = 5 * 1024 * 1024;
const MAX_INLINE_TOTAL = 20 * 1024 * 1024;
const contentId = (cid: string) => cid.trim().replace(/^<|>$/g, "");

/** The attachments that fill the pictures a message refers to by content id. */
export function inlineImages(cids: string[], attachments: Attachment[]): { cid: string; attachment: Attachment }[] {
  const found: { cid: string; attachment: Attachment }[] = [];
  let total = 0;
  for (const cid of new Set(cids)) {
    const attachment = attachments.find((a) => a.cid && contentId(a.cid) === contentId(cid));
    if (!attachment || attachment.size > MAX_INLINE_BYTES || total + attachment.size > MAX_INLINE_TOTAL) continue;
    total += attachment.size;
    found.push({ cid, attachment });
    if (found.length === 30) break;
  }
  return found;
}

/** Pictures already drawn inside the message need no card of their own. */
export function isInline(attachment: Attachment, html: string | undefined): boolean {
  if (!attachment.cid || !html) return false;
  const id = contentId(attachment.cid);
  return html.includes(`cid:${id}`) || html.includes(`cid:${encodeURIComponent(id)}`);
}
