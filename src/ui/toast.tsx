import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeOutDown, SlideInDown, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { ease, spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, useTheme } from "@/theme";
import { Press } from "./press";
import { Txt } from "./text";

type Item = { id: number; text: string; error?: boolean; action?: string; onAction?: () => void };
const useToasts = create<{ item: Item | null }>()(() => ({ item: null }));
let next = 0;
const put = (item: Omit<Item, "id">) => useToasts.setState({ item: { id: ++next, ...item } });

export const toast = {
  show: (text: string, extra: { action?: string; onAction?: () => void } = {}) => put({ text, ...extra }),
  error: (text: string) => {
    haptic.error();
    put({ text, error: true });
  },
  hide: () => useToasts.setState({ item: null }),
};

function Card({ item }: { item: Item }) {
  const { c, isDark } = useTheme();
  const y = useSharedValue(0);
  useEffect(() => {
    const t = setTimeout(toast.hide, item.action ? 5000 : 3200);
    return () => clearTimeout(t);
  }, [item]);
  const drag = Gesture.Pan()
    .onUpdate((e) => {
      y.value = e.translationY > 0 ? e.translationY : e.translationY / 5;
    })
    .onEnd((e) => {
      if (e.translationY > 28 || e.velocityY > 500) {
        y.value = withTiming(160, { duration: 180 });
        scheduleOnRN(toast.hide);
      } else y.value = withSpring(0, spring.snappy);
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const bg = item.error ? c.danger : isDark ? c.text : c.ink;
  const fg = isDark ? c.ink : "#FFFFFF";
  return (
    <GestureDetector gesture={drag}>
      <Animated.View entering={SlideInDown.duration(340).easing(ease.out)} exiting={FadeOutDown.duration(160)}>
        <Animated.View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.card, { backgroundColor: bg }, style]}>
          <Txt variant="label" style={{ color: fg, flex: 1 }}>
            {item.text}
          </Txt>
          {item.action && (
            <Press
              hitSlop={12}
              onPress={() => {
                item.onAction?.();
                toast.hide();
              }}
            >
              <Txt variant="strong" style={{ color: isDark ? "#7A5F00" : c.sun }}>
                {item.action}
              </Txt>
            </Press>
          )}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

/** Mounted once in the root layout. `raised` moves it above the outbox bar. */
export function ToastHost({ raised = false }: { raised?: boolean }) {
  const item = useToasts((s) => s.item);
  const { bottom } = useSafeAreaInsets();
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: withSpring(raised ? -76 : 0, spring.gentle) }] }), [raised]);
  return (
    <Animated.View style={[styles.host, { bottom: bottom + 88, pointerEvents: "box-none" }, lift]}>
      {item && <Card key={item.id} item={item} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  card: {
    width: "100%",
    maxWidth: 460,
    minHeight: 52,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderRadius: radius.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    boxShadow: "0 12px 32px rgba(0,0,0,0.28)",
  },
});
