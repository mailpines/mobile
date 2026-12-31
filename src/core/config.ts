import { parseOrigin } from "./origin.ts";

export const DEFAULT_ORIGIN = "https://mailpines.trqsh.uz";
export const API_ORIGIN = parseOrigin(process.env.EXPO_PUBLIC_API_ORIGIN, DEFAULT_ORIGIN);
export const PAGE_SIZE = 30;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_BODY_BYTES = 512 * 1024;
export const MAX_RECIPIENTS = 20;
/** How long a sent message can still be pulled back. */
export const UNDO_SEND_MS = 5000;
