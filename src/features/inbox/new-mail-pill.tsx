import { ArrowUp } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { ease, timing } from "@/motion";
import { radius, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

export function NewMailPill({ top, onPress }: { top: number; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.host, { top }]}>
      <Animated.View
        accessibilityLiveRegion="polite"
        entering={FadeInUp.duration(timing.base.duration).easing(ease.out)}
        exiting={FadeOutUp.duration(timing.fast.duration)}
      >
        <Press accessibilityLabel="New mail. Scroll to top" onPress={onPress} style={[styles.pill, { backgroundColor: c.primary }]}>
          <ArrowUp size={16} color={c.onPrimary} strokeWidth={2.4} />
          <Txt variant="label" style={{ color: c.onPrimary }}>
            New mail
          </Txt>
        </Press>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 0, right: 0, alignItems: "center", pointerEvents: "box-none" },
  pill: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    boxShadow: "0 6px 18px rgba(0,0,0,0.22)",
  },
});
