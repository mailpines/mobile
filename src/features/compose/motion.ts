import { useCallback } from "react";
import { FadeInDown, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from "react-native-reanimated";
import { spring, timing, shortRise } from "@/motion";

/** One horizontal shake, for the field or chip that is at fault. */
export function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = useCallback(() => {
    const step = { duration: timing.fast.duration / 3 };
    x.value = withSequence(withTiming(-9, step), withTiming(8, step), withTiming(-5, step), withSpring(0, spring.bouncy));
  }, [x]);
  return [style, shake] as const;
}

/** A chip landing. */
export const pop = ZoomIn.springify()
  .damping(spring.bouncy.damping)
  .stiffness(spring.bouncy.stiffness)
  .mass(spring.bouncy.mass);

/** A panel opening below the control that owns it. */
export const unfold = shortRise(
  FadeInDown.springify().damping(spring.gentle.damping).stiffness(spring.gentle.stiffness).mass(spring.gentle.mass),
  -10,
);
