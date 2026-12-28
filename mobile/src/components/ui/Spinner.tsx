import React from "react";
import { Spinner as GsSpinner } from "@gluestack-ui/themed";

export function Spinner({ color, size = "small" }: { color?: string; size?: "small" | "large" }) {
  return <GsSpinner color={color} size={size} />;
}
