import React from "react";
import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { GreetingCard } from "../components/GreetingCard";
import { ThemeProvider } from "../theme/ThemeProvider";

describe("GreetingCard", () => {
  it("menampilkan sapaan, tanggal WIB, dan badge printer rata tengah vertikal", () => {
    const { getByText, getByTestId } = render(
      <ThemeProvider>
        <GreetingCard
          userName="Rina Marlina"
          workshopName="Bengkel Maju Jaya"
          date={new Date("2026-12-27T07:32:00.000Z")}
          printerConnected
        />
      </ThemeProvider>,
    );
    expect(getByText("Minggu, 27 Des 2026 · 14:32 WIB")).toBeTruthy();
    expect(getByText("Selamat Siang, Rina")).toBeTruthy();
    expect(getByText("Ringkasan operasional Bengkel Maju Jaya hari ini.")).toBeTruthy();
    expect(getByText("Printer Terhubung")).toBeTruthy();
    const rowStyle = StyleSheet.flatten(getByTestId("printer-status-row").props.style);
    expect(rowStyle.alignItems).toBe("center");
    expect(rowStyle.justifyContent).toBe("center");
  });

  it("menampilkan status printer belum terhubung", () => {
    const { getByText } = render(
      <ThemeProvider>
        <GreetingCard
          userName="Budi"
          workshopName="Bengkel Maju Jaya"
          date={new Date("2026-12-27T07:32:00.000Z")}
          printerConnected={false}
        />
      </ThemeProvider>,
    );
    expect(getByText("Printer Belum Terhubung")).toBeTruthy();
  });
});
