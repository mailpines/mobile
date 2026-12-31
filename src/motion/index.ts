import { Platform } from "react-native";
import { Easing, FadeIn, FadeInDown, FadeOut, LinearTransition, type WithSpringConfig, type WithTimingConfig } from "react-native-reanimated";

/**
 * One motion language for the whole app. Reanimated honours the system
 * "reduce motion" setting for all of these, so animations end at once.
 */
export const spring = {
  /** Controls that follow a finger or answer a tap. */
  snappy: { damping: 26, stiffness: 360, mass: 0.8 },
  /** Surfaces that travel: sheets, headers, indicators. */
  gentle: { damping: 24, stiffness: 190, mass: 0.9 },
  /** Small moments of joy: stars, badges, the pine. */
  bouncy: { damping: 11, stiffness: 240, mass: 0.7 },
} satisfies Record<string, WithSpringConfig>;

export const ease = {
  /** The same curve the website uses. */
  out: Easing.bezier(0.22, 1, 0.36, 1),
  in: Easing.bezier(0.55, 0, 0.85, 0.3),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
};

export const timing = {
  fast: { duration: 160, easing: ease.out },
  base: { duration: 280, easing: ease.out },
  slow: { duration: 520, easing: ease.out },
} satisfies Record<string, WithTimingConfig>;

/** Staggered entrance. Capped, so a long list never keeps anyone waiting. */
export function enter(index = 0, base = 0) {
  const move = FadeInDown.duration(380).easing(ease.out).delay(base + Math.min(index, 9) * 38);
  return shortRise(move, 14);
}
/**
 * Shorter travel than the preset. Skipped on web, where Reanimated leaves a view
 * with custom initial values at `position: absolute` once it has entered.
 */
export const shortRise = (move: FadeInDown, from: number) =>
  Platform.OS === "web" ? move : move.withInitialValues({ opacity: 0, transform: [{ translateY: from }] });
export const fadeIn = FadeIn.duration(220);
export const fadeOut = FadeOut.duration(140);
/** Rows closing the gap after one is swiped away. */
export const reflow = LinearTransition.springify().damping(26).stiffness(260).mass(0.8);
