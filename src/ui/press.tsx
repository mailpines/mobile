import type { ReactNode } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { spring } from "@/motion";
import { haptic } from "@/motion/haptics";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
type Props = Omit<PressableProps, "style" | "children"> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far it sinks when pressed. */
  scaleTo?: number;
  feedback?: boolean;
};

/** Every tappable surface that isn't a list row. */
export function Press({ style, children, scaleTo = 0.96, feedback = true, onPressIn, onPressOut, onPress, ...props }: Props) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={(e) => {
        scale.value = withSpring(scaleTo, spring.snappy);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, spring.bouncy);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback) haptic.tap();
        onPress?.(e);
      }}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
