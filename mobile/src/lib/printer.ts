import type { TransactionDetail } from "../api/types";
import { bytesToBase64 } from "./base64";
import { buildReceiptEscPos, buildTestPrintEscPos } from "./escpos";
import type { PaperSize } from "./receipt";
import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import { storageGet, storageSet } from "./storage";

export interface PrinterDevice {
  id: string;
  name: string;
  address: string;
  simulated?: boolean;
  paired?: boolean;
}

export type PrinterTransportKind = "native" | "simulated";

export interface PrinterState {
  connected: boolean;
  connecting: boolean;
  printing: boolean;
  device: PrinterDevice | null;
  devices: PrinterDevice[];
  transport: PrinterTransportKind;
  paperSize: PaperSize;
  autoPrint: boolean;
  lastMessage: string | null;
  error: string | null;
}

export interface PrintResult {
  ok: boolean;
  simulated: boolean;
  message: string;
}

export interface WrittenJob {
  deviceId: string;
  bytes: number[];
}

const DEVICE_KEY = "autopos.mobile.printer.device";
const PAPER_KEY = "autopos.mobile.printer.paper";
const AUTO_PRINT_KEY = "autopos.mobile.printer.autoprint";

interface NativeBluetoothDevice {
  address?: string;
  id?: string;
  name?: string;
  bonded?: boolean;
  write?: (data: string, encoding?: string) => Promise<unknown>;
  disconnect?: () => Promise<unknown>;
}

interface NativeBluetoothModule {
  isBluetoothEnabled?: () => Promise<boolean>;
  requestBluetoothEnabled?: () => Promise<boolean>;
  getBondedDevices?: () => Promise<NativeBluetoothDevice[]>;
  startDiscovery?: () => Promise<NativeBluetoothDevice[]>;
  connectToDevice?: (address: string, options?: unknown) => Promise<NativeBluetoothDevice>;
  pairDevice?: (address: string) => Promise<NativeBluetoothDevice>;
  writeToDevice?: (address: string, message: string, encoding?: string) => Promise<unknown>;
  disconnectFromDevice?: (address: string) => Promise<unknown>;
}

export interface PrinterTransport {
  kind: PrinterTransportKind;
  listDevices: () => Promise<PrinterDevice[]>;
  scanDevices?: () => Promise<PrinterDevice[]>;
  connect: (device: PrinterDevice) => Promise<void>;
  write: (device: PrinterDevice, bytes: number[]) => Promise<void>;
  disconnect: (device: PrinterDevice) => Promise<void>;
}

async function requestBluetoothPermissions(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    if (Platform.Version >= 31) {
      await PermissionsAndroid.requestMultiple([
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      ]);
    } else {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    }
  } catch {
    // izin gagal/ditolak akan ditangani oleh error native saat memanggil modul
  }
}

function loadNativeBluetooth(): NativeBluetoothModule | null {
  if (!NativeModules.RNBluetoothClassic) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const imported = require("react-native-bluetooth-classic") as ({ default?: NativeBluetoothModule } & NativeBluetoothModule) | null;
    const mod = imported?.default ?? imported;
    if (mod && typeof mod.getBondedDevices === "function" && typeof mod.connectToDevice === "function") {
      return mod;
    }
  } catch {
    // Modul native tidak tersedia di Expo Go / Jest
  }
  return null;
}

class SimulatedTransport implements PrinterTransport {
  kind: PrinterTransportKind = "simulated";
  writtenJobs: WrittenJob[] = [];
  private connectedDeviceId: string | null = null;

  private readonly simulatedDevices: PrinterDevice[] = [
    { id: "sim-rpp02n", name: "RPP02N Thermal 80mm", address: "00:11:22:33:44:55", simulated: true, paired: true },
    { id: "sim-pos58", name: "POS-58 Thermal 58mm", address: "00:11:22:33:44:66", simulated: true, paired: true },
  ];

  async listDevices(): Promise<PrinterDevice[]> {
    return [...this.simulatedDevices];
  }

  async scanDevices(): Promise<PrinterDevice[]> {
    return [...this.simulatedDevices];
  }

  async connect(device: PrinterDevice): Promise<void> {
    this.connectedDeviceId = device.id;
  }

  async write(device: PrinterDevice, bytes: number[]): Promise<void> {
    if (this.connectedDeviceId !== device.id) {
      throw new Error("Printer belum terhubung.");
    }
    this.writtenJobs.push({ deviceId: device.id, bytes: [...bytes] });
  }

  async disconnect(device: PrinterDevice): Promise<void> {
    if (this.connectedDeviceId === device.id) this.connectedDeviceId = null;
  }
}

class NativeBluetoothTransport implements PrinterTransport {
  kind: PrinterTransportKind = "native";
  private connections = new Map<string, NativeBluetoothDevice>();

  constructor(private readonly mod: NativeBluetoothModule) {}

