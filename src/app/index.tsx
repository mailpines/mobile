import { Redirect } from "expo-router";
import { useLiveMail } from "@/core/mail";
import { useSession } from "@/core/session";
import { InboxScreen } from "@/features/inbox/inbox-screen";

function Inbox() {
  return <InboxScreen status={useLiveMail()} />;
}

export default function Screen() {
  const ready = useSession((s) => s.status === "ready");
  return ready ? <Inbox /> : <Redirect href="/welcome" />;
}
