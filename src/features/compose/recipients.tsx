import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { X } from "lucide-react-native";
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type ComponentRef, type Ref } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { isAddress } from "@/core/compose";
import type { MailPage } from "@/core/types";
import { fadeIn, fadeOut, reflow } from "@/motion";
import { haptic } from "@/motion/haptics";
import { font, radius, space, useTheme } from "@/theme";
import { Avatar } from "@/ui/avatar";
import { Press } from "@/ui/press";
import { Txt } from "@/ui/text";
import { pop, unfold, useShake } from "./motion";

export type RecipientsHandle = { shake: () => void; focus: () => void };

/** Splits typed or pasted text into bare, lower-case addresses (or what was meant to be one). */
function split(raw: string): string[] {
  return raw
    .replace(/(?:"[^"]*"|[^,;\n<>"]*)<([^<>]+)>/g, "$1,")
    .split(/[,;\n]+/)
    .flatMap((part) => {
      const words = part.trim().split(/\s+/);
      return words.length > 1 && words.every((w) => w.includes("@")) ? words : [part.trim()];
    })
    .map((a) => a.toLowerCase())
    .filter(Boolean);
}

type Person = { email: string; name?: string; seen: number };

/** People found in mail that is already on the device. No network. */
function usePeople(mailbox: string, active: boolean): Person[] {
  const client = useQueryClient();
  return useMemo(() => {
    if (!active) return [];
    const people = new Map<string, Person>();
    for (const [, data] of client.getQueriesData<InfiniteData<MailPage>>({ queryKey: ["mail", mailbox, "list"] })) {
      for (const m of data?.pages.flatMap((p) => p.messages) ?? []) {
        for (const c of [...(m.from ?? []), ...(m.to ?? [])]) {
          const email = c.email?.toLowerCase();
          if (!email || !isAddress(email)) continue;
          const known = people.get(email);
          if (known) {
            known.seen++;
            known.name ||= c.name;
          } else people.set(email, { email, name: c.name, seen: 1 });
        }
      }
    }
    return [...people.values()].sort((a, b) => b.seen - a.seen);
  }, [client, mailbox, active]);
}

