import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MonitorSmartphone, Smartphone, WifiOff } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeOutLeft } from "react-native-reanimated";
import { ApiError } from "@/core/backend";
import { deviceLabel, shortDate } from "@/core/format";
import { getBackend, getToken, useSession } from "@/core/session";
import type { DeviceSession } from "@/core/types";
import { Confirm } from "@/features/settings/confirm";
import { Screen } from "@/features/settings/screen";
import { ease, enter, reflow } from "@/motion";
import { haptic } from "@/motion/haptics";
import { radius, space, useTheme } from "@/theme";
import { Button } from "@/ui/button";
import { Empty, Skeleton } from "@/ui/misc";
import { Press } from "@/ui/press";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";

const away = FadeOutLeft.duration(220).easing(ease.in);

export default function Sessions() {
  const { c } = useTheme();
  const client = useQueryClient();
  const mode = useSession((s) => s.mode);
  const key = ["sessions", mode];
  const query = useQuery({ queryKey: key, queryFn: () => getBackend().sessions(getToken()) });
  const [asking, setAsking] = useState(false);
  const [pulling, setPulling] = useState(false);
  const list = query.data ? [...query.data].sort((a, b) => Number(b.current) - Number(a.current)) : [];
  const others = list.filter((s) => !s.current);

  /** Rows leave at once; only the ones removed here come back if it fails. */
  async function revoke(id: string, gone: DeviceSession[]) {
    const ids = new Set(gone.map((s) => s.id));
    await client.cancelQueries({ queryKey: key });
    client.setQueryData<DeviceSession[]>(key, (all) => all?.filter((s) => !ids.has(s.id)));
    try {
      await getBackend().revokeSession(getToken(), id);
      haptic.success();
    } catch (e) {
      client.setQueryData<DeviceSession[]>(key, (all = []) => [...all, ...gone.filter((g) => !all.some((s) => s.id === g.id))]);
      toast.error(e instanceof Error ? e.message : "That device is still signed in. Please try again.");
      if (e instanceof ApiError && e.status === 401) useSession.getState().refresh().catch(() => {});
    }
    client.invalidateQueries({ queryKey: key });
  }

  async function pull() {
    setPulling(true);
    await query.refetch();
    setPulling(false);
  }

  return (
    <Screen
      title="Signed-in devices"
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={pull} tintColor={c.muted} colors={[c.ink]} />}
    >
      {query.isPending ? (
        <View accessibilityLabel="Loading devices" style={styles.list}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={76} round={radius.lg} delay={i * 120} />
          ))}
        </View>
      ) : !query.data ? (
        <Empty
          icon={WifiOff}
          title="Devices didn't load"
          text={query.error?.message ?? "Please try again."}
          action="Try again"
          onAction={() => void query.refetch()}
        />
      ) : (
        <View style={styles.list}>
          {list.map((s, i) => {
            const label = deviceLabel(s.userAgent);
            const Icon = /iPhone|Android/.test(label) ? Smartphone : MonitorSmartphone;
            return (
              <Animated.View key={s.id} entering={enter(i)} exiting={away} layout={reflow}>
                <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.line }]}>
                  <Icon size={24} color={c.muted} strokeWidth={1.7} />
                  <View style={styles.flex}>
                    <Txt variant="strong">{label}</Txt>
                    {s.current && <Txt variant="small" tone="success">This phone</Txt>}
                    <Txt variant="small" tone="muted">Signed in {shortDate(s.created).replace("Yesterday", "yesterday")}</Txt>
                  </View>
                  {!s.current && (
                    <Press accessibilityLabel={`Sign out ${label}`} onPress={() => void revoke(s.id, [s])} style={styles.out}>
                      <Txt variant="label" tone="danger">Sign out</Txt>
                    </Press>
                  )}
                </View>
              </Animated.View>
            );
          })}
          <Animated.View layout={reflow}>
            {others.length ? (
              <Button title="Sign out all other devices" kind="danger" onPress={() => setAsking(true)} />
            ) : (
              <Txt variant="small" tone="muted" style={styles.center}>No other devices are signed in.</Txt>
            )}
          </Animated.View>
        </View>
      )}

      <Confirm
        visible={asking}
        title="Sign out other devices?"
        message="Every device except this one will need to sign in again."
        action="Sign out others"
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          void revoke("others", others);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space.md },
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg, borderRadius: radius.lg, borderWidth: 1 },
  out: { minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: space.sm },
  center: { textAlign: "center" },
});
