import { router } from "expo-router";
import { TriangleAlert } from "lucide-react-native";
import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeInDown,
  FadeOutDown,
  ReduceMotion,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { UNDO_SEND_MS } from "@/core/config";
import { useOutbox } from "@/core/outbox";
import type { Draft } from "@/core/types";
import { ease, fadeIn, fadeOut, reflow, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Plane } from "@/ui/plane";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { handOver } from "./restore";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK = 24;

type Item = NonNullable<ReturnType<typeof useOutbox.getState>["item"]>;

function reopen(draft: Draft | null, mailbox: string) {
  if (!draft) return;
  handOver(draft, mailbox);
  router.push("/compose?restore=1");
}

/** The time left to change your mind. */
function Drain({ color }: { color: string }) {
  const left = useSharedValue(1);
  useEffect(() => {
    // A countdown is information, so it keeps running with reduced motion.
    left.value = withTiming(0, { duration: UNDO_SEND_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
  }, [left]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: left.value }] }));
  return <Animated.View style={[styles.drain, { backgroundColor: color }, style]} />;
}

function Gliding({ color }: { color: string }) {
  const reduced = useReducedMotion();
  const width = useSharedValue(0);
  const t = useSharedValue(reduced ? 0.5 : 0);
  useEffect(() => {
    if (!reduced) t.value = withRepeat(withTiming(1, { duration: 1100, easing: ease.inOut }), -1, false);
  }, [reduced, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 0.85, 1], [0, 1, 1, 0]),
    transform: [{ translateX: t.value * Math.max(0, width.value - 26) }, { rotate: "32deg" }],
  }));
  return (
    <View
      style={styles.route}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
      }}
    >
      <View style={[styles.dashes, { borderColor: color }]} />
      <Animated.View style={style}>
        <Plane size={26} />
      </Animated.View>
    </View>
  );
}

function Check({ color }: { color: string }) {
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.value = withTiming(1, timing.slow);
  }, [drawn]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: CHECK * (1 - drawn.value) }));
  return (
    <Svg width={22} height={22} viewBox="0 0 22 22">
      <AnimatedPath
        d="M4 11.5L9 16.5L18 6.5"
        stroke={color}
        strokeWidth={2.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={[CHECK, CHECK]}
        animatedProps={props}
        fill="none"
      />
    </Svg>
  );
}

function Action({ title, color, onPress }: { title: string; color: string; onPress: () => void }) {
  return (
    <Press onPress={onPress} hitSlop={8} accessibilityLabel={title} style={styles.action}>
      <Txt variant="strong" style={{ color }}>
        {title}
      </Txt>
    </Press>
  );
}

function Bar({ item }: { item: Item }) {
  const { c, isDark } = useTheme();
  const { undo, dismiss } = useOutbox.getState();
  const bg = isDark ? c.text : c.ink;
  const fg = isDark ? c.ink : "#FFFFFF";
  const hot = isDark ? "#7A5F00" : c.sun;
  const failed = item.phase === "failed";
  return (
    <Animated.View
      entering={FadeInDown.duration(timing.base.duration).easing(ease.out)}
      exiting={FadeOutDown.duration(timing.fast.duration)}
      layout={reflow}
      accessibilityLiveRegion={Platform.OS === "web" ? "polite" : "none"}
      style={[styles.card, { backgroundColor: bg }]}
    >
      <Animated.View key={item.phase} entering={fadeIn} exiting={fadeOut} style={styles.row}>
        {item.phase === "holding" && (
          <>
            <Txt variant="label" style={{ color: fg, flex: 1 }}>
              Sending
            </Txt>
            <Action title="Undo" color={hot} onPress={() => reopen(undo(), item.mailbox)} />
          </>
        )}
        {item.phase === "sending" && (
          <>
            <Txt variant="label" style={{ color: fg }}>
              Sending
            </Txt>
            <Gliding color={isDark ? "rgba(13,13,13,0.35)" : "rgba(255,255,255,0.35)"} />
          </>
        )}
        {item.phase === "sent" && (
          <>
            <Check color={hot} />
            <Txt variant="label" style={{ color: fg, flex: 1 }}>
              Sent
            </Txt>
          </>
        )}
        {failed && (
          <View style={styles.failed}>
            <View style={styles.why}>
              <TriangleAlert size={20} color={hot} />
              <Txt variant="label" style={{ color: fg, flex: 1 }}>
                {item.error}
              </Txt>
            </View>
            <View style={styles.choices}>
              <Action title="Dismiss" color={fg} onPress={dismiss} />
              <Action title="Edit" color={hot} onPress={() => reopen(useOutbox.getState().reopen(), item.mailbox)} />
            </View>
          </View>
        )}
      </Animated.View>
      {item.phase === "holding" && <Drain color={hot} />}
    </Animated.View>
  );
}

const SPOKEN = { holding: "Sending. You can still undo.", sending: "Sending", sent: "Sent" } as const;

/** Follows a message from "Sending" to "Sent". Mounted once, above every screen. */
export function OutboxBar() {
  const item = useOutbox((s) => s.item);
  const { bottom } = useSafeAreaInsets();
  const phase = item?.phase;
  const error = item?.error;
  // A new message gets a fresh bar, so its countdown starts full.
  const [seen, setSeen] = useState({ draft: item?.draft, n: 0 });
  if (item && item.draft !== seen.draft) setSeen({ draft: item.draft, n: seen.n + 1 });

  useEffect(() => {
    if (!phase) return;
    if (phase === "failed") haptic.error();
    AccessibilityInfo.announceForAccessibility(phase === "failed" ? (error ?? "The message was not sent.") : SPOKEN[phase]);
  }, [phase, error]);

  return (
    <View style={[styles.host, { bottom: bottom + 88, pointerEvents: "box-none" }]}>
      {item && <Bar key={seen.n} item={item} />}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  card: { width: "100%", maxWidth: 460, borderRadius: radius.lg, overflow: "hidden", boxShadow: "0 12px 32px rgba(0,0,0,0.28)" },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: 18, paddingVertical: 6 },
  action: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  drain: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, transformOrigin: "left center" },
  route: { flex: 1, height: 26, justifyContent: "center" },
  dashes: { position: "absolute", left: 0, right: 0, top: 13, borderTopWidth: 1.5, borderStyle: "dashed" },
  failed: { flex: 1, paddingTop: space.sm },
  why: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  choices: { flexDirection: "row", justifyContent: "flex-end", gap: space.xl },
});
