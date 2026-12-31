import { ShieldCheck, Scissors, TriangleAlert, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import type { Message } from "@/core/types";
import { enter, fadeIn, fadeOut, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Skeleton } from "@/ui/misc";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { EmailBody } from "./email-body";

function Lines() {
  return (
    <Animated.View exiting={fadeOut} style={styles.lines} accessibilityLabel="Loading message">
      {["92%", "100%", "84%", "96%", "58%"].map((width, i) => (
        <Skeleton key={width} width={width as `${number}%`} delay={i * 90} />
      ))}
    </Animated.View>
  );
}

function Notice({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={fadeIn} style={[styles.notice, { backgroundColor: c.raised }]}>
      <Icon size={17} color={c.muted} />
      <Txt variant="small" tone="muted" style={styles.grow}>
        {text}
      </Txt>
    </Animated.View>
  );
}

/** Two options with a pill that slides to the chosen one. */
function Toggle({ plain, onChange }: { plain: boolean; onChange: (plain: boolean) => void }) {
  const { c } = useTheme();
  const width = useSharedValue(0);
  const at = useDerivedValue(() => withSpring(plain ? 1 : 0, spring.snappy), [plain]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: (at.value * width.value) / 2 }] }));
  return (
    <View
      style={[styles.toggle, { backgroundColor: c.raised }]}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width - 6;
      }}
    >
      <Animated.View style={[styles.pill, { backgroundColor: c.surface }, pill]} />
      {[false, true].map((value) => (
        <Press
          key={String(value)}
          feedback={false}
          accessibilityRole="tab"
          accessibilityState={{ selected: plain === value }}
          hitSlop={4}
          style={styles.option}
          onPress={() => {
            if (plain === value) return;
            haptic.select();
            onChange(value);
          }}
        >
          <Txt variant="label" tone={plain === value ? "text" : "muted"}>
            {value ? "Plain text" : "Formatted"}
          </Txt>
        </Press>
      ))}
    </View>
  );
}

type Props = {
  message: Message;
  mailbox: string;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  onLink: (href: string, text: string) => void;
};

export function MessageBody({ message, mailbox, loading, error, onRetry, onLink }: Props) {
  const { c } = useTheme();
  const [plain, setPlain] = useState(false);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(0);
  const shown = useSharedValue(0);
  const [ready, setReady] = useState(false);
  const appear = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 14 }] }));

  if (message.text === undefined) {
    if (loading || !error) return <Lines />;
    return (
      <View style={styles.all}>
        <Txt tone="muted">{error.message || "Couldn't load this message."}</Txt>
        <Press onPress={onRetry} style={[styles.retry, { backgroundColor: c.raised }]}>
          <Txt variant="strong">Try again</Txt>
        </Press>
      </View>
    );
  }

  const html = message.html?.trim() ? message.html : null;
  const formatted = !!html && !failed && !plain;
  return (
    <View style={styles.all}>
      {!!html && !failed && <Toggle plain={plain} onChange={setPlain} />}
      {failed && <Notice icon={TriangleAlert} text="The formatted view isn't available. This is the plain text." />}
      {formatted && blocked > 0 && <Notice icon={ShieldCheck} text="Remote images are blocked for your privacy." />}
      {formatted ? (
        <Animated.View key="formatted" entering={fadeIn} exiting={fadeOut}>
          {!ready && <Lines />}
          <Animated.View style={appear}>
            <EmailBody
              html={html}
              mailbox={mailbox}
              attachments={message.attachments ?? []}
              onContent={(count) => setBlocked(count)}
              onLink={onLink}
              onFailed={() => setFailed(true)}
              onReady={() => {
                setReady(true);
                shown.value = withTiming(1, timing.base);
              }}
            />
          </Animated.View>
        </Animated.View>
      ) : (
        <Animated.View key="plain" entering={html ? fadeIn : enter(0)} exiting={fadeOut}>
          {message.text?.trim() ? (
            <Txt selectable>{message.text}</Txt>
          ) : (
            <Txt tone="muted">{html ? "This message has no plain text." : "This message is empty."}</Txt>
          )}
        </Animated.View>
      )}
      {message.htmlClipped && <Notice icon={Scissors} text="This message is very large, so only part of it is shown." />}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.md },
  lines: { gap: space.md, paddingVertical: space.sm },
  notice: { flexDirection: "row", alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.md },
  grow: { flex: 1 },
  toggle: { flexDirection: "row", alignSelf: "flex-end", padding: 3, borderRadius: radius.pill, minWidth: 200 },
  pill: { position: "absolute", top: 3, bottom: 3, left: 3, right: "50%", borderRadius: radius.pill },
  option: { flex: 1, minHeight: 38, paddingHorizontal: space.md, alignItems: "center", justifyContent: "center" },
  retry: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: space.lg, borderRadius: radius.pill },
});
