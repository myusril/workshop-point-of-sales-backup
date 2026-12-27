import React from "react";
import { StyleSheet, View } from "react-native";
import type { TransactionDetail } from "../api/types";
import { buildReceiptSections, type PaperSize } from "../lib/receipt";
import { fonts } from "../theme/tokens";
import { AppText } from "./ui/Text";

export function ReceiptView({ transaction, size }: { transaction: TransactionDetail; size: PaperSize }) {
  const sections = buildReceiptSections(transaction, size);
  const width = size === 58 ? 222 : 302;
  const baseFont = size === 58 ? 9 : 10.5;
  return (
    <View testID="receipt-paper" style={[styles.paper, { width, maxWidth: "100%" }]}>
      {sections.map((section, sectionIndex) => (
        <View key={sectionIndex} style={{ alignItems: section.align === "center" ? "center" : section.align === "right" ? "flex-end" : "flex-start" }}>
          {section.lines.map((line, lineIndex) => (
            <AppText
              key={lineIndex}
              mono
              numeric
              color="#131917"
              style={{
                fontFamily: fonts.mono,
                fontSize: section.doubleSize ? baseFont + 2 : baseFont,
                lineHeight: Math.round(baseFont * 1.5),
                fontWeight: section.bold || section.doubleSize ? "700" : "400",
                textAlign: section.align,
                width: "100%",
              }}
            >
              {line}
            </AppText>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 20,
    borderRadius: 2,
    shadowColor: "#050A08",
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});
