/* eslint-disable @typescript-eslint/no-require-imports */
import React from "react";
import { StyleSheet } from "react-native";
import { render, within } from "@testing-library/react-native";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppShell } from "../navigation/AppShell";
import { Topbar } from "../components/ui/Topbar";
import { useWindowDimensions } from "../hooks/useWindowDimensions";

jest.mock("../hooks/useWindowDimensions", () => ({
  useWindowDimensions: jest.fn(),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock("@react-navigation/native", () => ({
  useRoute: () => ({ params: {} }),
}));

jest.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ status: "authenticated", user: { id: "usr-kasir", name: "Rina Marlina", role: "kasir" }, login: jest.fn(), logout: jest.fn() }),
}));

jest.mock("../screens/BerandaScreen", () => {
  const ReactModule = require("react") as typeof import("react");
  const { View: RNView } = require("react-native") as typeof import("react-native");
  const { Topbar: MockTopbar } = require("../components/ui/Topbar") as typeof import("../components/ui/Topbar");
  return {
    BerandaScreen: () =>
      ReactModule.createElement(
        RNView,
        { testID: "mock-beranda" },
        ReactModule.createElement(MockTopbar, { title: "Beranda", subtitle: "Ringkasan operasional" }),
      ),
  };
});

jest.mock("../screens/CustomersScreen", () => ({ CustomersScreen: () => null }));
jest.mock("../screens/HistoryScreen", () => ({ HistoryScreen: () => null }));
jest.mock("../screens/AkunScreen", () => ({ AkunScreen: () => null }));

const mockedDimensions = useWindowDimensions as jest.MockedFunction<typeof useWindowDimensions>;

function renderShell(width: number) {
  mockedDimensions.mockReturnValue({ width, height: 900, scale: 2, fontScale: 1 });
  return render(
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>,
  );
}

describe("layout wajib AutoPOS Mobile", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("tablet: left rail full-height dengan logo 58px, topbar Beranda di kolom kanan, tanpa bottom nav", () => {
    const screen = renderShell(1200);
    const shell = screen.getByTestId("tablet-shell");
    const shellStyle = StyleSheet.flatten(shell.props.style);
    expect(shellStyle.flex).toBe(1);
    expect(shellStyle.flexDirection).toBe("row");
    expect(shellStyle.alignItems).toBeUndefined();

    const rail = screen.getByTestId("left-rail");
    const railStyle = StyleSheet.flatten(rail.props.style);
    expect(railStyle.width).toBe(78);
    expect(railStyle.height).toBeUndefined();
    expect(railStyle.borderRightWidth).toBe(1);

    const railBrandStyle = StyleSheet.flatten(screen.getByTestId("rail-brand").props.style);
    expect(railBrandStyle.height).toBe(58);

    const rightColumn = screen.getByTestId("rail-content");
    const topbar = within(rightColumn).getByTestId("topbar");
    const topbarStyle = StyleSheet.flatten(topbar.props.style);
    expect(topbarStyle.height).toBe(58);
    expect(topbarStyle.backgroundColor).toBe("#FFFFFF");
    expect(topbarStyle.borderBottomWidth).toBe(1);

    expect(within(rail).queryByTestId("topbar")).toBeNull();
    expect(screen.queryByTestId("bottom-nav")).toBeNull();
  });

  it("smartphone: tanpa left rail, memakai bottom nav di bawah konten", () => {
    const screen = renderShell(390);
    expect(screen.queryByTestId("left-rail")).toBeNull();
    expect(screen.getByTestId("bottom-nav")).toBeTruthy();
    expect(screen.getByTestId("topbar")).toBeTruthy();
    expect(within(screen.getByTestId("bottom-nav")).getByText("Beranda")).toBeTruthy();
  });

  it("Topbar seragam surface + border-bottom", () => {
    mockedDimensions.mockReturnValue({ width: 1200, height: 900, scale: 2, fontScale: 1 });
    const screen = render(
      <ThemeProvider>
        <Topbar title="Pelanggan & Kendaraan" subtitle="Detail kendaraan & riwayat pengerjaan" />
      </ThemeProvider>,
    );
    const style = StyleSheet.flatten(screen.getByTestId("topbar").props.style);
    expect(style.height).toBe(58);
    expect(style.backgroundColor).toBe("#FFFFFF");
    expect(style.borderBottomWidth).toBe(1);
    expect(style.borderBottomColor).toBe("#DCE3E0");
    expect(screen.getByText("Pelanggan & Kendaraan")).toBeTruthy();
  });
});
