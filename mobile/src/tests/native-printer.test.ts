import { Platform } from "react-native";
import { createMockAdapter } from "../api/mock-adapter";
import { bytesToBase64 } from "../lib/base64";
import { buildReceiptEscPos } from "../lib/escpos";
import { PrinterController, type ThermalPrinterSdk } from "../lib/printer";
import { resetMemoryStorage, storageSet } from "../lib/storage";

const bonded = { name: "RPP02N Thermal 80mm", address: "00:11:22:33:44:55", bonded: true };
const discovered = { name: "POS-58 Thermal 58mm", address: "00:11:22:33:44:66", bonded: false };

const calls: string[] = [];
const writes: { address: string; bytes: number[] }[] = [];

function createFakeSdk(): ThermalPrinterSdk & { findPrinters: jest.Mock; connectToPrinter: jest.Mock; printBytes: jest.Mock; disconnectPrinter: jest.Mock } {
  let connected: string | null = null;
  return {
    isPrintingSupported: () => true,
    getThermalPrinterModule: () => ({}),
    findPrinters: jest.fn(async () => {
      calls.push("findPrinters");
      return [bonded, discovered];
    }),
    connectToPrinter: jest.fn(async (address: string) => {
      calls.push(`connect:${address}`);
      connected = address;
    }),
    printBytes: jest.fn(async (bytes: Uint8Array) => {
      calls.push("printBytes");
      writes.push({ address: connected ?? "", bytes: Array.from(bytes) });
    }),
    disconnectPrinter: jest.fn(async () => {
      calls.push("disconnect");
      connected = null;
    }),
  };
}

describe("printer native Bluetooth (@ricka7x/expo-thermal-printer)", () => {
  beforeEach(() => {
    resetMemoryStorage();
    calls.length = 0;
    writes.length = 0;
    jest.replaceProperty(Platform, "OS", "android");
  });

  it("mengaktifkan transport native, membaca perangkat, dan mengirim byte ESC/POS", async () => {
    const sdk = createFakeSdk();
    const controller = new PrinterController({ sdk });
    await controller.init();

    const state = controller.getSnapshot();
    expect(state.transport).toBe("native");
    expect(state.connected).toBe(true);
    expect(state.device?.name).toBe("RPP02N Thermal 80mm");
    expect(state.device?.paired).toBe(true);
    expect(sdk.findPrinters).toHaveBeenCalledWith({ scanTimeoutMs: 4000 });
    expect(sdk.connectToPrinter).toHaveBeenCalledWith("00:11:22:33:44:55");

    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(true);
    expect(result.simulated).toBe(false);
    expect(sdk.printBytes).toHaveBeenCalledTimes(1);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.address).toBe("00:11:22:33:44:55");
    expect(writes[0]?.bytes).toEqual(buildReceiptEscPos(trx, 80).bytes);
  });

  it("memindai ulang perangkat lalu menghubungkan perangkat baru", async () => {
    const sdk = createFakeSdk();
    const controller = new PrinterController({ sdk });
    await controller.init();

    const devices = await controller.refreshDevices();
    expect(sdk.findPrinters).toHaveBeenCalledTimes(2);
    expect(devices.map((d) => d.address)).toEqual(["00:11:22:33:44:55", "00:11:22:33:44:66"]);
    expect(devices[1]?.paired).toBe(false);

    const target = devices[1];
    expect(target).toBeDefined();
    await controller.connect(target!);
    expect(calls).toContain("connect:00:11:22:33:44:66");
    expect(controller.getSnapshot().device?.address).toBe("00:11:22:33:44:66");
    expect(controller.getSnapshot().connected).toBe(true);
  });

  it("findPrinters ditolak: memetakan error izin menjadi pesan aman berbahasa Indonesia", async () => {
    const sdk = createFakeSdk();
    sdk.findPrinters.mockRejectedValue({ code: "permission_denied", message: "Bluetooth permission is needed" });
    const controller = new PrinterController({ sdk });
    await controller.init();

    const state = controller.getSnapshot();
    expect(state.transport).toBe("native");
    expect(state.connected).toBe(false);
    expect(state.error).toContain("Izin Bluetooth ditolak");

    await controller.disconnect();
    expect(controller.getSnapshot().connected).toBe(false);
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("belum terhubung");
  });

  it("mengembalikan error aman saat pengiriman byte gagal", async () => {
    const sdk = createFakeSdk();
    const controller = new PrinterController({ sdk });
    await controller.init();
    sdk.printBytes.mockRejectedValueOnce({ code: "write_failed", message: "Write failed" });
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("Gagal mengirim data ke printer");

    const bytes = buildReceiptEscPos(trx, 80).bytes;
    expect(bytesToBase64(bytes.slice(0, 2))).toBe("G0A=");
  });

  it("iOS native hanya auto-connect bila perangkat tersimpan cocok", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const sdk = createFakeSdk();
    const controller = new PrinterController({ sdk });
    await controller.init();
    expect(controller.getSnapshot().transport).toBe("native");
    expect(controller.getSnapshot().connected).toBe(false);
    expect(controller.getSnapshot().device).toBeNull();
    expect(sdk.connectToPrinter).not.toHaveBeenCalled();

    resetMemoryStorage();
    await storageSet("autopos.mobile.printer.device", "00:11:22:33:44:66");
    const sdkSaved = createFakeSdk();
    const savedController = new PrinterController({ sdk: sdkSaved });
    await savedController.init();
    expect(savedController.getSnapshot().connected).toBe(true);
    expect(savedController.getSnapshot().device?.address).toBe("00:11:22:33:44:66");
    expect(sdkSaved.connectToPrinter).toHaveBeenCalledWith("00:11:22:33:44:66");
  });

  it("connectToPrinter ditolak: memetakan bluetooth_off dan menyimpan error", async () => {
    const sdk = createFakeSdk();
    sdk.connectToPrinter.mockRejectedValueOnce({ code: "bluetooth_off", message: "Turn on Bluetooth on this device" });
    const controller = new PrinterController({ sdk });
    await controller.init();
    const state = controller.getSnapshot();
    expect(state.transport).toBe("native");
    expect(state.connected).toBe(false);
    expect(state.device).toBeNull();
    expect(state.error).toContain("Bluetooth mati");
  });
});
