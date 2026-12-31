import { useLiveMail } from "@/core/mail";
import { useSession } from "@/core/session";
import { WelcomeScreen } from "@/features/auth/welcome-screen";
import { InboxScreen } from "@/features/inbox/inbox-screen";

function Inbox() {
  return <InboxScreen status={useLiveMail()} />;
}

/**
 * The first screen either way. It switches in place instead of redirecting:
 * during sign-out the other routes change at the same moment, and a redirect gets lost.
 */
export default function Screen() {
  const ready = useSession((s) => s.status === "ready");
  return ready ? <Inbox /> : <WelcomeScreen />;
}
