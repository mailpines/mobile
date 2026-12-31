import { useRouter } from "expo-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, RefreshControl, StyleSheet, View, type FlatList } from "react-native";
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { folderOf } from "@/core/cache";
import { section } from "@/core/format";
import { useMailActions, useMessages, usePrefetch } from "@/core/mail";
import { useSession } from "@/core/session";
import type { Folder, FolderRole, Message } from "@/core/types";
import { enter, reflow, spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { PushCard } from "@/features/push/push-card";
import { useTheme } from "@/theme";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";
import { headerHeight, SCROLLED, TITLE } from "./layout";
import { MessageRow } from "./message-row";
import { NewMailPill } from "./new-mail-pill";
import { ARM, HOLD, PullPine } from "./pull-pine";
import { FolderEmpty, LoadError, RowSkeletons } from "./states";
import { isSwiping, SwipeRow, type SwipeAction } from "./swipe-row";

type Item = { key: string; heading: string } | { key: string; message: Message; role: string; index: number };

/** Folders that have already made their entrance this run. */
const entered = new Set<string>();
const notch = () => haptic.notch();
/** A plain constant: worklets should not capture `Platform` itself. */
const IOS = Platform.OS === "ios";

type Actions = ReturnType<typeof useMailActions>;
type MailItemProps = {
  message: Message;
  folder: FolderRole;
  role: string;
  /** Set only for rows that should slide in. */
  delay?: number;
  owner: SharedValue<string | null>;
  actions: Actions;
  onOpen: (message: Message) => void;
  onPressIn: (id: string) => void;
  onStar: (message: Message) => void;
};

function MailItem({ message, folder, role, delay, owner, actions, onOpen, onPressIn, onStar }: MailItemProps) {
  const unread = !message.keywords.$seen;
  const starred = !!message.keywords.$flagged;
  const right = role === "archive" || role === "trash" || role === "junk" ? "inbox" : "archive";
  const left = role === "trash" ? "inbox" : "trash";
  const act = useCallback(
    (action: SwipeAction): Promise<unknown> => {
      if (action === "read") return actions.setSeen(message, !message.keywords.$seen);
      return actions.move(message, action);
    },
    [actions, message],
  );
  const spoken = useMemo(
    () => [
      { name: "archive", label: right === "inbox" ? "Move to Inbox" : "Archive" },
      ...(left === "trash" ? [{ name: "trash", label: "Move to Trash" }] : []),
      { name: "read", label: unread ? "Mark as read" : "Mark as unread" },
      { name: "star", label: starred ? "Remove star" : "Add star" },
    ],
    [right, left, unread, starred],
  );
  const onAccessibility = useCallback(
    (name: string) => {
      if (name === "star") onStar(message);
      else if (name === "read") act("read");
      else act(name === "trash" ? left : right);
    },
    [act, left, right, message, onStar],
  );
  // A mouse drag ends in a click on the web; that must not open the message.
  const open = useCallback((m: Message) => void (isSwiping() || onOpen(m)), [onOpen]);
  return (
    <Animated.View entering={delay === undefined ? undefined : enter(delay)}>
      <SwipeRow id={message.id} right={right} left={left} unread={unread} leaves={folder !== "starred"} owner={owner} onAction={act}>
        <MessageRow
          message={message}
          outgoing={role === "sent" || role === "drafts"}
          onOpen={open}
          onPressIn={onPressIn}
          onStar={onStar}
          actions={spoken}
          onAction={onAccessibility}
        />
      </SwipeRow>
    </Animated.View>
  );
}

function toItems(messages: Message[], folders: Folder[], folder: FolderRole): Item[] {
  const items: Item[] = [];
  let last = "";
  let index = 0;
  for (const message of messages) {
    const heading = section(message.receivedAt);
    if (heading !== last) items.push({ key: `heading-${heading}`, heading });
    last = heading;
    const role = folder === "starred" ? (folderOf(message, folders) ?? folder) : folder;
    items.push({ key: message.id, message, role, index: index++ });
  }
  return items;
}

type Props = {
  folder: FolderRole;
  scrollY: SharedValue<number>;
  /** 1 while the compose button should be folded. */
  folded: SharedValue<number>;
};

/** One folder. Mounted afresh for each folder and mailbox. */
export function FolderList({ folder, scrollY, folded }: Props) {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const { messages, folders, loading, error, refresh, loadMore, loadingMore } = useMessages(folder);
  const actions = useMailActions();
  const onPressIn = usePrefetch();
  const list = useRef<FlatList<Item>>(null);
  const owner = useSharedValue<string | null>(null);
  const top = headerHeight(insets.top);

  const onOpen = useCallback((m: Message) => router.push({ pathname: "/message/[id]", params: { id: m.id } }), [router]);
  const onStar = useCallback((m: Message) => void actions.setStarred(m, !m.keywords.$flagged), [actions]);
  const items = useMemo(() => toItems(messages, folders, folder), [messages, folders, folder]);

  // The entrance plays once per folder, never on scroll or pagination.
  const key = `${mailbox}:${folder}`;
  const [stagger, setStagger] = useState(() => !entered.has(key));
  useEffect(() => {
    if (!stagger || loading) return;
    const t = setTimeout(() => {
      entered.add(key);
      setStagger(false);
    }, 700);
    return () => clearTimeout(t);
  }, [stagger, loading, key]);

  // Which rows arrived since the last render, and whether the reader was away from the top.
  const [scrolled, setScrolled] = useState(false);
  const [pill, setPill] = useState(false);
  const [seen, setSeenRows] = useState<{ list: Message[] | null; newest: string; fresh: Set<string>; quiet: boolean; arrivals: number }>(
    { list: null, newest: "", fresh: new Set(), quiet: false, arrivals: 0 },
  );
  if (!loading && seen.list !== messages) {
    const known = new Set(seen.list?.map((m) => m.id));
    const fresh = new Set(
      seen.list ? messages.filter((m) => !known.has(m.id) && m.receivedAt > seen.newest).map((m) => m.id) : [],
    );
    const first = messages[0]?.receivedAt ?? "";
    setSeenRows({
      list: messages,
      newest: first > seen.newest ? first : seen.newest,
      fresh,
      quiet: scrolled && fresh.size > 0,
      arrivals: seen.arrivals + (fresh.size && scrolled ? 1 : 0),
    });
    if (scrolled && fresh.size) setPill(true);
  }

  const onScrolled = useCallback((away: boolean) => {
    setScrolled(away);
    if (!away) setPill(false);
  }, []);

  // Native keeps the reading position itself; browsers need the offset moved by hand.
  const contentHeight = useRef(0);
  const shift = useRef(false);
  useLayoutEffect(() => {
    if (Platform.OS === "web" && seen.arrivals) shift.current = true;
  }, [seen.arrivals]);
  const onContentSizeChange = (_w: number, h: number) => {
    const grown = h - contentHeight.current;
    contentHeight.current = h;
    if (!shift.current || grown <= 0) return;
    shift.current = false;
    list.current?.scrollToOffset({ offset: scrollY.get() + grown, animated: false });
  };

  // Pull to refresh.
  const hold = useSharedValue(0);
  const grow = useSharedValue(0);
  const armed = useSharedValue(false);
  const dragging = useSharedValue(false);
  const pulling = useSharedValue(false);
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const [result] = await Promise.all([refresh(), new Promise((done) => setTimeout(done, 700))]);
    if (result.isError) toast.error(result.error.message);
    setRefreshing(false);
    pulling.set(false);
    hold.set(withSpring(0, spring.gentle));
    grow.set(withTiming(0, timing.base));
  }, [refresh, pulling, hold, grow]);

  useEffect(() => {
    scrollY.set(withTiming(0, timing.fast));
    folded.set(withSpring(0, spring.gentle));
  }, [scrollY, folded]);

  const last = useSharedValue(0);
  const away = useSharedValue(false);
  const fold = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y;
      scrollY.value = y;

      const end = e.contentSize.height - e.layoutMeasurement.height;
      const step = y - last.value;
      last.value = y;
      let next = fold.value;
      if (y < 24) next = 0;
      else if (y < end) next = step > 3 ? 1 : step < -3 ? 0 : next;
      if (next !== fold.value) {
        fold.value = next;
        folded.value = withSpring(next, spring.gentle);
      }

      if (y > SCROLLED !== away.value) {
        away.value = y > SCROLLED;
        scheduleOnRN(onScrolled, away.value);
      }

      if (IOS && !pulling.value) {
        grow.value = Math.min(1, Math.max(0, -y / ARM));
        const ready = dragging.value && y <= -ARM;
        if (ready && !armed.value) scheduleOnRN(notch);
        if (dragging.value) armed.value = ready;
      }
    },
    onBeginDrag: () => {
      dragging.value = true;
      armed.value = false;
    },
    onEndDrag: () => {
      dragging.value = false;
      if (!IOS || !armed.value || pulling.value) return;
      armed.value = false;
      pulling.value = true;
      grow.value = 1;
      hold.value = withSpring(HOLD, spring.gentle);
      scheduleOnRN(onRefresh);
    },
  });
  const lowered = useAnimatedStyle(() => ({ transform: [{ translateY: hold.value }] }));

  const renderItem = ({ item }: { item: Item }) => {
    if ("heading" in item)
      return (
        <Txt variant="label" tone="muted" accessibilityRole="header" style={[styles.heading, { backgroundColor: c.bg }]}>
          {item.heading}
        </Txt>
      );
    const delay =
      stagger && item.index < 10 ? item.index : seen.fresh.has(item.key) && !seen.quiet ? 0 : undefined;
    return (
      <MailItem
        message={item.message}
        folder={folder}
        role={item.role}
        delay={delay}
        owner={owner}
        actions={actions}
        onOpen={onOpen}
        onPressIn={onPressIn}
        onStar={onStar}
      />
    );
  };

  return (
    <View style={styles.fill}>
      {IOS && <PullPine top={top} scrollY={scrollY} hold={hold} grow={grow} refreshing={refreshing} />}
      <Animated.View style={[styles.fill, lowered]}>
        <Animated.FlatList<Item>
          ref={list}
          data={items}
          keyExtractor={(item: Item) => item.key}
          renderItem={renderItem}
          onScroll={onScroll}
          scrollEventThrottle={16}
          itemLayoutAnimation={seen.quiet ? undefined : reflow}
          maintainVisibleContentPosition={scrolled ? { minIndexForVisible: 1 } : undefined}
          onContentSizeChange={onContentSizeChange}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={11}
          contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: insets.bottom + 100 }]}
          scrollIndicatorInsets={{ top: TITLE }}
          ListHeaderComponent={folder === "inbox" ? <PushCard /> : undefined}
          ListEmptyComponent={
            loading ? (
              <RowSkeletons count={8} />
            ) : error ? (
              <LoadError message={error.message} onRetry={() => void refresh()} />
            ) : (
              <FolderEmpty folder={folder} />
            )
          }
          ListFooterComponent={loadingMore ? <RowSkeletons count={2} /> : undefined}
          refreshControl={
            Platform.OS === "android" ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                progressViewOffset={top}
                colors={[c.ink]}
                progressBackgroundColor={c.sun}
              />
            ) : undefined
          }
        />
      </Animated.View>
      {pill && (
        <NewMailPill
          top={top - TITLE + 8}
          onPress={() => {
            setPill(false);
            list.current?.scrollToOffset({ offset: 0, animated: true });
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { flexGrow: 1 },
  heading: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6 },
});
