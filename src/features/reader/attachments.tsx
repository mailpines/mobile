import { Image } from "expo-image";
import { Download, File as FileIcon, FileArchive, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, RotateCw, type LucideIcon } from "lucide-react-native";
import { createElement, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View, type HostInstance } from "react-native";
import Animated from "react-native-reanimated";
import { fetchAttachment, imageType, openAttachment } from "@/core/files";
import { bytes } from "@/core/format";
import type { Attachment } from "@/core/types";
import { enter, fadeIn, fadeOut } from "@/motion";
import { radius, space, useTheme } from "@/theme";
import { Skeleton } from "@/ui/misc";
import { Press } from "@/ui/press";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";
import type { ViewerImage } from "./image-viewer";

/** Larger pictures are offered as files instead of being downloaded unasked. */
const MAX_THUMBNAIL_BYTES = 10 * 1024 * 1024;

function fileKind(a: Attachment): LucideIcon {
  const hint = `${a.type ?? ""} ${a.name ?? ""}`.toLowerCase();
  if (/image\//.test(hint)) return FileImage;
  if (/audio\//.test(hint)) return FileAudio;
  if (/video\//.test(hint)) return FileVideo;
  if (/sheet|excel|csv|\.xlsx?/.test(hint)) return FileSpreadsheet;
  if (/zip|compressed|\.rar|\.7z|\.tar|\.gz/.test(hint)) return FileArchive;
  if (/pdf|text|word|\.docx?|\.pdf/.test(hint)) return FileText;
  return FileIcon;
}

/** An element rather than a component, so nothing is created during render. */
const fileGlyph = (a: Attachment, color: string) => createElement(fileKind(a), { size: 22, color, strokeWidth: 1.7 });

const extension = (a: Attachment) => {
  const ext = a.name?.includes(".") ? a.name.split(".").pop()! : "";
  return ext && ext.length <= 5 ? ext.toUpperCase() : "File";
};

const share = (mailbox: string, a: Attachment) =>
  openAttachment(mailbox, a).catch(() => toast.error("Couldn't open the file. Please try again."));

function FileCard({ attachment, mailbox }: { attachment: Attachment; mailbox: string }) {
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const name = attachment.name || "Attachment";
  return (
    <Press
      scaleTo={0.98}
      disabled={busy}
      accessibilityLabel={`${name}, ${extension(attachment)}, ${bytes(attachment.size)}`}
      accessibilityHint="Downloads and shares the file"
      accessibilityState={{ busy }}
      onPress={async () => {
        setBusy(true);
        await share(mailbox, attachment);
        setBusy(false);
      }}
      style={[styles.file, { backgroundColor: c.surface, borderColor: c.line }]}
    >
      <View style={[styles.badge, { backgroundColor: c.raised }]}>
        {fileGlyph(attachment, c.text)}
      </View>
      <View style={styles.names}>
        <Txt variant="label" numberOfLines={1} ellipsizeMode="middle">
          {name}
        </Txt>
        <Txt variant="small" tone="muted" numberOfLines={1}>
          {busy ? "Downloading…" : `${extension(attachment)} · ${bytes(attachment.size)}`}
        </Txt>
      </View>
      {busy ? (
        <Animated.View key="busy" entering={fadeIn} exiting={fadeOut}>
          <ActivityIndicator color={c.muted} />
        </Animated.View>
      ) : (
        <Download size={20} color={c.muted} />
      )}
    </Press>
  );
}

type ImageCardProps = {
  attachment: Attachment;
  mailbox: string;
  /** Hidden while the viewer shows this picture. */
  lifted: boolean;
  onOpen: (image: ViewerImage) => void;
};

function ImageCard({ attachment, mailbox, lifted, onOpen }: ImageCardProps) {
  const { c } = useTheme();
  const frame = useRef<HostInstance>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const name = attachment.name || "Picture";

  useEffect(() => {
    let gone = false;
    fetchAttachment(mailbox, attachment)
      .then((u) => !gone && setUri(u))
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [mailbox, attachment, attempt]);

  const press = () => {
    if (failed) {
      setFailed(false);
      setAttempt((n) => n + 1);
    } else if (uri && size) {
      frame.current?.measureInWindow((x, y, width, height) =>
        onOpen({ uri, name, attachment, width: size.width, height: size.height, origin: { x, y, width, height } }),
      );
    }
  };

  return (
    <Press
      onPress={press}
      accessibilityRole="imagebutton"
      accessibilityLabel={failed ? `${name} did not download. Tap to try again` : `${name}, ${bytes(attachment.size)}`}
      style={styles.tile}
    >
      <View ref={frame} collapsable={false} style={[styles.thumb, { backgroundColor: c.raised, opacity: lifted ? 0 : 1 }]}>
        {uri && !failed && (
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={220}
            onLoad={(e) => setSize({ width: e.source.width || 1, height: e.source.height || 1 })}
            onError={() => setFailed(true)}
          />
        )}
        {!size && !failed && <Skeleton width="100%" height={120} round={0} />}
        {failed && (
          <View style={styles.retry}>
            <RotateCw size={22} color={c.muted} />
          </View>
        )}
      </View>
      <Txt variant="small" tone="muted" numberOfLines={1} ellipsizeMode="middle">
        {name}
      </Txt>
    </Press>
  );
}

type Props = {
  attachments: Attachment[];
  mailbox: string;
  viewing: Attachment | null;
  onOpenImage: (image: ViewerImage) => void;
};

export function Attachments({ attachments, mailbox, viewing, onOpenImage }: Props) {
  if (!attachments.length) return null;
  const isPicture = (a: Attachment) => !!imageType(a) && a.size <= MAX_THUMBNAIL_BYTES;
  const pictures = attachments.filter(isPicture);
  const files = attachments.filter((a) => !isPicture(a));
  return (
    <View style={styles.all}>
      <Txt variant="label" tone="muted" accessibilityRole="header">
        {attachments.length === 1 ? "1 attachment" : `${attachments.length} attachments`}
      </Txt>
      {!!pictures.length && (
        <View style={styles.grid}>
          {pictures.map((a, i) => (
            <Animated.View key={`${a.blobId}-${i}`} entering={enter(i)}>
              <ImageCard attachment={a} mailbox={mailbox} lifted={viewing === a} onOpen={onOpenImage} />
            </Animated.View>
          ))}
        </View>
      )}
      {files.map((a, i) => (
        <Animated.View key={`${a.blobId}-${i}`} entering={enter(pictures.length + i)}>
          <FileCard attachment={a} mailbox={mailbox} />
        </Animated.View>
      ))}
    </View>
  );
}

export { share as shareAttachment };

const styles = StyleSheet.create({
  all: { gap: space.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  tile: { width: 132, gap: space.xs },
  thumb: { width: 132, height: 120, borderRadius: radius.md, overflow: "hidden" },
  retry: { flex: 1, alignItems: "center", justifyContent: "center" },
  file: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, minHeight: 68 },
  badge: { width: 44, height: 44, borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  names: { flex: 1, minWidth: 0 },
});
