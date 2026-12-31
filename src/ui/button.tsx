import type { LucideIcon } from "lucide-react-native";
import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import { fadeIn, fadeOut } from "@/motion";
import { radius, useTheme } from "@/theme";
import { Press } from "./press";
import { Txt } from "./text";

type ButtonProps = {
  title: string;
  onPress: () => void;
  icon?: LucideIcon;
  kind?: "primary" | "sun" | "plain" | "danger";
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, icon: Icon, kind = "primary", busy, disabled, style }: ButtonProps) {
  const { c } = useTheme();
  const [bg, fg] = {
    primary: [c.primary, c.onPrimary],
    sun: [c.sun, c.ink],
    plain: [c.raised, c.text],
    danger: [c.dangerBg, c.danger],
  }[kind] as [string, string];
  return (
    <Press
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityLabel={title}
      accessibilityState={{ busy: !!busy, disabled: !!(busy || disabled) }}
      style={[styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : 1 }, style]}
    >
      {busy ? (
        <Animated.View key="busy" entering={fadeIn} exiting={fadeOut}>
          <ActivityIndicator color={fg} />
        </Animated.View>
      ) : (
        <>
          {Icon && <Icon size={19} color={fg} strokeWidth={2} />}
          <Txt variant="strong" style={{ color: fg }}>
            {title}
          </Txt>
        </>
      )}
    </Press>
  );
}

type IconButtonProps = {
  icon: LucideIcon;
  /** Read aloud by screen readers. */
  label: string;
  onPress: () => void;
  color?: string;
  fill?: string;
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** 44pt touch target around a bare icon. */
export function IconButton({ icon: Icon, label, onPress, color, fill, size = 22, disabled, style }: IconButtonProps) {
  const { c } = useTheme();
  return (
    <Press
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={label}
      scaleTo={0.86}
      style={[styles.icon, { opacity: disabled ? 0.35 : 1 }, style]}
    >
      <Icon size={size} color={color ?? c.text} fill={fill ?? "none"} strokeWidth={1.9} />
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
