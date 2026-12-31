import { Minus, Moon, Plus, Sun, SunMoon, type LucideIcon } from "lucide-react-native";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useDerivedValue, withSpring } from "react-native-reanimated";
import { usePrefs, type ThemeChoice } from "@/core/prefs";
import { enter, fadeOut, spring } from "@/motion";
import { haptic } from "@/motion/haptics";
import { font, radius, space, useTheme } from "@/theme";
import { DAY, STEP, wrap } from "@/theme/auto-rules";
import { lightSensor } from "@/theme/light-sensor";
import { IconButton } from "@/ui/button";
import { Txt } from "@/ui/text";
import { Segmented } from "./segmented";

type Main = "system" | "light" | "dark" | "auto";
const MAIN: { value: Main; label: string }[] = [
  { value: "system", label: "Phone" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "auto", label: "Auto" },
];
const AUTO: { value: "time" | "room"; label: string }[] = [
  { value: "time", label: "By time" },
  { value: "room", label: "By room light" },
];

/** Written the way this phone writes times. */
const clock = (m: number) =>
  new Date(2026, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** One stretch of night on the day bar. A night across midnight needs two. */
function Night({ from, length, color }: { from: number; length: number; color: string }) {
  const left = useDerivedValue(() => withSpring(from / DAY, spring.gentle), [from]);
  const size = useDerivedValue(() => withSpring(Math.max(0, length) / DAY, spring.gentle), [length]);
  const style = useAnimatedStyle(() => ({ left: `${left.value * 100}%`, width: `${Math.max(0, size.value) * 100}%` }));
  return <Animated.View style={[styles.night, { backgroundColor: color }, style]} />;
}

/** The whole day at a glance: dark hours filled in, and where it is now. */
function DayBar({ from, to }: { from: number; to: number }) {
  const { c, isDark } = useTheme();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const over = from > to;
  const at = (now.getHours() * 60 + now.getMinutes()) / DAY;
  const night = isDark ? c.bg : c.ink;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.day, { backgroundColor: c.sun }]}>
      <Night from={from} length={(over ? DAY : to) - from} color={night} />
      <Night from={0} length={over ? to : 0} color={night} />
      <View style={[styles.now, { left: `${at * 100}%`, backgroundColor: c.orange, borderColor: c.surface }]} />
    </View>
  );
}

function Hour({ icon: Icon, label, value, onChange }: { icon: LucideIcon; label: string; value: number; onChange: (m: number) => void }) {
  const { c } = useTheme();
  const move = (by: number) => {
    haptic.select();
    onChange(wrap(value + by));
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: clock(value) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => move(e.nativeEvent.actionName === "increment" ? STEP : -STEP)}
      style={styles.hour}
    >
      <Icon size={20} color={c.muted} strokeWidth={1.9} />
      <Txt style={styles.grow}>{label}</Txt>
      <IconButton icon={Minus} label={`${label}: earlier`} size={18} color={c.muted} onPress={() => move(-STEP)} />
      <Txt variant="strong" numberOfLines={1} style={styles.time}>
        {clock(value)}
      </Txt>
      <IconButton icon={Plus} label={`${label}: later`} size={18} color={c.muted} onPress={() => move(STEP)} />
    </View>
  );
}

/** The Appearance group in Settings. */
export function ThemeSettings() {
  const { theme, nightFrom, nightTo, set } = usePrefs();
  const [sensor, setSensor] = useState<boolean | null>(null);
  useEffect(() => {
    void lightSensor.available().then(setSensor);
  }, []);
  const auto = theme === "time" || theme === "room";
  const choose = (theme: ThemeChoice) => set({ theme });

  return (
    <View style={styles.block}>
      <Segmented label="Appearance" options={MAIN} value={auto ? "auto" : (theme as Main)} onChange={(v) => choose(v === "auto" ? "time" : v)} />
      {!auto && theme === "system" && (
        <Txt variant="small" tone="muted">
          Light or dark, the same as the rest of your phone.
        </Txt>
      )}
      {auto && (
        <Animated.View entering={enter(0)} exiting={fadeOut} style={styles.auto}>
          {sensor && <Segmented label="Change automatically" options={AUTO} value={theme} onChange={choose} />}
          {theme === "time" ? (
            <Animated.View key="time" entering={enter(0)} style={styles.auto}>
              <DayBar from={nightFrom} to={nightTo} />
              <View>
                <Hour icon={Moon} label="Dark from" value={nightFrom} onChange={(m) => set({ nightFrom: m === nightTo ? wrap(m + (m > nightFrom ? STEP : -STEP)) : m })} />
                <Hour icon={Sun} label="Light from" value={nightTo} onChange={(m) => set({ nightTo: m === nightFrom ? wrap(m + (m > nightTo ? STEP : -STEP)) : m })} />
              </View>
              {sensor === false && (
                <Txt variant="small" tone="muted">
                  This device doesn't let apps read the light in the room, so Auto goes by time.
                </Txt>
              )}
            </Animated.View>
          ) : (
            <Animated.View key="room" entering={enter(0)} style={styles.room}>
              <SunMoonIcon />
              <Txt variant="small" tone="muted" style={styles.grow}>
                Dark in a dim room, light in a bright one. It waits a few seconds, so a passing shadow changes nothing. The sensor only measures brightness, and only while MailPines is open.
              </Txt>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

function SunMoonIcon() {
  const { c } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: c.sun }]}>
      <SunMoon size={22} color={c.ink} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { padding: space.lg, gap: space.md },
  auto: { gap: space.md },
  room: { flexDirection: "row", gap: space.md, alignItems: "center" },
  badge: { width: 44, height: 44, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  grow: { flex: 1 },
  day: { height: 14, borderRadius: radius.pill, marginTop: space.xs },
  night: { position: "absolute", top: 0, bottom: 0, borderRadius: radius.pill },
  now: { position: "absolute", top: -4, width: 8, height: 22, marginLeft: -4, borderRadius: 4, borderWidth: 2 },
  hour: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 },
  time: { minWidth: 82, textAlign: "center", fontFamily: font.semibold, fontVariant: ["tabular-nums"] },
});
