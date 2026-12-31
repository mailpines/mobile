import Animated, { interpolate, useAnimatedProps, type SharedValue } from "react-native-reanimated";
import Svg, { G, Path } from "react-native-svg";

const AnimatedG = Animated.createAnimatedComponent(G);
type Tier = { left: string; right: string; at: number };
const TIERS: Tier[] = [
  { at: 0.12, left: "M64 70C50 76 34 88 28 98C26.5 100.3 28.5 102.2 31.2 101L64 89Z", right: "M64 70C78 76 94 88 100 98C101.5 100.3 99.5 102.2 96.8 101L64 89Z" },
  { at: 0.32, left: "M64 49C53 54 40 65 34 75C32.5 77.2 34.2 79.2 36.8 78L64 66Z", right: "M64 49C75 54 88 65 94 75C95.5 77.2 93.8 79.2 91.2 78L64 66Z" },
  { at: 0.52, left: "M64 21C62 21 51 39 42 52C40.5 54 42 56 44.5 54.8L64 45.2Z", right: "M64 21C66 21 77 39 86 52C87.5 54 86 56 83.5 54.8L64 45.2Z" },
];
const TRUNK = "M64 93L54 99.5L64 108L74 99.5Z";

/** Folds one side open around the trunk, like a letter. */
function Leaf({ d, fill, at, grow }: { d: string; fill: string; at: number; grow: SharedValue<number> }) {
  const props = useAnimatedProps(() => {
    const t = interpolate(grow.value, [at, at + 0.42], [0, 1], "clamp");
    return { opacity: t === 0 ? 0 : 1, transform: [{ translateX: 64 * (1 - t) }, { translateY: 14 * (1 - t) }, { scaleX: t }] } as object;
  });
  return (
    <AnimatedG animatedProps={props}>
      <Path d={d} fill={fill} />
    </AnimatedG>
  );
}

/** The MailPines mark. Drive `grow` from 0 to 1 to raise it tier by tier. */
export function Pine({ size = 96, grow, light }: { size?: number; grow?: SharedValue<number>; light?: boolean }) {
  const [near, far] = light ? ["#F3F2ED", "#C9C7BF"] : ["#141414", "#2A2A2A"];
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128">
      {TIERS.map((t) =>
        grow ? (
          <G key={t.at}>
            <Leaf d={t.left} fill={near!} at={t.at} grow={grow} />
            <Leaf d={t.right} fill={far!} at={t.at + 0.06} grow={grow} />
          </G>
        ) : (
          <G key={t.at}>
            <Path d={t.left} fill={near} />
            <Path d={t.right} fill={far} />
          </G>
        ),
      )}
      {grow ? <Leaf d={TRUNK} fill={light ? "#FED403" : "#FFFFFF"} at={0} grow={grow} /> : <Path d={TRUNK} fill={light ? "#FED403" : "#FFFFFF"} />}
    </Svg>
  );
}
