import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ease, timing } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Txt } from "@/ui/text";

/** A question asked from the bottom of the screen. Tapping outside keeps writing. */
export function Sheet({ title, text, onClose, children }: { title: string; text?: string; onClose: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <Animated.View
        entering={FadeIn.duration(timing.base.duration)}
        exiting={FadeOut.duration(timing.fast.duration)}
        style={[StyleSheet.absoluteFill, { backgroundColor: c.shade }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Keep writing" />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(timing.base.duration).easing(ease.out)}
        exiting={SlideOutDown.duration(timing.fast.duration).easing(ease.in)}
        style={[styles.panel, { backgroundColor: c.surface, paddingBottom: bottom + space.lg }]}
      >
        <Txt variant="heading" accessibilityRole="header">
          {title}
        </Txt>
        {!!text && (
          <Txt tone="muted" accessibilityLiveRegion="polite">
            {text}
          </Txt>
        )}
        <View style={styles.actions}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    bottom: 0,
    alignSelf: "center",
    width: "100%",
    maxWidth: 560,
    padding: space.xl,
    gap: space.sm,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  actions: { gap: space.sm, marginTop: space.md },
});
