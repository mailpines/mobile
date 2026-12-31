import { Eye, EyeOff } from "lucide-react-native";
import { useState, type ComponentRef, type Ref } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated, { interpolate, interpolateColor, useAnimatedStyle, useDerivedValue, withTiming } from "react-native-reanimated";
import { fadeIn, fadeOut, timing } from "@/motion";
import { font, radius, useTheme } from "@/theme";
import { IconButton } from "./button";
import { Txt } from "./text";

type Props = Omit<TextInputProps, "ref"> & { label: string; error?: string | null; secure?: boolean; ref?: Ref<ComponentRef<typeof TextInput>> };

/** Text input whose label lifts out of the way when focused or filled. */
export function Field({ label, error, secure, value, onFocus, onBlur, style, ref, ...props }: Props) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secure);
  const lifted = focused || !!value;
  const lift = useDerivedValue(() => withTiming(lifted ? 1 : 0, timing.fast), [lifted]);
  const focus = useDerivedValue(() => withTiming(focused ? 1 : 0, timing.fast), [focused]);
  const box = useAnimatedStyle(() => ({
    borderColor: error ? c.danger : interpolateColor(focus.value, [0, 1], [c.line, c.accent]),
  }));
  const text = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(lift.value, [0, 1], [0, -13]) }, { scale: interpolate(lift.value, [0, 1], [1, 0.78]) }],
  }));
  return (
    <View>
      <Animated.View style={[styles.box, { backgroundColor: c.surface }, box]}>
        <Animated.View style={[styles.label, { pointerEvents: "none" }, text]}>
          <Txt tone={error ? "danger" : "muted"} numberOfLines={1}>
            {label}
          </Txt>
        </Animated.View>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          value={value}
          secureTextEntry={hidden}
          selectionColor={c.orange}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...props}
          style={[styles.input, { color: c.text }, style]}
        />
        {secure && (
          <IconButton
            icon={hidden ? Eye : EyeOff}
            label={hidden ? "Show password" : "Hide password"}
            color={c.muted}
            size={20}
            onPress={() => setHidden(!hidden)}
          />
        )}
      </Animated.View>
      {!!error && (
        <Animated.View entering={fadeIn} exiting={fadeOut}>
          <Txt variant="small" tone="danger" accessibilityLiveRegion="polite" style={{ marginTop: 6, marginLeft: 4 }}>
            {error}
          </Txt>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 60, borderWidth: 1.5, borderRadius: radius.md, flexDirection: "row", alignItems: "center", paddingRight: 6 },
  label: { position: "absolute", left: 16, right: 16, transformOrigin: "left center" },
  input: {
    flex: 1,
    height: "100%",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 0,
    fontFamily: font.regular,
    fontSize: 16,
    outlineWidth: 0,
  },
});
