import { z } from '@hono/zod-openapi';
import { paymentMethodSchema, transactionStatusSchema } from '../pos/dto';

export const dashboardResponseSchema = z.object({
  today_revenue: z.number().int(),
  today_transactions_count: z.number().int(),
  today_estimated_gross_profit: z.number().int(),
  low_stock_count: z.number().int(),
  low_stock_items: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      stock_qty: z.number().int(),
      min_stock: z.number().int(),
      unit: z.string(),
    }),
  ),
  recent_transactions: z.array(
    z.object({
      id: z.string(),
      invoice_number: z.string(),
      plate_number: z.string().nullable(),
      customer_name: z.string().nullable(),
      total_amount: z.number().int(),
      payment_method: paymentMethodSchema,
      status: transactionStatusSchema,
      transacted_at: z.string(),
    }),
  ),
});

export const salesReportResponseSchema = z.object({
  period: z.object({
    from: z.string(),
    to: z.string(),
    timezone: z.string(),
  }),
  summary: z.object({
    total_subtotal: z.number().int(),
    total_discount: z.number().int(),
    total_tax: z.number().int(),
    total_revenue: z.number().int(),
    completed_transactions: z.number().int(),
    voided_transactions: z.number().int(),
    average_ticket: z.number().int(),
    total_recorded_cogs: z.number().int(),
    estimated_gross_profit: z.number().int(),
    items_without_cost_count: z.number().int(),
    total_rounding_adjustment: z.number().int(),
  }),
  by_payment_method: z.array(
    z.object({
      method: paymentMethodSchema,
      transactions: z.number().int(),
      total_amount: z.number().int(),
      rounding_adjustment: z.number().int(),
    }),
  ),
  daily_trend: z.array(
    z.object({
      date: z.string(),
      transactions: z.number().int(),
      revenue: z.number().int(),
    }),
  ),
  top_services: z.array(
    z.object({
      catalog_item_id: z.string(),
      name: z.string(),
      quantity_sold: z.number().int(),
      revenue: z.number().int(),
    }),
  ),
  top_parts: z.array(
    z.object({
      catalog_item_id: z.string(),
      name: z.string(),
      quantity_sold: z.number().int(),
      revenue: z.number().int(),
    }),
  ),
  total_service_revenue: z.number().int(),
  total_part_revenue: z.number().int(),
});
