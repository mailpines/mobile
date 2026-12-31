import { create } from "zustand";
import { onSignOut } from "@/core/session";

/** Recent searches live in memory only and are gone on sign-out. */
export const useRecent = create<{ items: string[] }>()(() => ({ items: [] }));
onSignOut(() => useRecent.setState({ items: [] }));

export function remember(query: string) {
  const q = query.trim();
  if (!q) return;
  useRecent.setState((s) => ({ items: [q, ...s.items.filter((i) => i.toLowerCase() !== q.toLowerCase())].slice(0, 6) }));
}
export const forgetAll = () => useRecent.setState({ items: [] });
