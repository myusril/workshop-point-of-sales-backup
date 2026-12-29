import ExcelJS from 'exceljs';
import {
  exportKpiRows,
  formatDateId,
  formatWibDateTime,
  paymentMethodLabel,
  periodLabel,
  REPORT_NOTE,
  type ReportExportContext,
  type SalesReport,
} from './shared';

const RUPIAH_FORMAT = '"Rp" #,##0';
const COUNT_FORMAT = '#,##0';
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1F2937' },
};
const ZEBRA_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF3F4F6' },
};
const TOTAL_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE5E7EB' },
};

type TableRow = { label: string; count: number; amount: number };

type TableSection = {
  title: string;
  labelHeader: string;
  countHeader: string;
  amountHeader: string;
  totalLabel: string;
  rows: TableRow[];
};

function buildSections(report: SalesReport): TableSection[] {
  const { daily_trend, top_services, top_parts, by_payment_method } = report;
  return [
    {
      title: 'Penjualan per Metode Pembayaran',
      labelHeader: 'METODE',
      countHeader: 'TRANSAKSI',
      amountHeader: 'TOTAL',
      totalLabel: 'TOTAL',
      rows: by_payment_method.map((row) => ({
        label: paymentMethodLabel(row.method),
        count: row.transactions,
        amount: row.total_amount,
      })),
    },
    {
      title: 'Tren Penjualan Harian',
      labelHeader: 'TANGGAL',
      countHeader: 'TRANSAKSI',
      amountHeader: 'OMZET',
      totalLabel: 'TOTAL',
      rows: daily_trend.map((row) => ({
        label: formatDateId(row.date),
        count: row.transactions,
        amount: row.revenue,
      })),
    },
    {
      title: 'Jasa Terlaris (Top 5)',
      labelHeader: 'JASA',
      countHeader: 'QTY TERJUAL',
      amountHeader: 'OMZET',
      totalLabel: 'SUBTOTAL TOP 5',
      rows: top_services.map((row) => ({
        label: row.name,
        count: row.quantity_sold,
        amount: row.revenue,
      })),
    },
    {
      title: 'Sparepart Terlaris (Top 5)',
      labelHeader: 'SPAREPART',
      countHeader: 'QTY TERJUAL',
      amountHeader: 'OMZET',
      totalLabel: 'SUBTOTAL TOP 5',
      rows: top_parts.map((row) => ({
        label: row.name,
        count: row.quantity_sold,
        amount: row.revenue,
      })),
    },
  ];
}

function applySectionTitle(ws: ExcelJS.Worksheet, rowNumber: number, title: string): void {
  const row = ws.getRow(rowNumber);
  row.getCell(1).value = title.toUpperCase();
  row.getCell(1).font = { bold: true, size: 11 };
  row.height = 20;
}

function writeTable(
  ws: ExcelJS.Worksheet,
  startRow: number,
  section: TableSection,
  totals: { count: number; amount: number },
): number {
  let rowNumber = startRow;
  applySectionTitle(ws, rowNumber, section.title);
  rowNumber += 1;

  const headerRow = ws.getRow(rowNumber);
  headerRow.values = [section.labelHeader, section.countHeader, section.amountHeader];
  for (const col of [1, 2, 3]) {
    const cell = headerRow.getCell(col);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
    cell.fill = HEADER_FILL;
    cell.alignment = { vertical: 'middle', horizontal: col === 1 ? 'left' : 'right' };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF111827' } } };
  }
  headerRow.height = 20;
  rowNumber += 1;

  section.rows.forEach((entry, index) => {
    const row = ws.getRow(rowNumber);
    row.values = [entry.label, entry.count, entry.amount];
    row.getCell(1).alignment = { horizontal: 'left' };
    row.getCell(2).alignment = { horizontal: 'right' };
    row.getCell(2).numFmt = COUNT_FORMAT;
    row.getCell(3).alignment = { horizontal: 'right' };
    row.getCell(3).numFmt = RUPIAH_FORMAT;
    if (index % 2 === 1) {
      for (const col of [1, 2, 3]) row.getCell(col).fill = ZEBRA_FILL;
    }
    rowNumber += 1;
  });

  const totalRow = ws.getRow(rowNumber);
  totalRow.values = [section.totalLabel, totals.count, totals.amount];
  for (const col of [1, 2, 3]) {
    const cell = totalRow.getCell(col);
    cell.font = { bold: true };
    cell.fill = TOTAL_FILL;
    cell.alignment = { horizontal: col === 1 ? 'left' : 'right' };
    cell.border = { top: { style: 'medium', color: { argb: 'FF111827' } } };
  }
  totalRow.getCell(2).numFmt = COUNT_FORMAT;
  totalRow.getCell(3).numFmt = RUPIAH_FORMAT;
  totalRow.height = 20;
  return rowNumber + 2;
}

