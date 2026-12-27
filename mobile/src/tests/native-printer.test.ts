import { NativeModules, Platform } from "react-native";
import { createMockAdapter } from "../api/mock-adapter";
import { bytesToBase64 } from "../lib/base64";
import { buildReceiptEscPos } from "../lib/escpos";
import { PrinterController } from "../lib/printer";
import { resetMemoryStorage } from "../lib/storage";

interface FakeNative {
  getBondedDevices: jest.Mock;
  getConnectedDevices: jest.Mock;
  isBluetoothEnabled: jest.Mock;
  requestBluetoothEnabled: jest.Mock;
  connectToDevice: jest.Mock;
  disconnectFromDevice: jest.Mock;
  writeToDevice: jest.Mock;
  startDiscovery: jest.Mock;
  pairDevice: jest.Mock;
  isBluetoothAvailable: jest.Mock;
}

const bonded = { name: "RPP02N Thermal 80mm", address: "00:11:22:33:44:55", id: "00:11:22:33:44:55", bonded: true };
const discovered = { name: "POS-58 Thermal 58mm", address: "00:11:22:33:44:66", id: "00:11:22:33:44:66", bonded: false };

const writes: { address: string; base64: string }[] = [];
const paired: string[] = [];

const fake = {
  getBondedDevices: jest.fn(),
  getConnectedDevices: jest.fn(),
  isBluetoothEnabled: jest.fn(),
  requestBluetoothEnabled: jest.fn(),
  connectToDevice: jest.fn(),
  disconnectFromDevice: jest.fn(),
  writeToDevice: jest.fn(),
  startDiscovery: jest.fn(),
  pairDevice: jest.fn(),
  isBluetoothAvailable: jest.fn(),
} satisfies FakeNative;

function configureFake(): void {
  writes.length = 0;
  paired.length = 0;
  fake.getBondedDevices.mockReset().mockResolvedValue([bonded]);
  fake.getConnectedDevices.mockReset().mockResolvedValue([]);
  fake.isBluetoothEnabled.mockReset().mockResolvedValue(true);
  fake.requestBluetoothEnabled.mockReset().mockResolvedValue(true);
  fake.connectToDevice.mockReset().mockImplementation(async (address: string) => ({
    name: address === discovered.address ? discovered.name : bonded.name,
    address,
    id: address,
    bonded: true,
  }));
  fake.disconnectFromDevice.mockReset().mockResolvedValue(true);
  fake.writeToDevice.mockReset().mockImplementation(async (address: string, base64: string) => {
    writes.push({ address, base64 });
    return true;
  });
  fake.startDiscovery.mockReset().mockResolvedValue([discovered]);
  fake.pairDevice.mockReset().mockImplementation(async (address: string) => {
    paired.push(address);
    return { name: discovered.name, address, id: address, bonded: true };
  });
  fake.isBluetoothAvailable.mockReset().mockResolvedValue(true);
}

describe("printer native Bluetooth (react-native-bluetooth-classic)", () => {
  beforeAll(() => {
    configureFake();
    (NativeModules as unknown as Record<string, unknown>).RNBluetoothClassic = fake;
  });

  beforeEach(() => {
    resetMemoryStorage();
    configureFake();
    jest.replaceProperty(Platform, "OS", "android");
  });

  afterAll(() => {
    delete (NativeModules as unknown as Record<string, unknown>).RNBluetoothClassic;
  });

  it("mengaktifkan transport native, membaca perangkat bonded, dan mengirim ESC/POS base64", async () => {
    const controller = new PrinterController();
    await controller.init();

    const state = controller.getSnapshot();
    expect(state.transport).toBe("native");
    expect(state.connected).toBe(true);
    expect(state.device?.name).toBe("RPP02N Thermal 80mm");
    expect(state.device?.paired).toBe(true);
    expect(fake.getBondedDevices).toHaveBeenCalled();
    expect(fake.connectToDevice).toHaveBeenCalledWith("00:11:22:33:44:55", expect.objectContaining({ connectorType: "rfcomm" }));

    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(true);
    expect(result.simulated).toBe(false);
    expect(writes).toHaveLength(1);
    expect(writes[0]?.address).toBe("00:11:22:33:44:55");
    expect(writes[0]?.base64).toBe(bytesToBase64(buildReceiptEscPos(trx, 80).bytes));
  });

  it("memindai perangkat baru lalu pairwise sebelum connect", async () => {
    const controller = new PrinterController();
    await controller.init();

    const devices = await controller.refreshDevices();
    expect(fake.startDiscovery).toHaveBeenCalled();
    expect(devices.map((d) => d.address)).toEqual(["00:11:22:33:44:55", "00:11:22:33:44:66"]);
    expect(devices[1]?.paired).toBe(false);

    const target = devices[1];
    expect(target).toBeDefined();
    await controller.connect(target!);
    expect(paired).toEqual(["00:11:22:33:44:66"]);
    expect(controller.getSnapshot().device?.address).toBe("00:11:22:33:44:66");
    expect(controller.getSnapshot().connected).toBe(true);
  });

  it("mengembalikan error aman saat koneksi native gagal", async () => {
    const controller = new PrinterController();
    await controller.init();
    await controller.disconnect();
    expect(controller.getSnapshot().connected).toBe(false);
    fake.connectToDevice.mockRejectedValue(new Error("Bluetooth mati"));
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("belum terhubung");
  });
});
