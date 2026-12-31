import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * How much of the view behind `ref` the keyboard covers. Measured rather than
 * assumed, so it works in iOS sheets and in Android windows that do or don't resize.
 */
export function useKeyboardOverlap() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [overlap, setOverlap] = useState(0);
  const { bottom } = useSafeAreaInsets();

  useEffect(() => {
    if (Platform.OS === "web") return;
    const measure = (e: KeyboardEvent) => {
      const screen = Dimensions.get("screen").height;
      const ios = Platform.OS === "ios";
      // Android reports the height without the navigation bar.
      const top = ios ? e.endCoordinates.screenY : screen - e.endCoordinates.height - bottom;
      if (top >= screen) return setOverlap(0);
      // An iPhone sheet always reaches the bottom of the screen, and measuring inside one is unreliable.
      if (Platform.OS === "ios" && !Platform.isPad) return setOverlap(screen - top);
      ref.current?.measureInWindow((_x, y, _w, height) => setOverlap(Math.max(0, y + height - top)));
    };
    const subs =
      Platform.OS === "ios"
        ? [Keyboard.addListener("keyboardWillChangeFrame", measure)]
        : [
            Keyboard.addListener("keyboardDidShow", measure),
            Keyboard.addListener("keyboardDidHide", () => setOverlap(0)),
          ];
    return () => subs.forEach((s) => s.remove());
  }, [bottom]);

  return { ref, overlap };
}
