import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { ApiError } from "@/core/backend";
import { useSession } from "@/core/session";
import { spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space } from "@/theme";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Txt } from "@/ui/text";
import { Padlock } from "./padlock";

/** Padlock, password and button for one mailbox. Used by the panel and the sheet. */
export function UnlockForm({ address, autoFocus, lockSize, onUnlocked }: {
  address: string;
  autoFocus?: boolean;
  lockSize?: number;
  /** Only called while the form is still on screen. */
  onUnlocked?: () => void;
}) {
  const demo = useSession((s) => s.mode === "demo");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const mounted = useRef(true);
  const open = useSharedValue(0);
  const x = useSharedValue(0);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const shake = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  function fail(message: string) {
    const beat = { ...timing.fast, duration: 55 };
    open.value = withSpring(0, spring.snappy);
    x.value = withSequence(withTiming(-10, beat), withTiming(10, beat), withTiming(-7, beat), withTiming(7, beat), withSpring(0, spring.snappy));
    haptic.error();
    setError(message);
  }

  async function submit() {
    if (working.current) return;
    if (!password) return fail("Enter the mailbox password.");
    working.current = true;
    setBusy(true);
    setError(null);
    // The inbox may take over the moment the server agrees, so opening starts now
    // and nobody waits for it.
    open.value = withTiming(0.82, timing.slow);
    try {
      await useSession.getState().unlock(address, password);
      haptic.success();
      open.value = withSpring(1, spring.bouncy);
      if (mounted.current) onUnlocked?.();
    } catch (e) {
      // A 401 can also mean the workspace session ended; refresh sorts that out.
      if (e instanceof ApiError && e.status === 401) useSession.getState().refresh().catch(() => {});
      fail(e instanceof Error ? e.message : "That didn't work. Please try again.");
      working.current = false;
      setBusy(false);
    }
  }

  return (
    <Animated.View style={[styles.form, shake]}>
      <View style={styles.lock}>
        <Padlock open={open} size={lockSize} />
      </View>
      <Field
        label="Mailbox password"
        secure
        autoFocus={autoFocus}
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(null);
        }}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        submitBehavior="submit"
        onSubmitEditing={submit}
      />
      <Button title="Open inbox" busy={busy} onPress={submit} />
      {demo && (
        <Txt variant="small" tone="muted" style={styles.center}>
          This is the demo. Any password opens it, and nothing is saved.
        </Txt>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  form: { alignSelf: "stretch", gap: space.md },
  lock: { alignSelf: "center" },
  center: { textAlign: "center" },
});
