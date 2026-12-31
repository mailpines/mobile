/** Decides what a link in a message really does. Pure, so it can be tested. */
import { isAddress } from "../../core/compose.ts";

export type LinkTarget =
  | { kind: "web"; url: string; host: string; domain: string; userinfo: boolean; foreign: boolean }
  | { kind: "mail"; address: string }
  | { kind: "tel"; number: string };

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
};

/** Null for anything the app must not open. */
export function checkLink(href: string): LinkTarget | null {
  const raw = href.trim();
  if (!raw || raw.length > 8192 || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname) return null;
      const userinfo = !!(url.username || url.password);
      url.username = "";
      url.password = "";
      // Look-alike letters: either left as they are or written as punycode.
      const foreign = /[^\x20-\x7e]|(^|\.)xn--/i.test(url.hostname);
      return { kind: "web", url: url.href, host: url.host, domain: url.hostname.toLowerCase(), userinfo, foreign };
    } catch {
      return null;
    }
  }
  if (/^mailto:/i.test(raw)) {
    // Only the address: subject, body and extra recipients from strangers are dropped.
    const address = decode(raw.slice(7).split("?")[0]!).split(",")[0]!.trim();
    return isAddress(address) ? { kind: "mail", address } : null;
  }
  if (/^tel:/i.test(raw)) {
    const number = decode(raw.slice(4)).trim();
    return /^\+?[0-9 ().-]{3,32}$/.test(number) ? { kind: "tel", number } : null;
  }
  return null;
}

const DOMAIN =
  /(https?:\/\/)?(www\.)?(?:[^\s/\\?#<>()"']+@)?((?:[^\s./\\:@?#<>()[\]"'’“”,;!|]+\.)+(?:xn--[a-z0-9-]+|[a-z\u00c0-\u024f\u0370-\u04ff]{2,}))(\/)?/gi;
const FILES = /\.(pdf|docx?|xlsx?|pptx?|png|jpe?g|gif|txt|csv|html?)$/i;
const bare = (domain: string) => domain.toLowerCase().replace(/^www\./, "");

/** Domains the visible words of a link claim to be. */
export function textDomains(text: string): string[] {
  const found: string[] = [];
  for (const m of text.slice(0, 300).matchAll(DOMAIN)) {
    const [, scheme, www, domain, slash] = m;
    if (!scheme && !www && !slash && FILES.test(domain!)) continue;
    found.push(bare(domain!));
  }
  return found;
}

/** The domain the text shows when the link goes somewhere else, otherwise null. */
export function claimedDomain(text: string, target: LinkTarget): string | null {
  if (target.kind === "tel") return textDomains(text)[0] ?? null;
  const real = bare(target.kind === "web" ? target.domain : target.address.split("@")[1]!).replace(/\.$/, "");
  const claims = textDomains(text);
  // A shorter name in the text is fine when the link stays inside it.
  return claims.find((d) => real !== d && !real.endsWith("." + d)) ?? null;
}
