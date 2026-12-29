import PDFDocument from 'pdfkit';
import {
  exportKpiRows,
  formatDateId,
  formatInteger,
  formatRupiah,
  formatWibDateTime,
  paymentMethodLabel,
  periodLabel,
  REPORT_NOTE,
  type ReportExportContext,
  type SalesReport,
} from './shared';

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - MARGIN - 28;

const COLORS = {
  ink: '#111827',
  muted: '#4B5563',
  line: '#D1D5DB',
  headerFill: '#1F2937',
  headerText: '#FFFFFF',
  zebra: '#F3F4F6',
  totalFill: '#E5E7EB',
  cardFill: '#F9FAFB',
  border: '#E5E7EB',
};

type Align = 'left' | 'center' | 'right';

type PdfTableColumn = {
  header: string;
  width: number;
  align: Align;
};

type PdfTableRow = {
  label: string;
  count: number;
  amount: number;
};

type PdfSection = {
  title: string;
  totalLabel: string;
  columns: PdfTableColumn[];
  rows: PdfTableRow[];
};

type RenderState = {
  doc: PDFKit.PDFDocument;
  generatedLabel: string;
  workshopName: string;
  period: string;
};

function columnsFor(labelHeader: string, countHeader: string, amountHeader: string): PdfTableColumn[] {
  return [
    { header: labelHeader, width: 250, align: 'left' },
    { header: countHeader, width: 100, align: 'right' },
    { header: amountHeader, width: CONTENT_WIDTH - 350, align: 'right' },
  ];
}

function buildSections(report: SalesReport): PdfSection[] {
  return [
    {
      title: 'Penjualan per Metode Pembayaran',
      totalLabel: 'TOTAL',
      columns: columnsFor('METODE', 'TRANSAKSI', 'TOTAL'),
      rows: report.by_payment_method.map((row) => ({
        label: paymentMethodLabel(row.method),
        count: row.transactions,
        amount: row.total_amount,
      })),
    },
    {
      title: 'Tren Penjualan Harian',
      totalLabel: 'TOTAL',
      columns: columnsFor('TANGGAL', 'TRANSAKSI', 'OMZET'),
      rows: report.daily_trend.map((row) => ({
        label: formatDateId(row.date),
        count: row.transactions,
        amount: row.revenue,
      })),
    },
    {
      title: 'Jasa Terlaris (Top 5)',
      totalLabel: 'SUBTOTAL TOP 5',
      columns: columnsFor('JASA', 'QTY TERJUAL', 'OMZET'),
      rows: report.top_services.map((row) => ({
        label: row.name,
        count: row.quantity_sold,
        amount: row.revenue,
      })),
    },
    {
      title: 'Sparepart Terlaris (Top 5)',
      totalLabel: 'SUBTOTAL TOP 5',
      columns: columnsFor('SPAREPART', 'QTY TERJUAL', 'OMZET'),
      rows: report.top_parts.map((row) => ({
        label: row.name,
        count: row.quantity_sold,
        amount: row.revenue,
      })),
    },
  ];
}

function drawContinuationHeader(state: RenderState) {
  const { doc } = state;
  doc
    .font('Helvetica-Bold')
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(state.workshopName, MARGIN, MARGIN - 12, { width: CONTENT_WIDTH * 0.5, lineBreak: false });
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(`Laporan Penjualan - ${state.period}`, MARGIN, MARGIN - 12, {
      width: CONTENT_WIDTH,
      align: 'right',
      lineBreak: false,
    });
  doc
    .moveTo(MARGIN, MARGIN - 2)
    .lineTo(PAGE_WIDTH - MARGIN, MARGIN - 2)
    .lineWidth(0.5)
    .strokeColor(COLORS.line)
    .stroke();
  doc.y = MARGIN + 6;
}

function drawFirstPageHeader(state: RenderState, context: ReportExportContext) {
  const { doc, workshopName } = state;
  const { settings } = context;
  let y = MARGIN;

  doc.font('Helvetica-Bold').fontSize(17).fillColor(COLORS.ink).text(workshopName, MARGIN, y);
  y = doc.y + 3;

  const contactParts = [settings.workshop_address, settings.workshop_phone].filter(
    (value): value is string => Boolean(value && value.trim().length > 0),
  );
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(COLORS.muted)
    .text(contactParts.length > 0 ? contactParts.join(' - ') : '-', MARGIN, y);
  y = doc.y + 10;

  doc
    .moveTo(MARGIN, y)
    .lineTo(PAGE_WIDTH - MARGIN, y)
    .lineWidth(1)
    .strokeColor(COLORS.ink)
    .stroke();
  y += 12;

  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor(COLORS.ink)
    .text('LAPORAN PENJUALAN & ESTIMASI LABA KOTOR', MARGIN, y);
  y = doc.y + 4;

  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(COLORS.muted)
    .text(`Periode: ${state.period} | Dibuat: ${state.generatedLabel}`, MARGIN, y);
  doc.y = doc.y + 12;
}

