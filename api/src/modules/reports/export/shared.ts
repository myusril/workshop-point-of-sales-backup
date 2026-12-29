import type { z } from 'zod';
import type { SettingsDto } from '../../system/dto';
import type { salesReportResponseSchema } from '../dto';

export type SalesReport = z.infer<typeof salesReportResponseSchema>;

export type ReportExportContext = {
  report: SalesReport;
  settings: SettingsDto;
  generatedAt: Date;
};

const MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export const PAYMENT_METHOD_LABELS: Record<SalesReport['by_payment_method'][number]['method'], string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer',
  card: 'Kartu',
};

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS[method as keyof typeof PAYMENT_METHOD_LABELS] ?? method;
}

export function formatRupiah(value: number): string {
  const absolute = Math.abs(Math.trunc(value))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${value < 0 ? '-' : ''}Rp ${absolute}`;
}

export function formatInteger(value: number): string {
  return Math.trunc(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatDateId(dateOnly: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOnly);
  if (!match) return dateOnly;
  const [, year, month, day] = match;
  const monthLabel = MONTHS_ID[Number(month) - 1] ?? month;
  return `${day} ${monthLabel} ${year}`;
}

export function formatWibDateTime(date: Date): string {
  const shifted = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const iso = shifted.toISOString();
  const year = iso.slice(0, 4);
  const month = Number(iso.slice(5, 7));
  const day = iso.slice(8, 10);
  const time = iso.slice(11, 16);
  return `${day} ${MONTHS_ID[month - 1] ?? month} ${year} ${time} WIB`;
}

export function periodLabel(report: SalesReport): string {
  const { from, to, timezone } = report.period;
  const label = from === to ? formatDateId(from) : `${formatDateId(from)} - ${formatDateId(to)}`;
  return `${label} (${timezone === 'Asia/Jakarta' ? 'WIB' : timezone})`;
}

export function salesReportFileName(report: SalesReport, extension: 'xlsx' | 'pdf'): string {
  return `laporan-penjualan-${report.period.from}_${report.period.to}.${extension}`;
}

export function exportKpiRows(report: SalesReport) {
  const { summary } = report;
  return [
    { label: 'Total Omzet', value: summary.total_revenue, kind: 'currency' as const },
    { label: 'Estimasi Laba Kotor', value: summary.estimated_gross_profit, kind: 'currency' as const },
    { label: 'Transaksi Selesai', value: summary.completed_transactions, kind: 'count' as const },
    { label: 'Transaksi Void', value: summary.voided_transactions, kind: 'count' as const },
    { label: 'Rata-Rata Nota', value: summary.average_ticket, kind: 'currency' as const },
    { label: 'Total Subtotal', value: summary.total_subtotal, kind: 'currency' as const },
    { label: 'Total Diskon', value: summary.total_discount, kind: 'currency' as const },
    { label: 'Total Pajak', value: summary.total_tax, kind: 'currency' as const },
    { label: 'HPP Tercatat', value: summary.total_recorded_cogs, kind: 'currency' as const },
    { label: 'Total Pembulatan Tunai', value: summary.total_rounding_adjustment, kind: 'currency' as const },
    { label: 'Item Tanpa Harga Modal', value: summary.items_without_cost_count, kind: 'count' as const },
  ];
}

export const REPORT_NOTE = (report: SalesReport): string =>
  `Catatan: Estimasi laba kotor = (subtotal - diskon) - HPP tercatat dan hanya menghitung item yang memiliki harga modal; item tanpa harga modal (${formatInteger(report.summary.items_without_cost_count)} baris) dikeluarkan dari perhitungan. Pajak tidak dihitung sebagai laba. Pembulatan tunai dicatat terpisah dan tidak mengubah omzet. Hanya transaksi selesai yang dihitung. Total keseluruhan omzet jasa periode: ${formatRupiah(report.total_service_revenue)}; sparepart: ${formatRupiah(report.total_part_revenue)}.`;
