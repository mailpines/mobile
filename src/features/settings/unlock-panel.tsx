import { router } from "expo-router";
import { ArrowLeftRight, Settings } from "lucide-react-native";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { enter } from "@/motion";
import { space } from "@/theme";
import { Button } from "@/ui/button";
import { Txt } from "@/ui/text";
import { UnlockForm } from "./unlock-form";

/** Stands in for the inbox while a mailbox has no saved password. */
export function UnlockPanel({ address }: { address: string }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS === "android"} style={styles.flex}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, { paddingBottom: bottom + space.xl }]}
      >
        <Animated.View entering={enter(0)} style={styles.intro}>
          <Txt variant="title" accessibilityRole="header" style={styles.center}>Unlock this inbox</Txt>
          <Txt variant="strong" style={styles.center}>{address}</Txt>
          <Txt tone="muted" style={styles.center}>
            Each mailbox has its own password, separate from your workspace sign-in. It is kept only in this phone's secure storage.
          </Txt>
        </Animated.View>
        <Animated.View entering={enter(2)}>
          {/* Keyed so nothing typed for one mailbox carries over to another. */}
          <UnlockForm key={address} address={address} />
        </Animated.View>
        <Animated.View entering={enter(4)} style={styles.links}>
          <Button title="Switch mailbox" icon={ArrowLeftRight} kind="plain" onPress={() => router.push("/mailboxes")} />
          <Button title="Settings" icon={Settings} kind="plain" onPress={() => router.push("/settings")} />
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: "center", gap: space.xl, padding: space.xl, width: "100%", maxWidth: 480, alignSelf: "center" },
  intro: { gap: space.sm },
  center: { textAlign: "center" },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm },
});
