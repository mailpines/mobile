import { router, useLocalSearchParams } from "expo-router";
import { MailX, X } from "lucide-react-native";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { draftFrom } from "@/core/compose";
import { useMessage } from "@/core/mail";
import { usePrefs } from "@/core/prefs";
import { useIdentities, useSession } from "@/core/session";
import type { Draft } from "@/core/types";
import { Composer, type ComposeSeed } from "@/features/compose/composer";
import { takeOver } from "@/features/compose/restore";
import { space, useTheme } from "@/theme";
import { IconButton } from "@/ui/button";
import { Empty, Skeleton } from "@/ui/misc";

const MODES = ["reply", "replyAll", "forward", "edit"] as const;
type Mode = (typeof MODES)[number];
const TITLES: Record<Mode, string> = { reply: "Reply", replyAll: "Reply all", forward: "Forward", edit: "Edit a copy" };

const signed = (body: string) => {
  const signature = usePrefs.getState().signature.trim();
  return signature ? `\n\n${signature}${body}` : body;
};

export default function ComposeScreen() {
  const params = useLocalSearchParams<{ mode?: string; id?: string; to?: string; restore?: string }>();
  // Read once: the screen must not rebuild itself if the address changes.
  const [{ mode, id, to, restore }] = useState(params);
  const found = MODES.find((m) => m === mode);
  return found && id ? <FromMessage mode={found} id={id} /> : <Fresh to={to} restore={restore === "1"} />;
}

/** A new message, or one that came back from the outbox. */
function Fresh({ to, restore }: { to?: string; restore: boolean }) {
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const identities = useIdentities();
  const [seed] = useState<ComposeSeed>(() => {
    const back = restore ? takeOver() : null;
    if (back) {
      const title = back.draft.reply ? "Reply" : "New message";
      return { draft: back.draft, mailbox: back.mailbox ?? mailbox, title, restored: true };
    }
    const draft: Draft = { from: identities[0]?.address ?? mailbox, to: to ?? "", subject: "", body: signed("") };
    return { draft, mailbox, title: "New message" };
  });
  return <Composer seed={seed} />;
}

function FromMessage({ mode, id }: { mode: Mode; id: string }) {
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const identities = useIdentities();
  const { message, error, retry } = useMessage(id);
  const [seed, setSeed] = useState<ComposeSeed | null>(null);

  // Built once, from the full message: later cache updates never touch what is being typed.
  if (!seed && message && message.text !== undefined) {
    const draft = draftFrom(mode, message, identities.map((i) => i.address));
    const replying = mode === "reply" || mode === "replyAll";
    const lost = !replying && !!message.attachments?.some((a) => a.disposition !== "inline");
    setSeed({
      draft: replying ? { ...draft, body: signed(draft.body) } : draft,
      mailbox,
      title: TITLES[mode],
      quoted: replying ? message : undefined,
      note: lost ? "Attachments aren't copied. Add the file again if you need it." : undefined,
    });
  }

  if (seed) return <Composer seed={seed} />;
  return <Waiting title={TITLES[mode]} failed={error && message?.text === undefined ? error.message : null} retry={retry} />;
}

function Waiting({ title, failed, retry }: { title: string; failed: string | null; retry: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screen, { backgroundColor: c.bg, paddingTop: Platform.OS === "ios" ? space.sm : insets.top + space.xs }]}>
      <View style={styles.header}>
        <IconButton icon={X} label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </View>
      {failed ? (
        <Empty icon={MailX} title="Couldn't open the message" text={failed} action="Try again" onAction={retry} />
      ) : (
        <View style={styles.bones} accessible accessibilityLabel={`${title}. Loading the message`}>
          <Skeleton width="70%" height={18} />
          <Skeleton width="45%" delay={90} />
          <Skeleton width="85%" delay={180} />
          <Skeleton height={120} round={14} delay={270} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: "row", paddingHorizontal: space.sm, minHeight: 52, alignItems: "center" },
  bones: { padding: space.lg, gap: space.xl },
});
