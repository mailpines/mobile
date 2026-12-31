import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { MAX_FILE_BYTES } from "./config";
import { credentialsFor, getBackend } from "./session";
import type { Attachment, OutgoingFile } from "./types";

const IMAGE: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
};
/** The image type to render, or null when the attachment is not a safe image. */
export function imageType(a: { name?: string; type?: string }): string | null {
  const type = (a.type ?? "").toLowerCase().split(";")[0]!.trim();
  if (Object.values(IMAGE).includes(type)) return type;
  return IMAGE[(a.name ?? "").toLowerCase().split(".").pop() ?? ""] ?? null;
}

// Attachment names come from strangers: keep only a plain file name.
export const safeName = (name?: string) =>
  (name ?? "").replace(/[/\\:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").slice(-120) || "attachment";

/** Null when the person cancels. Throws a readable error when the file is too large. */
export async function pickFile(): Promise<OutgoingFile | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  const asset = r.canceled ? undefined : r.assets[0];
  if (!asset) return null;
  if ((asset.size ?? 0) > MAX_FILE_BYTES) throw new Error("Attachments can be up to 5 MB.");
  const file = new File(asset.uri);
  const base64 = await file.base64();
  const size = asset.size ?? Math.floor(base64.length * 0.75);
  if (size > MAX_FILE_BYTES) throw new Error("Attachments can be up to 5 MB.");
  return { name: safeName(asset.name), size, mime: asset.mimeType, base64, uri: asset.uri };
}

/** Downloads into the app's private cache and returns a file URI. */
export async function fetchAttachment(mailbox: string, a: Attachment): Promise<string> {
  const folder = a.blobId.replace(/[^a-zA-Z0-9_-]/g, "");
  const file = new File(Paths.cache, `${folder}-${safeName(a.name)}`);
  if (!file.exists) {
    const data = await getBackend().download(credentialsFor(mailbox), a.blobId, safeName(a.name));
    await file.write(data);
  }
  return file.uri;
}

/** Opens the system share sheet, which also offers Save to Files. */
export async function openAttachment(mailbox: string, a: Attachment): Promise<void> {
  await Sharing.shareAsync(await fetchAttachment(mailbox, a), { dialogTitle: safeName(a.name) });
}
