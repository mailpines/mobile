import { CornerDownRight, Lock } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bytes } from "@/core/format";
import { primaryMailboxes, useSession } from "@/core/session";
import type { Address } from "@/core/types";
import { goBack } from "@/features/settings/screen";
import { UnlockForm } from "@/features/settings/unlock-form";
import { enter, reflow, spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

const GAP = space.sm;
const MARK = 36;
type Size = { card: number; head: number };

export default function Mailboxes() {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const workspace = useSession((s) => s.workspace);
  const active = useSession((s) => s.mailbox);
  const unlocked = useSession((s) => s.unlocked);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sizes, setSizes] = useState<Record<string, Partial<Size>>>({});
  // With no workspace (offline) the current mailbox is still worth showing.
  const boxes: Address[] = workspace ? primaryMailboxes(workspace) : active ? [{ address: active, mb: 0 }] : [];

  // The marker sits beside the chosen card. Positions are summed from heights,
  // which also stays right while a form opens above it.
  let top = 0;
  let target: number | null = null;
  for (const box of boxes) {
    const size = sizes[box.address];
    if (!size?.card || !size.head) break;
    if (box.address === active) {
      target = top + (size.head - MARK) / 2;
      break;
    }
    top += size.card + GAP;
  }
  const y = useSharedValue(0);
  const placed = useRef(false);
  useEffect(() => {
    if (target === null) return;
    y.value = placed.current ? withSpring(target, spring.gentle) : target;
    placed.current = true;
  }, [target, y]);
  const mark = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closing.current), []);
  /** Leaves just enough time to see where the choice went. */
  const close = (after: number) => {
    clearTimeout(closing.current);
    closing.current = setTimeout(goBack, reduce ? 0 : after);
  };

  function choose(address: string) {
    haptic.select();
    if (!unlocked.includes(address)) return setExpanded(expanded === address ? null : address);
    setExpanded(null);
    useSession.getState().selectMailbox(address);
    close(220);
  }

  const measure = (address: string, key: keyof Size, value: number) =>
    setSizes((all) => (all[address]?.[key] === value ? all : { ...all, [address]: { ...all[address], [key]: value } }));

  return (
    <ScrollView
      style={{ backgroundColor: c.bg }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xxl }]}
    >
      <Txt variant="title" accessibilityRole="header">Mailboxes</Txt>
      {!boxes.length && <Txt tone="muted">No mailboxes yet. Open MailPines on the web to create one.</Txt>}
      <View style={styles.list}>
        {target !== null && <Animated.View style={[styles.mark, { backgroundColor: c.sun }, mark]} />}
        {boxes.map((box, i) => {
          const open = unlocked.includes(box.address);
          const selected = box.address === active;
          const name = box.displayName?.trim() || box.address.split("@")[0]!;
          const aliases = workspace?.addresses.filter((a) => a.target === box.address) ?? [];
          const used = box.used === undefined ? "" : `${bytes(box.used)} used`;
          return (
            <Animated.View key={box.address} entering={enter(i)} layout={reflow}>
              <View
                onLayout={(e) => measure(box.address, "card", e.nativeEvent.layout.height)}
                style={[styles.card, { backgroundColor: c.surface, borderColor: selected ? c.accent : c.line }]}
              >
                <View onLayout={(e) => measure(box.address, "head", e.nativeEvent.layout.height)}>
                  <Press
                    feedback={false}
                    scaleTo={0.98}
                    onPress={() => choose(box.address)}
                    accessibilityLabel={[name, box.address, used, open ? "" : "Locked"].filter(Boolean).join(", ")}
                    accessibilityState={{ selected, expanded: open ? undefined : expanded === box.address }}
                    style={styles.row}
                  >
                    <Avatar name={name} seed={box.address} />
                    <View style={styles.flex}>
                      <Txt variant="strong" numberOfLines={1}>{name}</Txt>
                      <Txt variant="small" tone="muted" numberOfLines={1} ellipsizeMode="middle">{box.address}</Txt>
                      {!!used && <Txt variant="small" tone="faint">{used}</Txt>}
                    </View>
                    {!open && (
                      <View style={styles.locked}>
                        <Lock size={18} color={c.muted} />
                        <Txt variant="small" tone="muted">Locked</Txt>
                      </View>
                    )}
                  </Press>
                </View>
                {aliases.map((a) => (
                  <View key={a.address} style={styles.alias}>
                    <CornerDownRight size={14} color={c.faint} />
                    <Txt variant="small" tone="muted" numberOfLines={1} ellipsizeMode="middle" style={styles.flex}>
                      {a.address}
                    </Txt>
                  </View>
                ))}
                {expanded === box.address && (
                  <Animated.View entering={enter(0)} style={styles.form}>
                    <Txt variant="small" tone="muted">
                      This mailbox has its own password, kept only in this phone's secure storage.
                    </Txt>
                    <UnlockForm address={box.address} autoFocus lockSize={48} onUnlocked={() => close(320)} />
                  </Animated.View>
                )}
              </View>
            </Animated.View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingTop: space.xl, gap: space.lg, width: "100%", maxWidth: 600, alignSelf: "center" },
  flex: { flex: 1 },
  list: { gap: GAP, paddingLeft: space.md },
  mark: { position: "absolute", left: 0, top: 0, width: 5, height: MARK, borderRadius: radius.pill },
  card: { borderWidth: 1.5, borderRadius: radius.lg, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, minHeight: 72 },
  locked: { alignItems: "center", gap: 2 },
  alias: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: 68, paddingRight: space.md, paddingBottom: space.sm },
  form: { gap: space.md, padding: space.md },
});
