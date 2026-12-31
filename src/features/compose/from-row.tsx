import { ChevronDown } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import type { Address } from "@/core/types";
import { fadeOut, reflow, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { unfold } from "./motion";

const MARK = 22;

function Options({ identities, value, onPick }: { identities: Address[]; value: string; onPick: (address: string) => void }) {
  const { c } = useTheme();
  const y = useSharedValue(0);
  const shown = useSharedValue(0);
  const [rows] = useState(() => new Map<string, number>());
  const place = (address: string, animate: boolean) => {
    const at = rows.get(address);
    if (at === undefined) return;
    y.value = animate ? withSpring(at, spring.gentle) : at;
    shown.value = 1;
  };
  const mark = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: y.value }] }));
  return (
    <Animated.View entering={unfold} exiting={fadeOut} accessibilityRole="radiogroup">
      <Animated.View style={[styles.mark, { backgroundColor: c.sun, pointerEvents: "none" }, mark]} />
      {identities.map((identity) => (
        <View
          key={identity.address}
          onLayout={(e) => {
            const { y: top, height } = e.nativeEvent.layout;
            rows.set(identity.address, top + (height - MARK) / 2);
            if (identity.address === value) place(value, false);
          }}
        >
          <Press
            scaleTo={0.98}
            feedback={false}
            accessibilityRole="radio"
            accessibilityState={{ checked: identity.address === value }}
            accessibilityLabel={identity.address}
            onPress={() => {
              haptic.select();
              place(identity.address, true);
              onPick(identity.address);
            }}
            style={styles.option}
          >
            <Txt variant={identity.address === value ? "strong" : "body"} numberOfLines={1} ellipsizeMode="middle">
              {identity.address}
            </Txt>
          </Press>
        </View>
      ))}
    </Animated.View>
  );
}

export function FromRow({ identities, value, onChange }: { identities: Address[]; value: string; onChange: (address: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const several = identities.length > 1;
  const turn = useDerivedValue(() => withTiming(open ? 1 : 0, timing.fast), [open]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 180}deg` }] }));
  return (
    <Animated.View layout={reflow} style={[styles.box, { borderBottomColor: c.line }]}>
      <Press
        scaleTo={0.99}
        disabled={!several}
        accessibilityRole={several ? "button" : "text"}
        accessibilityLabel={`From ${value}`}
        accessibilityState={{ expanded: several ? open : undefined }}
        onPress={() => setOpen(!open)}
        style={styles.row}
      >
        <Txt tone="muted" style={styles.label}>
          From
        </Txt>
        <Txt numberOfLines={1} ellipsizeMode="middle" style={{ flex: 1 }}>
          {value}
        </Txt>
        {several && (
          <Animated.View style={chevron}>
            <ChevronDown size={18} color={c.muted} />
          </Animated.View>
        )}
      </Press>
      {open && (
        <Options
          identities={identities}
          value={value}
          onPick={onChange}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: { borderBottomWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 50, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: 10 },
  label: { minWidth: 44 },
  option: { minHeight: 46, justifyContent: "center", paddingLeft: space.lg + 44 + space.md, paddingRight: space.lg, paddingVertical: 8 },
  mark: { position: "absolute", top: 0, left: space.lg, width: 5, height: MARK, borderRadius: 3 },
});
