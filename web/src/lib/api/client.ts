import { mockAdapter } from "./mock-adapter";
import { liveAdapter } from "./live-adapter";
import { DEMO_TODAY } from "./mock-db";
import { todayWib } from "../utils";
import type { SalesReportExportFormat } from "./types";

export const apiMode: "mock" | "live" =
  process.env.NEXT_PUBLIC_API_MODE === "live" ? "live" : "mock";

export const api = apiMode === "live" ? liveAdapter : mockAdapter;

export function getReferenceDate(): string {
  return apiMode === "live" ? todayWib() : DEMO_TODAY;
}

export async function exportSalesReport(from: string, to: string, format: SalesReportExportFormat) {
  const file = await api.exportSalesReport(from, to, format);
  const url = URL.createObjectURL(file.blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = file.filename;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export { ApiError } from "./mock-adapter";
