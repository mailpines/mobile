import { isLoaded } from "expo-font";
import * as LocalAuthentication from "expo-local-authentication";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppState, BackHandler, Modal, Platform, ScrollView, StyleSheet, View, type AppStateStatus } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FullWindowOverlay } from "react-native-screens";
import { scheduleOnRN } from "react-native-worklets";
import { usePrefs } from "@/core/prefs";
import { useSession } from "@/core/session";
import { InkButton } from "@/features/auth/ink-button";
import { SPLASH_PINE } from "@/features/launch/launch";
import { enter, reflow, timing } from "@/motion";
import { space, useTheme } from "@/theme";
import { Pine } from "@/ui/pine";
import { Txt } from "@/ui/text";

/** Time away after which the lock comes back. */
const GRACE_MS = 60_000;

/** Face ID, fingerprint or passcode in front of a signed-in workspace. Native only. */
export function AppLock() {
  return Platform.OS === "web" ? null : <Gate />;
}

/** Whether saved settings have been read, and whether reading them gave up. */
function usePrefsReady() {
  const hydrated = useSyncExternalStore(
    (changed) => usePrefs.persist.onFinishHydration(changed),
    () => usePrefs.persist.hasHydrated(),
  );
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGaveUp(true), 3000);
    return () => clearTimeout(t);
  }, []);
  return { ready: hydrated || gaveUp, hydrated };
}

const isAway = (s: AppStateStatus | null) => s === "background" || s === "inactive";

function Gate() {
  const status = useSession((s) => s.status);
  const mode = useSession((s) => s.mode);
  const pref = usePrefs((s) => s.appLock);
  const prefs = usePrefsReady();
  const live = status === "ready" && mode === "live";
  // If settings cannot be read, ask to unlock: the owner can still get in.
  const wanted = prefs.hydrated ? pref : true;
  const enabled = live && prefs.ready && wanted;

  const [appState, setAppState] = useState(AppState.currentState as AppStateStatus | null);
  const [decided, setDecided] = useState(false);
  const [locked, setLocked] = useState(false);
  const [returns, setReturns] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const prompting = useRef(false);
  const askSoon = useRef(true);
  const leftAt = useRef<number | null>(null);
  const latest = useRef({ enabled, locked });

  // Decided once per app start: signing in or turning the setting on does not lock at once.
  if (!decided && prefs.ready && status !== "loading") {
    setDecided(true);
    setLocked(enabled);
  }
  if (locked && !live) setLocked(false);

  useEffect(() => {
    latest.current = { enabled, locked };
  }, [enabled, locked]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      setAppState(next);
      if (next === "background" && !prompting.current) leftAt.current = Date.now();
      if (next !== "active" || leftAt.current === null) return;
      const away = Date.now() - leftAt.current;
      leftAt.current = null;
      const relock = latest.current.enabled && away > GRACE_MS;
      if (relock) setLocked(true);
      if (relock || latest.current.locked) {
        askSoon.current = true;
        setReturns((n) => n + 1);
      }
    });
    return () => sub.remove();
  }, []);

  const unlock = useCallback(async () => {
    // The system prompt makes the app inactive, so a second call must not start.
    if (prompting.current) return;
    prompting.current = true;
    setBusy(true);
    setFailed(false);
    try {
      const level = await LocalAuthentication.getEnrolledLevelAsync();
      // Nothing to check against: do not lock people out of their own mail.
      if (level === LocalAuthentication.SecurityLevel.NONE) return setLocked(false);
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: "Unlock MailPines", cancelLabel: "Cancel" });
      if (result.success || result.error === "passcode_not_set") {
        leftAt.current = null;
        setLocked(false);
      } else if (!["user_cancel", "app_cancel", "system_cancel"].includes(result.error)) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      prompting.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!locked || !askSoon.current || isAway(appState)) return;
    askSoon.current = false;
    void unlock();
  }, [locked, appState, returns, unlock]);

  // Covered while undecided, while locked, and whenever the app is not in front.
  const undecided = live && !decided;
  const show = undecided || locked || (enabled && isAway(appState));
  const [mounted, setMounted] = useState(show);
  if (show && !mounted) setMounted(true);
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (show) opacity.value = 1;
    else
      opacity.value = withTiming(0, timing.base, (finished) => {
        if (finished) scheduleOnRN(setMounted, false);
      });
  }, [show, opacity]);

  if (!mounted || !live) return null;
  return (
    <Above>
      <Cover locked={locked} failed={failed} busy={busy} opacity={opacity} onUnlock={unlock} leaving={!show} />
    </Above>
  );
}

/** Sits above native modals and sheets, which a plain view would not. */
function Above({ children }: { children: ReactNode }) {
  if (Platform.OS === "ios") return <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{children}</FullWindowOverlay>;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => BackHandler.exitApp()}>
      {children}
    </Modal>
  );
}

function Cover({ locked, failed, busy, leaving, opacity, onUnlock }: {
  locked: boolean;
  failed: boolean;
  busy: boolean;
  leaving: boolean;
  opacity: SharedValue<number>;
  onUnlock: () => void;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [confirm, setConfirm] = useState(false);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  // Remount the words once the brand font arrives, so they do not keep the fallback.
  const face = isLoaded("Tight") ? "brand" : "system";

  return (
    <Animated.View
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: c.sun, pointerEvents: leaving ? "none" : "auto" }, style]}
    >
      <StatusBar style="dark" />
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          locked && { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl, paddingLeft: insets.left + space.xl, paddingRight: insets.right + space.xl },
        ]}
      >
        <View style={styles.spacer} />
        <Animated.View layout={reflow} style={styles.pine}>
          <Pine size={SPLASH_PINE} />
        </Animated.View>
        {locked && (
          <Animated.View key={face} entering={enter(1)} style={styles.words}>
            <Txt variant="title" accessibilityRole="header" style={[styles.center, { color: c.ink }]}>
              MailPines is locked
            </Txt>
            {failed && (
              <Txt variant="label" accessibilityLiveRegion="polite" style={[styles.center, { color: c.ink }]}>
                That did not unlock MailPines. Try again.
              </Txt>
            )}
          </Animated.View>
        )}
        <View style={styles.spacer} />
        {locked && (
          <Animated.View key={`actions-${face}`} entering={enter(3)} style={styles.actions}>
            <InkButton title="Unlock" onPress={onUnlock} busy={busy} />
            <InkButton
              outline
              title={confirm ? "Tap again to sign out" : "Sign out"}
              onPress={() => (confirm ? void useSession.getState().signOut() : setConfirm(true))}
            />
          </Animated.View>
        )}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: "center" },
  spacer: { flexGrow: 1 },
  pine: { alignItems: "center" },
  words: { gap: space.sm, width: "100%", maxWidth: 460, marginTop: space.sm },
  center: { textAlign: "center" },
  actions: { gap: space.md, width: "100%", maxWidth: 460, marginTop: space.xl },
});
