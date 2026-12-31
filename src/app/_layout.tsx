import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_600SemiBold } from "@expo-google-fonts/inter/600SemiBold";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { queryClient } from "@/core/mail";
import { useOutbox } from "@/core/outbox";
import { useSession } from "@/core/session";
import { AppLock } from "@/features/lock/app-lock";
import { Launch } from "@/features/launch/launch";
import { OutboxBar } from "@/features/compose/outbox-bar";
import { PushHost } from "@/features/push/push-host";
import { useTheme } from "@/theme";
import { ThemeAuto, ThemeFade } from "@/theme/auto";
import { ToastHost } from "@/ui/toast";

if (Platform.OS === "web") {
  // Fields draw their own focus state.
  const reset = document.createElement("style");
  reset.textContent = "input:focus,textarea:focus{outline:none}";
  document.head.append(reset);
}

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { c, isDark } = useTheme();
  const status = useSession((s) => s.status);
  const sending = useOutbox((s) => !!s.item);
  const [launched, setLaunched] = useState(false);
  const [fontsReady, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Tight: require("@assets/fonts/Tight.ttf"),
    Brush: require("@assets/fonts/Brush.ttf"),
  });
  useEffect(() => {
    useSession.getState().restore();
  }, []);
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);
  // Fall back to system fonts rather than getting stuck on the splash screen.
  const ready = (fontsReady || !!fontError) && status !== "loading";

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <StatusBar style={!launched ? "dark" : isDark ? "light" : "dark"} />
          {ready && (
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
              {/* Always reachable, so every guard falls back here: the inbox, or the welcome screen. */}
              <Stack.Screen name="index" options={{ animation: "fade" }} />
              <Stack.Protected guard={status === "ready"}>
                <Stack.Screen name="message/[id]" />
                <Stack.Screen name="search" options={{ animation: "fade" }} />
                <Stack.Screen name="compose" options={{ presentation: "modal", gestureEnabled: false }} />
                <Stack.Screen
                  name="mailboxes"
                  options={{ presentation: "formSheet", sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 28 }}
                />
                <Stack.Screen name="settings" />
                <Stack.Screen name="workspace" />
                <Stack.Screen name="sessions" />
              </Stack.Protected>
              <Stack.Protected guard={status === "signedOut"}>
                <Stack.Screen name="sign-in" />
              </Stack.Protected>
            </Stack>
          )}
          <ThemeAuto />
          {ready && <PushHost />}
          <OutboxBar />
          <ToastHost raised={sending} />
          {launched && <ThemeFade />}
          <AppLock />
          {!launched && <Launch ready={ready} onDone={() => setLaunched(true)} />}
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
