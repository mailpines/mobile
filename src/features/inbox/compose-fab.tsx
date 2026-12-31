import { useRouter } from "expo-router";
import { PenLine } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { useTheme } from "@/theme";
import { Txt } from "@/ui/text";

const SIZE = 56;
const CAP = SIZE / 2;
/** Left padding, icon, gap and right padding around the label. */
const AROUND = 17 + 22 + 10 + 22;
const BASE = 100;

/**
 * Compose. `collapsed` goes 0 → 1 to fold the pill into a circle. The pill is
 * drawn as two round caps and a scaled middle, so only transforms move.
 */
export function ComposeFab({ collapsed }: { collapsed: SharedValue<number> }) {
  const { c } = useTheme();
  const router = useRouter();
  const { bottom } = useSafeAreaInsets();
  const [label, setLabel] = useState(72);
  const width = AROUND + label;
  const delta = width - SIZE;
  const pressed = useSharedValue(1);

  const wrap = useAnimatedStyle(() => ({ transform: [{ scale: pressed.value }] }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: delta * collapsed.value }] }), [delta]);
  const hold = useAnimatedStyle(() => ({ transform: [{ translateX: -delta * collapsed.value }] }), [delta]);
  const middle = useAnimatedStyle(
    () => ({ transform: [{ scaleX: (delta * (1 - collapsed.value) + 1) / BASE }] }),
    [delta],
  );
  const words = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - collapsed.value * 4) }));

  const shape = (extra: object) => (
    <>
      <Animated.View style={[styles.cap, { left: 0 }, extra]} />
      <Animated.View style={[styles.middle, extra, middle]} />
      <Animated.View style={[styles.cap, { right: 0 }, extra, hold]} />
    </>
  );

  return (
    <Animated.View style={[styles.wrap, { bottom: bottom + 16, width }, wrap]}>
      <Animated.View style={[styles.fill, styles.through, slide]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Compose"
          style={styles.fill}
          onPressIn={() => pressed.set(withSpring(0.94, spring.snappy))}
          onPressOut={() => pressed.set(withSpring(1, spring.bouncy))}
          onPress={() => {
            haptic.tap();
            router.push("/compose");
          }}
        >
          {shape({ backgroundColor: c.sun, boxShadow: "0 8px 22px rgba(0,0,0,0.24)" })}
          {/* Painted again without shadows so the pieces don't shade each other. */}
          {shape({ backgroundColor: c.sun })}
          <View style={styles.icon}>
            <PenLine size={22} color={c.ink} strokeWidth={2} />
          </View>
          <Animated.View style={[styles.label, words]}>
            <Txt
              variant="strong"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              onLayout={(e) => setLabel(Math.ceil(e.nativeEvent.layout.width))}
              style={{ color: c.ink }}
            >
              Compose
            </Txt>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", right: 16, height: SIZE, transformOrigin: "right center", pointerEvents: "box-none" },
  fill: { width: "100%", height: SIZE },
  through: { pointerEvents: "box-none" },
  cap: { position: "absolute", top: 0, width: SIZE, height: SIZE, borderRadius: CAP },
  middle: { position: "absolute", top: 0, left: CAP, width: BASE, height: SIZE, transformOrigin: "left center" },
  icon: { position: "absolute", left: 17, top: 17 },
  label: { position: "absolute", left: 49, top: 0, height: SIZE, justifyContent: "center", alignItems: "flex-start", width: 220 },
});
