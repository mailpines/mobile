import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { TriangleAlert } from "lucide-react-native";
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ease } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Button } from "@/ui/button";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";
import { claimedDomain, type LinkTarget } from "./links";

export type PendingLink = { target: LinkTarget; text: string };

async function open(target: LinkTarget) {
  if (target.kind === "mail") return router.push({ pathname: "/compose", params: { to: target.address } });
  if (target.kind === "tel") return Linking.openURL(`tel:${target.number.replace(/[^+0-9]/g, "")}`);
  // On the web the new tab must not be able to reach back into the app.
  if (Platform.OS === "web") return window.open(target.url, "_blank", "noopener,noreferrer");
  return WebBrowser.openBrowserAsync(target.url);
}

const destination = (t: LinkTarget) => (t.kind === "web" ? t.host : t.kind === "mail" ? t.address : t.number);
const full = (t: LinkTarget) => (t.kind === "web" ? t.url : destination(t));
const HEADING = { web: "Open this link?", mail: "Write to this address?", tel: "Call this number?" };
const ACTION = { web: "Open link", mail: "Write", tel: "Call" };

/** Shows where a link really goes before anything leaves the app. */
export function LinkSheet({ link, onClose }: { link: PendingLink | null; onClose: () => void }) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  if (!link) return null;
  const { target, text } = link;
  const claimed = claimedDomain(text, target);
  const warnings = [
    claimed && `The link text shows ${claimed}, but it goes to ${destination(target)}.`,
    target.kind === "web" && target.userinfo && "The address is written to look like a different site. Check the name above.",
    target.kind === "web" && target.foreign && "This name uses special letters that can imitate another site.",
  ].filter((w): w is string => !!w);
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={onClose}>
      <Animated.View entering={FadeIn.duration(200)} style={[StyleSheet.absoluteFill, { backgroundColor: c.shade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <View style={styles.anchor}>
        <Animated.View
          accessibilityViewIsModal
          entering={SlideInDown.duration(340).easing(ease.out)}
          style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: bottom + space.lg }]}
        >
          <Txt variant="label" tone="muted">
            {HEADING[target.kind]}
          </Txt>
          <Txt variant="heading" selectable>
            {destination(target)}
          </Txt>
          {target.kind === "web" && (
            <ScrollView style={styles.url}>
              <Txt variant="small" tone="muted" selectable>
                {target.url}
              </Txt>
            </ScrollView>
          )}
          {warnings.map((w) => (
            <View key={w} accessibilityRole="alert" style={[styles.warning, { backgroundColor: c.warnBg }]}>
              <TriangleAlert size={18} color={c.warn} />
              <Txt variant="label" tone="warn" style={styles.warningText}>
                {w}
              </Txt>
            </View>
          ))}
          <Button
            title={ACTION[target.kind]}
            style={styles.first}
            onPress={() => {
              onClose();
              open(target).catch(() => toast.error("Couldn't open that. Copy it instead."));
            }}
          />
          <View style={styles.row}>
            <Button
              title="Copy"
              kind="plain"
              style={styles.half}
              onPress={() => {
                onClose();
                Clipboard.setStringAsync(full(target))
                  .then(() => toast.show("Copied"))
                  .catch(() => toast.error("Couldn't copy."));
              }}
            />
            <Button title="Cancel" kind="plain" style={styles.half} onPress={onClose} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  anchor: { flex: 1, justifyContent: "flex-end", alignItems: "center", pointerEvents: "box-none" },
  sheet: { width: "100%", maxWidth: 560, maxHeight: "90%", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, gap: space.sm },
  url: { maxHeight: 72, flexGrow: 0 },
  warning: { flexDirection: "row", gap: space.sm, padding: space.md, borderRadius: radius.md },
  warningText: { flex: 1 },
  first: { marginTop: space.sm },
  row: { flexDirection: "row", gap: space.sm },
  half: { flex: 1 },
});
