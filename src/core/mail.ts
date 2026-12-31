import { QueryClient, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState } from "react-native";
import { toast } from "@/ui/toast";
import { ApiError, type LiveStatus } from "./backend";
import { applyChange, flatten, folderOf, type Change } from "./cache";
import { PAGE_SIZE } from "./config";
import { credentialsFor, getBackend, handleUnauthorized, onSignOut, useSession } from "./session";
import type { Folder, ListScope, MailPage, Message } from "./types";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      gcTime: 30 * 60 * 1000,
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
  },
});
onSignOut(() => queryClient.clear());

const listKey = (box: string, folder: ListScope, search: string) => ["mail", box, "list", folder, search] as const;
const readKey = (box: string, id: string) => ["mail", box, "read", id] as const;

async function guarded<T>(mailbox: string, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) handleUnauthorized(mailbox);
    throw e;
  }
}

const NO_FOLDERS: Folder[] = [];

/** One folder, or a search across all mail when `search` is not empty. */
export function useMessages(folder: ListScope, search = "") {
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const unlocked = useSession((s) => s.unlocked.includes(mailbox));
  const scope: ListScope = search ? "all" : folder;
  const query = useInfiniteQuery({
    queryKey: listKey(mailbox, scope, search),
    enabled: unlocked,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      guarded(mailbox, () => getBackend().list(credentialsFor(mailbox), { folder: scope, search, offset: pageParam })),
    getNextPageParam: (last: MailPage, _all, offset: number) =>
      offset + PAGE_SIZE < last.total && last.messages.length ? offset + PAGE_SIZE : undefined,
  });
  const messages = useMemo(() => flatten(query.data), [query.data]);
  return {
    messages,
    folders: query.data?.pages[0]?.folders ?? NO_FOLDERS,
    total: query.data?.pages[0]?.total ?? 0,
    /** True only when there is nothing to show yet. */
    loading: query.isPending,
    error: query.data ? null : (query.error as Error | null),
    refreshing: query.isRefetching,
    refresh: query.refetch,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
    },
    loadingMore: query.isFetchingNextPage,
  };
}

/** Folder counts from whichever list was loaded last. */
export function useFolders(): Folder[] {
  return useMessages("inbox").folders;
}

/** Finds the list row for a message so the reader can show its header at once. */
function cachedRow(client: QueryClient, box: string, id: string): Message | undefined {
  for (const [, data] of client.getQueriesData<InfiniteData<MailPage>>({ queryKey: ["mail", box, "list"] })) {
    const hit = data?.pages.flatMap((p) => p.messages).find((m) => m.id === id);
    if (hit) return hit;
  }
}

/**
 * Opens a message and marks it read. `message` is the list row until the body
 * arrives, so `message.text === undefined` means the body is still loading.
 */
