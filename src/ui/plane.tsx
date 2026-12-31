import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

/** The holographic paper plane from the MailPines artwork. Its nose points up and right. */
export function Plane({ size = 120 }: { size?: number }) {
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 500 400">
      <Defs>
        <LinearGradient id="body" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FF3FD0" />
          <Stop offset="0.3" stopColor="#8A5CFF" />
          <Stop offset="0.55" stopColor="#19D7F2" />
          <Stop offset="0.75" stopColor="#C8FF5A" />
          <Stop offset="1" stopColor="#FD6502" />
        </LinearGradient>
        <LinearGradient id="wing" x1="1" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.4" stopColor="#7DF3FF" />
          <Stop offset="0.7" stopColor="#FF7AE0" />
          <Stop offset="1" stopColor="#FFB347" />
        </LinearGradient>
      </Defs>
      <Path d="M485 25L15 175L195 250Z" fill="url(#wing)" />
      <Path d="M485 25L195 250L320 385Z" fill="url(#body)" />
      <Path d="M195 250L205 355L262 323Z" fill="#3B1D8F" />
      <Path d="M485 25L195 250L205 355Z" fill="#5B2BD6" opacity={0.85} />
    </Svg>
  );
}
