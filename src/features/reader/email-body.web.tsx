import { useLayoutEffect, useRef } from "react";
import { fetchAttachment } from "@/core/files";
import { useEmailPage, type EmailBodyProps } from "./email-body-shared";

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** The same document in a sandbox with its own origin: it cannot reach the app. */
export function EmailBody(props: EmailBodyProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const { document, height, receive } = useEmailPage(props, {
    send: (images) => frame.current?.contentWindow?.postMessage(JSON.stringify({ images }), "*"),
    load: async (mailbox, a) => {
      const url = await fetchAttachment(mailbox, a);
      try {
        return await toBase64(await (await fetch(url)).blob());
      } finally {
        URL.revokeObjectURL(url);
      }
    },
  });
  useLayoutEffect(() => {
    const listen = (event: MessageEvent) => {
      if (event.source && event.source === frame.current?.contentWindow) receive(event.data);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [receive]);
  return (
    <iframe
      ref={frame}
      title="Message"
      srcDoc={document}
      // Never add allow-same-origin.
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      scrolling="no"
      style={{ display: "block", border: 0, width: "100%", height: Math.max(height, 1), background: "transparent" }}
    />
  );
}
