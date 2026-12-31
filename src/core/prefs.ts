import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ThemeChoice = "system" | "light" | "dark";
type Prefs = {
  theme: ThemeChoice;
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
    (set) => ({ theme: "system", appLock: false, haptics: true, signature: "", pushOn: false, pushAsked: false, pushMark: "", pushIds: {}, set: (change) => set(change) }),
    {
      name: "mailpines.prefs",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ set: _set, ...saved }) => saved,
    },
  ),
);
