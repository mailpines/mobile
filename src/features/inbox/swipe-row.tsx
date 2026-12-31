import { Archive, Inbox, Mail, MailOpen, Trash2, type LucideIcon } from "lucide-react-native";
import { useEffect, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { useTheme } from "@/theme";

export type SwipeAction = "archive" | "inbox" | "trash" | "read";

const ICONS: Record<"archive" | "inbox" | "trash", LucideIcon> = { archive: Archive, inbox: Inbox, trash: Trash2 };
/** Where a short left swipe arms "toggle read". */
const SHORT = 64;
const notch = () => haptic.notch();

let swiping = false;
const began = () => void (swiping = true);
const ended = () => void setTimeout(() => (swiping = false), 80);
/** True while a row is being dragged, and for a moment after. */
export const isSwiping = () => swiping;

type Props = {
  id: string;
  right: "archive" | "inbox";
  left: "trash" | "inbox";
  unread: boolean;
  /** False when the row stays in this list after being moved (Starred). */
  leaves: boolean;
  /** Resolves when the server has answered, whether it agreed or not. */
  onAction: (action: SwipeAction) => Promise<unknown>;
  /** Id of the row being dragged; only one at a time. */
  owner: SharedValue<string | null>;
  children: ReactNode;
};

export function SwipeRow({ id, right, left, unread, leaves, onAction, owner, children }: Props) {
  const { c, isDark } = useTheme();
  const x = useSharedValue(0);
  const start = useSharedValue(0);
  const width = useSharedValue(360);
  const tall = useSharedValue(0);
  /** -1 is the natural height. */
  const height = useSharedValue(-1);
  /** 1 archive side, -1 read, -2 trash side, 0 nothing armed. */
  const level = useSharedValue(0);
  const pop = useSharedValue(0);
  const mine = useSharedValue(false);
  const busy = useSharedValue(false);

  useEffect(
    () => () => {
      if (owner.get() !== id) return;
      owner.set(null);
      ended();
    },
    [id, owner],
  );

  /** A row that is still here afterwards (refused, or kept) goes back to rest. */
  function restore() {
    // The delay lets the list drop the row first, so it doesn't blink back.
    x.set(withDelay(120, withSpring(0, spring.snappy)));
    height.set(withDelay(120, withTiming(-1, { duration: 0 })));
    level.set(0);
    pop.set(0);
    busy.set(false);
  }
  function commit(action: SwipeAction) {
    onAction(action).then(restore, restore);
  }

  const pan = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    // Leave the screen edge to the system back gesture.
    .hitSlop({ left: -20 })
    .onStart(() => {
      mine.value = !busy.value && (owner.value === null || owner.value === id);
      if (!mine.value) return;
      owner.value = id;
      start.value = x.value;
      scheduleOnRN(began);
    })
    .onUpdate((e) => {
      if (!mine.value) return;
      const w = width.value;
      const next = Math.max(-w, Math.min(w, start.value + e.translationX));
      x.value = next;
      const far = Math.min(200, Math.max(140, w * 0.42));
      const armed = next >= Math.min(96, w * 0.28) ? 1 : next <= -far ? -2 : next <= -SHORT ? -1 : 0;
      if (armed === level.value) return;
      if (Math.abs(armed) > Math.abs(level.value)) {
        scheduleOnRN(notch);
        pop.value = 0;
        pop.value = withSpring(1, spring.bouncy);
      } else if (armed === 0) {
        pop.value = withTiming(0, timing.fast);
      }
      level.value = armed;
    })
    .onEnd((e) => {
      if (!mine.value) return;
      const armed = level.value;
      const action: SwipeAction | null = armed === 1 ? right : armed === -2 ? left : armed === -1 ? "read" : null;
      if (action && action !== "read" && leaves) {
        busy.value = true;
        const to = armed > 0 ? width.value : -width.value;
        x.value = withSpring(to, { ...spring.snappy, velocity: e.velocityX, overshootClamping: true }, () => {
          height.value = tall.value;
          height.value = withTiming(0, timing.fast, () => scheduleOnRN(commit, action));
        });
        return;
      }
      x.value = withSpring(0, { ...spring.snappy, velocity: e.velocityX });
      level.value = 0;
      pop.value = withTiming(0, timing.fast);
      if (action) scheduleOnRN(commit, action);
    })
    .onFinalize((_e, success) => {
      if (!mine.value) return;
      mine.value = false;
      owner.value = null;
      scheduleOnRN(ended);
      if (!success && !busy.value) {
        x.value = withSpring(0, spring.snappy);
        level.value = 0;
        pop.value = 0;
      }
    });

  const fg = isDark ? c.ink : "#FFFFFF";
  const tint = { archive: c.success, inbox: c.sun, trash: c.danger };
  const rightTint = tint[right];
  const leftTint = tint[left];

  const box = useAnimatedStyle(() => ({ height: height.value < 0 ? "auto" : height.value }));
  const front = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const under = useAnimatedStyle(() => {
    const far = Math.min(200, Math.max(140, width.value * 0.42));
    const near = Math.min(96, width.value * 0.28);
    return {
      opacity: x.value === 0 ? 0 : 1,
      backgroundColor:
        x.value > 0
          ? interpolateColor(x.value, [0, near * 0.5, near], [c.raised, c.raised, rightTint])
          : interpolateColor(-x.value, [0, SHORT * 0.5, SHORT, far - 16, far], [c.raised, c.raised, c.orange, c.orange, leftTint]),
    };
  });
  const rightIcon = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, x.value / Math.min(96, width.value * 0.28)));
    return {
      opacity: x.value > 0 ? Math.min(1, p * 2) : 0,
      transform: [{ scale: interpolate(p, [0, 1], [0.6, 1]) + 0.22 * pop.value }, { rotate: `${-24 * (1 - p)}deg` }],
    };
  });
  const readIcon = useAnimatedStyle(() => {
    const p = Math.min(1, Math.max(0, -x.value / SHORT));
    return {
      opacity: x.value < 0 && level.value !== -2 ? Math.min(1, p * 2) : 0,
      transform: [{ scale: interpolate(p, [0, 1], [0.6, 1]) + 0.22 * pop.value }, { rotate: `${24 * (1 - p)}deg` }],
    };
  });
  const leftIcon = useAnimatedStyle(() => ({
    opacity: level.value === -2 ? 1 : 0,
    transform: [{ scale: 1 + 0.22 * pop.value }],
  }));
  // Icons sit on a quiet backdrop until the colour arrives under them.
  const rightQuiet = useAnimatedStyle(() => ({ opacity: x.value >= Math.min(96, width.value * 0.28) * 0.75 ? 0 : 1 }));
  const leftQuiet = useAnimatedStyle(() => ({ opacity: -x.value >= SHORT * 0.75 ? 0 : 1 }));

  const RightIcon = ICONS[right];
  const LeftIcon = ICONS[left];
  const ReadIcon = unread ? MailOpen : Mail;

  return (
    <Animated.View
      style={[styles.box, box]}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        width.set(w);
        if (height.get() < 0) tall.set(h);
      }}
    >
      <Animated.View style={[styles.under, under]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.start, rightIcon]}>
          <RightIcon size={24} color={right === "inbox" ? c.ink : fg} strokeWidth={2} />
          <Animated.View style={[StyleSheet.absoluteFill, rightQuiet]}>
            <RightIcon size={24} color={c.text} strokeWidth={2} />
          </Animated.View>
        </Animated.View>
        <View style={styles.end}>
          <Animated.View style={[StyleSheet.absoluteFill, readIcon]}>
            <ReadIcon size={24} color={c.ink} strokeWidth={2} />
            <Animated.View style={[StyleSheet.absoluteFill, leftQuiet]}>
              <ReadIcon size={24} color={c.text} strokeWidth={2} />
            </Animated.View>
          </Animated.View>
          <Animated.View style={leftIcon}>
            <LeftIcon size={24} color={left === "inbox" ? c.ink : fg} strokeWidth={2} />
          </Animated.View>
        </View>
      </Animated.View>
      <GestureDetector gesture={pan} touchAction={Platform.OS === "web" ? "pan-y" : undefined}>
        <Animated.View style={front}>{children}</Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  under: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, justifyContent: "center" },
  start: { position: "absolute", left: 26, width: 24, height: 24 },
  end: { position: "absolute", right: 26, width: 24, height: 24 },
});
