import { View } from "react-native";
import { hashIndex, initials } from "@/core/format";
import { font, useTheme } from "@/theme";
import { Txt } from "./text";

export function Avatar({ name, seed, size = 44 }: { name: string; seed?: string; size?: number }) {
  const { tones } = useTheme();
  const [bg, fg] = tones[hashIndex(seed ?? name, tones.length)]!;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size * 0.36, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}
    >
      <Txt allowFontScaling={false} style={{ color: fg, fontFamily: font.semibold, fontSize: size * 0.36, lineHeight: size * 0.5 }}>
        {initials(name)}
      </Txt>
    </View>
  );
}