const KPI_FOOTER_LABELS = new Set(['Transaksi Void', 'Item Tanpa Harga Modal']);

function drawKpiGrid(state: RenderState, context: ReportExportContext) {
  const { doc } = state;
  const kpiRows = exportKpiRows(context.report)
    .filter((entry) => !KPI_FOOTER_LABELS.has(entry.label))
    .slice(0, 8);
  const columns = 4;
  const gap = 10;
  const cardWidth = (CONTENT_WIDTH - gap * (columns - 1)) / columns;
  const cardHeight = 42;
  const startY = doc.y;

  kpiRows.forEach((entry, index) => {
    const col = index % columns;
    const rowIndex = Math.floor(index / columns);
    const x = MARGIN + col * (cardWidth + gap);
    const y = startY + rowIndex * (cardHeight + gap);
    doc
      .roundedRect(x, y, cardWidth, cardHeight, 4)
      .lineWidth(0.5)
      .fillAndStroke(COLORS.cardFill, COLORS.border);
    doc
      .font('Helvetica')
      .fontSize(7.2)
      .fillColor(COLORS.muted)
      .text(entry.label, x + 7, y + 7, { width: cardWidth - 14, lineBreak: false });
    const display = entry.kind === 'currency' ? formatRupiah(entry.value) : formatInteger(entry.value);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(COLORS.ink)
      .text(display, x + 7, y + 20, { width: cardWidth - 14, lineBreak: false });
  });

  const rowsUsed = Math.ceil(kpiRows.length / columns);
  let y = startY + rowsUsed * cardHeight + (rowsUsed - 1) * gap + 8;
  const { summary } = context.report;
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(
      `Transaksi void: ${formatInteger(summary.voided_transactions)} | Item tanpa harga modal: ${formatInteger(summary.items_without_cost_count)} | Pembulatan tunai: ${formatRupiah(summary.total_rounding_adjustment)}`,
      MARGIN,
      y,
      { width: CONTENT_WIDTH },
    );
  y = doc.y + 12;
  doc.y = y;
}

function ensureSpace(state: RenderState, y: number, requiredHeight: number): number {
  if (y + requiredHeight <= BOTTOM_LIMIT) return y;
  state.doc.addPage();
  drawContinuationHeader(state);
  return state.doc.y;
}

function drawTableHeader(state: RenderState, y: number, columns: PdfTableColumn[]): number {
  const { doc } = state;
  const headerHeight = 20;
  doc.rect(MARGIN, y, CONTENT_WIDTH, headerHeight).fill(COLORS.headerFill);
  let x = MARGIN;
  columns.forEach((column) => {
    doc
      .font('Helvetica-Bold')
      .fontSize(8)
      .fillColor(COLORS.headerText)
      .text(column.header.toUpperCase(), x + 6, y + 6, {
        width: column.width - 12,
        align: column.align,
      });
    x += column.width;
  });
  return y + headerHeight;
}

function drawTableSection(
  state: RenderState,
  y: number,
  title: string,
  columns: PdfTableColumn[],
  rows: PdfTableRow[],
  totals: PdfTableRow,
): number {
  const { doc } = state;
  const titleHeight = 26;
  const rowHeight = 19;
  const totalHeight = 21;
  const blockHeight = titleHeight + 20 + rowHeight + totalHeight;

  y = ensureSpace(state, y, blockHeight);

  doc
    .font('Helvetica-Bold')
    .fontSize(10.5)
    .fillColor(COLORS.ink)
    .text(title.toUpperCase(), MARGIN, y);
  y += titleHeight;
  y = drawTableHeader(state, y, columns);

  const drawRow = (row: PdfTableRow, isTotal: boolean, zebra: boolean) => {
    const height = isTotal ? totalHeight : rowHeight;
    if (isTotal) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, height).fill(COLORS.totalFill);
    } else if (zebra) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, height).fill(COLORS.zebra);
    }
    const values: string[] = [row.label, formatInteger(row.count), formatRupiah(row.amount)];
    let x = MARGIN;
    columns.forEach((column, index) => {
      doc
        .font(isTotal ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.5)
        .fillColor(COLORS.ink)
        .text(values[index] ?? '', x + 6, y + 5.5, {
          width: column.width - 12,
          align: column.align,
          lineBreak: false,
          ellipsis: true,
        });
      x += column.width;
    });
    if (isTotal) {
      doc
        .moveTo(MARGIN, y)
        .lineTo(PAGE_WIDTH - MARGIN, y)
        .lineWidth(1)
        .strokeColor(COLORS.ink)
        .stroke();
    }
    y += height;
  };

  rows.forEach((row, index) => {
    if (y + rowHeight > BOTTOM_LIMIT) {
      doc.addPage();
      drawContinuationHeader(state);
      y = doc.y;
      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(COLORS.ink)
        .text(`${title.toUpperCase()} (LANJUTAN)`, MARGIN, y);
      y += titleHeight;
      y = drawTableHeader(state, y, columns);
    }
    drawRow(row, false, index % 2 === 1);
  });

  if (y + totalHeight > BOTTOM_LIMIT) {
    doc.addPage();
    drawContinuationHeader(state);
    y = doc.y;
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(COLORS.ink)
      .text(`${title.toUpperCase()} (LANJUTAN)`, MARGIN, y);
    y += titleHeight;
    y = drawTableHeader(state, y, columns);
  }
  drawRow(totals, true, false);
  return y + 16;
}