  private toPrinterDevice(item: NativeBluetoothDevice, paired: boolean): PrinterDevice | null {
    const address = item.address ?? item.id ?? "";
    if (!address) return null;
    return {
      id: address,
      address,
      name: item.name || `Printer ${address.slice(-5)}`,
      simulated: false,
      paired,
    };
  }

  private async ensureEnabled(): Promise<void> {
    try {
      const enabled = await this.mod.isBluetoothEnabled?.();
      if (enabled === false) {
        await this.mod.requestBluetoothEnabled?.();
      }
    } catch {
      // lanjutkan: pemanggilan native berikutnya akan melempar pesan yang jelas
    }
  }

  async listDevices(): Promise<PrinterDevice[]> {
    await requestBluetoothPermissions();
    await this.ensureEnabled();
    const bonded = (await this.mod.getBondedDevices?.()) ?? [];
    return bonded
      .map((item) => this.toPrinterDevice(item, true))
      .filter((item): item is PrinterDevice => item !== null);
  }

  async scanDevices(): Promise<PrinterDevice[]> {
    await requestBluetoothPermissions();
    await this.ensureEnabled();
    const bonded = (await this.mod.getBondedDevices?.()) ?? [];
    let discovered: NativeBluetoothDevice[] = [];
    try {
      discovered = (await this.mod.startDiscovery?.()) ?? [];
    } catch {
      // discovery bisa gagal jika adapter mati; perangkat bonded tetap dikembalikan
    }
    const byAddress = new Map<string, PrinterDevice>();
    for (const item of bonded) {
      const device = this.toPrinterDevice(item, true);
      if (device) byAddress.set(device.address, device);
    }
    for (const item of discovered) {
      const device = this.toPrinterDevice(item, item.bonded === true);
      if (device && !byAddress.has(device.address)) byAddress.set(device.address, device);
    }
    return Array.from(byAddress.values());
  }

  async connect(device: PrinterDevice): Promise<void> {
    await requestBluetoothPermissions();
    await this.ensureEnabled();
    let connection: NativeBluetoothDevice | undefined;
    if (device.paired === false && this.mod.pairDevice) {
      try {
        connection = await this.mod.pairDevice(device.address);
      } catch {
        // pairing otomatis gagal: coba connect langsung (perangkat mungkin sudah bonded)
      }
    }
    if (!connection) {
      connection = await this.mod.connectToDevice?.(device.address, {
        connectorType: "rfcomm",
        connectionType: "delimited",
        delimiter: "\n",
      });
    }
    if (!connection) throw new Error("Gagal terhubung ke printer.");
    this.connections.set(device.id, connection);
  }

  async write(device: PrinterDevice, bytes: number[]): Promise<void> {
    const base64 = bytesToBase64(bytes);
    if (!this.connections.has(device.id)) {
      await this.connect(device);
    }
    if (this.mod.writeToDevice) {
      await this.mod.writeToDevice(device.address, base64, "base64");
      return;
    }
    const connection = this.connections.get(device.id);
    if (!connection?.write) throw new Error("Printer belum terhubung.");
    await connection.write(base64, "base64");
  }

  async disconnect(device: PrinterDevice): Promise<void> {
    if (this.mod.disconnectFromDevice) {
      try {
        await this.mod.disconnectFromDevice(device.address);
      } catch {
        // abaikan kegagalan putus koneksi native
      }
    } else {
      const connection = this.connections.get(device.id);
      if (connection?.disconnect) {
        try {
          await connection.disconnect();
        } catch {
          // abaikan
        }
      }
    }
    this.connections.delete(device.id);
  }
}

const DEFAULT_DEVICE: PrinterDevice = {
  id: "sim-rpp02n",
  name: "RPP02N Thermal 80mm",
  address: "00:11:22:33:44:55",
  simulated: true,
};

