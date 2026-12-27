export const WIB_TIMEZONE = "Asia/Jakarta";

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const numberFormatter = new Intl.NumberFormat("id-ID");

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(Number.isFinite(value) ? value : 0));
}

export function rupiah(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  if (safe < 0) return `-Rp ${formatNumber(Math.abs(safe))}`;
  return `Rp ${formatNumber(safe)}`;
}

export function rupiahCompact(value: number): string {
  return formatNumber(Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));
}

export function digitsOnly(value: string): string {
  return value.replace(/[^0-9]/g, "");
}

export function parseRupiahInput(value: string): number {
  const digits = digitsOnly(value);
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatRupiahInput(value: number): string {
  if (!value) return "";
  return formatNumber(value);
}

interface WibParts {
  year: number;
  monthIndex: number;
  day: number;
  hour: number;
  minute: number;
  weekdayIndex: number;
}

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: WIB_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  weekday: "short",
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getWibParts(input: string | number | Date): WibParts {
  const date = input instanceof Date ? input : new Date(input);
  const parts = partsFormatter.formatToParts(date);
  const find = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "0";
  const weekdayShort = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const rawHour = Number(find("hour"));
  return {
    year: Number(find("year")),
    monthIndex: Number(find("month")) - 1,
    day: Number(find("day")),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(find("minute")),
    weekdayIndex: WEEKDAY_MAP[weekdayShort] ?? 0,
  };
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export function formatDateShort(input: string | number | Date): string {
  const p = getWibParts(input);
  return `${p.day} ${MONTHS_SHORT[p.monthIndex] ?? "Jan"} ${p.year}`;
}

export function formatLongDate(input: string | number | Date): string {
  const p = getWibParts(input);
  return `${DAYS[p.weekdayIndex] ?? "Minggu"}, ${formatDateShort(input)}`;
}

export function formatTimeWib(input: string | number | Date): string {
  const p = getWibParts(input);
  return `${pad2(p.hour)}:${pad2(p.minute)} WIB`;
}

export function formatDateTimeWib(input: string | number | Date): string {
  const p = getWibParts(input);
  return `${formatDateShort(input)} ${pad2(p.hour)}:${pad2(p.minute)}`;
}

export function formatDateTimeDot(input: string | number | Date): string {
  return `${formatDateShort(input)} · ${formatTimeWib(input)}`;
}

export function todayWib(dateInput: Date = new Date()): string {
  const p = getWibParts(dateInput);
  return `${p.year}-${pad2(p.monthIndex + 1)}-${pad2(p.day)}`;
}

export function greetingForDate(input: string | number | Date = new Date()): string {
  const { hour } = getWibParts(input);
  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if (hour >= 15 && hour < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase();
  return `${(parts[0] ?? "").charAt(0)}${(parts[1] ?? "").charAt(0)}`.toUpperCase();
}

export function normalizePlate(plate: string): string {
  return plate.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export function formatPlate(plate: string): string {
  const normalized = normalizePlate(plate);
  const match = /^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/.exec(normalized);
  if (!match) return plate.trim().toUpperCase();
  return [match[1], match[2], match[3]].filter(Boolean).join(" ");
}

export function formatKm(km: number | null | undefined): string {
  if (km === null || km === undefined) return "—";
  return `${formatNumber(km)} km`;
}

export function vehicleLabel(brand: string, model: string, year?: number | null): string {
  return [brand, model, year ?? null].filter((v) => v !== null && v !== undefined && v !== "").join(" ");
}

export function percentText(value: number): string {
  return `${Math.round(value)}%`;
}

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";
export type TransactionStatus = "completed" | "voided";
export type CatalogItemType = "service" | "part";

export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "qris", "transfer", "card"];

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  card: "Kartu",
};

export function paymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_LABELS[method] ?? method;
}

export function statusLabel(status: TransactionStatus): string {
  return status === "voided" ? "Dibatalkan" : "Lunas";
}

export function itemTypeLabel(type: CatalogItemType): string {
  return type === "service" ? "Jasa" : "Sparepart";
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string") return error;
  return "Terjadi kesalahan. Silakan coba lagi.";
}
