import { useColorScheme } from "react-native";
import { usePrefs } from "@/core/prefs";

const shared = { sun: "#FED403", ink: "#0D0D0D", orange: "#FD6502" };

const light = {
  ...shared,
  bg: "#FAF9F4",
  surface: "#FFFFFF",
  raised: "#F1EFE8",
  pressed: "#ECE9DF",
  line: "#E5E3DC",
  text: "#0D0D0D",
  muted: "#65635D",
  faint: "#8A877F",
  /** Accent for text and icons on `bg`; sun yellow is unreadable on paper. */
  accent: "#0D0D0D",
  primary: "#0D0D0D",
  onPrimary: "#FED403",
  danger: "#C62828",
  dangerBg: "#FDECEA",
  success: "#1B7A43",
  warnBg: "#FFF3D6",
  warn: "#7A4B00",
  shade: "rgba(13,13,13,0.45)",
};
export type Colors = typeof light;

const dark: Colors = {
  ...shared,
  bg: "#0F1012",
  surface: "#17191D",
  raised: "#1F2228",
  pressed: "#262A33",
  line: "#282C34",
  text: "#F3F2ED",
  muted: "#9A9992",
  faint: "#777982",
  accent: "#FED403",
  primary: "#FED403",
  onPrimary: "#0D0D0D",
  danger: "#FF8A80",
  dangerBg: "#2D1617",
  success: "#4ADE80",
  warnBg: "#2B2110",
  warn: "#FDE68A",
  shade: "rgba(0,0,0,0.65)",
};

/** Avatar pairs: background, text. */
const lightTones = [["#FFF1A6", "#5C4B00"], ["#FFE0CC", "#8A3600"], ["#ECE9FA", "#5B3FA0"], ["#DDF3E6", "#1D6B40"], ["#DCEBFA", "#22558C"]] as const;
const darkTones = [["#332C0E", "#FED403"], ["#331E10", "#FB923C"], ["#221D36", "#C4B5FD"], ["#12291E", "#6EE7B7"], ["#12263A", "#7CC4FF"]] as const;

export function useTheme() {
  const system = useColorScheme();
  const choice = usePrefs((s) => s.theme);
  const auto = usePrefs((s) => s.autoDark);
  const isDark = choice === "system" ? system === "dark" : choice === "time" || choice === "room" ? auto : choice === "dark";
  return { isDark, c: isDark ? dark : light, tones: isDark ? darkTones : lightTones };
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 } as const;
export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 } as const;

/** Tight and Brush only cover Latin letters: use them for our own words, never for mail content. */
export const font = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
  display: "Tight",
  brush: "Brush",
} as const;
