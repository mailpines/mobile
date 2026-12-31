/**
 * Google sign-in returns through mailpines://auth/google, and the sign-in screen
 * is already waiting for that link. Keep the router from opening it as a page.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (!/^(?:mailpines:\/\/)?\/?auth\/google(?:[/?#]|$)/i.test(path)) return path;
  // The app was closed meanwhile, so the attempt is gone: start from the first screen.
  return initial ? "/" : null;
}