export async function buildSalesWorkbook(context: ReportExportContext): Promise<Buffer> {
  const { report, settings, generatedAt } = context;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AutoPOS';
  workbook.lastModifiedBy = 'AutoPOS';
  workbook.created = generatedAt;
  workbook.modified = generatedAt;
  workbook.title = 'Laporan Penjualan';

  const ws = workbook.addWorksheet('Laporan Penjualan', {
    views: [{ state: 'frozen', ySplit: 4 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
  });
  ws.getColumn(1).width = 38;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 24;

  const titleCell = ws.getCell('A1');
  titleCell.value = settings.workshop_name;
  titleCell.font = { bold: true, size: 16 };
  ws.mergeCells('A1:C1');

  const contactParts = [settings.workshop_address, settings.workshop_phone].filter(
    (value): value is string => Boolean(value && value.trim().length > 0),
  );
  const contactCell = ws.getCell('A2');
  contactCell.value = contactParts.length > 0 ? contactParts.join(' - ') : '-';
  contactCell.font = { size: 10, color: { argb: 'FF4B5563' } };
  ws.mergeCells('A2:C2');

  const reportTitle = ws.getCell('A3');
  reportTitle.value = 'LAPORAN PENJUALAN & ESTIMASI LABA KOTOR';
  reportTitle.font = { bold: true, size: 13 };
  ws.mergeCells('A3:C3');

  const periodCell = ws.getCell('A4');
  periodCell.value = `Periode: ${periodLabel(report)} | Dibuat: ${formatWibDateTime(generatedAt)}`;
  periodCell.font = { size: 10, color: { argb: 'FF4B5563' } };
  ws.mergeCells('A4:C4');

  let rowNumber = 6;
  applySectionTitle(ws, rowNumber, 'Ringkasan KPI');
  rowNumber += 1;
  const kpiRows = exportKpiRows(report);
  kpiRows.forEach((entry, index) => {
    const row = ws.getRow(rowNumber);
    row.getCell(1).value = entry.label;
    row.getCell(2).value = entry.value;
    row.getCell(2).numFmt = entry.kind === 'currency' ? RUPIAH_FORMAT : COUNT_FORMAT;
    row.getCell(2).alignment = { horizontal: 'right' };
    if (index % 2 === 1) {
      row.getCell(1).fill = ZEBRA_FILL;
      row.getCell(2).fill = ZEBRA_FILL;
    }
    rowNumber += 1;
  });
  rowNumber += 1;

  const sections = buildSections(report);
  const totalCountBySection: Record<string, number> = {
    'Penjualan per Metode Pembayaran': report.by_payment_method.reduce(
      (sum, row) => sum + row.transactions,
      0,
    ),
    'Tren Penjualan Harian': report.daily_trend.reduce((sum, row) => sum + row.transactions, 0),
    'Jasa Terlaris (Top 5)': report.top_services.reduce((sum, row) => sum + row.quantity_sold, 0),
    'Sparepart Terlaris (Top 5)': report.top_parts.reduce((sum, row) => sum + row.quantity_sold, 0),
  };
  const totalAmountBySection: Record<string, number> = {
    'Penjualan per Metode Pembayaran': report.by_payment_method.reduce(
      (sum, row) => sum + row.total_amount,
      0,
    ),
    'Tren Penjualan Harian': report.daily_trend.reduce((sum, row) => sum + row.revenue, 0),
    'Jasa Terlaris (Top 5)': report.top_services.reduce((sum, row) => sum + row.revenue, 0),
    'Sparepart Terlaris (Top 5)': report.top_parts.reduce((sum, row) => sum + row.revenue, 0),
  };

  for (const section of sections) {
    rowNumber = writeTable(ws, rowNumber, section, {
      count: totalCountBySection[section.title] ?? 0,
      amount: totalAmountBySection[section.title] ?? 0,
    });
  }

  const noteRow = ws.getRow(rowNumber);
  noteRow.getCell(1).value = REPORT_NOTE(report);
  noteRow.getCell(1).font = { italic: true, size: 9, color: { argb: 'FF6B7280' } };
  noteRow.getCell(1).alignment = { wrapText: true };
  ws.mergeCells(rowNumber, 1, rowNumber, 3);
  ws.getRow(rowNumber).height = 46;

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
