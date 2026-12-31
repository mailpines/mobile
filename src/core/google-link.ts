/** The one address Google sign-in may return to. The server accepts no other. */
export const GOOGLE_RETURN = "mailpines://auth/google";

export const base64url = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Opened in the system browser. Carries only the hash of the secret, never the secret. */
export function googleStartUrl(origin: string, state: string, challenge: string): string {
  const query = { redirect_uri: GOOGLE_RETURN, code_challenge: challenge, code_challenge_method: "S256", state };
  return `${origin}/auth/google/native?${Object.entries(query)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&")}`;
}

export type GoogleReturn = { code: string } | { error: "cancelled" | "account_exists" | "failed" };

/** Reads the link the browser came back with. Anything unexpected counts as failed. */
export function readGoogleReturn(link: string, state: string): GoogleReturn {
  const [address, query = ""] = link.split("#")[0]!.split(/\?(.*)/s);
  if (address !== GOOGLE_RETURN) return { error: "failed" };
  const fields = new Map<string, string>();
  for (const pair of query.split("&")) {
    const [key = "", value = ""] = pair.split(/=(.*)/s);
    // A repeated field is not something the server sends.
    if (fields.has(key)) return { error: "failed" };
    try {
      fields.set(key, decodeURIComponent(value.replace(/\+/g, " ")));
    } catch {
      return { error: "failed" };
    }
  }
  // Another attempt, or another app, answered: do not use its code.
  if (!state || fields.get("state") !== state) return { error: "failed" };
  const error = fields.get("error");
  if (error !== undefined) return { error: error === "cancelled" || error === "account_exists" ? error : "failed" };
  const code = fields.get("code") ?? "";
  return /^[A-Za-z0-9._~-]{32,128}$/.test(code) ? { code } : { error: "failed" };
}
