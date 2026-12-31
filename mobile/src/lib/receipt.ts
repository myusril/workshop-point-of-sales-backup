import type { TransactionDetail } from "../api/types";
import {
  formatDateTimeWib,
  formatNumber,
  formatPlate,
  formatRupiahInput,
  paymentMethodLabel,
  rupiah,
} from "./format";

export type PaperSize = 58 | 80;
export type ReceiptPaperSize = "58mm" | "80mm";

export function parsePaperSize(value: string | null | undefined): PaperSize {
  return value === "58mm" ? 58 : 80;
}

export function paperSizeSetting(size: PaperSize): ReceiptPaperSize {
  return size === 58 ? "58mm" : "80mm";
}

export const PAPER_WIDTH_CHARS: Record<PaperSize, number> = {
  58: 32,
  80: 46,
};

export interface ReceiptSection {
  align: "left" | "center" | "right";
  bold?: boolean;
  doubleSize?: boolean;
  lines: string[];
}

function wrapText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const limit = Math.max(1, width);
  const lines: string[] = [];
  let current = "";
  const pushChunked = (word: string) => {
    let remaining = word;
    while (remaining.length > limit) {
      if (current.length) {
        lines.push(current);
        current = "";
      }
      lines.push(remaining.slice(0, limit));
      remaining = remaining.slice(limit);
    }
    return remaining;
  };
  for (const word of words) {
    const usable = word.length > limit ? pushChunked(word) : word;
    if (!usable.length) continue;
    if (!current.length) {
      current = usable;
    } else if (current.length + 1 + usable.length <= limit) {
      current += ` ${usable}`;
    } else {
      lines.push(current);
      current = usable;
    }
  }
  if (current.length) lines.push(current);
  return lines;
}

export function receiptRow(left: string, right: string, width: number): string {
  const rightText = right.length > width ? right.slice(0, width) : right;
  const maxLeft = Math.max(0, width - rightText.length - 1);
  const leftText = left.length > maxLeft ? `${left.slice(0, Math.max(0, maxLeft - 1))}…` : left;
  const gap = Math.max(0, width - leftText.length - rightText.length);
  return `${leftText}${" ".repeat(gap)}${rightText}`;
}

export function receiptWrappedRow(label: string, value: string, width: number): string[] {
  const safeWidth = Math.max(1, width);
  if (!label) {
    return wrapText(value, safeWidth).map((line) => receiptRow("", line, safeWidth));
  }
  if (label.length + 1 + value.length <= safeWidth) {
    return [receiptRow(label, value, safeWidth)];
  }
  const valueLines = value.length ? wrapText(value, safeWidth) : [""];
  const first = valueLines[0] ?? "";
  if (label.length + 1 + first.length <= safeWidth) {
    return [receiptRow(label, first, safeWidth), ...valueLines.slice(1).map((line) => receiptRow("", line, safeWidth))];
  }
  return [receiptRow(label, "", safeWidth), ...valueLines.map((line) => receiptRow("", line, safeWidth))];
}

function receiptAmountRow(label: string, value: string, width: number): string[] {
  const safeWidth = Math.max(1, width);
  if (label.length + 1 + value.length <= safeWidth) {
    return [receiptRow(label, value, safeWidth)];
  }
  const rightText = value.length > safeWidth ? value.slice(0, safeWidth) : value;
  const maxLeft = Math.max(1, safeWidth - rightText.length - 1);
  if (label.length <= maxLeft) return [receiptRow(label, rightText, safeWidth)];
  const leftLines = wrapText(label.trim(), maxLeft);
  if (leftLines.length === 0) return [receiptRow("", rightText, safeWidth)];
  return [
    ...leftLines.slice(0, -1),
    receiptRow(leftLines[leftLines.length - 1] ?? "", rightText, safeWidth),
  ];
}

function divider(width: number): string {
  return "-".repeat(width);
}

