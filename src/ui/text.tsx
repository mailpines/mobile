import { Text, type TextProps, type TextStyle } from "react-native";
import { font, useTheme, type Colors } from "@/theme";

const variants = {
  hero: { fontFamily: font.display, fontSize: 44, lineHeight: 46, letterSpacing: -1.6 },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 34, letterSpacing: -0.9 },
  heading: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  brush: { fontFamily: font.brush, fontSize: 28, lineHeight: 34 },
} satisfies Record<string, TextStyle>;

export type TxtProps = TextProps & { variant?: keyof typeof variants; tone?: keyof Colors };

export function Txt({ variant = "body", tone = "text", style, ...props }: TxtProps) {
  const { c } = useTheme();
  // Large type still scales, but not so far that it breaks one-line headings.
  const cap = variant === "hero" || variant === "title" || variant === "brush" ? 1.3 : 1.8;
  return <Text maxFontSizeMultiplier={cap} {...props} style={[variants[variant], { color: c[tone] }, style]} />;
}
