import { useRouter } from "expo-router";
import { Search, Settings } from "lucide-react-native";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LiveStatus } from "@/core/backend";
import { folderLabel } from "@/core/format";
import type { FolderRole } from "@/core/types";
import { useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { IconButton } from "@/ui/button";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { FolderRibbon } from "./folder-ribbon";
import { BAR, headerHeight, TITLE } from "./layout";

const STATUS: Record<LiveStatus, string> = {
  live: "Live, new mail arrives on its own",
  connecting: "Connecting",
  offline: "Offline",
};

/** Pulses once each time the connection becomes live. */
function LiveDot({ status, ring }: { status: LiveStatus; ring: string }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (status === "live" && !reduced) pulse.value = withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: 900 }));
  }, [status, reduced, pulse]);
  const color = status === "live" ? c.success : c.faint;
  const wave = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - pulse.value), transform: [{ scale: 1 + 1.8 * pulse.value }] }));
  return (
    <View style={[styles.live, { borderColor: ring }]}>
      <Animated.View style={[styles.wave, { backgroundColor: color }, wave]} />
      <View style={[styles.core, { backgroundColor: color }]} />
    </View>
  );
}

type Props = {
  folder: FolderRole;
  mailbox: string | null;
  status: LiveStatus;
  scrollY: SharedValue<number>;
  /** Absent on the locked and empty screens, which have no folders to pick. */
  ribbon?: { counts: Partial<Record<string, number>>; onSelect: (folder: FolderRole) => void };
};

/** The large title folds into the top bar as the list scrolls. */
export function InboxHeader({ folder, mailbox, status, scrollY, ribbon }: Props) {
  const { c } = useTheme();
  const router = useRouter();
  const { top } = useSafeAreaInsets();
  const progress = useDerivedValue(() => interpolate(scrollY.value, [0, TITLE], [0, 1], Extrapolation.CLAMP));
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: -TITLE * progress.value }] }));
  const hairline = useAnimatedStyle(() => ({ opacity: progress.value }));
  const title = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      transform: [{ translateX: 42 * p }, { translateY: (-(BAR + TITLE) / 2) * p }, { scale: 1 - 0.38 * p }],
    };
  });
  const address = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, progress.value * 1.8) }));

  return (
    <View style={styles.host}>
      {ribbon && (
        <Animated.View style={[styles.panel, { height: headerHeight(top), backgroundColor: c.bg }, panel]}>
          <FolderRibbon folder={folder} counts={ribbon.counts} onSelect={ribbon.onSelect} />
          <Animated.View style={[styles.hairline, { backgroundColor: c.line }, hairline]} />
        </Animated.View>
      )}
      <View style={[styles.bar, { height: top + BAR, paddingTop: top, backgroundColor: c.bg }]}>
        {mailbox ? (
          <Press
            accessibilityLabel={`Mailbox ${mailbox}. ${STATUS[status]}. Switch mailbox`}
            scaleTo={0.98}
            onPress={() => router.push("/mailboxes")}
            style={styles.chip}
          >
            <View>
              <Avatar name={mailbox} seed={mailbox} size={36} />
              <LiveDot status={status} ring={c.bg} />
            </View>
            <Animated.View style={[styles.address, address]}>
              <Txt variant="label" tone="muted" numberOfLines={1}>
                {mailbox}
              </Txt>
            </Animated.View>
          </Press>
        ) : (
          <View style={styles.chip} />
        )}
        {ribbon && <IconButton icon={Search} label="Search mail" onPress={() => router.push("/search")} />}
        <IconButton icon={Settings} label="Settings" onPress={() => router.push("/settings")} />
      </View>
      <Animated.View style={[styles.title, { top: top + BAR }, title]}>
        <Txt variant="title" numberOfLines={1} accessibilityRole="header">
          {folderLabel(folder)}
        </Txt>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", top: 0, left: 0, right: 0, pointerEvents: "box-none" },
  panel: { position: "absolute", top: 0, left: 0, right: 0, justifyContent: "flex-end" },
  hairline: { height: StyleSheet.hairlineWidth },
  bar: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 },
  chip: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  address: { flex: 1, minWidth: 0 },
  live: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  wave: { position: "absolute", width: 9, height: 9, borderRadius: 5 },
  core: { width: 9, height: 9, borderRadius: 5 },
  title: { position: "absolute", left: 20, right: 110, height: TITLE, justifyContent: "center", transformOrigin: "left center", pointerEvents: "none" },
});
