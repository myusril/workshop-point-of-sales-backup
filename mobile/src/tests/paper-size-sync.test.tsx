import React from "react";
import { act, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as SecureStore from "expo-secure-store";
import { PrinterProvider, usePrinter } from "../printer/PrinterProvider";
import { useWorkshopPaperSize } from "../printer/useWorkshopPaperSize";
import { printerController } from "../lib/printer";
import { setApiForTests } from "../api/adapter";
import { createMockAdapter } from "../api/mock-adapter";
import { resetMemoryStorage } from "../lib/storage";

const clients: QueryClient[] = [];
const decodeBytes = (bytes: number[]) => bytes.map((byte) => String.fromCharCode(byte)).join("");
let controllerRef: ReturnType<typeof usePrinter>["controller"] | null = null;

function Probe() {
  const { controller } = usePrinter();
  useWorkshopPaperSize();
  controllerRef = controller;
  return null;
}

describe("sinkronisasi ukuran kertas saat init lokal terlambat", () => {
  beforeEach(() => {
    resetMemoryStorage();
    printerController.resetForTests();
    controllerRef = null;
    const getItemMock = SecureStore.getItemAsync as jest.Mock;
    getItemMock.mockReset();
    getItemMock.mockImplementation(async (key: string) => {
      if (key === "autopos.mobile.printer.paper") {
        await new Promise((resolve) => setTimeout(resolve, 80));
        return "80";
      }
      return null;
    });
  });

  afterEach(() => {
    while (clients.length > 0) clients.pop()?.clear();
    setApiForTests(null);
    (SecureStore.getItemAsync as jest.Mock).mockReset();
  });

  it("nilai receipt_paper_size server menang setelah init lokal dan payload ESC/POS memakai 58mm", async () => {
    const adapter = createMockAdapter({
      now: () => new Date("2026-12-27T07:55:00.000Z"),
      settings: { receipt_paper_size: "58mm" },
    });
    setApiForTests(adapter);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    clients.push(client);

    render(
      <QueryClientProvider client={client}>
        <PrinterProvider>
          <Probe />
        </PrinterProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(controllerRef).not.toBeNull();
      expect(controllerRef?.getSnapshot().connected).toBe(true);
      expect(controllerRef?.getSnapshot().paperSize).toBe(58);
    }, { timeout: 3000 });

    const controller = controllerRef!;
    const trx = await adapter.getTransaction("trx-018");
    let result: Awaited<ReturnType<typeof controller.printTransaction>> | undefined;
    await act(async () => {
      result = await controller.printTransaction(trx);
    });
    expect(result?.ok).toBe(true);

    const transport = controller.getTransport() as unknown as { writtenJobs?: { bytes: number[] }[] };
    const receiptJob = transport.writtenJobs?.at(-1);
    expect(receiptJob).toBeDefined();
    const receiptText = decodeBytes(receiptJob!.bytes);
    expect(receiptText).toContain("-".repeat(32));
    expect(receiptText).not.toContain("-".repeat(46));

    let testResult: Awaited<ReturnType<typeof controller.testPrint>> | undefined;
    await act(async () => {
      testResult = await controller.testPrint();
    });
    expect(testResult?.ok).toBe(true);
    const testJob = transport.writtenJobs?.at(-1);
    const testText = decodeBytes(testJob!.bytes);
    expect(testText).toContain("Kertas: 58 mm");
  });
});
