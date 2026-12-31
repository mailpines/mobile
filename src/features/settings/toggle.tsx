import { useEffect, useRef } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { spring, timing } from "@/motion";
import { radius, useTheme } from "@/theme";

const TRAVEL = 22;

/** Switch whose thumb squashes a little while it travels. */
export function Toggle({ value, onChange, label, disabled }: {
  value: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const at = useSharedValue(value ? 1 : 0);
  const squash = useSharedValue(0);
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current === value) return;
    shown.current = value;
    at.value = withSpring(value ? 1 : 0, spring.snappy);
    squash.value = withSequence(withTiming(1, { ...timing.fast, duration: 90 }), withSpring(0, spring.bouncy));
  }, [at, squash, value]);
  const on = useAnimatedStyle(() => ({ opacity: at.value }));
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: at.value * TRAVEL }, { scaleX: 1 + squash.value * 0.22 }, { scaleY: 1 - squash.value * 0.1 }],
  }));
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      aria-checked={value}
      disabled={disabled}
      hitSlop={6}
      onPress={() => onChange(!value)}
      onPressIn={() => (squash.value = withSpring(0.6, spring.snappy))}
      onPressOut={() => (squash.value = withSpring(0, spring.bouncy))}
      style={[styles.target, { opacity: disabled ? 0.45 : 1 }]}
    >
      <Animated.View style={[styles.track, { backgroundColor: c.pressed, borderColor: c.line }]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.fill, { backgroundColor: c.primary }, on]} />
        <Animated.View style={[styles.thumb, { backgroundColor: value ? c.onPrimary : c.faint }, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: 52, minHeight: 44, justifyContent: "center" },
  track: { width: 52, height: 30, borderRadius: radius.pill, borderWidth: 1, justifyContent: "center", paddingHorizontal: 3 },
  fill: { borderRadius: radius.pill },
  thumb: { width: 22, height: 22, borderRadius: 11 },
});
