import { createMockAdapter } from "../api/mock-adapter";
import { PrinterController } from "../lib/printer";
import { resetMemoryStorage } from "../lib/storage";

describe("printer controller (fallback Expo Go / Jest)", () => {
  beforeEach(() => {
    resetMemoryStorage();
  });

  it("otomatis memakai transport simulasi saat modul Bluetooth native tidak tersedia", async () => {
    const controller = new PrinterController();
    await controller.init();
    const state = controller.getSnapshot();
    expect(state.transport).toBe("simulated");
    expect(state.connected).toBe(true);
    expect(state.device?.name).toBe("RPP02N Thermal 80mm");
    expect(state.device?.simulated).toBe(true);
    expect(state.devices.length).toBeGreaterThanOrEqual(2);
    expect(state.lastMessage).toContain("simulasi");
  });

  it("mengirim perintah ESC/POS nota ke transport simulasi tanpa melempar error", async () => {
    const controller = new PrinterController();
    await controller.init();
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(true);
    expect(result.simulated).toBe(true);
    expect(result.message).toContain("RPP02N Thermal 80mm");

    const transport = controller.getTransport();
    const jobs = (transport as unknown as { writtenJobs?: { bytes: number[] }[] }).writtenJobs ?? [];
    expect(jobs.length).toBe(1);
    expect(jobs[0]?.bytes.slice(0, 2)).toEqual([0x1b, 0x40]);
  });

  it("menyimpan ukuran kertas dan menjalankan tes cetak", async () => {
    const controller = new PrinterController();
    await controller.init();
    await controller.setPaperSize(58);
    expect(controller.getSnapshot().paperSize).toBe(58);
    const result = await controller.testPrint();
    expect(result.ok).toBe(true);
    expect(result.simulated).toBe(true);
    expect(result.message).toContain("mode simulasi");
  });

  it("mengembalikan kegagalan aman saat printer diputuskan", async () => {
    const controller = new PrinterController();
    await controller.init();
    await controller.disconnect();
    expect(controller.getSnapshot().connected).toBe(false);
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const result = await controller.printTransaction(trx);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("belum terhubung");
    expect(controller.getSnapshot().error).toContain("belum terhubung");

    const testResult = await controller.testPrint();
    expect(testResult.ok).toBe(false);
  });

  it("bisa berpindah perangkat simulasi dan menyimpan pilihan", async () => {
    const controller = new PrinterController();
    await controller.init();
    const devices = await controller.refreshDevices();
    const pos58 = devices.find((d) => d.id === "sim-pos58");
    expect(pos58).toBeDefined();
    await controller.connect(pos58!);
    expect(controller.getSnapshot().device?.name).toBe("POS-58 Thermal 58mm");
    await controller.connect({ id: "tidak-ada", name: "Tidak Ada", address: "00:00" });
    // transport simulasi tetap aman: koneksi sukses dan tidak crash
    expect(controller.getSnapshot().connected).toBe(true);
  });
});
