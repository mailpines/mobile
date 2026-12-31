/** Credentials only ever travel over HTTPS, except to a server on this device. */
export function parseOrigin(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const m = /^(https?):\/\/([a-z0-9.-]+)(:\d{1,5})?\/?$/i.exec(raw.trim());
  if (!m) throw new Error("EXPO_PUBLIC_API_ORIGIN must be an origin such as https://mail.example.com");
  const scheme = m[1]!.toLowerCase();
  const host = m[2]!.toLowerCase();
  if (scheme === "http" && host !== "127.0.0.1" && host !== "localhost") {
    throw new Error("EXPO_PUBLIC_API_ORIGIN must use https outside this device");
  }
  return `${scheme}://${host}${m[3] ?? ""}`;
}
