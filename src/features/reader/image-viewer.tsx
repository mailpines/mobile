import { Image } from "expo-image";
import { Share, X } from "lucide-react-native";
import { useEffect } from "react";
import { Modal, StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { clamp, interpolate, useAnimatedStyle, useSharedValue, withDecay, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import type { Attachment } from "@/core/types";
import { spring, timing } from "@/motion";
import { haptic } from "@/motion/haptics";
import { space } from "@/theme";
import { IconButton } from "@/ui/button";
import { Txt } from "@/ui/text";

export type ViewerImage = {
  uri: string;
  name: string;
  attachment: Attachment;
  width: number;
  height: number;
  /** Where the thumbnail sits in the window. */
  origin: { x: number; y: number; width: number; height: number };
};

type Props = { image: ViewerImage; onClose: () => void; onShare: () => void };

const MAX_ZOOM = 4;
const DOUBLE_TAP_ZOOM = 2.5;

/** The picture grows out of its thumbnail and goes back into it. */
export function ImageViewer({ image, onClose, onShare }: Props) {
  const { width: screenW, height: screenH } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const fit = Math.min(screenW / image.width, screenH / image.height);
  const w = image.width * fit;
  const h = image.height * fit;
  const { origin } = image;
  const fromX = origin.x + origin.width / 2 - screenW / 2;
  const fromY = origin.y + origin.height / 2 - screenH / 2;
  const fromSX = origin.width / w;
  const fromSY = origin.height / h;

  /** 0 in the thumbnail, 1 full screen. */
  const open = useSharedValue(0);
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const drag = useSharedValue(0);
  const startScale = useSharedValue(1);
  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const focalX = useSharedValue(0);
  const focalY = useSharedValue(0);
  const past = useSharedValue(false);
  const closing = useSharedValue(false);

  useEffect(() => {
    open.value = withTiming(1, timing.base);
  }, [open]);

  const close = () => {
    "worklet";
    if (closing.value) return;
    closing.value = true;
    scale.value = withTiming(1, timing.base);
    x.value = withTiming(0, timing.base);
    y.value = withTiming(0, timing.base);
    drag.value = withTiming(0, timing.base);
    open.value = withTiming(0, timing.base, () => {
      scheduleOnRN(onClose);
    });
  };

  /** How far the picture may travel before its edge leaves the screen edge. */
  const limit = (size: number, screen: number, zoom: number) => {
    "worklet";
    return Math.max(0, (size * zoom - screen) / 2);
  };
  const settle = (zoom: number, tx: number, ty: number) => {
    "worklet";
    const s = clamp(zoom, 1, MAX_ZOOM);
    const mx = limit(w, screenW, s);
    const my = limit(h, screenH, s);
    scale.value = withSpring(s, spring.gentle);
    x.value = withSpring(clamp(tx, -mx, mx), spring.gentle);
    y.value = withSpring(clamp(ty, -my, my), spring.gentle);
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      startScale.value = scale.value;
      startX.value = x.value;
      startY.value = y.value;
      focalX.value = e.focalX - screenW / 2;
      focalY.value = e.focalY - screenH / 2;
      drag.value = withSpring(0, spring.snappy);
    })
    .onUpdate((e) => {
      let next = startScale.value * e.scale;
      // Resist past the ends instead of stopping dead.
      if (next > MAX_ZOOM) next = MAX_ZOOM + (next - MAX_ZOOM) * 0.25;
      if (next < 1) next = 1 - (1 - next) * 0.4;
      // Keep the spot between the fingers under the fingers.
      const ratio = next / startScale.value;
      scale.value = next;
      x.value = e.focalX - screenW / 2 - (focalX.value - startX.value) * ratio;
      y.value = e.focalY - screenH / 2 - (focalY.value - startY.value) * ratio;
    })
    .onEnd(() => {
      settle(scale.value, x.value, y.value);
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onStart(() => {
      startX.value = x.value;
      startY.value = y.value;
      past.value = false;
    })
    .onUpdate((e) => {
      if (scale.value > 1.01) {
        const mx = limit(w, screenW, scale.value);
        const my = limit(h, screenH, scale.value);
        const nx = startX.value + e.translationX;
        const ny = startY.value + e.translationY;
        x.value = Math.abs(nx) > mx ? Math.sign(nx) * (mx + (Math.abs(nx) - mx) * 0.3) : nx;
        y.value = Math.abs(ny) > my ? Math.sign(ny) * (my + (Math.abs(ny) - my) * 0.3) : ny;
      } else {
        drag.value = e.translationY > 0 ? e.translationY : e.translationY / 4;
        const beyond = drag.value > 120;
        if (beyond && !past.value) scheduleOnRN(haptic.notch);
        past.value = beyond;
      }
    })
    .onEnd((e) => {
      if (scale.value > 1.01) {
        const mx = limit(w, screenW, scale.value);
        const my = limit(h, screenH, scale.value);
        x.value = Math.abs(x.value) > mx ? withSpring(Math.sign(x.value) * mx, spring.gentle) : withDecay({ velocity: e.velocityX, clamp: [-mx, mx] });
        y.value = Math.abs(y.value) > my ? withSpring(Math.sign(y.value) * my, spring.gentle) : withDecay({ velocity: e.velocityY, clamp: [-my, my] });
      } else if (drag.value > 120 || e.velocityY > 800) close();
      else drag.value = withSpring(0, spring.snappy);
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      if (scale.value > 1.01) return settle(1, 0, 0);
      // Zoom towards the tapped spot.
      settle(DOUBLE_TAP_ZOOM, (screenW / 2 - e.x) * (DOUBLE_TAP_ZOOM - 1), (screenH / 2 - e.y) * (DOUBLE_TAP_ZOOM - 1));
    });

  const backdrop = useAnimatedStyle(() => ({
    opacity: open.value * interpolate(Math.abs(drag.value), [0, screenH * 0.5], [1, 0.1], "clamp"),
  }));
  const chrome = useAnimatedStyle(() => ({
    opacity: open.value * interpolate(Math.abs(drag.value), [0, 100], [1, 0], "clamp"),
  }));
  // A box that takes the thumbnail's shape while the picture inside stays undistorted.
  const frame = useAnimatedStyle(() => {
    const p = open.value;
    const shrink = interpolate(Math.abs(drag.value), [0, screenH], [1, 0.6], "clamp");
    return {
      transform: [
        { translateX: interpolate(p, [0, 1], [fromX, x.value]) },
        { translateY: interpolate(p, [0, 1], [fromY, y.value + drag.value]) },
        { scaleX: interpolate(p, [0, 1], [fromSX, scale.value * shrink]) },
        { scaleY: interpolate(p, [0, 1], [fromSY, scale.value * shrink]) },
      ],
    };
  });
  const picture = useAnimatedStyle(() => {
    const sx = interpolate(open.value, [0, 1], [fromSX, 1]);
    const sy = interpolate(open.value, [0, 1], [fromSY, 1]);
    const cover = Math.max(sx, sy);
    return { transform: [{ scaleX: cover / sx }, { scaleY: cover / sy }] };
  });

  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={close}>
      <GestureHandlerRootView style={styles.fill}>
        <View style={styles.fill} accessibilityViewIsModal>
          <Animated.View style={[StyleSheet.absoluteFill, styles.black, backdrop]} />
          <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
            <View style={styles.stage} collapsable={false}>
              <Animated.View style={[styles.frame, { width: w, height: h }, frame]}>
                <Animated.View style={[styles.fill, picture]}>
                  <Image source={{ uri: image.uri }} style={styles.fill} contentFit="cover" accessibilityLabel={image.name} />
                </Animated.View>
              </Animated.View>
            </View>
          </GestureDetector>
          <Animated.View style={[styles.bar, { paddingTop: top + space.xs }, chrome]}>
            <IconButton icon={X} label="Close picture" color="#FFFFFF" onPress={close} />
            <Txt variant="label" numberOfLines={1} ellipsizeMode="middle" style={styles.name}>
              {image.name}
            </Txt>
            <IconButton icon={Share} label="Share picture" color="#FFFFFF" onPress={onShare} />
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, width: "100%", height: "100%" },
  black: { backgroundColor: "#000000" },
  stage: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  frame: { overflow: "hidden" },
  bar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, paddingBottom: space.xs, backgroundColor: "rgba(0,0,0,0.45)" },
  name: { flex: 1, color: "#FFFFFF", textAlign: "center" },
});
