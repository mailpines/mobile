import { MAX_BODY_BYTES, MAX_FILE_BYTES, MAX_RECIPIENTS } from "./config.ts";
import type { Draft, Message } from "./types.ts";

const ADDRESS = /^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\.]{2,}$/;
export const isAddress = (s: string) => s.length <= 254 && ADDRESS.test(s);

/** Accepts "a@b.co, Name <c@d.co>; e@f.co" and returns bare addresses. */
export function parseRecipients(raw: string): string[] {
  const out = raw
    .split(/[,;\n]+/)
    .map((part) => (/<([^<>]+)>/.exec(part)?.[1] ?? part).trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(out)];
}

/** A sentence to show the writer, or null when the draft can be sent. */
export function draftProblem(d: Draft): string | null {
  const to = parseRecipients(d.to);
  if (!to.length) return "Add at least one recipient.";
  if (to.length > MAX_RECIPIENTS) return `Send to up to ${MAX_RECIPIENTS} people at a time.`;
  const wrong = to.find((a) => !isAddress(a));
  if (wrong) return `"${wrong}" doesn't look like an email address.`;
  if (new TextEncoder().encode(d.subject).length > 998) return "Shorten the subject.";
  if (new TextEncoder().encode(d.body).length > MAX_BODY_BYTES) return "This message is too long to send.";
  if (d.file && d.file.size > MAX_FILE_BYTES) return "Attachments can be up to 5 MB.";
  return null;
}

const bare = (subject: string) => (subject || "").replace(/^((re|fwd?):\s*)+/i, "");

/**
 * Starts a draft from a message. Replies go to Reply-To when set, and to the
 * original recipient when answering something you sent yourself.
 */
export function draftFrom(
  mode: "reply" | "replyAll" | "forward" | "edit",
  message: Message,
  identities: string[],
): Draft {
  const mine = new Set(identities);
  const sender = message.replyTo?.[0]?.email ?? message.from?.[0]?.email ?? "";
  const from =
    message.to?.map((t) => t.email).find((e) => mine.has(e)) ??
    message.from?.map((f) => f.email).find((e) => mine.has(e)) ??
    identities[0] ??
    "";
  const text = message.text ?? "";
  if (mode === "edit") {
    return { from, to: message.to?.map((t) => t.email).join(", ") ?? "", subject: message.subject ?? "", body: text };
  }
  if (mode === "forward") {
    return {
      from,
      to: "",
      subject: `Fwd: ${bare(message.subject)}`,
      body: `\n\n---------- Forwarded message ----------\nFrom: ${message.from?.[0]?.email ?? ""}\nDate: ${new Date(message.receivedAt).toLocaleString()}\n\n${text}`,
    };
  }
  const sentByMe = mine.has(message.from?.[0]?.email ?? "");
  const original = message.to?.map((t) => t.email) ?? [];
  const to = sentByMe
    ? mode === "reply"
      ? original.slice(0, 1)
      : original
    : [sender, ...(mode === "replyAll" ? original.filter((e) => !mine.has(e)) : [])];
  return {
    from,
    to: [...new Set(to.filter(Boolean))].join(", "),
    subject: `Re: ${bare(message.subject)}`,
    body: "",
    reply: message.id,
  };
}
