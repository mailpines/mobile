import { router, usePathname } from "expo-router";
import { useEffect } from "react";
import { usePrefs } from "@/core/prefs";
import { usePushSync } from "@/core/push";
import { phone } from "@/core/push-phone";
import { primaryMailboxes, useSession } from "@/core/session";
import { toast } from "@/ui/toast";

/** Keeps alerts in sync and opens the right inbox when one is tapped. Draws nothing. */
export function PushHost() {
  usePushSync();
  const tapped = phone.useTap();
  const path = usePathname();
  const live = useSession((s) => s.status === "ready" && s.mode === "live");
  const ids = usePrefs((s) => s.pushIds);

  useEffect(() => {
    // Wait for the session: after a cold start the tap is here first.
    if (!tapped || !live) return;
    phone.clearTap();
    const mailbox = ids[tapped];
    const { workspace, selectMailbox } = useSession.getState();
    if (!mailbox || (workspace && !primaryMailboxes(workspace).some((a) => a.address === mailbox))) return;
    const open = () => {
      selectMailbox(mailbox);
      router.dismissTo("/");
    };
    // Never pull someone out of a message they are writing.
    if (path.startsWith("/compose")) toast.show(`New mail in ${mailbox}`, { action: "Open", onAction: open });
    else open();
  }, [tapped, live, ids, path]);

  return null;
}
