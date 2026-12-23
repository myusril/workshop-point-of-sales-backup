import { z } from '@hono/zod-openapi';

export const settingsSchema = z.object({
  workshop_name: z.string(),
  workshop_address: z.string().nullable(),
  workshop_phone: z.string().nullable(),
  receipt_header: z.string().nullable(),
  receipt_footer: z.string().nullable(),
  tax_rate_percent: z.number().int(),
  currency: z.string(),
});

export const updateSettingsSchema = z
  .object({
    workshop_name: z.string().trim().min(1).max(120).optional(),
    workshop_address: z.string().trim().max(500).nullable().optional(),
    workshop_phone: z.string().trim().max(30).nullable().optional(),
    receipt_header: z.string().trim().max(500).nullable().optional(),
    receipt_footer: z.string().trim().max(500).nullable().optional(),
    tax_rate_percent: z.number().int().min(0).max(100).optional(),
  })
  .strict();

export type SettingsDto = z.infer<typeof settingsSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
