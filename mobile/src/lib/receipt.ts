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
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current.length) {
      current = word;
    } else if (current.length + 1 + word.length <= width) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current.length) lines.push(current);
  return lines;
}

export function receiptRow(left: string, right: string, width: number): string {
  const rightText = right.length > width ? right.slice(0, width) : right;
  const maxLeft = Math.max(0, width - rightText.length - 1);
  const leftText = left.length > maxLeft ? `${left.slice(0, Math.max(0, maxLeft - 1))}…` : left;
  const gap = Math.max(1, width - leftText.length - rightText.length);
  return `${leftText}${" ".repeat(gap)}${rightText}`;
}

function divider(width: number): string {
  return "-".repeat(width);
}

export function buildReceiptSections(transaction: TransactionDetail, size: PaperSize): ReceiptSection[] {
  const width = PAPER_WIDTH_CHARS[size];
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
  metaLines.push(receiptRow("No. Nota", transaction.invoice_number, width));
  metaLines.push(receiptRow("Tanggal", formatDateTimeWib(transaction.transacted_at), width));
  if (transaction.cashier?.name) {
    metaLines.push(receiptRow("Kasir", transaction.cashier.name, width));
  }
  metaLines.push(receiptRow("Pelanggan", transaction.customer?.name ?? "Walk-in", width));
  if (transaction.vehicle) {
    metaLines.push(receiptRow("Kendaraan", formatPlate(transaction.vehicle.plate_number), width));
    metaLines.push(receiptRow("", `${transaction.vehicle.brand} ${transaction.vehicle.model}`.trim(), width));
    if (transaction.odometer_km !== null && transaction.odometer_km !== undefined) {
      metaLines.push(receiptRow("KM Servis", `${formatNumber(transaction.odometer_km)} km`, width));
    }
  }
  sections.push({ align: "left", lines: metaLines });

  const itemLines: string[] = [divider(width), receiptRow("Item", "Subtotal", width)];
  for (const item of transaction.items) {
    itemLines.push(...wrapText(item.item_name, width));
    itemLines.push(
      receiptRow(
        `  ${item.quantity} x ${formatNumber(item.unit_price)}`,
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

export function buildReceiptText(transaction: TransactionDetail, size: PaperSize): string {
  const sections = buildReceiptSections(transaction, size);
  const width = PAPER_WIDTH_CHARS[size];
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