export class PrinterController {
  private state: PrinterState = {
    connected: false,
    connecting: false,
    printing: false,
    device: null,
    devices: [],
    transport: "simulated",
    paperSize: 80,
    autoPrint: true,
    lastMessage: null,
    error: null,
  };
  private listeners = new Set<() => void>();
  private transport: PrinterTransport = new SimulatedTransport();
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  getSnapshot = (): PrinterState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(patch: Partial<PrinterState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  getTransport(): PrinterTransport {
    return this.transport;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.doInit();
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    const native = loadNativeBluetooth();
    this.transport = native ? new NativeBluetoothTransport(native) : new SimulatedTransport();
    const [savedPaper, savedAuto, savedDeviceId] = await Promise.all([
      storageGet(PAPER_KEY),
      storageGet(AUTO_PRINT_KEY),
      storageGet(DEVICE_KEY),
    ]);
    const paperSize: PaperSize = savedPaper === "58" ? 58 : 80;
    const autoPrint = savedAuto === "false" ? false : true;
    this.setState({
      transport: this.transport.kind,
      paperSize,
      autoPrint,
    });

    try {
      const devices = await this.transport.listDevices();
      const selected =
        devices.find((d) => d.id === savedDeviceId) ??
        devices.find((d) => d.id === DEFAULT_DEVICE.id) ??
        devices[0] ??
        null;
      this.setState({ devices });
      if (selected) {
        await this.connect(selected);
      } else {
        this.setState({ connected: false, device: null, lastMessage: "Printer belum terhubung." });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal memuat daftar printer.";
      if (this.transport.kind === "simulated") {
        await this.connect(DEFAULT_DEVICE);
      } else {
        this.setState({ connected: false, error: message, lastMessage: message });
      }
    } finally {
      this.initialized = true;
    }
  }

  async refreshDevices(): Promise<PrinterDevice[]> {
    try {
      const devices = this.transport.scanDevices
        ? await this.transport.scanDevices()
        : await this.transport.listDevices();
      this.setState({ devices, error: null });
      return devices;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal memindai printer.";
      this.setState({ error: message, lastMessage: message });
      return this.state.devices;
    }
  }

  async connect(device: PrinterDevice): Promise<void> {
    this.setState({ connecting: true, error: null });
    try {
      await this.transport.connect(device);
      await storageSet(DEVICE_KEY, device.id);
      this.setState({
        connected: true,
        connecting: false,
        device,
        lastMessage: device.simulated
          ? `Terhubung ke ${device.name} (mode simulasi Expo Go).`
          : `Terhubung ke ${device.name}.`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gagal terhubung ke printer.";
      this.setState({ connected: false, connecting: false, device: null, error: message, lastMessage: message });
      if (this.transport.kind === "simulated") {
        // fallback aman: jangan pernah melempar error ke UI
        this.setState({ connected: true, device, error: null });
      }
    }
  }

  async disconnect(): Promise<void> {
    if (this.state.device) {
      await this.transport.disconnect(this.state.device);
    }
    this.setState({ connected: false, device: null, lastMessage: "Printer diputuskan." });
  }

  async setPaperSize(size: PaperSize): Promise<void> {
    this.setState({ paperSize: size });
    await storageSet(PAPER_KEY, String(size));
  }

  async setAutoPrint(enabled: boolean): Promise<void> {
    this.setState({ autoPrint: enabled });
    await storageSet(AUTO_PRINT_KEY, enabled ? "true" : "false");
  }

  async printTransaction(transaction: TransactionDetail): Promise<PrintResult> {
    const device = this.state.device;
    if (!device || !this.state.connected) {
      const message = "Printer belum terhubung. Buka menu Akun untuk menghubungkan printer.";
      this.setState({ error: message, lastMessage: message });
      return { ok: false, simulated: false, message };
    }
    this.setState({ printing: true, error: null });
    try {
      const { bytes } = buildReceiptEscPos(transaction, this.state.paperSize);
      await this.transport.write(device, bytes);
      const simulated = device.simulated === true || this.transport.kind === "simulated";
      const message = simulated
        ? `Perintah cetak thermal dikirim ke ${device.name} (mode simulasi).`
        : `Perintah cetak thermal dikirim ke ${device.name}.`;
      this.setState({ printing: false, lastMessage: message });
      return { ok: true, simulated, message };
    } catch (error) {
      const message = error instanceof Error ? `Gagal mencetak: ${error.message}` : "Gagal mencetak ke printer.";
      this.setState({ printing: false, error: message, lastMessage: message });
      return { ok: false, simulated: false, message };
    }
  }

  async testPrint(): Promise<PrintResult> {
    const device = this.state.device;
    if (!device || !this.state.connected) {
      const message = "Printer belum terhubung.";
      this.setState({ error: message, lastMessage: message });
      return { ok: false, simulated: false, message };
    }
    this.setState({ printing: true, error: null });
    try {
      const bytes = buildTestPrintEscPos(device.name, this.state.paperSize);
      await this.transport.write(device, bytes);
      const simulated = device.simulated === true || this.transport.kind === "simulated";
      const message = simulated
        ? `Tes cetak dikirim ke ${device.name} (mode simulasi).`
        : "Tes cetak dikirim. Periksa hasil di printer.";
      this.setState({ printing: false, lastMessage: message });
      return { ok: true, simulated, message };
    } catch (error) {
      const message = error instanceof Error ? `Gagal tes cetak: ${error.message}` : "Gagal tes cetak.";
      this.setState({ printing: false, error: message, lastMessage: message });
      return { ok: false, simulated: false, message };
    }
  }

  resetForTests(): void {
    this.transport = new SimulatedTransport();
    this.initialized = false;
    this.initPromise = null;
    this.state = {
      connected: false,
      connecting: false,
      printing: false,
      device: null,
      devices: [],
      transport: "simulated",
      paperSize: 80,
      autoPrint: true,
      lastMessage: null,
      error: null,
    };
    for (const listener of this.listeners) listener();
  }
}

export const printerController = new PrinterController();
