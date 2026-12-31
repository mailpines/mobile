import { Star } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { useTheme } from "@/theme";

const PARTICLES = [0, 1, 2, 3, 4, 5];

function Particle({ index, color }: { index: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, timing.slow);
  }, [t]);
  const angle = (index / PARTICLES.length) * Math.PI * 2 - Math.PI / 2;
  const style = useAnimatedStyle(() => {
    const r = 6 + 14 * t.value;
    return {
      opacity: 1 - t.value,
      transform: [{ translateX: Math.cos(angle) * r }, { translateY: Math.sin(angle) * r }, { scale: 1 - 0.6 * t.value }],
    };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

export function StarButton({ starred, onToggle }: { starred: boolean; onToggle: () => void }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={starred ? "Remove star" : "Add star"}
      accessibilityState={{ selected: starred }}
      style={styles.button}
      onPress={() => {
        haptic.select();
        if (!starred) {
          scale.value = withSequence(withTiming(0.6, { duration: 80 }), withSpring(1, spring.bouncy));
          if (!reduced) setBurst((n) => n + 1);
        } else {
          setBurst(0);
          scale.value = withSequence(withTiming(0.8, { duration: 80 }), withSpring(1, spring.snappy));
        }
        onToggle();
      }}
    >
      {burst > 0 && (
        <View key={burst} style={styles.ring}>
          {PARTICLES.map((i) => (
            <Particle key={i} index={i} color={i % 2 ? c.orange : c.sun} />
          ))}
        </View>
      )}
      <Animated.View style={style}>
        <Star size={19} color={starred ? c.warn : c.faint} fill={starred ? c.sun : "none"} strokeWidth={1.8} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", left: 19.5, top: 19.5, width: 5, height: 5, pointerEvents: "none" },
  dot: { position: "absolute", width: 5, height: 5, borderRadius: 3 },
});
