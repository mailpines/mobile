import { router } from "expo-router";
import { ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ScrollViewProps } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { enter } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { IconButton } from "@/ui/button";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

/** Back to where the person came from, or the inbox after a cold deep link. */
export function goBack() {
  Keyboard.dismiss();
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** Every sub-screen: a back button, a Tight title and a scrolling body. */
export function Screen({ title, children, refreshControl }: {
  title: string;
  children: ReactNode;
  refreshControl?: ScrollViewProps["refreshControl"];
}) {
  const { c } = useTheme();
  const { top, bottom, left, right } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      enabled={Platform.OS === "android"}
      style={[styles.screen, { backgroundColor: c.bg, paddingTop: top, paddingLeft: left, paddingRight: right }]}
    >
      <View style={[styles.column, styles.header]}>
        <IconButton icon={ChevronLeft} label="Back" size={26} onPress={goBack} />
        <Txt variant="title" accessibilityRole="header" numberOfLines={2} style={styles.flex}>
          {title}
        </Txt>
      </View>
      <ScrollView
        refreshControl={refreshControl}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.column, styles.body, { paddingBottom: bottom + space.xxl }]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A titled card. `index` staggers its entrance. */
export function Group({ title, index = 0, children }: { title?: string; index?: number; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Animated.View entering={enter(index)} style={styles.group}>
      {!!title && (
        <Txt variant="label" tone="muted" accessibilityRole="header" style={styles.groupTitle}>
          {title}
        </Txt>
      )}
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>{children}</View>
    </Animated.View>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={[styles.divider, { backgroundColor: c.line }]} />;
}

/** One line in a card. With `onPress` it is a button; `trailing` replaces the chevron. */
export function Row({ icon: Icon, title, detail, onPress, trailing, danger }: {
  icon?: LucideIcon;
  title: string;
  detail?: string;
  onPress?: () => void;
  trailing?: ReactNode;
  danger?: boolean;
}) {
  const { c } = useTheme();
  const body = (
    <>
      {Icon && <Icon size={21} color={danger ? c.danger : c.muted} strokeWidth={1.8} />}
      <View style={styles.flex}>
        <Txt variant="strong" tone={danger ? "danger" : "text"}>{title}</Txt>
        {!!detail && <Txt variant="small" tone="muted">{detail}</Txt>}
      </View>
      {trailing ?? (onPress && !danger && <ChevronRight size={19} color={c.faint} />)}
    </>
  );
  return onPress ? (
    <Press onPress={onPress} scaleTo={0.98} accessibilityLabel={detail ? `${title}. ${detail}` : title} style={styles.row}>
      {body}
    </Press>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  column: { width: "100%", maxWidth: 600, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, paddingVertical: space.sm },
  body: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xl },
  group: { gap: space.sm },
  groupTitle: { marginLeft: space.xs },
  card: { borderRadius: radius.lg, borderWidth: 1, overflow: "hidden" },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: space.lg },
  row: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
});
