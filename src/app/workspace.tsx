import { CircleAlert, CircleCheck, CornerDownRight, WifiOff } from "lucide-react-native";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { bytes, daysAgo, shortDate } from "@/core/format";
import { primaryMailboxes, useSession } from "@/core/session";
import { Bar, Meter } from "@/features/settings/meter";
import { Divider, Group, Screen } from "@/features/settings/screen";
import { radius, space, useTheme } from "@/theme";
import { Empty } from "@/ui/misc";
import { toast } from "@/ui/toast";
import { Txt } from "@/ui/text";

const MB = 1048576;

function when(iso: string): string {
  const ago = daysAgo(iso);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return ago < 7 ? `${ago} days ago` : shortDate(iso);
}

export default function WorkspaceScreen() {
  const { c } = useTheme();
  const workspace = useSession((s) => s.workspace);
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      await useSession.getState().refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't refresh. Please try again.");
    } finally {
      setRefreshing(false);
    }
  }
  const control = <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.muted} colors={[c.ink]} />;

  if (!workspace) {
    return (
      <Screen title="Workspace" refreshControl={control}>
        <Empty icon={WifiOff} title="You're offline" text="Connect to the internet, then try again." action="Try again" onAction={refresh} />
      </Screen>
    );
  }

  const { plan, domains, events } = workspace;
  const boxes = primaryMailboxes(workspace);
  const aliases = workspace.addresses.filter((a) => a.target);
  const used = boxes.reduce((sum, a) => sum + (a.used ?? 0), 0);
  const renews = plan?.renewsAt ? new Date(plan.renewsAt) : null;

  return (
    <Screen title="Workspace" refreshControl={control}>
      {plan && (
        <Group title="Sending" index={0}>
          <Meter label="Today" used={plan.usage.sentToday} limit={plan.limits.dailySends} />
          <Divider />
          <Meter label="This month" used={plan.usage.sentMonth} limit={plan.limits.monthlySends} />
        </Group>
      )}

      <Group title="Storage" index={1}>
        <View style={styles.block}>
          <Txt variant="heading">{bytes(used)} used</Txt>
          {boxes.map((a) => (
            <View
              key={a.address}
              accessible
              accessibilityLabel={`${a.address}: ${bytes(a.used ?? 0)} of ${bytes(a.mb * MB)} used`}
              style={styles.storage}
            >
              <Txt variant="small" numberOfLines={1} ellipsizeMode="middle">{a.address}</Txt>
              <Bar part={a.used ?? 0} of={a.mb * MB} />
              <Txt variant="small" tone="muted">{bytes(a.used ?? 0)} of {bytes(a.mb * MB)}</Txt>
            </View>
          ))}
        </View>
      </Group>

      <Group title="Domains" index={2}>
        {!domains.length && <Txt tone="muted" style={styles.block}>No domains yet.</Txt>}
        {domains.map((d, i) => {
          const Icon = d.active ? CircleCheck : CircleAlert;
          return (
            <View key={d.name}>
              {i > 0 && <Divider />}
              <View style={styles.block}>
                <Txt variant="strong">{d.name}</Txt>
                <View style={[styles.pill, { backgroundColor: d.active ? c.raised : c.warnBg }]}>
                  <Icon size={15} color={d.active ? c.success : c.warn} />
                  <Txt variant="small" tone={d.active ? "success" : "warn"}>{d.active ? "Verified" : "Needs attention"}</Txt>
                </View>
                {!d.active && <Txt variant="small" tone="muted">Open MailPines on the web to finish DNS setup.</Txt>}
              </View>
            </View>
          );
        })}
      </Group>

      {!!aliases.length && (
        <Group title="Aliases" index={3}>
          {aliases.map((a, i) => (
            <View key={a.address}>
              {i > 0 && <Divider />}
              <View accessible accessibilityLabel={`${a.address} delivers to ${a.target}`} style={styles.block}>
                <Txt variant="strong" numberOfLines={1} ellipsizeMode="middle">{a.address}</Txt>
                <View style={styles.line}>
                  <CornerDownRight size={14} color={c.faint} />
                  <Txt variant="small" tone="muted" numberOfLines={1} style={styles.flex}>{a.target}</Txt>
                </View>
              </View>
            </View>
          ))}
        </Group>
      )}

      {!!events.length && (
        <Group title="Recent activity" index={4}>
          <View style={styles.timeline}>
            {events.map((e, i) => (
              <View key={`${e.created}-${i}`} accessible style={styles.event}>
                <View style={styles.rail}>
                  <View style={[styles.dot, { backgroundColor: c.sun }]} />
                  {i < events.length - 1 && <View style={[styles.stem, { backgroundColor: c.line }]} />}
                </View>
                <View style={[styles.flex, styles.eventText]}>
                  <Txt variant="label">{e.action}</Txt>
                  <Txt variant="small" tone="muted">{e.subject}</Txt>
                  <Txt variant="small" tone="faint">{when(e.created)}</Txt>
                </View>
              </View>
            ))}
          </View>
        </Group>
      )}

      {plan && (
        <Group title="Plan" index={5}>
          <View style={styles.block}>
            <Txt variant="strong">{plan.name}</Txt>
            {renews && !Number.isNaN(renews.getTime()) && (
              <Txt variant="small" tone="muted">
                Renews on {renews.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}
              </Txt>
            )}
          </View>
        </Group>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { padding: space.lg, gap: space.sm },
  storage: { gap: space.xs, marginTop: space.sm },
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  timeline: { padding: space.lg },
  event: { flexDirection: "row", gap: space.md },
  rail: { width: 10, alignItems: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  stem: { flex: 1, width: 2, marginTop: 4 },
  eventText: { paddingBottom: space.lg },
});
