import type { CatalogItemType, PaymentMethod, TransactionStatus } from "../lib/format";

export type UserRole = "owner" | "kasir";

export type PermissionModuleKey =
  | "dashboard"
  | "customers"
  | "catalog"
  | "suppliers"
  | "stock_in"
  | "transactions"
  | "reports"
  | "users"
  | "settings"
  | "access";

export type PermissionAction = "view" | "create" | "update" | "delete";

export interface PermissionEntry {
  module: PermissionModuleKey;
  view: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
}

export type PermissionMatrix = Record<PermissionModuleKey, Record<PermissionAction, boolean>>;

export interface User {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  role_id?: string;
  role_code?: string;
  role_name?: string;
  permissions?: PermissionEntry[];
  is_active?: boolean;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: User;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
  confirm_password?: string;
}

export interface ChangePasswordResult {
  changed: true;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface WorkshopSettings {
  workshop_name: string;
  workshop_address: string;
  workshop_phone: string;
  receipt_header: string;
  receipt_footer: string;
  receipt_paper_size: "58mm" | "80mm";
  tax_rate_percent: number;
  cash_rounding_enabled: boolean;
  cash_rounding_unit: 100 | 500 | 1000;
  cash_rounding_mode: "nearest" | "down" | "up";
  currency: string;
}

export interface CatalogItem {
  id: string;
  category_id: string | null;
  category_name?: string | null;
  sku: string | null;
  name: string;
  type: CatalogItemType;
  unit: string;
  sell_price: number;
  cost_price: number | null;
  stock_qty: number | null;
  min_stock: number | null;
  is_low_stock?: boolean;
  description?: string | null;
  is_active: boolean;
}

export interface CustomerVehicleSummary {
  id: string;
  plate_number: string;
  brand: string;
  model: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
  vehicles: CustomerVehicleSummary[];
  transaction_count?: number;
  total_spent?: number;
  last_transaction_at?: string | null;
}

export interface Vehicle {
  id: string;
  customer_id: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  plate_number: string;
  plate_normalized: string;
  brand: string;
  model: string;
  year: number | null;
  color: string | null;
  last_odometer_km: number | null;
  notes: string | null;
  is_active?: boolean;
}

export interface HistoryTransactionItem {
  item_type: CatalogItemType;
  item_name: string;
  item_unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface VehicleHistoryTransaction {
  id: string;
  invoice_number: string;
  transacted_at: string;
  odometer_km: number | null;
  status: TransactionStatus;
  payment_method: PaymentMethod;
  total_amount: number;
  notes: string | null;
  void_reason: string | null;
  cashier_name?: string | null;
  items: HistoryTransactionItem[];
}

export interface VehicleHistory {
  vehicle: {
    id: string;
    plate_number: string;
    brand: string;
    model: string;
    year: number | null;
    color: string | null;
    last_odometer_km: number | null;
    customer: {
      id: string;
      name: string;
      phone: string | null;
    } | null;
  };
  summary: {
    total_visits: number;
    total_spent: number;
    last_visit_at: string | null;
  };
  transactions: VehicleHistoryTransaction[];
  meta: PaginationMeta;
}

export interface TransactionItem {
  id: string;
  catalog_item_id: string;
  item_type: CatalogItemType;
  item_name: string;
  item_unit: string;
  quantity: number;
  unit_price: number;
  unit_cost: number | null;
  line_total: number;
  notes: string | null;
}

export interface TransactionDetail {
  id: string;
  invoice_number: string;
  customer_id: string | null;
  vehicle_id: string | null;
  odometer_km: number | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  rounding_adjustment: number;
  payment_method: PaymentMethod;
  paid_amount: number;
  change_amount: number;
  status: TransactionStatus;
  notes: string | null;
  void_reason: string | null;
  voided_at: string | null;
  voided_by: string | null;
  cashier_id: string;
  transacted_at: string;
  created_at: string;
  updated_at: string;
  items: TransactionItem[];
  customer: { id: string; name: string; phone: string | null; notes: string | null } | null;
  vehicle: {
    id: string;
    plate_number: string;
    plate_normalized: string;
    brand: string;
    model: string;
    year: number | null;
    color: string | null;
    last_odometer_km: number | null;
    notes: string | null;
  } | null;
  cashier: { id: string; name: string; username: string } | null;
  workshop: WorkshopSettings;
}

export interface TransactionListItem {
  id: string;
  invoice_number: string;
  transacted_at: string;
  status: TransactionStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  rounding_adjustment?: number;
  paid_amount: number;
  change_amount: number;
  notes: string | null;
  void_reason: string | null;
  voided_at: string | null;
  customer_id: string | null;
  customer_name: string | null;
  vehicle_id: string | null;
  plate_number: string | null;
  vehicle_label?: string | null;
  cashier_id: string;
  cashier_name: string | null;
  item_count: number;
}

export interface LowStockItem {
  id: string;
  name: string;
  stock_qty: number;
  min_stock: number;
  unit: string;
}

export interface PaymentBreakdown {
  method: PaymentMethod;
  total_amount: number;
  transactions: number;
}

export interface RecentTransaction {
  id: string;
  invoice_number: string;
  plate_number: string | null;
  customer_name: string | null;
  vehicle_label?: string | null;
  total_amount: number;
  payment_method: PaymentMethod;
  status: TransactionStatus;
  transacted_at: string;
}

export interface DashboardSummary {
  date: string;
  today_revenue: number;
  today_transactions_count: number;
  today_completed_count: number;
  today_voided_count: number;
  low_stock_count: number;
  low_stock_items: LowStockItem[];
  recent_transactions: RecentTransaction[];
  payment_breakdown: PaymentBreakdown[];
}

export interface CreateTransactionInput {
  customer_id?: string | null;
  vehicle_id?: string | null;
  odometer_km?: number | null;
  discount_amount: number;
  payment_method: PaymentMethod;
  paid_amount?: number | null;
  notes?: string | null;
  items: { catalog_item_id: string; quantity: number; notes?: string | null }[];
}

export interface CreateCustomerInput {
  name: string;
  phone?: string | null;
  notes?: string | null;
  initial_vehicle?: {
    plate_number: string;
    brand: string;
    model: string;
    year?: number | null;
    color?: string | null;
    last_odometer_km?: number | null;
  } | null;
}

export interface UpdateCustomerInput {
  name?: string;
  phone?: string | null;
  notes?: string | null;
}

export interface CreateVehicleInput {
  customer_id: string;
  plate_number: string;
  brand: string;
  model: string;
  year?: number | null;
  color?: string | null;
  last_odometer_km?: number | null;
  notes?: string | null;
}

export interface UpdateVehicleInput {
  plate_number?: string;
  brand?: string;
  model?: string;
  year?: number | null;
  color?: string | null;
  last_odometer_km?: number | null;
  notes?: string | null;
}

export interface TransactionQuery {
  from?: string;
  to?: string;
  payment_method?: PaymentMethod;
  status?: TransactionStatus;
  q?: string;
  customer_id?: string;
  vehicle_id?: string;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(message: string, code = "INTERNAL_ERROR", status = 500, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
