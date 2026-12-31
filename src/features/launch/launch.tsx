import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  cancelAnimation,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { ease } from "@/motion";
import { useTheme } from "@/theme";
import { Pine } from "@/ui/pine";

/** `revealed` turns true when the app starts to show, so first screens can time their entrance. */
export const useLaunch = create<{ revealed: boolean }>()(() => ({ revealed: false }));

/** Draws the pine at the same size as the native splash image (160pt wide). */
export const SPLASH_PINE = 141;
/** Radius of the hole before it starts to open. */
const HOLE = 40;

/**
 * Continues the native splash: the pine folds in, grows tier by tier,
 * then you fly through it as a round window opens onto the app.
 */
export function Launch({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const { c } = useTheme();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [grown, setGrown] = useState(false);
  const grow = useSharedValue(1);
  const open = useSharedValue(0);
  const fade = useSharedValue(1);

  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    let alive = true;
    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => {
        if (!alive) return;
        if (reduced) return setGrown(true);
        grow.value = withSequence(
          withTiming(0, { duration: 160, easing: ease.in }),
          withTiming(1, { duration: 700, easing: ease.inOut }, () => {
            scheduleOnRN(setGrown, true);
          }),
        );
      });
    return () => {
      alive = false;
      cancelAnimation(grow);
    };
  }, [grow, reduced]);

  const revealing = grown && ready;
  useEffect(() => {
    if (!revealing) return;
    useLaunch.setState({ revealed: true });
    const finish = () => done.current();
    const end = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(finish);
    };
    if (reduced) fade.value = withTiming(0, { duration: 220, easing: ease.out, reduceMotion: ReduceMotion.Never }, end);
    else open.value = withTiming(1, { duration: 450, easing: ease.inOut }, end);
  }, [revealing, reduced, fade, open]);

  // The ring is as thick as half the screen diagonal, so its outer edge never shows.
  const thick = Math.ceil((Math.hypot(width, height) / 2) * 1.15);
  const outer = (thick + HOLE) * 2;

  const root = useAnimatedStyle(() => ({ opacity: fade.value }));
  const ring = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (thick / HOLE - 1) * open.value }] }));
  const plug = useAnimatedStyle(() => ({ opacity: interpolate(open.value, [0, 0.25], [1, 0], "clamp") }));
  const pine = useAnimatedStyle(() => ({
    opacity: interpolate(open.value, [0, 0.4], [1, 0], "clamp"),
    transform: [{ scale: interpolate(open.value, [0, 0.55], [1, 2.2], "clamp") }],
  }));

  return (
    <Animated.View
      accessible
      accessibilityLabel="MailPines is opening"
      style={[styles.fill, { pointerEvents: revealing ? "none" : "auto" }, root]}
    >
      <Animated.View
        style={[{ width: outer, height: outer, borderRadius: outer / 2, borderWidth: thick, borderColor: c.sun }, styles.centre, ring]}
      >
        <Animated.View
          style={[{ position: "absolute", width: HOLE * 2 + 3, height: HOLE * 2 + 3, borderRadius: HOLE + 2, backgroundColor: c.sun }, plug]}
        />
      </Animated.View>
      <View style={styles.over}>
        <Animated.View style={pine}>
          <Pine size={SPLASH_PINE} grow={grow} />
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", overflow: "hidden", zIndex: 100 },
  centre: { alignItems: "center", justifyContent: "center" },
  over: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
});
