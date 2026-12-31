import { useRouter } from "expo-router";
import { ArrowLeft, Clock, Lock, Search, SearchX, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { folderOf } from "@/core/cache";
import { useMailActions, useMessages, usePrefetch } from "@/core/mail";
import { useSession } from "@/core/session";
import type { Message } from "@/core/types";
import { enter, fadeIn, spring } from "@/motion";
import { font, radius, useTheme } from "@/theme";
import { IconButton } from "@/ui/button";
import { Empty } from "@/ui/misc";
import { Txt } from "@/ui/text";
import { TITLE } from "./layout";
import { MessageRow } from "./message-row";
import { forgetAll, remember, useRecent } from "./recent";
import { LoadError, RowSkeletons } from "./states";

/** Mounted only for a non-empty query, so no request ever asks for everything. */
function Results({ query, bottom }: { query: string; bottom: number }) {
  const router = useRouter();
  const { messages, folders, loading, error, refresh, loadMore, loadingMore } = useMessages("all", query);
  const actions = useMailActions();
  const onPressIn = usePrefetch();
  const onOpen = useCallback(
    (m: Message) => {
      remember(query);
      router.push({ pathname: "/message/[id]", params: { id: m.id } });
    },
    [router, query],
  );
  const onStar = useCallback((m: Message) => void actions.setStarred(m, !m.keywords.$flagged), [actions]);

  if (loading) return <RowSkeletons count={6} />;
  if (error) return <LoadError message={error.message} onRetry={() => void refresh()} />;
  return (
    <Animated.View entering={fadeIn} style={styles.fill}>
      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        initialNumToRender={10}
        windowSize={11}
        contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom + 24 }}
        renderItem={({ item }) => {
          const role = folderOf(item, folders);
          return (
            <MessageRow
              message={item}
              outgoing={role === "sent" || role === "drafts"}
              tag={role}
              highlight={query}
              onOpen={onOpen}
              onPressIn={onPressIn}
              onStar={onStar}
            />
          );
        }}
        ListEmptyComponent={
          <Empty icon={SearchX} title="No results" text="Try another word, a name or an email address." />
        }
        ListFooterComponent={loadingMore ? <RowSkeletons count={2} /> : undefined}
      />
    </Animated.View>
  );
}

export function SearchScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const unlocked = useSession((s) => !!s.mailbox && s.unlocked.includes(s.mailbox));
  const recent = useRecent((s) => s.items);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [text, setText] = useState("");
  const [settled, setSettled] = useState("");
  // Clearing the field takes effect at once; typing waits for a pause.
  const query = text.trim() ? settled : "";

  useEffect(() => {
    const t = setTimeout(() => setSettled(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  // The field drops from where the large title sits into the top bar.
  const drop = useSharedValue(TITLE);
  useEffect(() => {
    drop.value = withSpring(0, spring.gentle);
  }, [drop]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: drop.value }] }));

  const use = (value: string) => {
    setText(value);
    setSettled(value);
  };

  return (
    <View style={[styles.fill, { backgroundColor: c.bg, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={[styles.column, { paddingTop: insets.top }]}>
        <Animated.View style={[styles.bar, slide]}>
          <IconButton
            icon={ArrowLeft}
            label="Back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          />
          <View style={[styles.field, { backgroundColor: c.surface, borderColor: c.line }]}>
            <Search size={18} color={c.muted} />
            <TextInput
              ref={input}
              autoFocus
              value={text}
              onChangeText={setText}
              onSubmitEditing={() => {
                setSettled(text.trim());
                remember(text);
              }}
              placeholder="Search all mail"
              placeholderTextColor={c.faint}
              accessibilityLabel="Search all mail"
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
              selectionColor={c.orange}
              style={[styles.input, { color: c.text }]}
            />
            {!!text && (
              <IconButton
                icon={X}
                label="Clear search"
                size={18}
                color={c.muted}
                onPress={() => {
                  use("");
                  input.current?.focus();
                }}
              />
            )}
          </View>
        </Animated.View>

        {!unlocked ? (
          <Empty icon={Lock} title="Inbox locked" text="Unlock this mailbox to search its mail." />
        ) : query ? (
          <Results key={query} query={query} bottom={insets.bottom} />
        ) : text.trim() ? (
          <RowSkeletons count={6} />
        ) : recent.length ? (
          <View>
            <View style={styles.recentHead}>
              <Txt variant="label" tone="muted" accessibilityRole="header">
                Recent searches
              </Txt>
              <Pressable accessibilityRole="button" onPress={forgetAll} style={styles.clear}>
                <Txt variant="label">Clear</Txt>
              </Pressable>
            </View>
            {recent.map((item, i) => (
              <Animated.View key={item} entering={enter(i)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Search for ${item}`}
                  onPress={() => use(item)}
                  style={({ pressed }) => [styles.recent, pressed && { backgroundColor: c.pressed }]}
                >
                  <Clock size={18} color={c.muted} />
                  <Txt numberOfLines={1} style={styles.flex}>
                    {item}
                  </Txt>
                </Pressable>
              </Animated.View>
            ))}
          </View>
        ) : (
          <Empty icon={Search} title="Search your mail" text="Look for a name, an address or a word in any folder." />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex: { flex: 1 },
  column: { flex: 1, width: "100%", maxWidth: 760, alignSelf: "center" },
  bar: { flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 6, paddingRight: 12, paddingVertical: 4 },
  field: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 14,
    paddingRight: 2,
    borderWidth: 1,
    borderRadius: radius.pill,
  },
  input: { flex: 1, minHeight: 44, padding: 0, fontFamily: font.regular, fontSize: 16, outlineWidth: 0 },
  recentHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 8 },
  clear: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  recent: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 },
});
