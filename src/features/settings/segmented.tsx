import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

const PAD = 4;

/** Options side by side with one thumb gliding between them. */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const { c } = useTheme();
  const [width, setWidth] = useState(0);
  const step = width ? (width - PAD * 2) / options.length : 0;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(0);
  const placed = useRef(0);
  useEffect(() => {
    if (!step) return;
    // A new width (first layout, rotation) places the thumb; a new choice glides it.
    x.value = placed.current === step ? withSpring(index * step, spring.gentle) : index * step;
    placed.current = step;
  }, [index, step, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.bar, { backgroundColor: c.raised }]}
    >
      {!!step && <Animated.View style={[styles.thumb, { width: step, backgroundColor: c.surface, borderColor: c.line }, thumb]} />}
      {options.map((o) => (
        <Press
          key={o.value}
          feedback={false}
          accessibilityRole="radio"
          accessibilityLabel={o.label}
          accessibilityState={{ checked: o.value === value }}
          aria-checked={o.value === value}
          onPress={() => {
            if (o.value === value) return;
            haptic.select();
            onChange(o.value);
          }}
          style={styles.option}
        >
          <Txt variant="label" tone={o.value === value ? "text" : "muted"} numberOfLines={1} adjustsFontSizeToFit>
            {o.label}
          </Txt>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", padding: PAD, borderRadius: radius.md },
  thumb: { position: "absolute", top: PAD, bottom: PAD, left: PAD, borderRadius: radius.sm, borderWidth: 1 },
  option: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
});
