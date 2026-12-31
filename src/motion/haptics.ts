import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { usePrefs } from "@/core/prefs";

const on = () => Platform.OS !== "web" && usePrefs.getState().haptics;
const quiet = (p: Promise<unknown>) => void p.catch(() => {});

export const haptic = {
  /** A button press. */
  tap: () => on() && quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Crossing a swipe threshold. */
  notch: () => on() && quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Moving between options. */
  select: () => on() && quiet(Haptics.selectionAsync()),
  success: () => on() && quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => on() && quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
