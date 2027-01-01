export type Role = "owner" | "kasir";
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
  | "audit_logs"
  | "access";
export type PermissionAction = "view" | "create" | "update" | "delete";
export type PermissionMatrix = Record<PermissionModuleKey, Record<PermissionAction, boolean>>;

export interface PermissionEntry {
  module: PermissionModuleKey;
  view: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
}

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_builtin: boolean;
  users_count: number;
  created_at: string;
  updated_at: string;
}

export interface RoleInput {
  name: string;
  description?: string | null;
}

export interface RoleUpdateInput {
  name?: string;
  description?: string | null;
}

export interface DeleteRoleResult {
  id: string;
  action: "deleted";
}

export interface RoleModulePermission {
  module: PermissionModuleKey;
  label: string;
  permissions: Record<PermissionAction, boolean>;
  locked: boolean;
}

export interface RolePermissionsResponse {
  role: RoleDto;
  modules: RoleModulePermission[];
}

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";
export type ReceiptPaperSize = "58mm" | "80mm";
export type TransactionStatus = "completed" | "voided";
export type CatalogItemType = "service" | "part";
export type CategoryType = "service" | "part" | "both";

export interface ApiErrorShape {
  code: string;
  message: string;
  details?: Array<Record<string, unknown>>;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface User {
  id: string;
  name: string;
  username: string;
  role: Role;
  role_id?: string;
  role_code?: string;
  role_name?: string;
  is_active: boolean;
  last_login_at?: string | null;
  notes?: string | null;
}

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  role: Role;
  role_id?: string;
  role_code?: string;
  role_name?: string;
  permissions?: PermissionEntry[];
}

export interface LoginResult {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: AuthUser;
}

export interface ChangePasswordInput {
  current_password: string;
  new_password: string;
  confirm_password?: string;
}

export interface ChangePasswordResult {
  changed: true;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  sort_order: number;
  is_active: boolean;
}

export interface CatalogItem {
  id: string;
  category_id: string | null;
  category_name: string | null;
  sku: string | null;
  name: string;
  type: CatalogItemType;
  unit: string;
  sell_price: number;
  cost_price: number | null;
  stock_qty: number | null;
  min_stock: number | null;
  is_low_stock: boolean;
  is_active: boolean;
  description?: string | null;
}

export interface CatalogItemInput {
  category_id?: string | null;
  sku?: string | null;
  name: string;
  type: CatalogItemType;
  unit?: string;
  sell_price: number;
  cost_price?: number | null;
  stock_qty?: number | null;
  min_stock?: number | null;
  description?: string | null;
  is_active?: boolean;
}

export interface StockInItem {
  id: string;
  catalog_item_id: string;
  item_name: string;
  item_sku: string | null;
  item_unit: string;
  quantity: number;
  unit_cost: number | null;
  line_total: number | null;
}

export interface StockInItemDetail extends StockInItem {
  previous_stock_qty: number;
  new_stock_qty: number;
  previous_cost_price: number | null;
  new_cost_price: number | null;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  receipts_count: number;
  created_at: string;
  updated_at: string;
}

export interface SupplierInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
  is_active?: boolean;
}

export interface SupplierDeleteResult {
  id: string;
  action: "deactivated" | "deleted";
  is_active: boolean;
}

export interface SupplierListParams extends ListParams {
  search?: string;
  active?: boolean;
}

export interface StockInReceipt {
  id: string;
  receipt_number: string;
  supplier_id: string | null;
  supplier_name: string | null;
  reference_no: string | null;
  notes: string | null;
  received_at: string;
  items_count: number;
  total_quantity: number;
  total_cost: number;
  created_by: string;
  created_by_name: string;
  created_at: string;
  items: StockInItem[];
}

export interface StockInReceiptDetail extends Omit<StockInReceipt, "items"> {
  items: StockInItemDetail[];
}

export interface StockInInputItem {
  catalog_item_id: string;
  quantity: number;
  unit_cost?: number | null;
}

export interface StockInInput {
  supplier_id?: string | null;
  supplier_name?: string | null;
  reference_no?: string | null;
  notes?: string | null;
  received_at?: string;
  items: StockInInputItem[];
  idempotency_key?: string;
}