export function buildReceiptSections(transaction: TransactionDetail, size?: PaperSize): ReceiptSection[] {
  const resolvedSize = size ?? parsePaperSize(transaction.workshop?.receipt_paper_size);
  const width = PAPER_WIDTH_CHARS[resolvedSize];
  const workshop = transaction.workshop;
  const sections: ReceiptSection[] = [];
  const companyName = (workshop?.workshop_name || "AutoPOS").toUpperCase();
  const headerLines = [companyName];
  if (workshop?.workshop_address) headerLines.push(...wrapText(workshop.workshop_address, width));
  if (workshop?.workshop_phone) headerLines.push(`Telp. ${workshop.workshop_phone}`);
  if (workshop?.receipt_header) headerLines.push(...wrapText(workshop.receipt_header, width));
  sections.push({ align: "center", bold: true, doubleSize: true, lines: [companyName] });
  if (headerLines.length > 1) {
    sections.push({ align: "center", lines: headerLines.slice(1) });
  }

  const metaLines: string[] = [divider(width)];
  metaLines.push(...receiptWrappedRow("No. Nota", transaction.invoice_number, width));
  metaLines.push(...receiptWrappedRow("Waktu", formatDateTimeWib(transaction.transacted_at), width));
  if (transaction.cashier?.name) {
    metaLines.push(...receiptWrappedRow("Kasir", transaction.cashier.name, width));
  }
  metaLines.push(...receiptWrappedRow("Pelanggan", transaction.customer?.name ?? "Tanpa Pelanggan", width));
  if (transaction.vehicle) {
    metaLines.push(...receiptWrappedRow("Kendaraan", formatPlate(transaction.vehicle.plate_number), width));
    const vehicleModel = `${transaction.vehicle.brand} ${transaction.vehicle.model}`.trim();
    metaLines.push(...receiptWrappedRow("", vehicleModel, width));
  } else {
    metaLines.push(...receiptWrappedRow("Kendaraan", "Tanpa Kendaraan", width));
  }
  if (transaction.odometer_km !== null && transaction.odometer_km !== undefined) {
    metaLines.push(...receiptWrappedRow("KM Servis", `${formatNumber(transaction.odometer_km)} km`, width));
  }
  sections.push({ align: "left", lines: metaLines });

  const itemLines: string[] = [divider(width), receiptRow("Item", "Subtotal", width)];
  for (const item of transaction.items) {
    itemLines.push(...wrapText(item.item_name, width));
    itemLines.push(
      ...receiptAmountRow(
        `  ${item.quantity} ${item.item_unit} x ${formatNumber(item.unit_price)}`,
        formatNumber(item.line_total),
        width,
      ),
    );
  }
  sections.push({ align: "left", lines: itemLines });

  const summaryLines: string[] = [divider(width)];
  summaryLines.push(receiptRow("Subtotal", rupiah(transaction.subtotal), width));
  if (transaction.discount_amount > 0) {
    summaryLines.push(receiptRow("Diskon", `-${rupiah(transaction.discount_amount)}`, width));
  }
  if (transaction.tax_amount > 0) {
    summaryLines.push(receiptRow("Pajak", rupiah(transaction.tax_amount), width));
  }
  if (transaction.payment_method === "cash" && transaction.rounding_adjustment !== 0) {
    const signed = `${transaction.rounding_adjustment > 0 ? "+" : "-"}${rupiah(Math.abs(transaction.rounding_adjustment))}`;
    summaryLines.push(receiptRow("Pembulatan Tunai", signed, width));
  }
  sections.push({ align: "left", lines: summaryLines });
  const payable = transaction.total_amount + transaction.rounding_adjustment;
  if (transaction.payment_method === "cash" && transaction.rounding_adjustment !== 0) {
    sections.push({
      align: "left",
      bold: true,
      lines: [
        receiptRow("Total", rupiah(transaction.total_amount), width),
        receiptRow("Total Bayar", rupiah(payable), width),
      ],
    });
  } else {
    sections.push({
      align: "left",
      bold: true,
      lines: [receiptRow("Total", rupiah(transaction.total_amount), width)],
    });
  }

  const paymentLines: string[] = [];
  const methodLabel = paymentMethodLabel(transaction.payment_method);
  paymentLines.push(
    receiptRow(
      transaction.payment_method === "cash" ? "Tunai" : methodLabel,
      rupiah(transaction.paid_amount),
      width,
    ),
  );
  if (transaction.payment_method === "cash") {
    paymentLines.push(receiptRow("Kembalian", rupiah(transaction.change_amount), width));
  }
  if (transaction.payment_method !== "cash" && transaction.notes) {
    // referensi pembayaran non-tunai (jika ada) ditampilkan di catatan
  }
  sections.push({ align: "left", lines: paymentLines });

  if (transaction.notes) {
    sections.push({
      align: "left",
      lines: [divider(width), "CATATAN", ...wrapText(transaction.notes, width)],
    });
  }

  const footerLines: string[] = [divider(width)];
  const footer = workshop?.receipt_footer || "Terima kasih sudah servis\ndi bengkel kami.";
  for (const rawLine of footer.split(/\r?\n/)) {
    footerLines.push(...wrapText(rawLine, width));
  }
  footerLines.push(`Dicetak ${formatDateTimeWib(new Date())}`);
  sections.push({ align: "center", lines: footerLines });

  return sections;
}

export function buildReceiptText(transaction: TransactionDetail, size?: PaperSize): string {
  const resolvedSize = size ?? parsePaperSize(transaction.workshop?.receipt_paper_size);
  const sections = buildReceiptSections(transaction, resolvedSize);
  const width = PAPER_WIDTH_CHARS[resolvedSize];
  const blocked: string[] = [];
  for (const section of sections) {
    for (const line of section.lines) {
      if (section.align === "center" && section.lines.length === 1 && line.length < width && !line.startsWith("-")) {
        const pad = Math.max(0, Math.floor((width - line.length) / 2));
        blocked.push(`${" ".repeat(pad)}${line}`);
      } else {
        blocked.push(line);
      }
    }
  }
  return blocked.join("\n");
}

export function receiptPreviewMeta(transaction: TransactionDetail): string {
  const parts = [transaction.invoice_number, paymentMethodLabel(transaction.payment_method), formatDateTimeWib(transaction.transacted_at)];
  return parts.join(" · ");
}

export function quickCashSuggestions(total: number): number[] {
  const suggestions = new Set<number>();
  suggestions.add(total);
  const rounded50 = Math.ceil(total / 50000) * 50000;
  const rounded100 = Math.ceil(total / 100000) * 100000;
  if (rounded50 > total) suggestions.add(rounded50);
  if (rounded100 > total) suggestions.add(rounded100);
  return Array.from(suggestions).slice(0, 3);
}

export function formatPaidInput(value: number): string {
  return formatRupiahInput(value);
}
