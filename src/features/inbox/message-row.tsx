import { Paperclip } from "lucide-react-native";
import { memo, useEffect } from "react";
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { contactName, folderLabel, shortDate } from "@/core/format";
import type { Message } from "@/core/types";
import { spring } from "@/motion";
import { font, radius, useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { Txt } from "@/ui/text";
import { StarButton } from "./star-button";

export type RowAction = { name: string; label: string };

type Props = {
  message: Message;
  /** Sent and drafts show who the mail is going to. */
  outgoing: boolean;
  onOpen: (message: Message) => void;
  onPressIn: (id: string) => void;
  onStar: (message: Message) => void;
  actions?: RowAction[];
  onAction?: (name: string, message: Message) => void;
  /** Folder shown next to search results. */
  tag?: string;
  /** Words to emphasise in the subject. */
  highlight?: string;
};

/** Splits the subject around the searched words; odd parts are matches. */
function matches(text: string, query: string): string[] {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [text];
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return text.split(new RegExp(`(${escaped.join("|")})`, "gi"));
}

function UnreadDot({ unread, color }: { unread: boolean; color: string }) {
  const s = useSharedValue(unread ? 1 : 0);
  useEffect(() => {
    s.value = withSpring(unread ? 1 : 0, spring.snappy);
  }, [unread, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: Math.max(0, s.value) }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

export const MessageRow = memo(function MessageRow({
  message,
  outgoing,
  onOpen,
  onPressIn,
  onStar,
  actions,
  onAction,
  tag,
  highlight,
}: Props) {
  const { c } = useTheme();
  const unread = !message.keywords.$seen;
  const starred = !!message.keywords.$flagged;
  const contact = outgoing ? message.to[0] : message.from[0];
  const name = outgoing && !contact ? "No recipient" : contactName(contact);
  const subject = message.subject || "(no subject)";
  const date = shortDate(message.receivedAt);
  const preview = message.preview.replace(/\s+/g, " ").trim();
  const spoken = [
    unread ? "Unread" : "",
    `${outgoing ? "To" : "From"} ${name}`,
    subject,
    preview,
    date,
    tag ? folderLabel(tag) : "",
    starred ? "Starred" : "",
    message.hasAttachment ? "Has attachment" : "",
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <View style={{ backgroundColor: c.bg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityActions={actions}
        onAccessibilityAction={(e: AccessibilityActionEvent) => onAction?.(e.nativeEvent.actionName, message)}
        onPressIn={() => onPressIn(message.id)}
        onPress={() => onOpen(message)}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.pressed }]}
      >
        <View>
          <Avatar name={name} seed={contact?.email} />
          <UnreadDot unread={unread} color={c.orange} />
        </View>
        <View style={styles.text}>
          <View style={styles.line}>
            <Txt numberOfLines={1} style={[styles.grow, { fontFamily: unread ? font.bold : font.medium }]}>
              {name}
            </Txt>
            <Txt variant="small" tone={unread ? "text" : "muted"} numberOfLines={1} style={unread && { fontFamily: font.semibold }}>
              {date}
            </Txt>
          </View>
          <View style={[styles.line, { gap: 5 }]}>
            {message.hasAttachment && <Paperclip size={14} color={c.muted} />}
            <Txt variant="label" numberOfLines={1} style={[styles.grow, unread && { fontFamily: font.bold }]}>
              {highlight
                ? matches(subject, highlight).map((part, i) =>
                    i % 2 ? (
                      <Txt key={i} variant="label" style={{ fontFamily: font.bold, backgroundColor: c.warnBg, color: c.warn }}>
                        {part}
                      </Txt>
                    ) : (
                      part
                    ),
                  )
                : subject}
            </Txt>
          </View>
          <View style={[styles.line, styles.last]}>
            {tag && (
              <View style={[styles.tag, { backgroundColor: c.raised }]}>
                <Txt variant="small" tone="muted" numberOfLines={1}>
                  {folderLabel(tag)}
                </Txt>
              </View>
            )}
            <Txt variant="small" tone="muted" numberOfLines={1} style={styles.grow}>
              {preview}
            </Txt>
          </View>
        </View>
      </Pressable>
      {/* A sibling, not a child: buttons must not nest. */}
      <View style={styles.star}>
        <StarButton starred={starred} onToggle={() => onStar(message)} />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 84 },
  dot: { position: "absolute", top: -3, right: -3, width: 12, height: 12, borderRadius: 6 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  last: { paddingRight: 34 },
  grow: { flex: 1 },
  tag: { paddingHorizontal: 8, borderRadius: radius.sm, maxWidth: 110 },
  star: { position: "absolute", right: 4, bottom: 2 },
});