export interface Vehicle {
  id: string;
  customer_id: string;
  customer_name?: string;
  customer_phone?: string;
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

export interface VehicleSummary {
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
  created_at: string;
  vehicles: VehicleSummary[];
  transaction_count: number;
  last_transaction_at?: string | null;
  last_service?: string | null;
  total_spent?: number;
}

export interface CustomerDetail extends Omit<Customer, "vehicles"> {
  vehicles: Vehicle[];
}

export interface CustomerInput {
  name: string;
  phone?: string | null;
  notes?: string | null;
  initial_vehicle?: VehicleInput;
}

export interface VehicleInput {
  customer_id?: string;
  plate_number: string;
  brand: string;
  model: string;
  year?: number | null;
  color?: string | null;
  last_odometer_km?: number | null;
  notes?: string | null;
}

export interface TransactionItem {
  id?: string;
  catalog_item_id?: string;
  item_type: CatalogItemType;
  item_name: string;
  item_unit: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  unit_cost?: number | null;
  notes?: string | null;
}

export interface TransactionSummary {
  id: string;
  invoice_number: string;
  transacted_at: string;
  customer_id: string | null;
  customer_name: string | null;
  vehicle_id: string | null;
  plate_number: string | null;
  cashier_name: string;
  item_count: number;
  total_amount: number;
  rounding_adjustment?: number;
  payment_method: PaymentMethod;
  status: TransactionStatus;
}

export interface TransactionDetail {
  id: string;
  invoice_number: string;
  transacted_at: string;
  customer_id: string | null;
  vehicle_id: string | null;
  odometer_km: number | null;
  status: TransactionStatus;
  payment_method: PaymentMethod;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  rounding_adjustment: number;
  paid_amount: number;
  change_amount: number;
  notes: string | null;
  void_reason: string | null;
  voided_at: string | null;
  voided_by_name?: string | null;
  items: TransactionItem[];
  customer: { id: string; name: string; phone: string | null } | null;
  vehicle: { id: string; plate_number: string; brand: string; model: string; year: number | null } | null;
  cashier: { id: string; name: string } | null;
  workshop: Settings;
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
    customer: { id: string; name: string; phone: string | null } | null;
  };
  summary: {
    total_visits: number;
    total_spent: number;
    last_visit_at: string | null;
  };
  transactions: Array<{
    id: string;
    invoice_number: string;
    transacted_at: string;
    odometer_km: number | null;
    status: TransactionStatus;
    payment_method: PaymentMethod;
    total_amount: number;
    notes: string | null;
    void_reason: string | null;
    cashier_name?: string;
    items: Array<{
      item_type: CatalogItemType;
      item_name: string;
      item_unit: string;
      quantity: number;
      unit_price: number;
      line_total: number;
    }>;
  }>;
}

export interface DashboardData {
  today_revenue: number;
  today_transactions_count: number;
  today_estimated_gross_profit: number;
  low_stock_count: number;
  low_stock_items: Array<{
    id: string;
    name: string;
    stock_qty: number;
    min_stock: number;
    unit: string;
  }>;
  recent_transactions: Array<{
    id: string;
    invoice_number: string;
    plate_number: string | null;
    customer_name: string | null;
    total_amount: number;
    payment_method: PaymentMethod;
    status: TransactionStatus;
    transacted_at: string;
  }>;
}

export interface SalesReport {
  period: { from: string; to: string; timezone: "Asia/Jakarta" };
  summary: {
    total_subtotal: number;
    total_discount: number;
    total_tax: number;
    total_revenue: number;
    completed_transactions: number;
    voided_transactions: number;
    average_ticket: number;
    total_recorded_cogs: number;
    estimated_gross_profit: number;
    items_without_cost_count: number;
    total_rounding_adjustment: number;
  };
  by_payment_method: Array<{ method: PaymentMethod; transactions: number; total_amount: number; rounding_adjustment: number }>;
  daily_trend: Array<{ date: string; transactions: number; revenue: number }>;
  top_services: Array<{ catalog_item_id: string; name: string; quantity_sold: number; revenue: number }>;
  top_parts: Array<{ catalog_item_id: string; name: string; quantity_sold: number; revenue: number }>;
  total_service_revenue: number;
  total_part_revenue: number;
}

export type SalesReportExportFormat = "xlsx" | "pdf";

export interface SalesReportExport {
  blob: Blob;
  filename: string;
}

export interface Settings {
  workshop_name: string;
  workshop_address: string;
  workshop_phone: string;
  receipt_header: string;
  receipt_footer: string;
  receipt_paper_size: ReceiptPaperSize;
  tax_rate_percent: number;
  cash_rounding_enabled: boolean;
  cash_rounding_unit: 100 | 500 | 1000;
  cash_rounding_mode: "nearest" | "down" | "up";
  currency: string;
}

export interface ListParams {
  page?: number;
  limit?: number;
}

export interface CatalogListParams extends ListParams {
  q?: string;
  type?: CatalogItemType | "all";
  category_id?: string;
  is_active?: boolean;
  low_stock?: boolean;
}

export interface CustomerListParams extends ListParams {
  q?: string;
  is_active?: boolean;
}

export interface VehicleListParams extends ListParams {
  q?: string;
  customer_id?: string;
}

export interface TransactionListParams extends ListParams {
  from?: string;
  to?: string;
  payment_method?: PaymentMethod | "all";
  status?: TransactionStatus | "all";
  customer_id?: string;
  vehicle_id?: string;
  q?: string;
}

export interface StockInListParams extends ListParams {
  catalog_item_id?: string;
  supplier_id?: string;
  from?: string;
  to?: string;
  q?: string;
}

export interface UserListParams extends ListParams {
  role?: string;
  role_id?: string;
  is_active?: boolean;
  q?: string;
}

export interface UserCreateInput {
  name: string;
  username: string;
  password: string;
  role?: Role;
  role_id?: string;
  notes?: string | null;
}

export interface UserUpdateInput {
  name?: string;
  role?: Role;
  role_id?: string;
  is_active?: boolean;
  password?: string;
  notes?: string | null;
}


export interface AuditLogItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  module: string;
  summary: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_username: string | null;
  actor_role: string | null;
  actor_role_code: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface AuditActorOption {
  id: string;
  name: string;
  username: string;
  role_code: string | null;
  role_name: string | null;
  total: number;
}

export interface AuditFilterOption {
  value: string;
  label: string;
}

export interface AuditFilterOptions {
  actors: AuditActorOption[];
  modules: AuditFilterOption[];
  actions: AuditFilterOption[];
}

export interface AuditLogListParams extends ListParams {
  from?: string;
  to?: string;
  actor_id?: string;
  module?: string;
  entity_type?: string;
  action?: string;
  q?: string;
}
