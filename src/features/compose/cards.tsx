import { ChevronDown, Paperclip, X } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { SlideInRight, useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";
import { bytes, contactName, fullDate } from "@/core/format";
import type { Message, OutgoingFile } from "@/core/types";
import { ease, fadeIn, fadeOut, reflow, timing } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { IconButton } from "@/ui/button";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

/** The message being answered, folded to two lines until asked for. */
export function QuoteCard({ message }: { message: Message }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const turn = useDerivedValue(() => withTiming(open ? 1 : 0, timing.fast), [open]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  const who = contactName(message.from?.[0]);
  return (
    <Animated.View layout={reflow} style={[styles.card, { backgroundColor: c.raised }]}>
      <Press
        scaleTo={0.99}
        accessibilityLabel={`Message from ${who}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.head}
      >
        <View style={{ flex: 1 }}>
          <Txt variant="label" numberOfLines={1}>
            {who}
          </Txt>
          <Txt variant="small" tone="muted" numberOfLines={1}>
            {fullDate(message.receivedAt)}
          </Txt>
        </View>
        <Animated.View style={chevron}>
          <ChevronDown size={18} color={c.muted} />
        </Animated.View>
      </Press>
      {open ? (
        <Animated.View key="full" entering={fadeIn}>
          <ScrollView style={styles.full} nestedScrollEnabled>
            <Txt variant="small" selectable>
              {message.text || message.preview}
            </Txt>
          </ScrollView>
        </Animated.View>
      ) : (
        <Txt variant="small" tone="muted" numberOfLines={2} style={styles.preview}>
          {message.preview}
        </Txt>
      )}
    </Animated.View>
  );
}

export function AttachmentCard({ file, onRemove }: { file: OutgoingFile; onRemove: () => void }) {
  const { c } = useTheme();
  return (
    <Animated.View
      entering={SlideInRight.duration(timing.base.duration).easing(ease.out)}
      exiting={fadeOut}
      layout={reflow}
      style={[styles.card, styles.file, { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1 }]}
    >
      <Paperclip size={20} color={c.muted} />
      <View style={{ flex: 1 }}>
        <Txt variant="label" numberOfLines={1} ellipsizeMode="middle">
          {file.name}
        </Txt>
        <Txt variant="small" tone="muted">
          {bytes(file.size)}
        </Txt>
      </View>
      <IconButton icon={X} label={`Remove ${file.name}`} onPress={onRemove} color={c.muted} size={18} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: space.lg, marginTop: space.md, borderRadius: radius.md, overflow: "hidden" },
  head: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, paddingTop: 8 },
  preview: { paddingHorizontal: space.md, paddingBottom: space.md },
  full: { maxHeight: 160, paddingHorizontal: space.md, marginVertical: space.sm },
  file: { flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.md, paddingVertical: 6 },
});
