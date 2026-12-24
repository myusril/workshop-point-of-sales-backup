import { z } from '@hono/zod-openapi';
import { INT4_MAX } from '../../lib/validation';

export const categoryTypeSchema = z.enum(['service', 'part', 'both']);
export const catalogItemTypeSchema = z.enum(['service', 'part']);

export const categorySchema = z.object({
  id: z.string(),
  name: z.string(),
  type: categoryTypeSchema,
  sort_order: z.number().int(),
  is_active: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    type: categoryTypeSchema.default('both'),
    sort_order: z.number().int().min(-32768).max(32767).default(0),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    type: categoryTypeSchema.optional(),
    sort_order: z.number().int().min(-32768).max(32767).optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const catalogItemSchema = z.object({
  id: z.string(),
  category_id: z.string().nullable(),
  category_name: z.string().nullable(),
  sku: z.string().nullable(),
  name: z.string(),
  type: catalogItemTypeSchema,
  unit: z.string(),
  sell_price: z.number().int(),
  cost_price: z.number().int().nullable(),
  stock_qty: z.number().int().nullable(),
  min_stock: z.number().int().nullable(),
  is_low_stock: z.boolean(),
  description: z.string().nullable(),
  is_active: z.boolean(),
});

export const createCatalogItemSchema = z
  .object({
    category_id: z.string().uuid().nullable().optional(),
    sku: z.string().trim().max(50).nullable().optional(),
    name: z.string().trim().min(1).max(150),
    type: catalogItemTypeSchema,
    unit: z.string().trim().min(1).max(30).optional(),
    sell_price: z.number().int().min(0).max(INT4_MAX),
    cost_price: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    stock_qty: z.number().int().min(0).max(INT4_MAX).optional(),
    min_stock: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const updateCatalogItemSchema = z
  .object({
    category_id: z.string().uuid().nullable().optional(),
    sku: z.string().trim().max(50).nullable().optional(),
    name: z.string().trim().min(1).max(150).optional(),
    type: catalogItemTypeSchema.optional(),
    unit: z.string().trim().min(1).max(30).optional(),
    sell_price: z.number().int().min(0).max(INT4_MAX).optional(),
    cost_price: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    stock_qty: z.number().int().min(0).max(INT4_MAX).optional(),
    min_stock: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const updateCatalogStatusSchema = z.object({ is_active: z.boolean() }).strict();

export const supplierSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  notes: z.string().nullable(),
  is_active: z.boolean(),
  receipts_count: z.number().int(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const createSupplierSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(30).nullable().optional(),
    address: z.string().trim().max(1000).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
  })
  .strict();

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
    address: z.string().trim().max(1000).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict();

export const deleteSupplierResponseSchema = z.object({
  id: z.string(),
  action: z.enum(['deactivated', 'deleted']),
  is_active: z.boolean(),
});

export const stockInItemSchema = z.object({
  id: z.string(),
  catalog_item_id: z.string(),
  item_name: z.string(),
  item_sku: z.string().nullable(),
  item_unit: z.string(),
  quantity: z.number().int(),
  unit_cost: z.number().int().nullable(),
  line_total: z.number().int().nullable(),
});

export const stockInDetailItemSchema = stockInItemSchema.extend({
  previous_stock_qty: z.number().int(),
  new_stock_qty: z.number().int(),
  previous_cost_price: z.number().int().nullable(),
  new_cost_price: z.number().int().nullable(),
});

const stockInHeaderFields = {
  id: z.string(),
  receipt_number: z.string(),
  supplier_id: z.string().nullable(),
  supplier_name: z.string().nullable(),
  reference_no: z.string().nullable(),
  notes: z.string().nullable(),
  received_at: z.string(),
  items_count: z.number().int(),
  total_quantity: z.number().int(),
  total_cost: z.number().int(),
  created_by: z.string(),
  created_by_name: z.string(),
  created_at: z.string(),
};

export const stockInReceiptSchema = z.object({
  ...stockInHeaderFields,
  items: z.array(stockInItemSchema),
});

export const stockInReceiptDetailSchema = z.object({
  ...stockInHeaderFields,
  items: z.array(stockInDetailItemSchema),
});

export const createStockInItemSchema = z
  .object({
    catalog_item_id: z.string().uuid(),
    quantity: z.number().int().min(1).max(INT4_MAX),
    unit_cost: z.number().int().min(0).max(INT4_MAX).nullable().optional(),
  })
  .strict();

export const createStockInSchema = z
  .object({
    supplier_id: z.string().uuid().nullable().optional(),
    reference_no: z.string().trim().max(80).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    received_at: z.string().datetime({ offset: true }).optional(),
    items: z.array(createStockInItemSchema).min(1),
  })
  .strict();

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateCatalogItemInput = z.infer<typeof createCatalogItemSchema>;
export type UpdateCatalogItemInput = z.infer<typeof updateCatalogItemSchema>;
export type CreateStockInInput = z.infer<typeof createStockInSchema>;
