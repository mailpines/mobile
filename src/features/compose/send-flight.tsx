import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import { ease } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Plane } from "@/ui/plane";

const FOLD = 330;
const FLY = 420;
const PLANE = 112;
/** The artwork's nose sits this far above the horizon. */
const HEADING = 32;
const DOTS = Array.from({ length: 14 }, (_, i) => (i + 1) / 18);

type Size = { width: number; height: number };

/** A curve that leaves to the right, then climbs out of the screen. */
function along(t: number, { width, height }: Size) {
  "worklet";
  const cx = width * 0.46;
  const cy = height * 0.04;
  const ex = width * 0.62;
  const ey = -height * 0.78;
  const u = 1 - t;
  return {
    x: 2 * u * t * cx + t * t * ex,
    y: 2 * u * t * cy + t * t * ey,
    angle: (Math.atan2(2 * u * cy + 2 * t * (ey - cy), 2 * u * cx + 2 * t * (ex - cx)) * 180) / Math.PI,
  };
}

function Dot({ at, fly, size }: { at: number; fly: SharedValue<number>; size: Size }) {
  const { c } = useTheme();
  const point = along(at, size);
  const style = useAnimatedStyle(() => {
    const behind = fly.value - at;
    return { opacity: behind <= 0.03 ? 0 : Math.max(0, 0.55 - behind * 1.3) };
  });
  return (
    <Animated.View
      style={[styles.dot, { backgroundColor: c.text, left: size.width / 2 + point.x, top: size.height / 2 + point.y }, style]}
    />
  );
}

function Flight({ size, subject }: { size: Size; subject: boolean }) {
  const { c } = useTheme();
  const fold = useSharedValue(0);
  const fly = useSharedValue(0);
  useEffect(() => {
    fold.value = withTiming(1, { duration: FOLD, easing: ease.inOut });
    fly.value = withDelay(FOLD, withTiming(1, { duration: FLY, easing: ease.in }));
    const takeOff = setTimeout(haptic.success, FOLD);
    return () => clearTimeout(takeOff);
  }, [fold, fly]);

  const paper = useAnimatedStyle(() => ({
    opacity: interpolate(fold.value, [0, 0.12, 0.7, 0.92], [0, 1, 1, 0], "clamp"),
    transform: [
      { perspective: 900 },
      { scaleX: interpolate(fold.value, [0, 0.45, 1], [1, 0.82, 0.16]) },
      { scaleY: interpolate(fold.value, [0, 0.45, 1], [1, 0.42, 0.08]) },
      { rotateX: `${interpolate(fold.value, [0, 0.5, 1], [0, 52, 12])}deg` },
      { rotate: `${interpolate(fold.value, [0, 0.5, 1], [0, -3, -18])}deg` },
    ],
  }));
  const plane = useAnimatedStyle(() => {
    const p = along(fly.value, size);
    return {
      opacity: interpolate(fold.value, [0.68, 0.9], [0, 1], "clamp"),
      transform: [
        { translateX: p.x },
        { translateY: p.y },
        { rotate: `${(p.angle + HEADING) * Math.min(1, fly.value * 4)}deg` },
        { scale: interpolate(fold.value, [0.68, 1], [0.35, 1], "clamp") * interpolate(fly.value, [0, 1], [1, 0.62]) },
      ],
    };
  });
  return (
    <>
      <Animated.View style={[styles.paper, { backgroundColor: c.surface, borderColor: c.line }, paper]}>
        <View style={[styles.line, { width: subject ? "62%" : "40%", height: 16, backgroundColor: c.text }]} />
        {["92%", "86%", "94%", "58%"].map((w) => (
          <View key={w} style={[styles.line, { width: w as `${number}%`, backgroundColor: c.line }]} />
        ))}
      </Animated.View>
      {DOTS.map((at) => (
        <Dot key={at} at={at} fly={fly} size={size} />
      ))}
      <Animated.View style={[styles.plane, { left: (size.width - PLANE) / 2, top: (size.height - PLANE * 0.8) / 2 }, plane]}>
        <Plane size={PLANE} />
      </Animated.View>
    </>
  );
}

/** The message folds into a paper plane and leaves. 750 ms, then the screen closes. */
export function SendFlight({ subject, onDone }: { subject: boolean; onDone: () => void }) {
  const [size, setSize] = useState<Size | null>(null);
  useEffect(() => {
    const t = setTimeout(onDone, FOLD + FLY);
    return () => clearTimeout(t);
    // The clock starts once; a new callback identity must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.stage]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setSize(e.nativeEvent.layout)}
    >
      {size && <Flight size={size} subject={subject} />}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden" },
  paper: {
    position: "absolute",
    top: space.md,
    bottom: space.md,
    left: space.md,
    right: space.md,
    borderRadius: radius.xl,
    borderWidth: 1,
    padding: space.xl,
    gap: space.lg,
    boxShadow: "0 18px 44px rgba(0,0,0,0.2)",
  },
  line: { height: 10, borderRadius: 5 },
  dot: { position: "absolute", width: 5, height: 5, marginLeft: -2.5, marginTop: -2.5, borderRadius: 3 },
  plane: { position: "absolute" },
});
