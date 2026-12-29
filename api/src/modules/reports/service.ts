import { appError } from '../../lib/errors';
import { todayWib, WIB_TIMEZONE, wibDayStart, wibNextDayStart } from '../../lib/time';
import type { CatalogService } from '../catalog/service';
import type { PosService } from '../pos/service';
import type { SystemService } from '../system/service';

export class ReportsService {
  constructor(
    private readonly pos: PosService,
    private readonly catalog: CatalogService,
    private readonly system: SystemService,
  ) {}

  async dashboard(dateOnly?: string) {
    const date = dateOnly ?? todayWib();
    const start = wibDayStart(date);
    const endExclusive = wibNextDayStart(date);
    const [aggregates, lowStockItems, recentTransactions] = await Promise.all([
      this.pos.getDayAggregates(start, endExclusive),
      this.catalog.getLowStockItems(),
      this.pos.getRecentTransactions(5),
    ]);
    return {
      today_revenue: aggregates.revenue,
      today_transactions_count: aggregates.transactionsCount,
      today_estimated_gross_profit: aggregates.estimatedGrossProfit,
      low_stock_count: lowStockItems.length,
      low_stock_items: lowStockItems,
      recent_transactions: recentTransactions,
    };
  }

  async exportContext(from: string, to: string) {
    const [report, settings] = await Promise.all([
      this.salesReport(from, to),
      this.system.getSettings(),
    ]);
    return { report, settings, generatedAt: new Date() };
  }

  async salesReport(from: string, to: string) {
    if (from > to) {
      throw appError.validation('Tanggal awal tidak boleh setelah tanggal akhir.', [
        { field: 'from', message: 'from harus <= to' },
      ]);
    }
    const start = wibDayStart(from);
    const endExclusive = wibNextDayStart(to);
    const aggregates = await this.pos.getReportAggregates(start, endExclusive);
    return {
      period: { from, to, timezone: WIB_TIMEZONE },
      summary: aggregates.summary,
      by_payment_method: aggregates.by_payment_method,
      daily_trend: aggregates.daily_trend,
      top_services: aggregates.top_services,
      top_parts: aggregates.top_parts,
      total_service_revenue: aggregates.total_service_revenue,
      total_part_revenue: aggregates.total_part_revenue,
    };
  }
}
