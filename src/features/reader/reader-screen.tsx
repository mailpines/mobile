import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { MailX } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { folderOf } from "@/core/cache";
import { draftFrom } from "@/core/compose";
import { imageType } from "@/core/files";
import { useFolders, useMailActions, useMessage } from "@/core/mail";
import { useIdentities, useSession } from "@/core/session";
import type { Attachment, Message } from "@/core/types";
import { enter, reflow, timing } from "@/motion";
import { font, space, useTheme } from "@/theme";
import { Empty, Skeleton } from "@/ui/misc";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";
import { ActionBar } from "./action-bar";
import { Attachments, shareAttachment } from "./attachments";
import { ImageViewer, type ViewerImage } from "./image-viewer";
import { LinkSheet, type PendingLink } from "./link-sheet";
import { checkLink } from "./links";
import { MessageBody } from "./message-body";
import { isInline, MAX_INLINE_BYTES } from "./messages";
import { SenderCard } from "./sender-card";
import { TopBar } from "./top-bar";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

type OpenProps = {
  message: Message;
  loading: boolean;
  error: Error | null;
  retry: () => void;
};

function OpenMessage({ message, loading, error, retry }: OpenProps) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const client = useQueryClient();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const mine = useIdentities().map((a) => a.address);
  const folders = useFolders();
  const actions = useMailActions();
  const role = folderOf(message, folders);
  const draft = role === "drafts" || !!message.keywords.$draft;
  const replyAll = !draft && draftFrom("replyAll", message, mine).to.split(",").filter(Boolean).length > 1;
  // Pictures drawn inside the message are hidden; ones too large or odd to draw keep their card.
  const attachments: Attachment[] = (message.attachments ?? []).filter(
    (a) => !(isInline(a, message.html) && a.size <= MAX_INLINE_BYTES && imageType(a)),
  );

  const [viewing, setViewing] = useState<ViewerImage | null>(null);
  const [link, setLink] = useState<PendingLink | null>(null);
  const [barHeight, setBarHeight] = useState(90);
  // Only animate the layout once the person has started touching things.
  const [settled, setSettled] = useState(false);

  // A moved message must be read again next time, or it shows its old folder.
  const moved = useRef(false);
  useEffect(
    () => () => {
      if (moved.current) client.removeQueries({ queryKey: ["mail", mailbox, "read", message.id] });
    },
    [client, mailbox, message.id],
  );

  const scrollY = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const viewHeight = useSharedValue(0);
  const titleEnd = useSharedValue(80);
  const barHidden = useSharedValue(0);
  const barTarget = useSharedValue(0);
  const barSize = useSharedValue(90);
  const progress = useDerivedValue(() => {
    const max = contentHeight.value - viewHeight.value;
    return max > 8 ? Math.min(1, Math.max(0, scrollY.value / max)) : 0;
  });

  const onScroll = useAnimatedScrollHandler((event) => {
    const y = event.contentOffset.y;
    const step = y - scrollY.value;
    scrollY.value = y;
    let target = barTarget.value;
    // Always there at both ends, where a reply is most likely.
    if (y <= 24 || y >= contentHeight.value - viewHeight.value - 24) target = 0;
    else if (step > 4) target = 1;
    else if (step < -4) target = 0;
    if (target !== barTarget.value) {
      barTarget.value = target;
      barHidden.value = withTiming(target, timing.base);
    }
  });

  const largeTitle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, titleEnd.value], [1, 0.15], "clamp"),
    transform: [{ scale: interpolate(scrollY.value, [0, titleEnd.value], [1, 0.96], "clamp") }],
  }));

  const leave = (change: () => void) => {
    if (moved.current) return;
    moved.current = true;
    change();
    goBack();
  };

  const subject = message.subject || "(no subject)";

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <TopBar
        title={subject}
        scrollY={scrollY}
        titleEnd={titleEnd}
        progress={progress}
        onBack={goBack}
        actions={{
          starred: !!message.keywords.$flagged,
          role,
          draft,
          onStar: () => actions.setStarred(message, !message.keywords.$flagged),
          onMove: (to) => leave(() => void actions.move(message, to)),
          onUnread: () => leave(() => void actions.setSeen(message, false)),
        }}
      />
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        onTouchStart={() => setSettled(true)}
        onLayout={(e) => {
          viewHeight.value = e.nativeEvent.layout.height;
        }}
        onContentSizeChange={(_w, h) => {
          contentHeight.value = h;
        }}
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(barHeight, bottom) + space.xl }]}
      >
        <View style={styles.column}>
          <Animated.View
            style={[styles.subject, largeTitle]}
            onLayout={(e) => {
              titleEnd.value = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
            }}
          >
            <Txt selectable accessibilityRole="header" style={styles.subjectText}>
              {subject}
            </Txt>
          </Animated.View>
          <SenderCard message={message} mine={mine} />
          <Animated.View layout={settled ? reflow : undefined} style={styles.below}>
            <MessageBody
              message={message}
              mailbox={mailbox}
              loading={loading}
              error={error}
              onRetry={retry}
              onLink={(href, text) => {
                const target = checkLink(href);
                if (target) setLink({ target, text });
                else toast.show("This link can't be opened.");
              }}
            />
            <Attachments attachments={attachments} mailbox={mailbox} viewing={viewing?.attachment ?? null} onOpenImage={setViewing} />
          </Animated.View>
        </View>
      </Animated.ScrollView>
      <ActionBar
        hidden={barHidden}
        height={barSize}
        draft={draft}
        replyAll={replyAll}
        onLayout={setBarHeight}
        onAction={(mode) => router.push({ pathname: "/compose", params: { mode, id: message.id } })}
      />
      {viewing && (
        <ImageViewer image={viewing} onClose={() => setViewing(null)} onShare={() => void shareAttachment(mailbox, viewing.attachment)} />
      )}
      <LinkSheet link={link} onClose={() => setLink(null)} />
    </View>
  );
}

export function ReaderScreen({ id }: { id: string }) {
  const { c } = useTheme();
  const { message, loading, error, retry } = useMessage(id);
  const scrollY = useSharedValue(0);
  const titleEnd = useSharedValue(80);
  const progress = useSharedValue(0);

  if (message) return <OpenMessage key={message.id} message={message} loading={loading} error={error} retry={retry} />;
  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <TopBar title="" scrollY={scrollY} titleEnd={titleEnd} progress={progress} onBack={goBack} />
      {error ? (
        <Empty icon={MailX} title="Couldn't open this message" text={error.message} action="Try again" onAction={() => retry()} />
      ) : (
        <Animated.View entering={enter(0)} style={[styles.content, styles.column, styles.loading]}>
          <Skeleton width="78%" height={28} />
          <Skeleton height={68} round={20} delay={90} />
          <Skeleton width="92%" delay={180} />
          <Skeleton width="64%" delay={270} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.sm },
  column: { width: "100%", maxWidth: 760, alignSelf: "center", gap: space.lg },
  subject: { transformOrigin: "left center" },
  subjectText: { fontFamily: font.bold, fontSize: 24, lineHeight: 31, letterSpacing: -0.4 },
  below: { gap: space.xl },
  loading: { gap: space.lg },
});
