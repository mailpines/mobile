import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { spring, timing } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Button } from "@/ui/button";
import { Txt } from "@/ui/text";

/** In-app confirmation that rises from the bottom over a fading backdrop. */
export function Confirm({ visible, title, message, action, onConfirm, onCancel, onClosed }: {
  visible: boolean;
  title: string;
  message: string;
  action: string;
  onConfirm: () => void;
  onCancel: () => void;
  /** Runs after the closing animation. */
  onClosed?: () => void;
}) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const p = useSharedValue(0);
  const closed = () => {
    setMounted(false);
    onClosed?.();
  };
  useEffect(() => {
    if (!mounted) return;
    p.value = visible
      ? withSpring(1, spring.gentle)
      : withTiming(0, timing.fast, (done) => {
          if (done) scheduleOnRN(closed);
        });
    // `closed` is read when the dialog starts closing, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mounted, p]);
  const shade = useAnimatedStyle(() => ({ opacity: p.value }));
  const card = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * 48 }, { scale: 0.96 + p.value * 0.04 }],
  }));
  if (!mounted) return null;
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onCancel}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.shade }, shade]}>
        <Pressable accessibilityLabel="Cancel" style={StyleSheet.absoluteFill} onPress={onCancel} />
      </Animated.View>
      <View style={[styles.host, { paddingBottom: bottom + space.lg }]}>
        <Animated.View accessibilityViewIsModal accessibilityRole="alert" style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }, card]}>
          <ScrollView contentContainerStyle={styles.content}>
            <Txt variant="heading" accessibilityRole="header">{title}</Txt>
            <Txt tone="muted">{message}</Txt>
            <Button title={action} kind="danger" onPress={onConfirm} disabled={!visible} style={{ marginTop: space.sm }} />
            <Button title="Cancel" kind="plain" onPress={onCancel} />
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, justifyContent: "flex-end", alignItems: "center", paddingHorizontal: space.lg, paddingTop: space.xxl, pointerEvents: "box-none" },
  card: { width: "100%", maxWidth: 440, maxHeight: "100%", borderRadius: radius.xl, borderWidth: 1 },
  content: { padding: space.xl, gap: space.md },
});
