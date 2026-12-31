import { ActivityIndicator, StyleSheet } from "react-native";
import { radius, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";

/** Buttons for the sun-yellow screens, which look the same in both themes. */
export function InkButton({ title, onPress, outline, busy }: { title: string; onPress: () => void; outline?: boolean; busy?: boolean }) {
  const { c } = useTheme();
  const fg = outline ? c.ink : c.sun;
  return (
    <Press
      onPress={onPress}
      disabled={busy}
      accessibilityLabel={title}
      accessibilityState={{ busy: !!busy, disabled: !!busy }}
      style={[styles.button, outline ? { borderWidth: 1.5, borderColor: c.ink } : { backgroundColor: c.ink }]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Txt variant="strong" style={[styles.text, { color: fg }]}>
          {title}
        </Txt>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 54, paddingHorizontal: 22, paddingVertical: 10, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  text: { textAlign: "center" },
});
