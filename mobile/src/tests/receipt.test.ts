import { createMockAdapter } from "../api/mock-adapter";
import { buildReceiptSections, buildReceiptText, PAPER_WIDTH_CHARS, quickCashSuggestions } from "../lib/receipt";

const now = () => new Date("2026-12-27T07:55:00.000Z");

describe("receipt thermal", () => {
  it("menyusun nota lengkap dengan data bengkel, item, diskon, dan pembayaran", async () => {
    const api = createMockAdapter({ now });
    const trx = await api.getTransaction("trx-018");
    const sections = buildReceiptSections(trx, 80);
    const text = buildReceiptText(trx, 80);

    expect(text).toContain("BENGKEL MAJU JAYA");
    expect(text).toContain("Jl. Raya Bogor No. 128, Jakarta Timur");
    expect(text).toContain("INV-20261227-018");
    expect(text).toContain("Budi Santoso");
    expect(text).toContain("B 1234 KJT");
    expect(text).toContain("Toyota Avanza");
    expect(text).toContain("Ganti Oli Mesin");
    expect(text).toContain("Rp 295.000");
    expect(text).toContain("-Rp 15.000");
    expect(text).toContain("Rp 280.000");
    expect(text).toContain("Rp 300.000");
    expect(text).toContain("Rp 20.000");
    expect(text).toContain("Servis rutin 10.000 km");
    expect(sections[0]?.align).toBe("center");
    expect(sections[0]?.doubleSize).toBe(true);

    for (const line of text.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(PAPER_WIDTH_CHARS[80]);
    }
  });

  it("kertas 58mm memakai lebar lebih sempit dan tetap membungkus teks", async () => {
    const api = createMockAdapter({ now });
    const trx = await api.getTransaction("trx-018");
    const text58 = buildReceiptText(trx, 58);
    for (const line of text58.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(PAPER_WIDTH_CHARS[58]);
    }
    expect(PAPER_WIDTH_CHARS[58]).toBeLessThan(PAPER_WIDTH_CHARS[80]);
  });

  it("membungkus nama item, No. Nota, Waktu, dan Kendaraan panjang tanpa melewati 32/46 kolom", async () => {
    const api = createMockAdapter({ now });
    const base = await api.getTransaction("trx-018");
    const trx = {
      ...base,
      invoice_number: "INV-20261227-018-SANGAT-PANJANG-SEKALI",
      customer: { ...base.customer!, name: "Nama Pelanggan Sangat Panjang Sekali Untuk Struk Thermal" },
      vehicle: base.vehicle
        ? { ...base.vehicle, brand: "Toyota", model: "Avanza Veloz Long Wheelbase Matic" }
        : null,
      items: [
        {
          ...base.items[0]!,
          item_name: "Paket Servis Lengkap Mesin Berkala Beserta Pemeriksaan Menyeluruh",
          quantity: 2,
          unit_price: 125000,
          line_total: 250000,
        },
      ],
    };
    for (const size of [58, 80] as const) {
      const text = buildReceiptText(trx, size);
      expect(text).toContain("Nama Pelanggan Sangat");
      expect(text).not.toContain("Walk-in");
      for (const line of text.split("\n")) {
        expect(line.length).toBeLessThanOrEqual(PAPER_WIDTH_CHARS[size]);
      }
    }
  });

  it("mengambil default ukuran kertas dari workshop.receipt_paper_size dan menyimpan lewat API", async () => {
    const api = createMockAdapter({ now, settings: { receipt_paper_size: "58mm" } });
    const trx = await api.getTransaction("trx-018");
    expect((await api.getSettings()).receipt_paper_size).toBe("58mm");
    const textDefault = buildReceiptText(trx);
    for (const line of textDefault.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(PAPER_WIDTH_CHARS[58]);
    }
    const updated = await api.updateSettings({ receipt_paper_size: "80mm" });
    expect(updated.receipt_paper_size).toBe("80mm");
    await expect(
      api.updateSettings({ receipt_paper_size: "100mm" as never }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const trxAfter = await api.getTransaction("trx-018");
    expect(trxAfter.workshop.receipt_paper_size).toBe("80mm");
  });

  it("menyarankan nominal tunai cepat", () => {
    expect(quickCashSuggestions(280000)).toEqual([280000, 300000, 300000].filter((v, i, arr) => arr.indexOf(v) === i));
    const suggestions = quickCashSuggestions(185000);
    expect(suggestions[0]).toBe(185000);
    expect(suggestions).toContain(200000);
  });
});
