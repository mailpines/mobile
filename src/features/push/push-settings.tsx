import { Bell, ExternalLink } from "lucide-react-native";
import { useState } from "react";
import { Linking } from "react-native";
import { usePrefs } from "@/core/prefs";
import { turnOffPush, turnOnPush, usePush, type PushStatus } from "@/core/push";
import { Divider, Row } from "@/features/settings/screen";
import { Toggle } from "@/features/settings/toggle";
import { haptic } from "@/motion/haptics";
import { toast } from "@/ui/toast";

const DETAIL: Record<PushStatus, string> = {
  loading: "Checking…",
  unsupported: "Not available on this phone.",
  unavailable: "Your MailPines server doesn't send alerts yet.",
  off: "Get an alert when mail arrives while MailPines is closed.",
  on: "On for every inbox unlocked on this phone. Alerts never show who wrote or what they said.",
  denied: "Blocked in your phone's settings.",
  problem: "Not working yet. MailPines will try again.",
};

/** The Notifications group in Settings. */
export function PushSettings({ demo }: { demo: boolean }) {
  const { status, note } = usePush();
  const wantsPush = usePrefs((s) => s.pushOn);
  const [busy, setBusy] = useState(false);
  const usable = !demo && status !== "unsupported" && status !== "unavailable" && status !== "loading";
  const on = usable && wantsPush && status !== "denied";

  const change = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (!next) await turnOffPush();
      else if ((await turnOnPush()) === "on") haptic.success();
    } catch {
      toast.error("That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Row
        icon={Bell}
        title="New mail alerts"
        detail={demo ? "Not available in the demo." : (note ?? DETAIL[status])}
        trailing={<Toggle label="New mail alerts" value={on} disabled={!usable || busy} onChange={(next) => void change(next)} />}
      />
      {!demo && status === "denied" && (
        <>
          <Divider />
          <Row icon={ExternalLink} title="Open phone settings" detail="Allow notifications for MailPines there." onPress={() => void Linking.openSettings()} />
        </>
      )}
    </>
  );
}
