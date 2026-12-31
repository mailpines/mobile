import { useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { usePrefs } from "@/core/prefs";
import { ease } from "@/motion";
import { useTheme } from "@/theme";
import { isNight, msToChange, readRoom, type Room } from "./auto-rules";
import { lightSensor } from "./light-sensor";

const HOUR = 60 * 60_000;
const decide = (autoDark: boolean) => {
  if (usePrefs.getState().autoDark !== autoDark) usePrefs.getState().set({ autoDark });
};

/** Runs `start` while the app is on screen, and its cleanup whenever it leaves. */
function whileOpen(start: () => () => void) {
  let stop: (() => void) | undefined;
  const update = (state: string | null | undefined) => {
    if (state === "background" || state === "inactive") {
      stop?.();
      stop = undefined;
    } else stop ??= start();
  };
  update(AppState.currentState);
  const sub = AppState.addEventListener("change", update);
  return () => {
    sub.remove();
    stop?.();
  };
}

/** Decides the automatic themes. Costs nothing while the app is closed or the theme is fixed. */
export function ThemeAuto() {
  const theme = usePrefs((s) => s.theme);
  const from = usePrefs((s) => s.nightFrom);
  const to = usePrefs((s) => s.nightTo);

  useEffect(() => {
    if (theme === "time") {
      return whileOpen(() => {
        let timer: ReturnType<typeof setTimeout>;
        const tick = () => {
          const now = new Date();
          decide(isNight(now, from, to));
          // Look again at least every hour, in case the clock or time zone was changed.
          timer = setTimeout(tick, Math.min(HOUR, msToChange(now, from, to)));
        };
        tick();
        return () => clearTimeout(timer);
      });
    }
    if (theme === "room") {
      return whileOpen(() => {
        let room: Room = { dark: usePrefs.getState().autoDark, since: null, settled: false };
        return lightSensor.watch((lux) => {
          room = readRoom(room, lux, Date.now());
          decide(room.dark);
        });
      });
    }
  }, [theme, from, to]);
  return null;
}

/** Starts fully opaque, so the first frame after a change still has the old colour. */
function Veil({ color, onDone }: { color: string; onDone: () => void }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withTiming(0, { duration: 480, easing: ease.inOut });
    const t = setTimeout(onDone, 520);
    return () => clearTimeout(t);
  }, [opacity, onDone]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color, pointerEvents: "none" }, style]} />;
}

/**
 * Lets the old background melt away when the theme changes, so a switch while
 * reading at night is a dissolve and not a flash.
 */
export function ThemeFade() {
  const { c } = useTheme();
  const [state, setState] = useState<{ bg: string; old: string | null; turn: number }>({ bg: c.bg, old: null, turn: 0 });
  if (state.bg !== c.bg) setState({ bg: c.bg, old: state.bg, turn: state.turn + 1 });
  const done = useCallback(() => setState((s) => ({ ...s, old: null })), []);
  return state.old ? <Veil key={state.turn} color={state.old} onDone={done} /> : null;
}
