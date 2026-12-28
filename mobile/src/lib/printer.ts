import type { TransactionDetail } from "../api/types";
import { buildReceiptEscPos, buildTestPrintEscPos } from "./escpos";
import type { PaperSize } from "./receipt";
import { Platform } from "react-native";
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

export interface ThermalPrinterDeviceInfo {
  name: string;
  address: string;
  bonded?: boolean;
}

export interface ThermalPrinterSdk {
  isPrintingSupported: () => boolean;
  getThermalPrinterModule: () => unknown;
  findPrinters: (options?: { scanTimeoutMs?: number }) => Promise<ThermalPrinterDeviceInfo[]>;
  connectToPrinter: (address: string) => Promise<void>;
  printBytes: (bytes: Uint8Array) => Promise<void>;
  disconnectPrinter: () => Promise<void>;
}

const TRANSPORT_MESSAGES: Record<string, string> = {
  bluetooth_off: "Bluetooth mati. Aktifkan Bluetooth perangkat terlebih dahulu.",
  permission_denied: "Izin Bluetooth ditolak. Izinkan akses Bluetooth untuk mencetak struk.",
  not_connected: "Printer belum terhubung. Pilih dan hubungkan printer terlebih dahulu.",
  write_failed: "Gagal mengirim data ke printer. Periksa koneksi printer.",
  unsupported: "Cetak Bluetooth hanya tersedia di aplikasi Android/iOS (dev-client/EAS Build).",
};

function normalizeThermalError(error: unknown, fallback: string): Error {
  if (error && typeof error === "object") {
    const candidate = error as { code?: unknown; message?: unknown };
    const code = typeof candidate.code === "string" ? candidate.code : null;
    if (code && TRANSPORT_MESSAGES[code]) return new Error(TRANSPORT_MESSAGES[code]);
    if (typeof candidate.message === "string" && candidate.message) return new Error(candidate.message);
  }
  if (error instanceof Error && error.message) return error;
  return new Error(fallback);
}

export function loadThermalPrinterSdk(): ThermalPrinterSdk | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sdk = require("@ricka7x/expo-thermal-printer") as Partial<ThermalPrinterSdk>;
    if (!sdk || typeof sdk.isPrintingSupported !== "function" || !sdk.isPrintingSupported()) return null;
    // Expo Go / Jest: modul native tidak ada, requireNativeModule akan melempar.
    sdk.getThermalPrinterModule?.();
    return sdk as ThermalPrinterSdk;
  } catch {
    return null;
  }
}

export interface PrinterTransport {
  kind: PrinterTransportKind;
  listDevices: () => Promise<PrinterDevice[]>;
  scanDevices?: () => Promise<PrinterDevice[]>;
  connect: (device: PrinterDevice) => Promise<void>;
  write: (device: PrinterDevice, bytes: number[]) => Promise<void>;
  disconnect: (device: PrinterDevice) => Promise<void>;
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

class NativeThermalTransport implements PrinterTransport {
  kind: PrinterTransportKind = "native";
  private activeAddress: string | null = null;

  constructor(private readonly sdk: ThermalPrinterSdk) {}

  private toPrinterDevice(item: ThermalPrinterDeviceInfo): PrinterDevice | null {
    const address = item.address ?? "";
    if (!address) return null;
    return {
      id: address,
      address,
      name: item.name?.trim() || `Printer ${address.slice(-5)}`,
      simulated: false,
      paired: item.bonded !== false,
    };
  }

  async listDevices(): Promise<PrinterDevice[]> {
    try {
      const devices = await this.sdk.findPrinters({ scanTimeoutMs: 4000 });
      return devices
        .map((item) => this.toPrinterDevice(item))
        .filter((item): item is PrinterDevice => item !== null);
    } catch (error) {
      throw normalizeThermalError(error, "Gagal mencari printer Bluetooth.");
    }
  }

  async scanDevices(): Promise<PrinterDevice[]> {
    return this.listDevices();
  }

  async connect(device: PrinterDevice): Promise<void> {
    try {
      await this.sdk.connectToPrinter(device.address);
      this.activeAddress = device.address;
    } catch (error) {
      throw normalizeThermalError(error, "Gagal menghubungkan printer Bluetooth.");
    }
  }

  async write(device: PrinterDevice, bytes: number[]): Promise<void> {
    try {
      if (this.activeAddress !== device.address) {
        await this.connect(device);
      }
      await this.sdk.printBytes(Uint8Array.from(bytes));
    } catch (error) {
      throw normalizeThermalError(error, "Gagal mengirim data ke printer Bluetooth.");
    }
  }

  async disconnect(device: PrinterDevice): Promise<void> {
    try {
      await this.sdk.disconnectPrinter();
    } catch {
      // putus koneksi best-effort
    }
    if (this.activeAddress === device.address) this.activeAddress = null;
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
  private readonly sdkOverride: ThermalPrinterSdk | null | undefined;

  constructor(options: { sdk?: ThermalPrinterSdk | null } = {}) {
    this.sdkOverride = options.sdk;
  }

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
    const sdk = this.sdkOverride !== undefined ? this.sdkOverride : loadThermalPrinterSdk();
    this.transport = sdk ? new NativeThermalTransport(sdk) : new SimulatedTransport();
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
      const saved = savedDeviceId ? devices.find((d) => d.id === savedDeviceId) ?? null : null;
      const nativeIos = this.transport.kind === "native" && Platform.OS === "ios";
      const selected = nativeIos
        ? saved
        : saved ?? devices.find((d) => d.id === DEFAULT_DEVICE.id) ?? devices[0] ?? null;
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