function Chip({ email, selected, onPress }: { email: string; selected: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const bad = !isAddress(email);
  const [style, shake] = useShake();
  useEffect(() => {
    if (bad) shake();
  }, [bad, shake]);
  const bg = selected ? (bad ? c.danger : c.primary) : bad ? c.dangerBg : c.raised;
  const fg = selected ? (bad ? c.surface : c.onPrimary) : bad ? c.danger : c.text;
  return (
    <Animated.View entering={pop} exiting={fadeOut} layout={reflow} style={styles.chipWrap}>
      <Animated.View style={style}>
        <Press
          onPress={onPress}
          hitSlop={6}
          accessibilityLabel={`${email}${bad ? ", not a valid address" : ""}${selected ? ". Remove" : ""}`}
          accessibilityState={{ selected }}
          style={[styles.chip, { backgroundColor: bg }]}
        >
          <Txt variant="label" numberOfLines={1} ellipsizeMode="middle" style={{ color: fg, flexShrink: 1 }}>
            {email}
          </Txt>
          {selected && <X size={14} color={fg} strokeWidth={2.4} />}
        </Press>
      </Animated.View>
    </Animated.View>
  );
}

type Props = {
  ref?: Ref<RecipientsHandle>;
  mailbox: string;
  own: string[];
  chips: string[];
  text: string;
  onChange: (chips: string[], text: string) => void;
  autoFocus?: boolean;
  onSubmit: () => void;
};

export function Recipients({ ref, mailbox, own, chips, text, onChange, autoFocus, onSubmit }: Props) {
  const { c } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [style, shake] = useShake();
  const latest = useRef({ chips, text });
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    latest.current = { chips, text };
  }, [chips, text]);
  useEffect(() => () => clearTimeout(leaving.current), []);
  useImperativeHandle(ref, () => ({ shake, focus: () => input.current?.focus() }), [shake]);

  const update = (nextChips: string[], nextText: string) => {
    latest.current = { chips: nextChips, text: nextText };
    onChange(nextChips, nextText);
  };
  const add = (found: string[], rest = "") => {
    const next = [...new Set([...latest.current.chips, ...found])];
    if (next.length > latest.current.chips.length) haptic.select();
    update(next, rest);
  };
  const commit = () => {
    if (latest.current.text.trim()) add(split(latest.current.text));
  };
  const type = (value: string) => {
    setSelected(null);
    const pasted = value.length - latest.current.text.length > 1;
    if (/[,;\n]/.test(value)) {
      const parts = split(value);
      if (pasted || /[,;\n]\s*$/.test(value)) return add(parts);
      const rest = parts.pop() ?? "";
      return add(parts, rest);
    }
    const found = split(value);
    if (found.length > 1 && pasted) return add(found);
    if (value.endsWith(" ") && isAddress(value.trim().toLowerCase())) return add(found);
    update(latest.current.chips, value);
  };
  const remove = (email: string) => {
    setSelected(null);
    update(latest.current.chips.filter((a) => a !== email), latest.current.text);
  };

  const query = text.trim().toLowerCase();
  const people = usePeople(mailbox, focused);
  const matches = query
    ? people
        .filter((p) => !chips.includes(p.email) && !own.includes(p.email))
        .filter((p) => p.email.includes(query) || p.name?.toLowerCase().includes(query))
        .slice(0, 4)
    : [];

  return (
    <Animated.View layout={reflow} style={style}>
      <View style={[styles.row, { borderBottomColor: c.line }]}>
        <Txt tone="muted" style={styles.label}>
          To
        </Txt>
        <View style={styles.wrap}>
          {chips.map((email) => (
            <Chip
              key={email}
              email={email}
              selected={selected === email}
              onPress={() => {
                // Stay in the field: leaving it would drop the selection just made.
                clearTimeout(leaving.current);
                input.current?.focus();
                if (selected === email) remove(email);
                else setSelected(email);
              }}
            />
          ))}
          <Animated.View layout={reflow} style={styles.inputWrap}>
            <TextInput
              ref={input}
              accessibilityLabel="To"
              value={text}
              autoFocus={autoFocus}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              keyboardType="email-address"
              returnKeyType="next"
              submitBehavior="submit"
              maxFontSizeMultiplier={1.8}
              selectionColor={c.orange}
              onChangeText={type}
              onKeyPress={(e) => {
                if (e.nativeEvent.key !== "Backspace" || latest.current.text) return;
                const last = latest.current.chips.at(-1);
                if (!last) return;
                if (selected === last) remove(last);
                else {
                  haptic.select();
                  setSelected(last);
                }
              }}
              onSubmitEditing={() => (latest.current.text.trim() ? commit() : onSubmit())}
              onFocus={() => {
                clearTimeout(leaving.current);
                setFocused(true);
              }}
              onBlur={() => {
                // Waits a moment so a press on a suggestion wins over the blur.
                leaving.current = setTimeout(() => {
                  commit();
                  setSelected(null);
                  setFocused(false);
                }, 160);
              }}
              style={[styles.input, { color: c.text }]}
            />
          </Animated.View>
        </View>
      </View>
      {matches.length > 0 && (
        <Animated.View entering={unfold} exiting={fadeOut} style={[styles.list, { backgroundColor: c.surface, borderColor: c.line }]}>
          {matches.map((p) => (
            <Animated.View key={p.email} entering={fadeIn} layout={reflow}>
              <Press
                scaleTo={0.98}
                accessibilityLabel={`Add ${p.name ?? ""} ${p.email}`}
                onPressIn={() => clearTimeout(leaving.current)}
                onPress={() => {
                  add([p.email]);
                  input.current?.focus();
                }}
                style={styles.person}
              >
                <Avatar name={p.name || p.email} seed={p.email} size={34} />
                <View style={{ flex: 1 }}>
                  <Txt variant="label" numberOfLines={1}>
                    {p.name || p.email}
                  </Txt>
                  {!!p.name && (
                    <Txt variant="small" tone="muted" numberOfLines={1}>
                      {p.email}
                    </Txt>
                  )}
                </View>
              </Press>
            </Animated.View>
          ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.md, paddingHorizontal: space.lg, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { minWidth: 44, paddingTop: 13 },
  wrap: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingVertical: 6, minHeight: 50 },
  chipWrap: { maxWidth: "100%" },
  chip: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  inputWrap: { flexGrow: 1, minWidth: 130 },
  input: { minHeight: 38, padding: 0, fontFamily: font.regular, fontSize: 16, outlineWidth: 0 },
  list: { marginHorizontal: space.md, marginTop: space.sm, borderWidth: 1, borderRadius: radius.lg, overflow: "hidden" },
  person: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, paddingVertical: 8 },
});
