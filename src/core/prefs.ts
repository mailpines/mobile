import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** "time" is dark between two hours; "room" follows the light sensor. */
export type ThemeChoice = "system" | "light" | "dark" | "time" | "room";
type Prefs = {
  theme: ThemeChoice;
  /** Dark hours for the "time" theme, in minutes after midnight. */
  nightFrom: number;
  nightTo: number;
  /** What an automatic theme last decided, so the next start opens in it. */
  autoDark: boolean;
  /** Ask for Face ID / fingerprint when the app is opened. */
  appLock: boolean;
  haptics: boolean;
  signature: string;
  /** The person wants alerts while the app is closed. */
  pushOn: boolean;
  /** The inbox has already offered alerts once. */
  pushAsked: boolean;
  /** Hash of the push token the server knows, to notice when it changes. */
  pushMark: string;
  /** Which mailbox each opaque notification ID stands for. */
  pushIds: Record<string, string>;
  set: (change: Partial<Omit<Prefs, "set">>) => void;
};

/** Settings that are not secret. */
export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({ theme: "system", nightFrom: 19 * 60, nightTo: 7 * 60, autoDark: false, appLock: false, haptics: true, signature: "", pushOn: false, pushAsked: false, pushMark: "", pushIds: {}, set: (change) => set(change) }),
    {
      name: "mailpines.prefs",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ set: _set, ...saved }) => saved,
    },
  ),
);
