import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { imageType } from "@/core/files";
import type { Attachment } from "@/core/types";
import { useTheme } from "@/theme";
import { readerDocument } from "./html";
import { inlineImages, MAX_INLINE_BYTES, parsePageMessage } from "./messages";
import { PURIFY } from "./purify.generated";

export type EmailBodyProps = {
  html: string;
  attachments: Attachment[];
  mailbox: string;
  onContent: (blocked: number, styled: boolean) => void;
  onLink: (href: string, text: string) => void;
  /** The formatted view cannot be shown safely: fall back to plain text. */
  onFailed: () => void;
  /** First time the page knows its size. */
  onReady: () => void;
};

function makeNonce() {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  // The policy is a second line of defence; the message never parses before sanitising.
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const ALLOWED = /^image\/(png|gif|jpeg|webp|avif)$/;
const inlineType = (a: Attachment) => {
  const type = imageType(a) ?? a.type?.toLowerCase().split(";")[0]?.trim() ?? "";
  return ALLOWED.test(type) ? type : null;
};

type Bridge = {
  /** Sends finished pictures into the page. */
  send: (images: Record<string, string>) => void;
  /** Downloads an attachment as bare base64. */
  load: (mailbox: string, a: Attachment) => Promise<string>;
};

/** The document and the page protocol, the same on phones and on the web. */
export function useEmailPage(props: EmailBodyProps, bridge: Bridge) {
  const { isDark } = useTheme();
  const document = useMemo(
    () => readerDocument({ html: props.html, mode: isDark ? "dark" : "light", nonce: makeNonce(), purify: PURIFY }),
    [props.html, isDark],
  );
  const [height, setHeight] = useState(0);
  const latest = useRef({ props, bridge });
  useEffect(() => {
    latest.current = { props, bridge };
  });
  // Bumped whenever the page is replaced, so slow downloads for the old one stop.
  const page = useRef(0);
  const heard = useRef(false);
  useEffect(() => {
    const counter = page;
    heard.current = false;
    // Never leave a skeleton on screen if the page stays silent.
    const timer = setTimeout(() => {
      if (!heard.current) latest.current.props.onFailed();
    }, 8000);
    return () => {
      clearTimeout(timer);
      counter.current++;
    };
  }, [document]);

  const receive = useCallback(async (raw: unknown) => {
    const message = parsePageMessage(raw);
    if (!message) return;
    const { props: p, bridge: b } = latest.current;
    switch (message.kind) {
      case "height":
        if (!heard.current) p.onReady();
        heard.current = true;
        setHeight(message.height);
        break;
      case "content":
        p.onContent(message.blocked, message.styled);
        break;
      case "failed":
        p.onFailed();
        break;
      case "link":
        p.onLink(message.href, message.text);
        break;
      case "cids": {
        const mine = page.current;
        for (const { cid, attachment } of inlineImages(message.cids, p.attachments)) {
          const type = inlineType(attachment);
          if (!type) continue;
          try {
            const data = await b.load(p.mailbox, attachment);
            if (mine !== page.current) return;
            if (data.length <= Math.ceil(MAX_INLINE_BYTES / 3) * 4) b.send({ [cid]: `data:${type};base64,${data}` });
          } catch {
            // A picture that will not download stays blank; the card below can retry it.
          }
        }
      }
    }
  }, []);

  return { document, height, receive };
}
