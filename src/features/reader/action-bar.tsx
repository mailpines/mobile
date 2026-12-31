import { Forward, PenLine, Reply, ReplyAll } from "lucide-react-native";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { space, useTheme } from "@/theme";
import { Button, IconButton } from "@/ui/button";

type Props = {
  /** 0 on screen, 1 slid away. */
  hidden: SharedValue<number>;
  height: SharedValue<number>;
  draft: boolean;
  replyAll: boolean;
  onAction: (mode: "reply" | "replyAll" | "forward" | "edit") => void;
  onLayout: (height: number) => void;
};

export function ActionBar({ hidden, height, draft, replyAll, onAction, onLayout }: Props) {
  const { c } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: hidden.value * height.value }] }));
  const measured = (e: LayoutChangeEvent) => {
    height.value = e.nativeEvent.layout.height;
    onLayout(e.nativeEvent.layout.height);
  };
  return (
    <Animated.View
      onLayout={measured}
      style={[styles.bar, { backgroundColor: c.surface, borderTopColor: c.line, paddingBottom: bottom + space.sm }, slide]}
    >
      <View style={styles.row}>
        {draft ? (
          <Button title="Edit a copy" icon={PenLine} onPress={() => onAction("edit")} style={styles.main} />
        ) : (
          <>
            <Button title="Reply" icon={Reply} onPress={() => onAction("reply")} style={styles.main} />
            {replyAll && <IconButton icon={ReplyAll} label="Reply all" onPress={() => onAction("replyAll")} style={[styles.side, { backgroundColor: c.raised }]} />}
            <IconButton icon={Forward} label="Forward" onPress={() => onAction("forward")} style={[styles.side, { backgroundColor: c.raised }]} />
          </>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.sm, paddingHorizontal: space.lg },
  row: { flexDirection: "row", gap: space.sm, alignSelf: "center", width: "100%", maxWidth: 560 },
  main: { flex: 1 },
  side: { width: 54, height: 54, borderRadius: 27 },
});
