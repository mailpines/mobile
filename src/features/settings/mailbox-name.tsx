import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSession } from "@/core/session";
import { fadeIn, fadeOut } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space, useTheme } from "@/theme";
import { Field } from "@/ui/field";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";

const clean = (text: string) => text.replace(/[\r\n]+/g, " ").slice(0, 80);
const message = (e: unknown) => (e instanceof Error ? e.message : "The name wasn't saved. Please try again.");

/** Sender name of one mailbox, saved when the field is left. */
export function MailboxName({ address, value }: { address: string; value: string }) {
  const { c } = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  /** What still needs saving, so leaving the screen mid-edit loses nothing. */
  const pending = useRef<string | null>(null);

  async function save() {
    const next = pending.current?.trim();
    pending.current = null;
    if (next === undefined) return;
    if (next === value) return setDraft(null);
    setState("saving");
    try {
      await useSession.getState().setDisplayName(address, next);
      haptic.success();
      setState("saved");
    } catch (e) {
      setState("idle");
      toast.error(message(e));
    }
    // Keep anything typed while the request was running.
    if (pending.current === null) setDraft(null);
  }

  const stored = useRef(value);
  useEffect(() => {
    stored.current = value;
  }, [value]);
  useEffect(
    () => () => {
      const next = pending.current?.trim();
      pending.current = null;
      if (next !== undefined && next !== stored.current)
        useSession.getState().setDisplayName(address, next).catch((e) => toast.error(message(e)));
    },
    [address],
  );

  return (
    <View style={styles.box}>
      <Txt variant="small" tone="muted" numberOfLines={1} ellipsizeMode="middle">{address}</Txt>
      <Field
        label="Sender name"
        value={draft ?? value}
        maxLength={80}
        returnKeyType="done"
        onChangeText={(text) => {
          pending.current = clean(text);
          setDraft(pending.current);
          setState("idle");
        }}
        onBlur={save}
      />
      {state !== "idle" && (
        <Animated.View entering={fadeIn} exiting={fadeOut} style={styles.status} accessibilityLiveRegion="polite">
          {state === "saving" && <ActivityIndicator size="small" color={c.muted} />}
          <Txt variant="small" tone={state === "saved" ? "success" : "muted"}>
            {state === "saved" ? "Saved" : "Saving"}
          </Txt>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { padding: space.lg, gap: space.sm },
  status: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
