import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";

export function LogoMark({ size = 40, boxed = true }: { size?: number; boxed?: boolean }) {
  const inner = size * 0.55;
  const mark = (
    <Svg width={inner} height={inner} viewBox="0 0 24 24" fill="none">
      <Path d="M12 2.4 20.8 7.4v9.2L12 21.6 3.2 16.6V7.4L12 2.4Z" stroke="#2DD4BF" strokeWidth={1.8} strokeLinejoin="round" />
      <Circle cx={12} cy={12} r={3.7} stroke="#2DD4BF" strokeWidth={1.8} />
      <Circle cx={12} cy={12} r={1.05} fill="#2DD4BF" />
    </Svg>
  );
  if (!boxed) return mark;
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: size * 0.3 }]}>{mark}</View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: "#0F1614",
    borderWidth: 1,
    borderColor: "#2C3A35",
    alignItems: "center",
    justifyContent: "center",
  },
});
