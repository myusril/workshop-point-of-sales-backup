import { z } from '@hono/zod-openapi';

export const cashRoundingUnitSchema = z.union([z.literal(100), z.literal(500), z.literal(1000)]);
export const cashRoundingModeSchema = z.enum(['nearest', 'down', 'up']);
export const receiptPaperSizeSchema = z.enum(['58mm', '80mm']);

export const settingsSchema = z.object({
  workshop_name: z.string(),
  workshop_address: z.string().nullable(),
  workshop_phone: z.string().nullable(),
  receipt_header: z.string().nullable(),
  receipt_footer: z.string().nullable(),
  receipt_paper_size: receiptPaperSizeSchema,
  tax_rate_percent: z.number().int(),
  cash_rounding_enabled: z.boolean(),
  cash_rounding_unit: cashRoundingUnitSchema,
  cash_rounding_mode: cashRoundingModeSchema,
  currency: z.string(),
});

export const updateSettingsSchema = z
  .object({
    workshop_name: z.string().trim().min(1).max(120).optional(),
    workshop_address: z.string().trim().max(500).nullable().optional(),
    workshop_phone: z.string().trim().max(30).nullable().optional(),
    receipt_header: z.string().trim().max(500).nullable().optional(),
    receipt_footer: z.string().trim().max(500).nullable().optional(),
    receipt_paper_size: receiptPaperSizeSchema.optional(),
    tax_rate_percent: z.number().int().min(0).max(100).optional(),
    cash_rounding_enabled: z.boolean().optional(),
    cash_rounding_unit: cashRoundingUnitSchema.optional(),
    cash_rounding_mode: cashRoundingModeSchema.optional(),
  })
  .strict();

export type SettingsDto = z.infer<typeof settingsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
