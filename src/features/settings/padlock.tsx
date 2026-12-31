import { StyleSheet, View } from "react-native";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { useTheme } from "@/theme";

const W = 64;
const H = 80;
/** Room above the shackle so it can lift without being clipped. */
const TOP = 12;

/** `open` 0 is shut; 1 has the shackle lifted and swung aside. */
export function Padlock({ open, size = 72 }: { open: SharedValue<number>; size?: number }) {
  const { c } = useTheme();
  const k = size / W;
  const shackle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(open.value, [0, 0.5], [0, -8 * k], "clamp") },
      { rotate: `${interpolate(open.value, [0.4, 1], [0, 26], "clamp")}deg` },
    ],
  }));
  const box = { width: size, height: H * k };
  const view = `0 ${-TOP} ${W} ${H}`;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={box}>
      {/* It turns around the top of its right leg, where it stays in the body. */}
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${46 * k}px ${(32 + TOP) * k}px` }, shackle]}>
        <Svg {...box} viewBox={view}>
          <Path d="M18 34V22a14 14 0 0 1 28 0v20" fill="none" stroke={c.muted} strokeWidth={7} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Svg {...box} viewBox={view} style={StyleSheet.absoluteFill}>
        <Rect x={9} y={32} width={46} height={35} rx={11} fill={c.sun} />
        <Circle cx={32} cy={47} r={5} fill={c.ink} />
        <Path d="M32 49v8" stroke={c.ink} strokeWidth={4.5} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
