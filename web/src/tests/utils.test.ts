import { describe, expect, it } from "vitest";
import {
  addDays,
  formatCurrency,
  formatCurrencyInput,
  formatDate,
  formatPlate,
  formatTime,
  normalizePlate,
  parseCurrencyInput,
  todayWib,
} from "@/lib/utils";

describe("utils format & normalisasi", () => {
  it("format Rupiah Indonesia tanpa desimal", () => {
    expect(formatCurrency(285000)).toBe("Rp 285.000");
    expect(formatCurrency(0)).toBe("Rp 0");
    expect(formatCurrency(null)).toBe("—");
  });

  it("normalisasi dan format plat nomor", () => {
    expect(normalizePlate("b 1234-abc ")).toBe("B1234ABC");
    expect(formatPlate("b 1234-abc ")).toBe("B 1234 ABC");
    expect(formatPlate("B1234KJT")).toBe("B 1234 KJT");
    expect(formatPlate("d 9999-zz")).toBe("D 9999 ZZ");
  });

  it("tanggal dan waktu memakai zona Asia/Jakarta", () => {
    expect(formatDate("2026-12-22T14:32:00+07:00")).toBe("22 Des 2026");
    expect(formatTime("2026-12-22T14:32:00+07:00")).toBe("14:32");
    expect(todayWib(new Date("2026-12-22T18:00:00Z"))).toBe("2026-12-23");
    expect(todayWib(new Date("2026-12-22T16:59:00Z"))).toBe("2026-12-22");
  });

  it("aritmetika tanggal dan input mata uang", () => {
    expect(addDays("2026-12-22", -6)).toBe("2026-12-16");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(parseCurrencyInput("Rp 98.000")).toBe(98000);
    expect(formatCurrencyInput(98000)).toBe("98.000");
  });
});
