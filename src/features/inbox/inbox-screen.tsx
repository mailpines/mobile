import { CloudOff, MailPlus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LiveStatus } from "@/core/backend";
import { useFolders } from "@/core/mail";
import { useSession } from "@/core/session";
import type { FolderRole } from "@/core/types";
import { UnlockPanel } from "@/features/settings/unlock-panel";
import { fadeIn, fadeOut } from "@/motion";
import { useTheme } from "@/theme";
import { Empty } from "@/ui/misc";
import { ComposeFab } from "./compose-fab";
import { FolderList } from "./folder-list";
import { InboxHeader } from "./inbox-header";
import { BAR, TITLE } from "./layout";

export function InboxScreen({ status }: { status: LiveStatus }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const mailbox = useSession((s) => s.mailbox);
  const unlocked = useSession((s) => !!s.mailbox && s.unlocked.includes(s.mailbox));
  const workspace = useSession((s) => s.workspace);
  const [folder, setFolder] = useState<FolderRole>("inbox");
  const scrollY = useSharedValue(0);
  const folded = useSharedValue(0);
  const still = useSharedValue(0);
  const folders = useFolders();
  const counts = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.role ?? f.id, f.unreadEmails])),
    [folders],
  );

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.column}>
        {mailbox && unlocked ? (
          <>
            <Animated.View key={`${mailbox}:${folder}`} entering={fadeIn} exiting={fadeOut} style={styles.page}>
              <FolderList folder={folder} scrollY={scrollY} folded={folded} />
            </Animated.View>
            <InboxHeader
              folder={folder}
              mailbox={mailbox}
              status={status}
              scrollY={scrollY}
              ribbon={{ counts, onSelect: setFolder }}
            />
            <ComposeFab collapsed={folded} />
          </>
        ) : (
          <>
            <View style={[styles.fill, { paddingTop: insets.top + BAR + TITLE }]}>
              {mailbox ? (
                <UnlockPanel key={mailbox} address={mailbox} />
              ) : workspace ? (
                <Empty
                  icon={MailPlus}
                  title="No mailbox yet"
                  text="Mailboxes are created on the MailPines website. Add one there and it shows up here."
                  action="Check again"
                  onAction={() => void useSession.getState().refresh().catch(() => {})}
                />
              ) : (
                <Empty
                  icon={CloudOff}
                  title="Can't load your mailboxes"
                  text="Check your connection and try again."
                  action="Retry"
                  onAction={() => void useSession.getState().refresh().catch(() => {})}
                />
              )}
            </View>
            <InboxHeader folder="inbox" mailbox={mailbox} status={status} scrollY={still} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  column: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" },
  page: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0 },
});
