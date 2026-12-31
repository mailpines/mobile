import { AppState } from "react-native";
import { create } from "zustand";
import { ApiError } from "./backend";
import { UNDO_SEND_MS } from "./config";
import { queryClient } from "./mail";
import { credentialsFor, getBackend, onSignOut } from "./session";
import type { Draft } from "./types";

type Phase = "holding" | "sending" | "sent" | "failed";
type Outbox = {
  /** One message at a time; the compose screen checks `busy`. */
  item: { draft: Draft; mailbox: string; phase: Phase; error?: string; unsure?: boolean } | null;
  /** Holds the message for a moment so it can be undone, then sends it. */
  queue: (mailbox: string, draft: Draft) => void;
  /** Cancels a held message and returns it for editing. */
  undo: () => Draft | null;
  /** Returns a failed message for editing. */
  reopen: () => Draft | null;
  dismiss: () => void;
};

let timer: ReturnType<typeof setTimeout> | undefined;

export const useOutbox = create<Outbox>()((set, get) => {
  async function flush() {
    clearTimeout(timer);
    const item = get().item;
    if (item?.phase !== "holding") return;
    set({ item: { ...item, phase: "sending" } });
    try {
      await getBackend().send(credentialsFor(item.mailbox), item.draft);
      set({ item: { ...item, phase: "sent" } });
      queryClient.invalidateQueries({ queryKey: ["mail", item.mailbox, "list"] });
      timer = setTimeout(() => get().item?.phase === "sent" && set({ item: null }), 2200);
    } catch (e) {
      // With no answer, the server may still have delivered it. Never retry blindly.
      const unsure = !(e instanceof ApiError) || e.status === 0 || e.status === 502;
      set({
        item: {
          ...item,
          phase: "failed",
          unsure,
          error: unsure
            ? "Delivery couldn't be confirmed. Check Sent before trying again."
            : (e as ApiError).message,
        },
      });
    }
  }
  // Don't let a held message die with the app.
  AppState.addEventListener("change", (s) => s === "background" && flush());
  onSignOut(() => {
    clearTimeout(timer);
    set({ item: null });
  });
  const take = (phase: Phase) => {
    const item = get().item;
    if (item?.phase !== phase) return null;
    clearTimeout(timer);
    set({ item: null });
    return item.draft;
  };
  return {
    item: null,
    queue(mailbox, draft) {
      clearTimeout(timer);
      set({ item: { draft, mailbox, phase: "holding" } });
      timer = setTimeout(flush, UNDO_SEND_MS);
    },
    undo: () => take("holding"),
    reopen: () => take("failed"),
    dismiss: () => {
      const phase = get().item?.phase;
      if (phase === "failed" || phase === "sent") set({ item: null });
    },
  };
});

export const outboxBusy = () => {
  const phase = useOutbox.getState().item?.phase;
  return phase === "holding" || phase === "sending" || phase === "failed";
};
