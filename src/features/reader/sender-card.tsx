import { ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { contactName, fullDate, shortDate } from "@/core/format";
import type { Contact, Message } from "@/core/types";
import { fadeIn, fadeOut, reflow, spring } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

function recipients(to: Contact[], mine: string[]) {
  if (!to.length) return "No recipients";
  const names = to.slice(0, 2).map((c) => (mine.includes(c.email) ? "me" : contactName(c)));
  return `to ${names.join(", ")}${to.length > 2 ? ` and ${to.length - 2} more` : ""}`;
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Txt variant="small" tone="muted" style={styles.label}>
        {label}
      </Txt>
      <Txt variant="small" selectable style={styles.value}>
        {value}
      </Txt>
    </View>
  );
}

const people = (list: Contact[]) => list.map((c) => (c.name ? `${c.name} <${c.email}>` : c.email)).join("\n");

/** Who sent it. Opens downwards to show every address in full. */
export function SenderCard({ message, mine }: { message: Message; mine: string[] }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const from = message.from?.[0];
  const turn = useDerivedValue(() => withSpring(open ? 1 : 0, spring.snappy), [open]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <Animated.View layout={reflow} style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
      <Press
        scaleTo={0.99}
        onPress={() => setOpen(!open)}
        accessibilityLabel={`From ${contactName(from)}, ${recipients(message.to ?? [], mine)}, ${fullDate(message.receivedAt)}`}
        accessibilityHint={open ? "Hides the addresses" : "Shows the addresses"}
        accessibilityState={{ expanded: open }}
        style={styles.head}
      >
        <Avatar name={contactName(from)} seed={from?.email} />
        <View style={styles.names}>
          <Txt variant="strong" numberOfLines={1}>
            {contactName(from)}
          </Txt>
          <Txt variant="small" tone="muted" numberOfLines={1}>
            {recipients(message.to ?? [], mine)}
          </Txt>
        </View>
        <Txt variant="small" tone="muted">
          {shortDate(message.receivedAt)}
        </Txt>
        <Animated.View style={chevron}>
          <ChevronDown size={18} color={c.muted} />
        </Animated.View>
      </Press>
      {open && (
        <Animated.View entering={fadeIn} exiting={fadeOut} style={[styles.details, { borderTopColor: c.line }]}>
          <Line label="From" value={people(message.from ?? [])} />
          <Line label="To" value={people(message.to ?? [])} />
          {!!message.replyTo?.length && <Line label="Reply to" value={people(message.replyTo)} />}
          <Line label="Date" value={fullDate(message.receivedAt)} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  head: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 68 },
  names: { flex: 1, minWidth: 0 },
  details: { borderTopWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.sm },
  line: { flexDirection: "row", gap: space.md },
  label: { width: 68 },
  value: { flex: 1 },
});
