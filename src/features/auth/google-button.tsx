import { Image } from "expo-image";
import { ActivityIndicator, StyleSheet } from "react-native";
import { font, radius, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

/** Colours and logo follow Google's sign-in branding rules, so not our theme. */
const FACE = {
  light: { backgroundColor: "#FFFFFF", borderColor: "#747775", color: "#1F1F1F" },
  dark: { backgroundColor: "#131314", borderColor: "#8E918F", color: "#E3E3E3" },
};

export function GoogleButton({ onPress, busy, disabled }: { onPress: () => void; busy: boolean; disabled: boolean }) {
  const { isDark } = useTheme();
  const { color, ...face } = isDark ? FACE.dark : FACE.light;
  return (
    <Press
      onPress={onPress}
      disabled={busy || disabled}
      accessibilityLabel="Continue with Google"
      accessibilityState={{ busy, disabled: busy || disabled }}
      style={[styles.button, face, { opacity: disabled && !busy ? 0.5 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          <Image source={require("@assets/google-g.png")} style={styles.logo} contentFit="contain" accessible={false} />
          <Txt variant="strong" style={{ color, fontFamily: font.medium }}>
            Continue with Google
          </Txt>
        </>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  logo: { width: 20, height: 20 },
});
