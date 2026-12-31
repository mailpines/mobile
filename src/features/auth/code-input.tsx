import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { ease, spring, timing } from "@/motion";
import { radius, useTheme } from "@/theme";
import { Txt } from "@/ui/text";

export const CODE_LENGTH = 6;

function Caret() {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    o.value = withRepeat(withTiming(0, { duration: 520, easing: ease.inOut }), -1, true);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.caret, { backgroundColor: c.text }, style]} />;
}

function Cell({ digit, active, error }: { digit: string; active: boolean; error: boolean }) {
  const { c } = useTheme();
  const pop = useSharedValue(1);
  const lift = useSharedValue(0);
  useEffect(() => {
    if (digit) pop.value = withSequence(withTiming(0.5, { duration: 0 }), withSpring(1, spring.bouncy));
  }, [digit, pop]);
  useEffect(() => {
    lift.value = withTiming(active ? 1 : 0, timing.fast);
  }, [active, lift]);
  const box = useAnimatedStyle(() => ({ transform: [{ translateY: -4 * lift.value }] }));
  const glyph = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Animated.View style={[styles.cell, { backgroundColor: c.surface, borderColor: error ? c.danger : active ? c.accent : c.line }, box]}>
      {digit ? (
        <Animated.View style={glyph}>
          <Txt variant="heading" maxFontSizeMultiplier={1.3} style={styles.digit}>
            {digit}
          </Txt>
        </Animated.View>
      ) : (
        active && <Caret />
      )}
    </Animated.View>
  );
}

/** Six cells drawn over one real input, so paste and one-time code autofill work. */
export function CodeInput({ value, error, onChange }: { value: string; error: boolean; onChange: (digits: string) => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View>
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.row}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => (
          <Cell key={i} digit={value[i] ?? ""} active={focused && i === Math.min(value.length, CODE_LENGTH - 1)} error={error} />
        ))}
      </View>
      <TextInput
        autoFocus
        accessibilityLabel="Six digit code"
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, "").slice(0, CODE_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        caretHidden
        selectionColor="transparent"
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", gap: 8, paddingTop: 4 },
  cell: { flex: 1, maxWidth: 58, height: 64, borderWidth: 1.5, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  digit: { fontSize: 26, lineHeight: 32 },
  caret: { width: 2, height: 26, borderRadius: 1 },
  // Invisible text over the cells; it stays tappable so the paste menu can open.
  input: { ...StyleSheet.absoluteFill, color: "transparent", backgroundColor: "transparent", fontSize: 1, textAlign: "center", outlineWidth: 0 },
});
