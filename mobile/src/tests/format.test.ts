import {
  formatDateShort,
  formatDateTimeWib,
  formatKm,
  formatLongDate,
  formatNumber,
  formatPlate,
  formatRupiahInput,
  formatTimeWib,
  greetingForDate,
  initials,
  normalizePlate,
  parseRupiahInput,
  paymentMethodLabel,
  rupiah,
  statusLabel,
  todayWib,
  itemTypeLabel,
} from "../lib/format";

describe("format util", () => {
  it("memformat rupiah Indonesia", () => {
    expect(rupiah(75000)).toBe("Rp 75.000");
    expect(rupiah(1505000)).toBe("Rp 1.505.000");
    expect(rupiah(0)).toBe("Rp 0");
    expect(rupiah(-15000)).toBe("-Rp 15.000");
    expect(formatNumber(68000)).toBe("68.000");
  });

  it("mem-parse dan memformat input nominal", () => {
    expect(parseRupiahInput("15.000")).toBe(15000);
    expect(parseRupiahInput("Rp 300.000")).toBe(300000);
    expect(parseRupiahInput("abc")).toBe(0);
    expect(formatRupiahInput(15000)).toBe("15.000");
    expect(formatRupiahInput(0)).toBe("");
  });

  it("menormalkan dan memformat plat nomor", () => {
    expect(normalizePlate("b-1234 kjt")).toBe("B1234KJT");
    expect(formatPlate("b1234kjt")).toBe("B 1234 KJT");
    expect(formatPlate("B 1234 KJT")).toBe("B 1234 KJT");
    expect(formatPlate("d 8890 xyz")).toBe("D 8890 XYZ");
  });

  it("memformat tanggal dan waktu WIB secara konsisten", () => {
    const date = new Date("2026-12-27T07:32:00.000Z");
    expect(todayWib(date)).toBe("2026-12-27");
    expect(formatDateShort(date)).toBe("27 Des 2026");
    expect(formatLongDate(date)).toBe("Minggu, 27 Des 2026");
    expect(formatTimeWib(date)).toBe("14:32 WIB");
    expect(formatDateTimeWib(date)).toBe("27 Des 2026 14:32");
  });

  it("menentukan sapaan berdasarkan jam WIB", () => {
    expect(greetingForDate(new Date("2026-12-27T00:00:00.000Z"))).toBe("Selamat Pagi");
    expect(greetingForDate(new Date("2026-12-27T05:00:00.000Z"))).toBe("Selamat Siang");
    expect(greetingForDate(new Date("2026-12-27T09:00:00.000Z"))).toBe("Selamat Sore");
    expect(greetingForDate(new Date("2026-12-27T14:00:00.000Z"))).toBe("Selamat Malam");
  });

  it("membuat inisial, label metode bayar, status, dan jenis item", () => {
    expect(initials("Budi Santoso")).toBe("BS");
    expect(initials("Rina")).toBe("RI");
    expect(initials("  ")).toBe("?");
    expect(paymentMethodLabel("cash")).toBe("Tunai");
    expect(paymentMethodLabel("qris")).toBe("QRIS");
    expect(paymentMethodLabel("transfer")).toBe("Transfer");
    expect(paymentMethodLabel("card")).toBe("Kartu");
    expect(statusLabel("completed")).toBe("Lunas");
    expect(statusLabel("voided")).toBe("Dibatalkan");
    expect(itemTypeLabel("service")).toBe("Jasa");
    expect(itemTypeLabel("part")).toBe("Sparepart");
    expect(formatKm(68400)).toBe("68.400 km");
    expect(formatKm(null)).toBe("—");
  });
});
