import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { ReceiptView } from "../components/ReceiptView";
import { ThemeProvider } from "../theme/ThemeProvider";
import { createMockAdapter } from "../api/mock-adapter";

describe("ReceiptView", () => {
  it("merender pratinjau nota thermal 58mm dan 80mm", async () => {
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const view80 = render(
      <ThemeProvider>
        <ReceiptView transaction={trx} size={80} />
      </ThemeProvider>,
    );
    expect(view80.getByText("BENGKEL MAJU JAYA")).toBeTruthy();
    expect(view80.getByText(/INV-20261227-018/)).toBeTruthy();
    const paper80 = StyleSheet.flatten(view80.getByTestId("receipt-paper").props.style);
    expect(paper80.width).toBe(302);

    const view58 = render(
      <ThemeProvider>
        <ReceiptView transaction={trx} size={58} />
      </ThemeProvider>,
    );
    const paper58 = StyleSheet.flatten(view58.getByTestId("receipt-paper").props.style);
    expect(paper58.width).toBe(222);
  });
});
