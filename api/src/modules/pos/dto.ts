import { z } from '@hono/zod-openapi';
import { INT4_MAX } from '../../lib/validation';
import { settingsSchema } from '../system/dto';

export const paymentMethodSchema = z.enum(['cash', 'qris', 'transfer', 'card']);
export const transactionStatusSchema = z.enum(['completed', 'voided']);

export const createTransactionItemSchema = z
  .object({
    catalog_item_id: z.string().uuid(),
    quantity: z.number().int().min(1).max(INT4_MAX),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const createTransactionSchema = z
  .object({
    customer_id: z.string().uuid().nullable().optional(),
    vehicle_id: z.string().uuid().nullable().optional(),
    odometer_km: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    discount_amount: z.number().int().min(0).max(INT4_MAX).default(0),
    payment_method: paymentMethodSchema,
    paid_amount: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    items: z.array(createTransactionItemSchema).min(1).max(100),
  })
  .strict();

export const voidTransactionSchema = z
  .object({
    void_reason: z
      .string()
      .trim()
      .min(3, 'Alasan void minimal 3 karakter')
      .max(1000),
  })
  .strict();

export const transactionItemSchema = z.object({
  id: z.string(),
  catalog_item_id: z.string(),
  item_type: z.enum(['service', 'part']),
  item_name: z.string(),
  item_unit: z.string(),
  quantity: z.number().int(),
  unit_price: z.number().int(),
  unit_cost: z.number().int().nullable(),
  line_total: z.number().int(),
  notes: z.string().nullable(),
});

export const transactionDetailSchema = z.object({
  id: z.string(),
  invoice_number: z.string(),
  customer_id: z.string().nullable(),
  vehicle_id: z.string().nullable(),
  odometer_km: z.number().int().nullable(),
  subtotal: z.number().int(),
  discount_amount: z.number().int(),
  tax_amount: z.number().int(),
  total_amount: z.number().int(),
  rounding_adjustment: z.number().int(),
  payment_method: paymentMethodSchema,
  paid_amount: z.number().int(),
  change_amount: z.number().int(),
  status: transactionStatusSchema,
  notes: z.string().nullable(),
  void_reason: z.string().nullable(),
  voided_at: z.string().nullable(),
  voided_by: z.string().nullable(),
  cashier_id: z.string(),
  transacted_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  items: z.array(transactionItemSchema),
  customer: z
    .object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  vehicle: z
    .object({
      id: z.string(),
      plate_number: z.string(),
      plate_normalized: z.string(),
      brand: z.string(),
      model: z.string(),
      year: z.number().int().nullable(),
      color: z.string().nullable(),
      last_odometer_km: z.number().int().nullable(),
      notes: z.string().nullable(),
    })
    .nullable(),
  cashier: z
    .object({
      id: z.string(),
      name: z.string(),
      username: z.string(),
    })
    .nullable(),
  workshop: settingsSchema,
});

export const transactionListItemSchema = z.object({
  id: z.string(),
  invoice_number: z.string(),
  transacted_at: z.string(),
  status: transactionStatusSchema,
  payment_method: paymentMethodSchema,
  subtotal: z.number().int(),
  discount_amount: z.number().int(),
  tax_amount: z.number().int(),
  total_amount: z.number().int(),
  rounding_adjustment: z.number().int(),
  paid_amount: z.number().int(),
  change_amount: z.number().int(),
  notes: z.string().nullable(),
  void_reason: z.string().nullable(),
  voided_at: z.string().nullable(),
  customer_id: z.string().nullable(),
  customer_name: z.string().nullable(),
  vehicle_id: z.string().nullable(),
  plate_number: z.string().nullable(),
  cashier_id: z.string(),
  cashier_name: z.string().nullable(),
  item_count: z.number().int(),
});

export const voidTransactionResponseSchema = z.object({
  id: z.string(),
  invoice_number: z.string(),
  status: z.literal('voided'),
  void_reason: z.string(),
  voided_at: z.string(),
  restocked_items_count: z.number().int(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type CreateTransactionItemInput = z.infer<typeof createTransactionItemSchema>;
