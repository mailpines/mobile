import type { Draft } from "@/core/types";

type Handed = { draft: Draft; mailbox?: string };
let slot: Handed | null = null;

/** Passes an unsent draft to `/compose?restore=1`. Pass the mailbox it was being sent from. */
export function handOver(draft: Draft, mailbox?: string) {
  slot = { draft, mailbox };
}

/** Returns the draft once, then forgets it. */
export function takeOver(): Handed | null {
  const taken = slot;
  slot = null;
  return taken;
}
