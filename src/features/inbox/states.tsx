import { Archive, CloudOff, PenLine, Send, ShieldCheck, Star, Trash2, type LucideIcon } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import type { FolderRole } from "@/core/types";
import { ease } from "@/motion";
import { useTheme } from "@/theme";
import { Empty, Skeleton } from "@/ui/misc";
import { Pine } from "@/ui/pine";

export function RowSkeletons({ count }: { count: number }) {
  return (
    <View accessible accessibilityLabel="Loading mail">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.row}>
          <Skeleton width={44} height={44} round={16} delay={i * 70} />
          <View style={styles.lines}>
            <Skeleton width="45%" delay={i * 70} />
            <Skeleton width="75%" height={12} delay={i * 70 + 60} />
            <Skeleton width="92%" height={11} delay={i * 70 + 120} />
          </View>
        </View>
      ))}
    </View>
  );
}

function GrowingPine() {
  const { isDark } = useTheme();
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withDelay(150, withTiming(1, { duration: 1100, easing: ease.inOut }));
  }, [grow]);
  return <Pine size={112} grow={grow} light={isDark} />;
}

const EMPTY: Record<Exclude<FolderRole, "inbox">, { icon: LucideIcon; title: string; text: string }> = {
  starred: { icon: Star, title: "No starred mail", text: "Tap the star on a message to keep it here." },
  sent: { icon: Send, title: "Nothing sent yet", text: "Mail you send from this mailbox shows up here." },
  drafts: { icon: PenLine, title: "No drafts", text: "Messages you save for later wait here." },
  archive: { icon: Archive, title: "Archive is empty", text: "Swipe a message right to file it here." },
  junk: { icon: ShieldCheck, title: "No spam", text: "Suspicious mail lands here." },
  trash: { icon: Trash2, title: "Trash is empty", text: "Swipe a message left to move it here." },
};

export function FolderEmpty({ folder }: { folder: FolderRole }) {
  if (folder === "inbox")
    return (
      <Empty title="Inbox zero" text="Nothing waiting for you. New mail appears here on its own.">
        <GrowingPine />
      </Empty>
    );
  return <Empty {...EMPTY[folder]} />;
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <Empty icon={CloudOff} title="Couldn't load mail" text={message} action="Retry" onAction={onRetry} />;
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 84 },
  lines: { flex: 1, gap: 9, paddingTop: 4 },
});
