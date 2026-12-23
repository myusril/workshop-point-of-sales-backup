import { pgEnum } from 'drizzle-orm/pg-core';

export const userRoleEnum = pgEnum('user_role', ['owner', 'kasir']);
export const catalogItemTypeEnum = pgEnum('catalog_item_type', ['service', 'part']);
export const categoryScopeTypeEnum = pgEnum('category_scope_type', ['service', 'part', 'both']);
export const paymentMethodTypeEnum = pgEnum('payment_method_type', ['cash', 'qris', 'transfer', 'card']);
export const transactionStatusTypeEnum = pgEnum('transaction_status_type', ['completed', 'voided']);
