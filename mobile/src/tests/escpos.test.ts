import { createMockAdapter } from "../api/mock-adapter";
import { bytesToBase64 } from "../lib/base64";
import { buildReceiptEscPos, buildTestPrintEscPos, encodeText, ESCPOS } from "../lib/escpos";

describe("ESC/POS builder", () => {
  it("meng-encode teks ke byte dengan aman", () => {
    expect(encodeText("AB")).toEqual([65, 66]);
    expect(encodeText("€")).toEqual([0x3f]);
  });

  it("membuat perintah cetak nota lengkap dengan init, bold, dan cut", async () => {
    const api = createMockAdapter({ now: () => new Date("2026-12-27T07:55:00.000Z") });
    const trx = await api.getTransaction("trx-018");
    const escpos = buildReceiptEscPos(trx, 80);
    expect(escpos.size).toBe(80);
    expect(escpos.bytes.slice(0, 2)).toEqual([0x1b, 0x40]);
    expect(escpos.bytes.slice(-4)).toEqual([0x1d, 0x56, 0x42, 0x00]);
    expect(escpos.bytes).toEqual(expect.arrayContaining([...ESCPOS.BOLD_ON]));
    expect(escpos.bytes).toEqual(expect.arrayContaining([...ESCPOS.ALIGN_CENTER]));
    expect(escpos.bytes).toEqual(expect.arrayContaining([...ESCPOS.SIZE_DOUBLE]));
    expect(escpos.previewText).toContain("BENGKEL MAJU JAYA");
    expect(escpos.previewText).not.toContain("undefined");
  });

  it("membuat perintah tes cetak 58mm dengan nama perangkat", () => {
    const bytes = buildTestPrintEscPos("POS-58 Thermal", 58);
    expect(bytes.slice(0, 2)).toEqual([0x1b, 0x40]);
    const text = String.fromCharCode(...bytes);
    expect(text).toContain("AutoPOS - TES CETAK");
    expect(text).toContain("POS-58 Thermal");
    expect(text).toContain("Kertas: 58 mm");
  });

  it("meng-encode base64 dengan benar", () => {
    expect(bytesToBase64([72, 101, 108, 108, 111])).toBe("SGVsbG8=");
    expect(bytesToBase64([])).toBe("");
  });
});
