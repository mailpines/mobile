import { Archive, ArrowLeft, Inbox, Mail, Star, Trash2 } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  interpolate,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space, useTheme } from "@/theme";
import { IconButton } from "@/ui/button";
import { Txt } from "@/ui/text";

export type TopActions = {
  starred: boolean;
  /** Folder role of the open message. */
  role?: string;
  draft: boolean;
  onStar: () => void;
  onMove: (to: "inbox" | "archive" | "trash") => void;
  onUnread: () => void;
};

type Props = {
  title: string;
  scrollY: SharedValue<number>;
  /** Scroll offset at which the large subject has left the screen. */
  titleEnd: SharedValue<number>;
  progress: SharedValue<number>;
  onBack: () => void;
  /** Absent until the message is known. */
  actions?: TopActions;
};

function StarButton({ starred, onPress }: { starred: boolean; onPress: () => void }) {
  const { c, isDark } = useTheme();
  const scale = useSharedValue(1);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={bounce}>
      <IconButton
        icon={Star}
        label={starred ? "Remove star" : "Add star"}
        color={starred ? (isDark ? c.sun : c.orange) : c.text}
        fill={starred ? c.sun : "none"}
        onPress={() => {
          scale.value = withSequence(withTiming(0.6, { duration: 90 }), withSpring(1, spring.bouncy));
          if (!starred) haptic.success();
          onPress();
        }}
      />
    </Animated.View>
  );
}

export function TopBar({ title, scrollY, titleEnd, progress, onBack, actions }: Props) {
  const { c } = useTheme();
  const { top } = useSafeAreaInsets();
  const compact = useAnimatedStyle(() => {
    const t = interpolate(scrollY.value, [titleEnd.value - 24, titleEnd.value + 8], [0, 1], "clamp");
    return { opacity: t, transform: [{ translateY: (1 - t) * 10 }] };
  });
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 16], [0, 1], "clamp") }));
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  const role = actions?.role;

  return (
    <View style={{ paddingTop: top, backgroundColor: c.bg }}>
      <View style={styles.row}>
        <IconButton icon={ArrowLeft} label="Back" onPress={onBack} />
        <Animated.View style={[styles.title, compact]} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Txt variant="strong" numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {title}
          </Txt>
        </Animated.View>
        {actions && (
          <>
            <StarButton starred={actions.starred} onPress={actions.onStar} />
            {(role === "archive" || role === "trash" || role === "junk") && (
              <IconButton icon={Inbox} label="Move to inbox" onPress={() => actions.onMove("inbox")} />
            )}
            {!actions.draft && role !== "archive" && role !== "junk" && (
              <IconButton icon={Archive} label="Archive" onPress={() => actions.onMove("archive")} />
            )}
            {role !== "trash" && <IconButton icon={Trash2} label="Move to Trash" onPress={() => actions.onMove("trash")} />}
            {!actions.draft && <IconButton icon={Mail} label="Mark as unread" onPress={actions.onUnread} />}
          </>
        )}
      </View>
      <View style={[styles.track, { pointerEvents: "none" }]}>
        <Animated.View style={[styles.edge, { backgroundColor: c.line }, edge]} />
        <Animated.View style={[styles.progress, { backgroundColor: c.sun }, line]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", minHeight: 52, paddingHorizontal: space.xs },
  title: { flex: 1, minWidth: 0, paddingHorizontal: space.xs },
  track: { height: 2 },
  edge: { position: "absolute", left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  progress: { height: 2, width: "100%", transformOrigin: "left center" },
});
