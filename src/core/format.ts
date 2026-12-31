import type { Contact, FolderRole } from "./types.ts";

export const FOLDERS: { role: FolderRole; label: string }[] = [
  { role: "inbox", label: "Inbox" },
  { role: "starred", label: "Starred" },
  { role: "sent", label: "Sent" },
  { role: "drafts", label: "Drafts" },
  { role: "archive", label: "Archive" },
  { role: "junk", label: "Spam" },
  { role: "trash", label: "Trash" },
];
export const folderLabel = (role: string) => FOLDERS.find((f) => f.role === role)?.label ?? "Mail";

export const contactName = (c?: Contact) => c?.name?.trim() || c?.email || "Unknown sender";

export function initials(label: string): string {
  const parts = label.replace(/@.*/, "").trim().split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length > 1 ? [...parts[0]!][0]! + [...parts[1]!][0]! : [...(parts[0] ?? "?")].slice(0, 2).join("");
  return letters.toUpperCase();
}

/** Stable 0..n-1 pick, so a sender always gets the same colour. */
export function hashIndex(text: string, n: number): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h) % n;
}

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const daysAgo = (iso: string, now = new Date()) => Math.round((day(now) - day(new Date(iso))) / 86400000);

/** List rows: 14:05 today, Yesterday, Mon this week, 3 Mar, 03/03/2025. */
export function shortDate(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const ago = daysAgo(iso, now);
  if (ago <= 0) return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (ago === 1) return "Yesterday";
  if (ago < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return d.toLocaleDateString();
}

export const fullDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function section(iso: string, now = new Date()): string {
  const ago = daysAgo(iso, now);
  return ago <= 0 ? "Today" : ago === 1 ? "Yesterday" : ago < 7 ? "This week" : "Earlier";
}

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${Math.ceil(n / 1024)} KB`;
  return n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(1)} GB`;
}

/** "MailPines Desktop (MailPines Mobile/0.1.0 (iOS))" → "MailPines on iPhone". */
export function deviceLabel(ua: string): string {
  const os = /iphone|ios/i.test(ua)
    ? "iPhone"
    : /android/i.test(ua)
      ? "Android"
      : /windows/i.test(ua)
        ? "Windows"
        : /mac/i.test(ua)
          ? "Mac"
          : /linux/i.test(ua)
            ? "Linux"
            : "";
  const app = /mailpines mobile|mailpines desktop/i.test(ua)
    ? "MailPines"
    : (/(edg|chrome|firefox|safari)/i.exec(ua)?.[1] ?? "Browser").replace(/^edg$/i, "Edge");
  return os ? `${app} on ${os}` : app;
}
