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
  set: (change: Partial<Omit<Prefs, "set">>) => void;
};

/** Settings that are not secret. */
export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({ theme: "system", appLock: false, haptics: true, signature: "", set: (change) => set(change) }),
    {
      name: "mailpines.prefs",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ theme, appLock, haptics, signature }) => ({ theme, appLock, haptics, signature }),
    },
  ),
);
