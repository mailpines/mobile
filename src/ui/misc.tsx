import type { LucideIcon } from "lucide-react-native";
import { useEffect, type ReactNode } from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import { ease, enter } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Button } from "./button";
import { Txt } from "./text";

/** One breathing placeholder bar. */
export function Skeleton({ width = "100%", height = 14, round = 7, delay = 0 }: { width?: DimensionValue; height?: number; round?: number; delay?: number }) {
  const { c } = useTheme();
  const o = useSharedValue(0.45);
  useEffect(() => {
    o.value = withDelay(delay, withRepeat(withTiming(1, { duration: 850, easing: ease.inOut }), -1, true));
  }, [delay, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width, height, borderRadius: round, backgroundColor: c.raised }, style]} />;
}

export function Empty({ icon: Icon, title, text, action, onAction, children }: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <Animated.View entering={enter(0)}>
        {children ?? (Icon && (
          <View style={[styles.badge, { backgroundColor: c.raised }]}>
            <Icon size={30} color={c.muted} strokeWidth={1.6} />
          </View>
        ))}
      </Animated.View>
      <Animated.View entering={enter(2)}>
        <Txt variant="heading" style={styles.center}>{title}</Txt>
      </Animated.View>
      {text && (
        <Animated.View entering={enter(3)}>
          <Txt tone="muted" style={styles.center}>{text}</Txt>
        </Animated.View>
      )}
      {action && onAction && (
        <Animated.View entering={enter(4)} style={{ marginTop: space.md }}>
          <Button title={action} onPress={onAction} kind="plain" />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm, padding: space.xxl },
  badge: { width: 76, height: 76, borderRadius: radius.xl, alignItems: "center", justifyContent: "center", marginBottom: space.sm },
  center: { textAlign: "center" },
});
