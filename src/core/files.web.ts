import type { Attachment, OutgoingFile } from "./types";
import { credentialsFor, getBackend } from "./session";

/** Demo preview only. */
export const imageType = (a: { name?: string; type?: string }) => (a.type?.startsWith("image/") ? a.type : null);
export const safeName = (name?: string) => name || "attachment";
export const pickFile = async (): Promise<OutgoingFile | null> => ({
  name: "proposal.pdf",
  size: 184320,
  mime: "application/pdf",
  base64: "",
});
export async function fetchAttachment(mailbox: string, a: Attachment): Promise<string> {
  const data = await getBackend().download(credentialsFor(mailbox), a.blobId, safeName(a.name));
  return URL.createObjectURL(new Blob([data as unknown as BlobPart], { type: a.type }));
}
export async function openAttachment(mailbox: string, a: Attachment): Promise<void> {
  window.open(await fetchAttachment(mailbox, a), "_blank", "noopener");
}