export function useMessage(id: string) {
  const client = useQueryClient();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const { setSeen } = useMailActions();
  const query = useQuery({
    queryKey: readKey(mailbox, id),
    staleTime: Infinity,
    queryFn: () => guarded(mailbox, () => getBackend().read(credentialsFor(mailbox), id, false)),
    placeholderData: () => cachedRow(client, mailbox, id),
  });
  const message = query.data;
  const loaded = !!message && message.text !== undefined;
  useEffect(() => {
    if (!loaded) return;
    const latest = cachedRow(client, mailbox, id) ?? message;
    if (latest && !latest.keywords.$seen) setSeen(latest, true);
    // Runs once per opened message; marking it unread later must stick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, id]);
  return { message, loading: !loaded && !query.isError, error: query.error as Error | null, retry: query.refetch };
}

/** Call from onPressIn: the body is usually ready by the time the reader opens. */
export function usePrefetch() {
  const client = useQueryClient();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  return useCallback(
    (id: string) =>
      void client.prefetchQuery({
        queryKey: readKey(mailbox, id),
        staleTime: Infinity,
        queryFn: () => getBackend().read(credentialsFor(mailbox), id, false),
      }),
    [client, mailbox],
  );
}

let settle: ReturnType<typeof setTimeout> | undefined;
let inFlight = 0;

const MOVED: Record<string, string> = {
  archive: "Archived",
  trash: "Moved to Trash",
  inbox: "Moved to Inbox",
  junk: "Moved to Spam",
};

/** Changes appear instantly, roll back if the server refuses, and can be undone. */
export function useMailActions() {
  const client = useQueryClient();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  return useMemo(() => {
    const lists = { queryKey: ["mail", mailbox, "list"] };
    async function run(change: Change, work: () => Promise<void>) {
      inFlight++;
      clearTimeout(settle);
      await client.cancelQueries(lists);
      const before = client.getQueriesData<InfiniteData<MailPage>>(lists);
      const opened = client.getQueryData<Message>(readKey(mailbox, change.message.id));
      for (const [key, data] of before) {
        if (data) client.setQueryData(key, applyChange(data, key[3] as ListScope, change));
      }
      if (opened && change.kind !== "move") {
        const flag = change.kind === "star" ? "$flagged" : "$seen";
        client.setQueryData(readKey(mailbox, opened.id), {
          ...opened,
          keywords: { ...opened.keywords, [flag]: change.value },
        });
      }
      try {
        await guarded(mailbox, work);
      } catch (e) {
        for (const [key, data] of before) client.setQueryData(key, data);
        if (opened) client.setQueryData(readKey(mailbox, opened.id), opened);
        toast.error(e instanceof Error ? e.message : "That didn't work. Please try again.");
      } finally {
        inFlight--;
        // Resync once a burst of swipes is finished, not after every one.
        clearTimeout(settle);
        settle = setTimeout(() => inFlight === 0 && client.invalidateQueries(lists), 900);
      }
    }
    const api = () => [getBackend(), credentialsFor(mailbox)] as const;
    function move(message: Message, to: string, quiet = false) {
      const folders =
        client.getQueriesData<InfiniteData<MailPage>>(lists).find(([, d]) => d?.pages[0])?.[1]?.pages[0]?.folders ?? [];
      const from = folderOf(message, folders);
      const done = run({ kind: "move", message, to }, async () => {
        const [backend, c] = api();
        await backend.move(c, message.id, to);
      });
      if (!quiet && from && from !== to) {
        toast.show(MOVED[to] ?? "Moved", {
          action: "Undo",
          onAction: () => done.then(() => move({ ...message, mailboxIds: undefined }, from, true)),
        });
      }
      return done;
    }
    return {
      setStarred: (message: Message, value: boolean) =>
        run({ kind: "star", message, value }, async () => {
          const [backend, c] = api();
          await backend.star(c, message.id, value);
        }),
      setSeen: (message: Message, value: boolean) =>
        run({ kind: "seen", message, value }, async () => {
          const [backend, c] = api();
          await backend.seen(c, message.id, value);
        }),
      /** Shows an Undo toast. */
      move: (message: Message, to: string) => move(message, to),
      archive: (message: Message) => move(message, "archive"),
      trash: (message: Message) => move(message, "trash"),
    };
  }, [client, mailbox]);
}

/** Keeps the open mailbox in sync while the app is on screen. Mount once. */
export function useLiveMail(): LiveStatus {
  const client = useQueryClient();
  const mailbox = useSession((s) => s.mailbox) ?? "";
  const unlocked = useSession((s) => s.unlocked.includes(mailbox));
  const [status, setStatus] = useState<LiveStatus>("connecting");
  useEffect(() => {
    if (!unlocked) return;
    let stop: (() => void) | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (inFlight === 0) client.invalidateQueries({ queryKey: ["mail", mailbox, "list"] });
      }, 250);
    };
    const start = () => {
      if (!stop) stop = getBackend().listen(credentialsFor(mailbox), sync, setStatus);
    };
    const pause = () => {
      stop?.();
      stop = undefined;
    };
    if (AppState.currentState !== "background") start();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        start();
        sync();
      } else if (s === "background") pause();
    });
    return () => {
      sub.remove();
      clearTimeout(timer);
      pause();
    };
  }, [client, mailbox, unlocked]);
  return status;
}
