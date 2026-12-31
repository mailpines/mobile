import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { GestureStateManager, useManualGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, makeMutable, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { ease, spring } from "@/motion";
import { useTheme } from "@/theme";

const POOL = 16;
const SIZE = 58;
/** Distance the finger travels between two drops of ink. */
const SPACING = 18;
const TILT = 28;

type Dot = { x: SharedValue<number>; y: SharedValue<number>; life: SharedValue<number> };

/**
 * Watches the finger without claiming the touch, so buttons and scrolling keep working.
 * It drops ink along the path and reports how far to tilt, between -28 and 28 degrees.
 */
export function useInk(enabled: boolean, width: number, height: number) {
  const [pool] = useState<Dot[]>(() => Array.from({ length: POOL }, () => ({ x: makeMutable(0), y: makeMutable(0), life: makeMutable(0) })));
  const next = useSharedValue(0);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const lastX = useSharedValue(0);
  const lastY = useSharedValue(0);
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);

  useEffect(() => () => pool.forEach((d) => cancelAnimation(d.life)), [pool]);

  const stamp = (x: number, y: number) => {
    "worklet";
    const dot = pool[next.value % POOL]!;
    next.value += 1;
    lastX.value = x;
    lastY.value = y;
    dot.x.value = x;
    dot.y.value = y;
    dot.life.value = 1;
    dot.life.value = withTiming(0, { duration: 900, easing: ease.inOut });
  };
  const settle = () => {
    "worklet";
    tiltX.value = withSpring(0, spring.bouncy);
    tiltY.value = withSpring(0, spring.bouncy);
  };
  const clamp = (v: number) => {
    "worklet";
    return Math.max(-TILT, Math.min(TILT, v));
  };

  const gesture = useManualGesture({
    enabled,
    onTouchesDown: (e) => {
      "worklet";
      const t = e.allTouches[0];
      if (!t || e.numberOfTouches > 1) return;
      startX.value = t.x;
      startY.value = t.y;
      stamp(t.x, t.y);
    },
    onTouchesMove: (e) => {
      "worklet";
      const t = e.allTouches[0];
      if (!t) return;
      tiltY.value = withSpring(clamp(((t.x - startX.value) / width) * 70), spring.snappy);
      tiltX.value = withSpring(clamp((-(t.y - startY.value) / height) * 90), spring.snappy);
      if (Math.hypot(t.x - lastX.value, t.y - lastY.value) >= SPACING) stamp(t.x, t.y);
    },
    onTouchesUp: (e) => {
      "worklet";
      if (e.numberOfTouches > 0) return;
      settle();
      GestureStateManager.fail(e.handlerTag);
    },
    onTouchesCancel: (e) => {
      "worklet";
      settle();
      GestureStateManager.fail(e.handlerTag);
    },
  });

  return { gesture, pool, tiltX, tiltY };
}

function Blob({ dot, index }: { dot: Dot; index: number }) {
  const { c } = useTheme();
  const style = useAnimatedStyle(() => ({
    opacity: dot.life.value > 0.02 ? 1 : 0,
    transform: [{ translateX: dot.x.value - SIZE / 2 }, { translateY: dot.y.value - SIZE / 2 }, { rotate: `${index * 47}deg` }, { scale: dot.life.value }],
  }));
  // Uneven corners make each drop look poured rather than drawn with a compass.
  return <Animated.View style={[styles.blob, { backgroundColor: index % 3 === 2 ? c.orange : "#FFFFFF" }, style]} />;
}

/** Put this first in the screen, so the ink runs under the words. */
export function InkLayer({ pool }: { pool: Dot[] }) {
  return (
    <View aria-hidden style={styles.layer}>
      {pool.map((dot, i) => (
        <Blob key={i} dot={dot} index={i} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, overflow: "hidden", pointerEvents: "none" },
  blob: {
    position: "absolute",
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE - 6,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 29,
    borderBottomLeftRadius: 20,
  },
});