function drawFooters(state: RenderState) {
  const { doc } = state;
  const range = doc.bufferedPageRange();
  const totalPages = range.count;
  for (let index = 0; index < totalPages; index += 1) {
    doc.switchToPage(range.start + index);
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const footerY = PAGE_HEIGHT - 28;
    doc
      .moveTo(MARGIN, footerY - 6)
      .lineTo(PAGE_WIDTH - MARGIN, footerY - 6)
      .lineWidth(0.5)
      .strokeColor(COLORS.line)
      .stroke();
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(
        `Dibuat oleh AutoPOS - ${state.generatedLabel} - ${state.workshopName}`,
        MARGIN,
        footerY,
        { width: CONTENT_WIDTH * 0.7, lineBreak: false },
      );
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(`Halaman ${index + 1} dari ${totalPages}`, MARGIN, footerY, {
        width: CONTENT_WIDTH,
        align: 'right',
        lineBreak: false,
      });
    doc.page.margins.bottom = originalBottom;
  }
}

export async function buildSalesPdf(context: ReportExportContext): Promise<Buffer> {
  const { report, settings, generatedAt } = context;
  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
      bufferPages: true,
      info: {
        Title: `Laporan Penjualan ${report.period.from} - ${report.period.to}`,
        Author: 'AutoPOS',
        Creator: 'AutoPOS',
        Subject: 'Laporan Penjualan & Estimasi Laba Kotor',
      },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (error) => reject(error));

    const state: RenderState = {
      doc,
      generatedLabel: formatWibDateTime(generatedAt),
      workshopName: settings.workshop_name,
      period: periodLabel(report),
    };

    drawFirstPageHeader(state, context);
    drawKpiGrid(state, context);

    const sections = buildSections(report);
    const totalsBySection: Record<string, PdfTableRow> = {
      'Penjualan per Metode Pembayaran': {
        label: 'TOTAL',
        count: report.by_payment_method.reduce((sum, row) => sum + row.transactions, 0),
        amount: report.by_payment_method.reduce((sum, row) => sum + row.total_amount, 0),
      },
      'Tren Penjualan Harian': {
        label: 'TOTAL',
        count: report.daily_trend.reduce((sum, row) => sum + row.transactions, 0),
        amount: report.daily_trend.reduce((sum, row) => sum + row.revenue, 0),
      },
      'Jasa Terlaris (Top 5)': {
        label: 'SUBTOTAL TOP 5',
        count: report.top_services.reduce((sum, row) => sum + row.quantity_sold, 0),
        amount: report.top_services.reduce((sum, row) => sum + row.revenue, 0),
      },
      'Sparepart Terlaris (Top 5)': {
        label: 'SUBTOTAL TOP 5',
        count: report.top_parts.reduce((sum, row) => sum + row.quantity_sold, 0),
        amount: report.top_parts.reduce((sum, row) => sum + row.revenue, 0),
      },
    };

    let y = doc.y;
    for (const section of sections) {
      const totals = totalsBySection[section.title] ?? { label: 'TOTAL', count: 0, amount: 0 };
      y = drawTableSection(state, y, section.title, section.columns, section.rows, totals);
    }

    const noteY = ensureSpace(state, y, 46);
    doc
      .font('Helvetica-Oblique')
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(REPORT_NOTE(report), MARGIN, noteY, { width: CONTENT_WIDTH });

    drawFooters(state);
    doc.end();
  });
}
