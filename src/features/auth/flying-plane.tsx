import { useEffect } from "react";
import { useWindowDimensions } from "react-native";
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { ease } from "@/motion";
import { Plane } from "@/ui/plane";

const FLIGHT_MS = 1200;
/** Direction the plane's nose points in the artwork, in degrees. */
const HEADING = -30;

/** Swoops in along a curve, then hovers. Tilts in 3D with `tiltX` and `tiltY`. */
export function FlyingPlane({ size, active, tiltX, tiltY }: { size: number; active: boolean; tiltX: SharedValue<number>; tiltY: SharedValue<number> }) {
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const flight = useSharedValue(reduced ? 1 : 0);
  const hover = useSharedValue(0);

  useEffect(() => {
    if (!active || reduced) return;
    const left = flight.value < 1 ? FLIGHT_MS : 0;
    if (left) flight.value = withTiming(1, { duration: FLIGHT_MS, easing: ease.out });
    hover.value = withDelay(left * 0.75, withRepeat(withTiming(1, { duration: 1800, easing: ease.inOut }), -1, true));
    return () => {
      cancelAnimation(flight);
      cancelAnimation(hover);
    };
  }, [active, reduced, flight, hover]);

  const style = useAnimatedStyle(() => {
    // Quadratic curve that ends at rest, travelling the way the nose points.
    const t = flight.value;
    const u = 1 - t;
    const k = width * 0.45;
    const x0 = -width * 0.8;
    const y0 = -40;
    const x1 = -0.87 * k;
    const y1 = 0.5 * k;
    const x = u * u * x0 + 2 * u * t * x1;
    const y = u * u * y0 + 2 * u * t * y1;
    const dx = 2 * u * (x1 - x0) - 2 * t * x1;
    const dy = 2 * u * (y1 - y0) - 2 * t * y1;
    const bank = (Math.atan2(dy, dx) * 180) / Math.PI - HEADING;
    return {
      opacity: Math.min(1, t * 6),
      transform: [
        { perspective: 700 },
        { translateX: x + tiltY.value * 0.6 },
        { translateY: y - tiltX.value * 0.6 - hover.value * 12 },
        { rotateX: `${tiltX.value}deg` },
        { rotateY: `${tiltY.value}deg` },
        { rotate: `${bank - hover.value * 3}deg` },
        { scale: 0.6 + 0.4 * t },
      ],
    };
  });

  return (
    <Animated.View aria-hidden style={style}>
      <Plane size={size} />
    </Animated.View>
  );
}
