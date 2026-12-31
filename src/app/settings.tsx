import Constants from "expo-constants";
import * as LocalAuthentication from "expo-local-authentication";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Building2, ExternalLink, FileText, Lock, LogOut, MonitorSmartphone, ScanFace, Vibrate } from "lucide-react-native";
import { useRef, useState } from "react";
import { Keyboard, Platform, StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { API_ORIGIN } from "@/core/config";
import { usePrefs, type ThemeChoice } from "@/core/prefs";
import { primaryMailboxes, useSession } from "@/core/session";
import { Confirm } from "@/features/settings/confirm";
import { FONT_LICENCES } from "@/features/settings/licences";
import { MailboxName } from "@/features/settings/mailbox-name";
import { PushSettings } from "@/features/push/push-settings";
import { Divider, Group, Row, Screen } from "@/features/settings/screen";
import { Segmented } from "@/features/settings/segmented";
import { Toggle } from "@/features/settings/toggle";
import { enter, fadeIn } from "@/motion";
import { haptic } from "@/motion/haptics";
import { font, radius, space, useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];
const NO_LOCK = "Set up a screen lock in your phone's settings first, then turn this on.";

export default function SettingsScreen() {
  const { c } = useTheme();
  const demo = useSession((s) => s.mode === "demo");
  const workspace = useSession((s) => s.workspace);
  const mailbox = useSession((s) => s.mailbox);
  const open = useSession((s) => !!s.mailbox && s.unlocked.includes(s.mailbox));
  const prefs = usePrefs();
  const [lockNote, setLockNote] = useState<string | null>(null);
  const [licences, setLicences] = useState(false);
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);
  const checking = useRef(false);

  async function setAppLock(on: boolean) {
    setLockNote(null);
    if (!on) return prefs.set({ appLock: false });
    if (checking.current) return;
    checking.current = true;
    try {
      if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) {
        return setLockNote(NO_LOCK);
      }
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: "Turn on app lock" });
      if (result.success) {
        prefs.set({ appLock: true });
        haptic.success();
      } else if (result.error === "passcode_not_set" || result.error === "not_enrolled") setLockNote(NO_LOCK);
      else setLockNote("App lock stays off until your phone confirms it's you.");
    } catch {
      setLockNote("App lock isn't available on this device.");
    } finally {
      checking.current = false;
    }
  }

  async function lockInbox() {
    if (!mailbox) return;
    try {
      await useSession.getState().lock(mailbox);
      haptic.success();
      toast.show("Inbox locked");
    } catch {
      toast.error("The saved password couldn't be removed. Please try again.");
    }
  }

  const name = workspace?.user.name?.trim() || workspace?.user.email || "Your workspace";
  const unavailable = demo
    ? "Not available in the demo."
    : Platform.OS === "web"
      ? "Available in the phone app."
      : null;

  return (
    <Screen title="Settings">
      <Animated.View entering={enter(0)} style={[styles.profile, { backgroundColor: c.surface, borderColor: c.line }]}>
        <Avatar name={name} seed={workspace?.user.email} size={56} />
        <View style={styles.flex}>
          <Txt variant="heading" numberOfLines={2}>{name}</Txt>
          <Txt variant="small" tone="muted" numberOfLines={2}>
            {workspace?.user.email ?? "Offline. Details appear when you're connected."}
          </Txt>
        </View>
      </Animated.View>

      {demo && (
        <Animated.View entering={enter(1)} style={[styles.demo, { backgroundColor: c.warnBg }]}>
          <Txt variant="strong" tone="warn">Demo inbox</Txt>
          <Txt variant="small" tone="warn">The people and mail here are invented. Nothing leaves this phone.</Txt>
        </Animated.View>
      )}

      <Group title="Mailbox" index={2}>
        {primaryMailboxes(workspace).map((a) => (
          <View key={a.address}>
            <MailboxName address={a.address} value={a.displayName ?? ""} />
            <Divider />
          </View>
        ))}
        <View style={styles.block}>
          <Txt variant="strong">Signature</Txt>
          <TextInput
            accessibilityLabel="Signature"
            multiline
            maxLength={1000}
            value={prefs.signature}
            onChangeText={(signature) => prefs.set({ signature })}
            placeholder="Added to the end of new messages"
            placeholderTextColor={c.faint}
            selectionColor={c.orange}
            style={[styles.signature, { color: c.text, backgroundColor: c.bg, borderColor: c.line }]}
          />
        </View>
        {open && (
          <>
            <Divider />
            <Row icon={Lock} title="Lock this inbox" detail={`Forgets the password for ${mailbox}`} onPress={lockInbox} trailing={<View />} />
          </>
        )}
      </Group>

      <Group title="Notifications" index={3}>
        <PushSettings demo={demo} />
      </Group>

      <Group title="Appearance" index={3}>
        <View style={styles.block}>
          <Segmented label="Appearance" options={THEMES} value={prefs.theme} onChange={(theme) => prefs.set({ theme })} />
        </View>
      </Group>

      <Group title="Privacy" index={4}>
        <Row
          icon={ScanFace}
          title="App lock"
          detail={unavailable ?? "Ask for your face, fingerprint or passcode when the app opens."}
          trailing={<Toggle label="App lock" value={!unavailable && prefs.appLock} disabled={!!unavailable} onChange={setAppLock} />}
        />
        {!!lockNote && (
          <Animated.View entering={fadeIn} style={styles.note}>
            <Txt variant="small" tone="danger" accessibilityLiveRegion="polite">{lockNote}</Txt>
          </Animated.View>
        )}
        <Divider />
        <Row
          icon={Vibrate}
          title="Haptics"
          detail="Small taps as you swipe and choose."
          trailing={
            <Toggle
              label="Haptics"
              value={prefs.haptics}
              onChange={(haptics) => {
                prefs.set({ haptics });
                haptic.select();
              }}
            />
          }
        />
      </Group>

      <Group title="Account" index={5}>
        <Row icon={Building2} title="Workspace" detail="Sending, storage and domains" onPress={() => router.push("/workspace")} />
        <Divider />
        <Row icon={MonitorSmartphone} title="Signed-in devices" onPress={() => router.push("/sessions")} />
      </Group>

      <Group title="About" index={6}>
        <Row title="Version" trailing={<Txt tone="muted">{Constants.expoConfig?.version ?? "Unknown"}</Txt>} />
        <Divider />
        <Row
          icon={ExternalLink}
          title="MailPines on the web"
          onPress={() => void WebBrowser.openBrowserAsync(API_ORIGIN).catch(() => toast.error("The page couldn't be opened."))}
        />
        <Divider />
        <Row icon={FileText} title="Open source licences" detail={licences ? "Hide" : "Fonts used in this app"} onPress={() => setLicences(!licences)} />
        {licences && (
          <Animated.View entering={fadeIn} style={styles.block}>
            <Txt variant="small" tone="muted" selectable>{FONT_LICENCES}</Txt>
          </Animated.View>
        )}
      </Group>

      <Group index={7}>
        <Row
          icon={LogOut}
          danger
          title={demo ? "Leave demo" : "Sign out"}
          onPress={() => {
            Keyboard.dismiss();
            setAsking(true);
          }}
        />
      </Group>

      <Confirm
        visible={asking}
        title={demo ? "Leave the demo?" : "Sign out?"}
        message={
          demo
            ? "Changes you made to the demo inbox will be cleared."
            : "Saved mailbox passwords will be removed from this phone. Your mail stays on the server."
        }
        action={demo ? "Leave demo" : "Sign out"}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          leaving.current = true;
          setAsking(false);
        }}
        onClosed={() => {
          // The root layout moves to the welcome screen by itself.
          if (leaving.current) void useSession.getState().signOut().catch(() => {});
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  profile: { flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg, borderRadius: radius.xl, borderWidth: 1 },
  demo: { padding: space.lg, borderRadius: radius.lg, gap: space.xs },
  block: { padding: space.lg, gap: space.sm },
  note: { paddingHorizontal: space.lg, paddingBottom: space.md },
  signature: {
    minHeight: 96,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: space.md,
    fontFamily: font.regular,
    fontSize: 16,
    textAlignVertical: "top",
    outlineWidth: 0,
  },
});
