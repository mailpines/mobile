import { Archive, Inbox, PenLine, Send, ShieldAlert, Star, Trash2, type LucideIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeInUp,
  FadeOutDown,
  FadeOutUp,
  LayoutAnimationConfig,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { FOLDERS } from "@/core/format";
import type { FolderRole } from "@/core/types";
import { ease, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { font, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { RIBBON } from "./layout";

const ICONS: Record<FolderRole, LucideIcon> = {
  inbox: Inbox,
  starred: Star,
  sent: Send,
  drafts: PenLine,
  archive: Archive,
  junk: ShieldAlert,
  trash: Trash2,
};
const HEIGHT = 44;
const CAP = HEIGHT / 2;
const BASE = 100;
const GAP = 4;

/** A number that rolls up when it grows and down when it shrinks. */
function Count({ value, color }: { value: number; color: string }) {
  const [was, setWas] = useState({ value, up: true });
  if (was.value !== value) setWas({ value, up: value > was.value });
  const up = was.value === value ? was.up : value > was.value;
  return (
    <View style={styles.count}>
      <LayoutAnimationConfig skipEntering>
        <Animated.View
          key={value}
          entering={(up ? FadeInDown : FadeInUp).duration(timing.base.duration).easing(ease.out)}
          exiting={(up ? FadeOutUp : FadeOutDown).duration(timing.fast.duration)}
        >
          <Txt variant="small" maxFontSizeMultiplier={1.4} style={{ color, fontFamily: font.bold }}>
            {value > 999 ? "999+" : value}
          </Txt>
        </Animated.View>
      </LayoutAnimationConfig>
    </View>
  );
}

type PillProps = {
  role: FolderRole;
  label: string;
  count: number;
  active: boolean;
  onPress: (role: FolderRole) => void;
  onMeasure: (role: FolderRole, width: number) => void;
};

function Pill({ role, label, count, active, onPress, onMeasure }: PillProps) {
  const { c } = useTheme();
  const Icon = ICONS[role];
  const on = useDerivedValue(() => withTiming(active ? 1 : 0, timing.base), [active]);
  const rest = useAnimatedStyle(() => ({ opacity: 1 - on.value }));
  const lit = useAnimatedStyle(() => ({ opacity: on.value }));
  const face = (color: string) => (
    <>
      <Icon size={17} color={color} strokeWidth={2} />
      <Txt variant="label" numberOfLines={1} style={{ color }}>
        {label}
      </Txt>
      {count > 0 && <Count value={count} color={color} />}
    </>
  );
  return (
    <View onLayout={(e) => onMeasure(role, e.nativeEvent.layout.width)}>
      <Press
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={count > 0 ? `${label}, ${count} unread` : label}
        feedback={false}
        onPress={() => onPress(role)}
      >
        <Animated.View style={[styles.pill, rest]}>{face(c.muted)}</Animated.View>
        {/* The same face in ink, faded in as the sun arrives behind it. */}
        <Animated.View style={[styles.pill, styles.over, lit]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {face(c.ink)}
        </Animated.View>
      </Press>
    </View>
  );
}

type Props = { folder: FolderRole; counts: Partial<Record<string, number>>; onSelect: (folder: FolderRole) => void };

export function FolderRibbon({ folder, counts, onSelect }: Props) {
  const { c } = useTheme();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const widths = useRef<Partial<Record<FolderRole, number>>>({});
  const active = useRef(folder);
  const placed = useRef(false);
  const x = useSharedValue(0);
  const width = useSharedValue(HEIGHT);
  const shown = useSharedValue(0);

  /** Added up from widths: a pill that only moves does not report a new layout on every platform. */
  const locate = useCallback((role: FolderRole) => {
    let left = 0;
    for (const f of FOLDERS) {
      const w = widths.current[f.role];
      if (w === undefined) return null;
      if (f.role === role) return { x: left, width: w };
      left += w + GAP;
    }
    return null;
  }, []);

  const place = useCallback(() => {
    const box = locate(active.current);
    if (!box) return;
    // The first position appears where it belongs; later ones glide.
    x.value = placed.current ? withSpring(box.x, spring.gentle) : box.x;
    width.value = placed.current ? withSpring(box.width, spring.gentle) : box.width;
    shown.value = 1;
    placed.current = true;
  }, [locate, x, width, shown]);

  useEffect(() => {
    active.current = folder;
    place();
    const box = locate(folder);
    if (box) scroller.current?.scrollTo({ x: Math.max(0, box.x - 48), animated: true });
  }, [folder, locate, place]);

  const onMeasure = useCallback(
    (role: FolderRole, w: number) => {
      widths.current[role] = w;
      place();
    },
    [place],
  );
  const select = useCallback(
    (role: FolderRole) => {
      if (role !== active.current) haptic.select();
      onSelect(role);
    },
    [onSelect],
  );

  const start = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value }] }));
  const middle = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateX: x.value + CAP - 1 }, { scaleX: Math.max(0, width.value - HEIGHT + 2) / BASE }],
  }));
  const end = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateX: x.value + width.value - HEIGHT }] }));

  return (
    <View style={styles.ribbon}>
      <ScrollView ref={scroller} horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist">
        <View style={styles.pills}>
          <Animated.View style={[styles.cap, { backgroundColor: c.sun }, start]} />
          <Animated.View style={[styles.middle, { backgroundColor: c.sun }, middle]} />
          <Animated.View style={[styles.cap, { backgroundColor: c.sun }, end]} />
          {FOLDERS.map((f) => (
            <Pill
              key={f.role}
              role={f.role}
              label={f.label}
              count={f.role === "starred" ? 0 : (counts[f.role] ?? 0)}
              active={f.role === folder}
              onPress={select}
              onMeasure={onMeasure}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  ribbon: { height: RIBBON, justifyContent: "center" },
  // No padding here: the indicator starts from the same edge as the first pill.
  pills: { flexDirection: "row", gap: GAP, marginHorizontal: 12 },
  pill: { height: HEIGHT, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 14 },
  over: { position: "absolute", left: 0, right: 0, top: 0 },
  count: { minWidth: 12, overflow: "hidden", justifyContent: "center" },
  cap: { position: "absolute", left: 0, top: 0, width: HEIGHT, height: HEIGHT, borderRadius: CAP },
  middle: { position: "absolute", left: 0, top: 0, width: BASE, height: HEIGHT, transformOrigin: "left center" },
});
