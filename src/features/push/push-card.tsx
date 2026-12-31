import { BellRing } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { usePrefs } from "@/core/prefs";
import { turnOnPush, usePush } from "@/core/push";
import { enter, fadeOut, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Button } from "@/ui/button";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";

/** Rings twice when the card arrives, then rests. */
function Bell({ color }: { color: string }) {
  const turn = useSharedValue(0);
  useEffect(() => {
    const swing = (to: number) => withTiming(to, timing.fast);
    turn.value = withDelay(420, withSequence(swing(14), swing(-12), swing(9), swing(-6), withSpring(0, spring.bouncy)));
  }, [turn]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  return (
    <Animated.View style={[styles.bell, style]}>
      <BellRing size={24} color={color} strokeWidth={2} />
    </Animated.View>
  );
}

/** Offered once, above the inbox, and only when alerts can really be delivered. */
export function PushCard() {
  const { c } = useTheme();
  const offered = usePush((s) => s.status === "off");
  const asked = usePrefs((s) => s.pushAsked);
  const [busy, setBusy] = useState(false);
  if ((!offered || asked) && !busy) return null;

  const accept = async () => {
    setBusy(true);
    try {
      const status = await turnOnPush();
      if (status === "on") {
        haptic.success();
        toast.show("Alerts are on");
      } else if (status === "denied") toast.show("Alerts stay off. You can change this in Settings.");
      else toast.show("Alerts will start as soon as this phone is registered.");
    } catch {
      toast.error("Alerts couldn't be turned on. Try again in Settings.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View entering={enter(2)} exiting={fadeOut} style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <View style={styles.top}>
        <View style={[styles.badge, { backgroundColor: c.sun }]}>
          <Bell color={c.ink} />
        </View>
        <View style={styles.text}>
          <Txt variant="strong">Know when mail arrives</Txt>
          <Txt variant="small" tone="muted">
            Get an alert while MailPines is closed. It never shows who wrote or what they said.
          </Txt>
        </View>
      </View>
      <View style={styles.actions}>
        <Button title="Not now" kind="plain" disabled={busy} onPress={() => usePrefs.getState().set({ pushAsked: true })} style={styles.action} />
        <Button title="Turn on" busy={busy} onPress={() => void accept()} style={styles.action} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg, marginTop: space.sm, padding: space.lg, borderWidth: 1, borderRadius: radius.lg, gap: space.lg },
  top: { flexDirection: "row", gap: space.md },
  badge: { width: 48, height: 48, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  bell: { transformOrigin: "50% 8%" },
  text: { flex: 1, gap: 2 },
  actions: { flexDirection: "row", gap: space.sm },
  action: { flex: 1, minHeight: 46, paddingHorizontal: space.md },
});
