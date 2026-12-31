import type { Folder, ListScope, MailPage, Message } from "./types.ts";

/** Pure list updates, so the screen can change before the server answers. */
export type Pages = { pages: MailPage[]; pageParams: unknown[] };
export type Change =
  | { kind: "star"; message: Message; value: boolean }
  | { kind: "seen"; message: Message; value: boolean }
  | { kind: "move"; message: Message; to: string };

/** The folder a message is in, by role. Starred and search lists mix folders. */
export function folderOf(message: Message, folders: Folder[]): string | undefined {
  return folders.find((f) => f.role && message.mailboxIds?.[f.id])?.role ?? undefined;
}

const bump = (folders: Folder[], role: string | undefined, by: number) =>
  role ? folders.map((f) => (f.role === role ? { ...f, unreadEmails: Math.max(0, f.unreadEmails + by) } : f)) : folders;

export function applyChange(data: Pages, scope: ListScope, change: Change): Pages {
  const { message } = change;
  const current = data.pages.flatMap((p) => p.messages).find((m) => m.id === message.id) ?? message;
  const firstFolders = data.pages[0]?.folders ?? [];
  const from = folderOf(current, firstFolders) ?? (scope === "starred" || scope === "all" ? undefined : scope);
  const unread = !current.keywords.$seen;
  const removes =
    (change.kind === "star" && scope === "starred" && !change.value) ||
    (change.kind === "move" && scope !== "starred" && scope !== "all" && scope !== change.to);
  const present = data.pages.some((p) => p.messages.some((m) => m.id === message.id));

  const patch = (m: Message): Message => {
    if (change.kind === "move") {
      const target = firstFolders.find((f) => f.role === change.to);
      return target ? { ...m, mailboxIds: { [target.id]: true } } : m;
    }
    const key = change.kind === "star" ? "$flagged" : "$seen";
    return { ...m, keywords: { ...m.keywords, [key]: change.value } };
  };

  return {
    ...data,
    pages: data.pages.map((page) => {
      let folders = page.folders;
      if (change.kind === "seen" && unread === change.value) folders = bump(folders, from, change.value ? -1 : 1);
      if (change.kind === "move" && unread && from !== change.to) {
        folders = bump(bump(folders, from, -1), change.to, 1);
      }
      return {
        folders,
        total: removes && present ? Math.max(0, page.total - 1) : page.total,
        messages: removes
          ? page.messages.filter((m) => m.id !== message.id)
          : page.messages.map((m) => (m.id === message.id ? patch(m) : m)),
      };
    }),
  };
}

/** Offset paging can repeat a row when mail arrives between two requests. */
export function flatten(data: Pages | undefined): Message[] {
  const seen = new Set<string>();
  return (data?.pages ?? []).flatMap((p) => p.messages).filter((m) => !seen.has(m.id) && !!seen.add(m.id));
}
