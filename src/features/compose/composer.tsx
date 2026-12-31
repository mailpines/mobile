import { router, usePreventRemove } from "expo-router";
import { Paperclip, Send, X } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { AccessibilityInfo, ActivityIndicator, Keyboard, Platform, ScrollView, StyleSheet, TextInput, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { draftProblem, parseRecipients } from "@/core/compose";
import { pickFile } from "@/core/files";
import { queryClient } from "@/core/mail";
import { outboxBusy, useOutbox } from "@/core/outbox";
import { credentialsFor, getBackend, useIdentities, useSession } from "@/core/session";
import type { Draft, Message, OutgoingFile } from "@/core/types";
import { fadeIn, fadeOut, reflow, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { font, radius, space, useTheme } from "@/theme";
import { Button, IconButton } from "@/ui/button";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { toast, ToastHost } from "@/ui/toast";
import { AttachmentCard, QuoteCard } from "./cards";
import { FromRow } from "./from-row";
import { useShake } from "./motion";
import { Recipients, type RecipientsHandle } from "./recipients";
import { SendFlight } from "./send-flight";
import { Sheet } from "./sheet";
import { useKeyboardOverlap } from "./use-keyboard-overlap";

export type ComposeSeed = {
  draft: Draft;
  /** The mailbox the message leaves from. */
  mailbox: string;
  title: string;
  /** A draft that only exists here, so closing must always ask. */
  restored?: boolean;
  quoted?: Message;
  note?: string;
};

/** What decides whether closing would lose something. */
const fingerprint = (d: Draft) => JSON.stringify([d.from, parseRecipients(d.to), d.subject, d.body, d.file?.name, d.file?.size]);

type Ask = "save" | "subject" | null;

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function SendButton({ ready, onPress }: { ready: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const awake = useDerivedValue(() => withTiming(ready ? 1 : 0, timing.base), [ready]);
  const lift = useDerivedValue(() => withSpring(ready ? 1 : 0.92, spring.bouncy), [ready]);
  const box = useAnimatedStyle(() => ({ transform: [{ scale: lift.value }] }));
  const on = useAnimatedStyle(() => ({ opacity: awake.value }));
  const off = useAnimatedStyle(() => ({ opacity: 1 - awake.value }));
  const label = (color: string) => (
    <>
      <Send size={16} color={color} strokeWidth={2.2} />
      <Txt variant="strong" style={{ color }} maxFontSizeMultiplier={1.4}>
        Send
      </Txt>
    </>
  );
  return (
    <Press onPress={onPress} feedback={false} accessibilityLabel="Send" accessibilityHint={ready ? undefined : "Says what is missing"}>
      <Animated.View style={[styles.send, box]}>
        <Animated.View style={[styles.sendFill, { backgroundColor: c.raised }, off]}>{label(c.muted)}</Animated.View>
        <Animated.View style={[styles.sendFill, { backgroundColor: c.primary }, on]}>{label(c.onPrimary)}</Animated.View>
        {/* Keeps the button as wide as its content at any text size. */}
        <View style={[styles.sendFill, styles.sizer]}>{label(c.muted)}</View>
      </Animated.View>
    </Press>
  );
}

export function Composer({ seed }: { seed: ComposeSeed }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { ref: rootRef, overlap } = useKeyboardOverlap();

  const current = useSession((s) => s.mailbox);
  const own = useIdentities();
  const identities = current === seed.mailbox ? own : [{ address: seed.draft.from, mb: 0 }];

  const [from, setFrom] = useState(seed.draft.from);
  const [chips, setChips] = useState(() => parseRecipients(seed.draft.to));
  const [pending, setPending] = useState("");
  const [subject, setSubject] = useState(seed.draft.subject);
  const [body, setBody] = useState(seed.draft.body);
  const [file, setFile] = useState<OutgoingFile | undefined>(seed.draft.file);
  const [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const outboxPhase = useOutbox((s) => s.item?.phase);
  const [sending, setSending] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [initial] = useState(() => fingerprint(seed.draft));

  const draft: Draft = {
    from,
    to: [...chips, pending.trim()].filter(Boolean).join(", "),
    subject,
    body,
    reply: seed.draft.reply,
    file,
  };
  const problem = draftProblem(draft);
  const dirty = seed.restored ? !!(draft.to || subject.trim() || body.trim() || file) : fingerprint(draft) !== initial;
  const reason = busy && outboxPhase && outboxPhase !== "sent"
    ? outboxPhase === "failed"
      ? "Your last message didn't send. Edit or dismiss it first."
      : "Your previous message is still being sent. This draft stays here."
    : tried
      ? problem
      : null;

  const recipients = useRef<RecipientsHandle>(null);
  const subjectInput = useRef<ComponentRef<typeof TextInput>>(null);
  const bodyInput = useRef<ComponentRef<typeof TextInput>>(null);
  const caret = useRef({ start: 0, end: 0 });
  const askedSubject = useRef(false);
  const sent = useRef(false);
  const blocked = useRef<(() => void) | null>(null);
  const [subjectStyle, shakeSubject] = useShake();
  const [bodyStyle, shakeBody] = useShake();
  const [fileStyle, shakeFile] = useShake();

  usePreventRemove(!leaving && !sending && (dirty || ask !== null), ({ repeat }) => {
    if (saving) return;
    if (ask) return setAsk(null);
    blocked.current = repeat;
    Keyboard.dismiss();
    setAsk("save");
  });
  // Runs after the guard above has been lifted.
  useEffect(() => {
    if (!leaving) return;
    if (blocked.current) blocked.current();
    else close();
  }, [leaving]);

  // A shorter text box can leave the caret under the keyboard until the next key.
  useEffect(() => {
    if (!overlap || !bodyInput.current?.isFocused()) return;
    const t = setTimeout(() => bodyInput.current?.setSelection(caret.current.start, caret.current.end), 60);
    return () => clearTimeout(t);
  }, [overlap]);

  const requestClose = () => {
    Keyboard.dismiss();
    if (!dirty) return setLeaving(true);
    blocked.current = null;
    setSaveError(null);
    setAsk("save");
  };

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      await getBackend().saveDraft(credentialsFor(seed.mailbox), draft);
      toast.show("Draft saved");
      queryClient.invalidateQueries({ queryKey: ["mail", seed.mailbox, "list"] });
      setAsk(null);
      setLeaving(true);
    } catch (e) {
      const why = e instanceof Error ? e.message : "Please try again.";
      setSaveError(`The draft wasn't saved. ${why}`);
      haptic.error();
    } finally {
      setSaving(false);
    }
  }

  function send() {
    if (sent.current) return;
    setBusy(false);
    if (pending.trim()) {
      setChips(parseRecipients(draft.to));
      setPending("");
    }
    if (problem) {
      setTried(true);
      haptic.error();
      AccessibilityInfo.announceForAccessibility(problem);
      if (/recipient|email address|people/.test(problem)) recipients.current?.shake();
      else if (/subject/.test(problem)) shakeSubject();
      else if (/too long/.test(problem)) shakeBody();
      else shakeFile();
      return;
    }
    if (outboxBusy()) {
      setBusy(true);
      haptic.error();
      AccessibilityInfo.announceForAccessibility("Your previous message has not finished sending.");
      return;
    }
    if (!subject.trim() && !askedSubject.current) {
      askedSubject.current = true;
      Keyboard.dismiss();
      return setAsk("subject");
    }
    deliver();
  }

  function deliver() {
    if (sent.current) return;
    if (outboxBusy()) return setBusy(true);
    sent.current = true;
    // Queued first: nothing depends on the animation finishing.
    useOutbox.getState().queue(seed.mailbox, draft);
    Keyboard.dismiss();
    blocked.current = null;
    setAsk(null);
    setSending(true);
    if (reduced) {
      haptic.success();
      setLeaving(true);
    }
  }

  async function attach() {
    Keyboard.dismiss();
    setPicking(true);
    try {
      const picked = await pickFile();
      if (picked) setFile(picked);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That file couldn't be added.");
    } finally {
      setPicking(false);
    }
  }

  const flying = sending && !reduced;
  const content = useAnimatedStyle(() => ({ opacity: withTiming(flying ? 0 : 1, { duration: 90 }) }));
  // iOS sheets already start below the status bar.
  const top = Platform.OS === "ios" ? space.sm : insets.top + space.xs;

  return (
    <View ref={rootRef} collapsable={false} style={[styles.screen, { backgroundColor: c.bg }]}>
      <Animated.View
        style={[
          styles.content,
          { paddingTop: top, paddingBottom: Math.max(overlap, insets.bottom), paddingLeft: insets.left, paddingRight: insets.right },
          { pointerEvents: sending ? "none" : "auto" },
          content,
        ]}
      >
        <View style={styles.column}>
          <View style={styles.header}>
            <IconButton icon={X} label="Close" onPress={requestClose} />
            <Txt variant="heading" numberOfLines={1} accessibilityRole="header" style={styles.title}>
              {seed.title}
            </Txt>
            <SendButton ready={!problem} onPress={send} />
          </View>
          {!!reason && (
            <Animated.View entering={fadeIn} exiting={fadeOut} style={[styles.reason, { backgroundColor: c.dangerBg }]}>
              <Txt variant="small" tone="danger" accessibilityLiveRegion="polite">
                {reason}
              </Txt>
            </Animated.View>
          )}

          <ScrollView style={styles.fields} keyboardShouldPersistTaps="handled" keyboardDismissMode="none">
            <Recipients
              ref={recipients}
              mailbox={seed.mailbox}
              own={identities.map((i) => i.address)}
              chips={chips}
              text={pending}
              onChange={(nextChips, text) => {
                setChips(nextChips);
                setPending(text);
                setBusy(false);
              }}
              autoFocus={!chips.length}
              onSubmit={() => subjectInput.current?.focus()}
            />
            <FromRow identities={identities} value={from} onChange={setFrom} />
            <Animated.View layout={reflow}>
              <Animated.View style={[styles.subjectRow, { borderBottomColor: c.line }, subjectStyle]}>
                <TextInput
                  ref={subjectInput}
                  value={subject}
                  onChangeText={setSubject}
                  placeholder="Subject"
                  placeholderTextColor={c.faint}
                  accessibilityLabel="Subject"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => bodyInput.current?.focus()}
                  maxFontSizeMultiplier={1.8}
                  selectionColor={c.orange}
                  style={[styles.subject, { color: c.text }]}
                />
                {picking ? (
                  <View style={styles.spinner}>
                    <ActivityIndicator color={c.muted} />
                  </View>
                ) : (
                  <IconButton icon={Paperclip} label={file ? "Replace attachment" : "Attach a file"} onPress={attach} color={c.muted} />
                )}
              </Animated.View>
            </Animated.View>
            {file && (
              <Animated.View style={fileStyle}>
                <AttachmentCard file={file} onRemove={() => setFile(undefined)} />
              </Animated.View>
            )}
            {!!seed.note && (
              <Txt variant="small" tone="muted" style={styles.note}>
                {seed.note}
              </Txt>
            )}
            {seed.quoted && <QuoteCard message={seed.quoted} />}
          </ScrollView>

          {/* The text box scrolls itself, which keeps the caret in view on both platforms. */}
          <Animated.View style={[styles.bodyWrap, bodyStyle]}>
            <TextInput
              ref={bodyInput}
              value={body}
              onChangeText={setBody}
              multiline
              autoFocus={chips.length > 0}
              placeholder="Write your message"
              placeholderTextColor={c.faint}
              accessibilityLabel="Message"
              maxFontSizeMultiplier={1.8}
              selectionColor={c.orange}
              textAlignVertical="top"
              onSelectionChange={(e) => {
                caret.current = e.nativeEvent.selection;
              }}
              style={[styles.body, { color: c.text }]}
            />
          </Animated.View>
        </View>
      </Animated.View>

      {ask === "save" && (
        <Sheet title="Save this draft?" text={saveError ?? undefined} onClose={() => !saving && setAsk(null)}>
          <Button title="Save draft" onPress={save} busy={saving} />
          <Button
            title="Discard"
            kind="danger"
            disabled={saving}
            onPress={() => {
              setAsk(null);
              setLeaving(true);
            }}
          />
          <Button title="Keep writing" kind="plain" disabled={saving} onPress={() => setAsk(null)} />
        </Sheet>
      )}
      {ask === "subject" && (
        <Sheet title="Send without a subject?" onClose={() => setAsk(null)}>
          <Button title="Send" onPress={deliver} />
          <Button
            title="Add a subject"
            kind="plain"
            onPress={() => {
              setAsk(null);
              subjectInput.current?.focus();
            }}
          />
        </Sheet>
      )}
      {flying && <SendFlight subject={!!subject.trim()} onDone={() => setLeaving(true)} />}
      {/* The root toast host sits behind an iOS sheet, so this screen needs its own. */}
      {Platform.OS === "ios" && <ToastHost />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1 },
  column: { flex: 1, width: "100%", maxWidth: 720, alignSelf: "center" },
  header: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.sm, paddingRight: space.md, minHeight: 52 },
  title: { flex: 1 },
  send: { minHeight: 44, justifyContent: "center" },
  sendFill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
  },
  sizer: { position: "relative", minHeight: 44, opacity: 0 },
  reason: { marginHorizontal: space.lg, marginBottom: space.xs, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.sm },
  fields: { flexGrow: 0, flexShrink: 1 },
  subjectRow: { flexDirection: "row", alignItems: "center", paddingLeft: space.lg, paddingRight: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  subject: { flex: 1, minHeight: 50, paddingVertical: 10, fontFamily: font.semibold, fontSize: 16, outlineWidth: 0 },
  spinner: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  note: { paddingHorizontal: space.lg, paddingTop: space.md },
  bodyWrap: { flexGrow: 1, flexShrink: 0, flexBasis: 110 },
  body: { flex: 1, padding: space.lg, paddingTop: space.md, fontFamily: font.regular, fontSize: 16, lineHeight: 24, outlineWidth: 0 },
});
