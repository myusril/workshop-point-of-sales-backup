import type { TransactionDetail } from "../api/types";
import { buildReceiptSections, type PaperSize } from "./receipt";

export const ESC = 0x1b;
export const GS = 0x1d;

export const ESCPOS = {
  INIT: [ESC, 0x40],
  ALIGN_LEFT: [ESC, 0x61, 0x00],
  ALIGN_CENTER: [ESC, 0x61, 0x01],
  ALIGN_RIGHT: [ESC, 0x61, 0x02],
  BOLD_ON: [ESC, 0x45, 0x01],
  BOLD_OFF: [ESC, 0x45, 0x00],
  SIZE_NORMAL: [GS, 0x21, 0x00],
  SIZE_DOUBLE: [GS, 0x21, 0x11],
  FEED_THREE: [ESC, 0x64, 0x03],
  CUT_FULL: [GS, 0x56, 0x42, 0x00],
} as const;

export function encodeText(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    bytes.push(code <= 0xff ? code : 0x3f);
  }
  return bytes;
}

export interface EscPosReceipt {
  bytes: number[];
  size: PaperSize;
  previewText: string;
}

export function buildReceiptEscPos(transaction: TransactionDetail, size: PaperSize): EscPosReceipt {
  const sections = buildReceiptSections(transaction, size);
  const bytes: number[] = [];
  const push = (data: readonly number[] | number[]) => {
    for (const byte of data) bytes.push(byte & 0xff);
  };

  push(ESCPOS.INIT);
  const previewLines: string[] = [];

  for (const section of sections) {
    push(
      section.align === "center"
        ? ESCPOS.ALIGN_CENTER
        : section.align === "right"
          ? ESCPOS.ALIGN_RIGHT
          : ESCPOS.ALIGN_LEFT,
    );
    push(section.bold ? ESCPOS.BOLD_ON : ESCPOS.BOLD_OFF);
    push(section.doubleSize ? ESCPOS.SIZE_DOUBLE : ESCPOS.SIZE_NORMAL);
    for (const line of section.lines) {
      push(encodeText(line));
      push([0x0a]);
      previewLines.push(line);
    }
  }

  push(ESCPOS.BOLD_OFF);
  push(ESCPOS.SIZE_NORMAL);
  push(ESCPOS.ALIGN_LEFT);
  push(ESCPOS.FEED_THREE);
  push(ESCPOS.CUT_FULL);

  return { bytes, size, previewText: previewLines.join("\n") };
}

export function buildTestPrintEscPos(deviceName: string, paperSize: PaperSize): number[] {
  const width = paperSize === 58 ? 32 : 46;
  const lines = [
    "AutoPOS - TES CETAK",
    "-".repeat(width),
    `Printer: ${deviceName}`,
    `Kertas: ${paperSize} mm`,
    "Jika teks ini terbaca, printer siap digunakan.",
    "-".repeat(width),
  ];
  const bytes: number[] = [];
  bytes.push(...ESCPOS.INIT);
  bytes.push(...ESCPOS.ALIGN_CENTER);
  bytes.push(...ESCPOS.BOLD_ON);
  bytes.push(...encodeText(lines[0] ?? ""));
  bytes.push(0x0a);
  bytes.push(...ESCPOS.BOLD_OFF);
  bytes.push(...ESCPOS.ALIGN_LEFT);
  for (const line of lines.slice(1)) {
    bytes.push(...encodeText(line));
    bytes.push(0x0a);
  }
  bytes.push(...ESCPOS.FEED_THREE);
  bytes.push(...ESCPOS.CUT_FULL);
  return bytes;
}
