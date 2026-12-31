import { useIsFocused, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { API_ORIGIN } from "@/core/config";
import { useSession } from "@/core/session";
import { FlyingPlane } from "@/features/auth/flying-plane";
import { InkButton } from "@/features/auth/ink-button";
import { InkLayer, useInk } from "@/features/auth/ink-trail";
import { useLaunch } from "@/features/launch/launch";
import { ease } from "@/motion";
import { space, useTheme } from "@/theme";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { toast } from "@/ui/toast";

/** Lifts its content into place once the launch curtain opens. */
function Rise({ go, index, children }: { go: boolean; index: number; children: ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (go) t.value = withDelay(180 + index * 80, withTiming(1, { duration: 520, easing: ease.out }));
  }, [go, index, t]);
  const style = useAnimatedStyle(() => ({ opacity: t.value, transform: [{ translateY: 18 * (1 - t.value) }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export default function Welcome() {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const revealed = useLaunch((s) => s.revealed);
  const [opening, setOpening] = useState(false);
  const ink = useInk(focused && !reduced, width, height);

  const wide = width > height && height < 520;
  const column = Math.min(460, wide ? width / 2 - 40 : width - space.xl * 2);
  const size = Math.min(52, Math.max(34, column * 0.14));
  const hero = { color: c.ink, fontSize: size, lineHeight: size * 1.08 };

  const demo = async () => {
    setOpening(true);
    try {
      await useSession.getState().startDemo();
    } catch {
      setOpening(false);
      toast.error("The demo inbox did not open. Try again.");
    }
  };
  const create = () => WebBrowser.openBrowserAsync(API_ORIGIN).catch(() => toast.error("Could not open the browser. Visit mailpines.trqsh.uz."));

  return (
    <GestureDetector gesture={ink.gesture}>
      <View style={[styles.fill, { backgroundColor: c.sun }]}>
        {focused && <StatusBar style="dark" />}
        <InkLayer pool={ink.pool} />
        <ScrollView
          alwaysBounceVertical={false}
          contentContainerStyle={[
            styles.content,
            wide && styles.wide,
            { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.lg, paddingLeft: insets.left + space.xl, paddingRight: insets.right + space.xl },
          ]}
        >
          <View style={[styles.stage, wide ? styles.half : styles.column]}>
            <FlyingPlane
              size={wide ? Math.min(210, height * 0.55) : Math.min(240, width * 0.58, height * 0.3)}
              active={focused && revealed}
              tiltX={ink.tiltX}
              tiltY={ink.tiltY}
            />
          </View>

          <View style={[styles.column, wide && styles.half]}>
            <View accessible accessibilityRole="header" accessibilityLabel="Your business inbox, in your pocket.">
              <Rise go={revealed} index={0}>
                <Txt variant="hero" numberOfLines={1} adjustsFontSizeToFit style={hero}>
                  Your business
                </Txt>
              </Rise>
              <Rise go={revealed} index={1}>
                <Txt variant="hero" numberOfLines={1} adjustsFontSizeToFit style={hero}>
                  inbox, in your
                </Txt>
              </Rise>
              <Rise go={revealed} index={2}>
                <Txt variant="brush" numberOfLines={1} adjustsFontSizeToFit style={[styles.brush, { color: c.ink, fontSize: size * 1.3, lineHeight: size * 1.45 }]}>
                  pocket.
                </Txt>
              </Rise>
            </View>

            <View style={styles.actions}>
              <Rise go={revealed} index={3}>
                <InkButton title="Sign in" onPress={() => router.push("/sign-in")} />
              </Rise>
              <Rise go={revealed} index={4}>
                <InkButton outline title="Try the demo inbox" onPress={demo} busy={opening} />
              </Rise>
              <Rise go={revealed} index={5}>
                <Press accessibilityRole="link" onPress={create} style={styles.link}>
                  <Txt variant="small" style={[styles.center, { color: c.ink }]}>
                    New here? Create your workspace at <Txt variant="small" style={[styles.underline, { color: c.ink }]}>mailpines.trqsh.uz</Txt>
                  </Txt>
                </Press>
              </Rise>
            </View>
          </View>
        </ScrollView>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: "hidden" },
  content: { flexGrow: 1, alignItems: "center" },
  wide: { flexDirection: "row", justifyContent: "center", gap: space.xl },
  stage: { flexGrow: 1, minHeight: 150, alignItems: "center", justifyContent: "center" },
  column: { width: "100%", maxWidth: 460 },
  half: { flex: 1, maxWidth: 460, alignSelf: "stretch", justifyContent: "center" },
  brush: { letterSpacing: 0 },
  actions: { gap: space.md, marginTop: space.xl },
  link: { minHeight: 44, justifyContent: "center" },
  center: { textAlign: "center" },
  underline: { textDecorationLine: "underline" },
});
