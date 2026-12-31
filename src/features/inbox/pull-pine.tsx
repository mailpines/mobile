import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { ease, timing } from "@/motion";
import { useTheme } from "@/theme";
import { Pine } from "@/ui/pine";

/** How far to pull before letting go refreshes. */
export const ARM = 84;
/** Room held open for the pine while refreshing. */
export const HOLD = 64;

type Props = {
  top: number;
  scrollY: SharedValue<number>;
  hold: SharedValue<number>;
  grow: SharedValue<number>;
  refreshing: boolean;
};

/** Sits behind the list and shows in the gap an overscroll opens. */
export function PullPine({ top, scrollY, hold, grow, refreshing }: Props) {
  const { isDark } = useTheme();
  const reduced = useReducedMotion();
  const sway = useSharedValue(0);
  useEffect(() => {
    if (refreshing && !reduced) {
      const to = (deg: number) => withTiming(deg, { duration: 420, easing: ease.inOut });
      sway.value = withSequence(to(-7), withRepeat(withSequence(to(7), to(-7)), -1));
    } else {
      cancelAnimation(sway);
      sway.value = withTiming(0, timing.fast);
    }
  }, [refreshing, reduced, sway]);
  const style = useAnimatedStyle(() => {
    const gap = Math.max(-scrollY.value, hold.value, 0);
    const p = Math.min(1, gap / HOLD);
    return {
      opacity: Math.min(1, gap / 32),
      transform: [{ scale: 0.6 + 0.4 * p }, { rotate: `${sway.value}deg` }],
    };
  });
  return (
    <View
      style={[styles.host, { top }]}
      accessibilityElementsHidden={!refreshing}
      accessibilityLabel={refreshing ? "Checking for mail" : undefined}
    >
      <Animated.View style={[styles.pine, style]}>
        <Pine size={52} grow={grow} light={isDark} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, height: HOLD, alignItems: "center", justifyContent: "center", pointerEvents: "none" },
  pine: { transformOrigin: "center bottom" },
});
