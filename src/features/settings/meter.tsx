import { useEffect } from "react";
import { Platform, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { timing } from "@/motion";
import { font, radius, space, useTheme } from "@/theme";
import { Txt } from "@/ui/text";

const AnimatedInput = Animated.createAnimatedComponent(TextInput);
const group = (n: number) => {
  "worklet";
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

/** A number that counts up on the UI thread. The web preview shows it at once. */
function Count({ value }: { value: number }) {
  const { c } = useTheme();
  const n = useSharedValue(0);
  useEffect(() => {
    n.value = withTiming(value, { ...timing.slow, duration: 800 });
  }, [n, value]);
  const props = useAnimatedProps(() => ({ text: group(n.value) }) as object);
  const style = [styles.number, { color: c.text }];
  if (Platform.OS === "web") return <Txt style={style}>{group(value)}</Txt>;
  return (
    <AnimatedInput
      editable={false}
      defaultValue="0"
      animatedProps={props}
      maxFontSizeMultiplier={1.4}
      underlineColorAndroid="transparent"
      style={[style, { pointerEvents: "none" }]}
    />
  );
}

/** A bar that fills from the left. */
export function Bar({ part, of }: { part: number; of: number }) {
  const { c } = useTheme();
  const ratio = of > 0 ? Math.min(1, Math.max(0, part / of)) : 0;
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = withTiming(ratio, { ...timing.slow, duration: 800 });
  }, [fill, ratio]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: fill.value }] }));
  return (
    <View style={[styles.track, { backgroundColor: c.raised }]}>
      <Animated.View style={[styles.fill, { backgroundColor: ratio >= 0.9 ? c.orange : c.sun }, style]} />
    </View>
  );
}

/** Sending used against its allowance. */
export function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${used} of ${limit} messages sent`} style={styles.meter}>
      <Txt variant="label" tone="muted">{label}</Txt>
      <Count value={used} />
      <Txt variant="small" tone="muted">of {group(limit)} sent</Txt>
      <Bar part={used} of={limit} />
    </View>
  );
}

const styles = StyleSheet.create({
  meter: { padding: space.lg, gap: space.xs },
  number: { fontFamily: font.display, fontSize: 36, padding: 0, letterSpacing: -1, alignSelf: "stretch" },
  track: { height: 10, borderRadius: radius.pill, overflow: "hidden", marginTop: space.xs },
  fill: { flex: 1, transformOrigin: "left center" },
});
