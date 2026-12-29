import { z } from '@hono/zod-openapi';
import { INT4_MAX } from '../../lib/validation';

export const customerVehicleSummarySchema = z.object({
  id: z.string(),
  plate_number: z.string(),
  brand: z.string(),
  model: z.string(),
});

export const customerVehicleSchema = z.object({
  id: z.string(),
  customer_id: z.string(),
  plate_number: z.string(),
  plate_normalized: z.string(),
  brand: z.string(),
  model: z.string(),
  year: z.number().int().nullable(),
  color: z.string().nullable(),
  last_odometer_km: z.number().int().nullable(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const customerSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
  transaction_count: z.number().int(),
  total_spent: z.number().int(),
  last_transaction_at: z.string().nullable(),
  vehicles: z.array(customerVehicleSummarySchema),
  created_at: z.string(),
  updated_at: z.string(),
});

export const customerDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
  transaction_count: z.number().int(),
  total_spent: z.number().int(),
  last_transaction_at: z.string().nullable(),
  vehicles: z.array(customerVehicleSchema),
  created_at: z.string(),
  updated_at: z.string(),
});

const initialVehicleSchema = z
  .object({
    plate_number: z.string().trim().min(1).max(20),
    brand: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(80),
    year: z.number().int().min(1950).max(2100).nullable().optional(),
    color: z.string().trim().max(40).nullable().optional(),
    last_odometer_km: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const createCustomerSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    phone: z.string().trim().max(30).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
    initial_vehicle: initialVehicleSchema.optional(),
  })
  .strict();

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const vehicleListItemSchema = z.object({
  id: z.string(),
  customer_id: z.string(),
  customer_name: z.string(),
  customer_phone: z.string().nullable(),
  plate_number: z.string(),
  plate_normalized: z.string(),
  brand: z.string(),
  model: z.string(),
  year: z.number().int().nullable(),
  color: z.string().nullable(),
  last_odometer_km: z.number().int().nullable(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
});

export const vehicleDetailSchema = vehicleListItemSchema.extend({
  customer: z.object({
    id: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
  }),
});

export const createVehicleSchema = z
  .object({
    customer_id: z.string().uuid(),
    plate_number: z.string().trim().min(1).max(20),
    brand: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(80),
    year: z.number().int().min(1950).max(2100).nullable().optional(),
    color: z.string().trim().max(40).nullable().optional(),
    last_odometer_km: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const updateVehicleSchema = z
  .object({
    plate_number: z.string().trim().min(1).max(20).optional(),
    brand: z.string().trim().min(1).max(60).optional(),
    model: z.string().trim().min(1).max(80).optional(),
    year: z.number().int().min(1950).max(2100).nullable().optional(),
    color: z.string().trim().max(40).nullable().optional(),
    last_odometer_km: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const historyItemSchema = z.object({
  item_type: z.enum(['service', 'part']),
  item_name: z.string(),
  item_unit: z.string(),
  quantity: z.number().int(),
  unit_price: z.number().int(),
  line_total: z.number().int(),
});

export const historyTransactionSchema = z.object({
  id: z.string(),
  invoice_number: z.string(),
  transacted_at: z.string(),
  odometer_km: z.number().int().nullable(),
  status: z.enum(['completed', 'voided']),
  payment_method: z.enum(['cash', 'qris', 'transfer', 'card']),
  total_amount: z.number().int(),
  notes: z.string().nullable(),
  void_reason: z.string().nullable(),
  items: z.array(historyItemSchema),
});

export const vehicleHistorySchema = z.object({
  vehicle: z.object({
    id: z.string(),
    plate_number: z.string(),
    plate_normalized: z.string(),
    brand: z.string(),
    model: z.string(),
    year: z.number().int().nullable(),
    color: z.string().nullable(),
    last_odometer_km: z.number().int().nullable(),
    notes: z.string().nullable(),
    customer: z.object({
      id: z.string(),
      name: z.string(),
      phone: z.string().nullable(),
    }),
  }),
  summary: z.object({
    total_visits: z.number().int(),
    total_spent: z.number().int(),
    last_visit_at: z.string().nullable(),
  }),
  transactions: z.array(historyTransactionSchema),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
