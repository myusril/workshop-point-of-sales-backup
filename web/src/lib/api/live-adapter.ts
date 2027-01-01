import type {
  AuditFilterOptions,
  AuditLogItem,
  AuditLogListParams,
  AuthUser,
  CatalogItem,
  CatalogItemInput,
  CatalogListParams,
  Category,
  CategoryType,
  Customer,
  CustomerDetail,
  CustomerInput,
  CustomerListParams,
  DashboardData,
  LoginResult,
  DeleteRoleResult,
  Paginated,
  PaymentMethod,
  Role,
  RoleDto,
  RoleInput,
  RolePermissionsResponse,
  RoleUpdateInput,
  SalesReport,
  SalesReportExport,
  SalesReportExportFormat,
  Settings,
  StockInListParams,
  StockInReceipt,
  Supplier,
  SupplierDeleteResult,
  SupplierInput,
  SupplierListParams,
  StockInReceiptDetail,
  TransactionDetail,
  TransactionListParams,
  TransactionSummary,
  User,
  UserListParams,
  Vehicle,
  VehicleHistory,
  VehicleInput,
  VehicleListParams,
} from "./types";
import { ApiError, type MockAdapter } from "./mock-adapter";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787/api/v1";

let accessToken: string | null = null;
let refreshToken: string | null = null;

function setSessionTokens(session: { access_token: string; refresh_token?: string | null } | null) {
  accessToken = session?.access_token ?? null;
  refreshToken = session?.refresh_token ?? null;
}

function buildQuery(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "" || value === "all") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string; details?: Array<Record<string, unknown>> } };
    return new ApiError(
      response.status,
      body.error?.code ?? "INTERNAL_ERROR",
      body.error?.message ?? "Terjadi kesalahan pada server.",
      body.error?.details,
    );
  } catch {
    return new ApiError(response.status, "INTERNAL_ERROR", "Terjadi kesalahan pada server.");
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean; headers?: Record<string, string> } = {},
  allowRetry = true,
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    "X-Client-Type": "web",
    ...(options.headers ?? {}),
  };
  if (options.auth !== false && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Gagal terhubung ke server. Periksa koneksi Anda.");
  }
  if (response.status === 401 && allowRetry && path !== "/auth/login" && path !== "/auth/refresh") {
    try {
      const refreshed = await request<{ data: LoginResult }>("/auth/refresh", {
        method: "POST",
        body: {},
        auth: false,
      });
      setSessionTokens(refreshed.data);
      return request<T>(path, options, false);
    } catch {
      setSessionTokens(null);
    }
  }
  if (!response.ok) throw await parseError(response);
  return (await response.json()) as T;
}

function filenameFromContentDisposition(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header);
  return match?.[1] ? decodeURIComponent(match[1].trim()) : null;
}

async function requestBinary(
  path: string,
  allowRetry = true,
): Promise<{ blob: Blob; filename: string | null }> {
  const headers: Record<string, string> = { "X-Client-Type": "web" };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method: "GET",
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Gagal terhubung ke server. Periksa koneksi Anda.");
  }
  if (response.status === 401 && allowRetry && path !== "/auth/refresh") {
    try {
      const refreshed = await request<{ data: LoginResult }>("/auth/refresh", {
        method: "POST",
        body: {},
        auth: false,
      });
      setSessionTokens(refreshed.data);
      return requestBinary(path, false);
    } catch {
      setSessionTokens(null);
    }
  }
  if (!response.ok) throw await parseError(response);
  return {
    blob: await response.blob(),
    filename: filenameFromContentDisposition(response.headers?.get("Content-Disposition")),
  };
}

export const liveAdapter: MockAdapter = {
  async login(username, password) {
    const result = await request<{ data: LoginResult }>("/auth/login", {
      method: "POST",
      body: { username, password, device_info: "Web Back-Office", client: "web" },
      auth: false,
    });
    setSessionTokens(result.data);
    return result.data;
  },
  async refresh() {
    const result = await request<{ data: LoginResult }>("/auth/refresh", {
      method: "POST",
      body: {},
      auth: false,
    });
    setSessionTokens(result.data);
    return result.data;
  },
  async logout() {
    try {
      await request<{ data: { logged_out: boolean } }>("/auth/logout", {
        method: "POST",
        body: refreshToken ? { refresh_token: refreshToken } : {},
        auth: false,
      });
    } finally {
      setSessionTokens(null);
    }
    return { logged_out: true };
  },
  async changePassword(input) {
    const result = await request<{ data: { changed: true } }>("/auth/change-password", {
      method: "POST",
      body: {
        current_password: input.current_password,
        new_password: input.new_password,
        ...(input.confirm_password !== undefined
          ? { confirm_password: input.confirm_password }
          : {}),
      },
    });
    setSessionTokens(null);
    return result.data;
  },
  async me() {
    const result = await request<{ data: AuthUser & { is_active: boolean } }>("/auth/me");
    return result.data;
  },
  async listUsers(params: UserListParams = {}) {
    return request<Paginated<User>>(`/users${buildQuery({ ...params })}`);
  },
  async createUser(input) {
    const body: Record<string, unknown> = {
      name: input.name,
      username: input.username,
      password: input.password,
      ...(input.role ? { role: input.role } : {}),
      ...(input.role_id ? { role_id: input.role_id } : {}),
    };
    const result = await request<{ data: User }>("/users", { method: "POST", body });
    return result.data;
  },
  async updateUser(id, patch) {
    const body: Record<string, unknown> = {
      ...(patch.name !== undefined ? { name: patch.name } : {}),
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.role_id !== undefined ? { role_id: patch.role_id } : {}),
      ...(patch.is_active !== undefined ? { is_active: patch.is_active } : {}),
      ...(patch.password !== undefined ? { password: patch.password } : {}),
    };
    const result = await request<{ data: User }>(`/users/${id}`, { method: "PATCH", body });
    return result.data;
  },
  async listRoles() {
    const result = await request<{ data: RoleDto[] }>("/roles");
    return result.data;
  },
  async createRole(input: RoleInput) {
    const result = await request<{ data: RoleDto }>("/roles", { method: "POST", body: input });
    return result.data;
  },
  async updateRole(id: string, input: RoleUpdateInput) {
    const result = await request<{ data: RoleDto }>(`/roles/${id}`, { method: "PATCH", body: input });
    return result.data;
  },
  async deleteRole(id: string) {
    const result = await request<{ data: DeleteRoleResult }>(`/roles/${id}`, { method: "DELETE" });
    return result.data;
  },
  async getRolePermissions(id: string) {
    const result = await request<{ data: RolePermissionsResponse }>(`/roles/${id}/permissions`);
    return result.data;
  },
  async updateRolePermissions(id, input) {
    const result = await request<{ data: RolePermissionsResponse }>(`/roles/${id}/permissions`, {
      method: "PUT",
      body: input,
    });
    return result.data;
  },
  async listCategories(params: { type?: CategoryType | "all"; is_active?: boolean } = {}) {
    const result = await request<{ data: Category[] }>(`/categories${buildQuery({ ...params, is_active: params.is_active })}`);
    return result.data;
  },
  async createCategory(input) {
    const result = await request<{ data: Category }>("/categories", { method: "POST", body: input });
    return result.data;
  },
  async updateCategory(id, patch) {
    const result = await request<{ data: Category }>(`/categories/${id}`, { method: "PATCH", body: patch });
    return result.data;
  },
  async listCatalogItems(params: CatalogListParams = {}) {
    return request<Paginated<CatalogItem>>(`/catalog-items${buildQuery({ ...params })}`);
  },
  async getCatalogItem(id) {
    const result = await request<{ data: CatalogItem }>(`/catalog-items/${id}`);
    return result.data;
  },
  async createCatalogItem(input: CatalogItemInput) {
    const result = await request<{ data: CatalogItem }>("/catalog-items", { method: "POST", body: input });
    return result.data;
  },
  async updateCatalogItem(id, patch) {
    const result = await request<{ data: CatalogItem }>(`/catalog-items/${id}`, { method: "PATCH", body: patch });
    return result.data;
  },
  async updateCatalogItemStatus(id, is_active) {
    const result = await request<{ data: { id: string; is_active: boolean } }>(`/catalog-items/${id}/status`, {
      method: "PATCH",
      body: { is_active },
    });
    return result.data;
  },
  async listSuppliers(params: SupplierListParams = {}) {
    const query: Record<string, unknown> = {
      page: params.page,
      limit: params.limit,
      search: params.search,
      active: params.active,
    };
    return request<Paginated<Supplier>>(`/suppliers${buildQuery(query)}`);
  },
  async createSupplier(input: SupplierInput) {
    const result = await request<{ data: Supplier }>("/suppliers", { method: "POST", body: input });
    return result.data;
  },
  async updateSupplier(id, patch) {
    const result = await request<{ data: Supplier }>(`/suppliers/${id}`, { method: "PATCH", body: patch });
    return result.data;
  },
  async deleteSupplier(id) {
    const result = await request<{ data: SupplierDeleteResult }>(`/suppliers/${id}`, { method: "DELETE" });
    return result.data;
  },
  async listStockIns(params: StockInListParams = {}) {
    return await request<Paginated<StockInReceipt>>(`/stock-ins${buildQuery({ ...params })}`);
  },
  async getStockIn(id) {
    const result = await request<{ data: StockInReceiptDetail }>(`/stock-ins/${id}`);
    return result.data;
  },
  async createStockIn(input) {
    const { idempotency_key, ...body } = input;
    const result = await request<{ data: StockInReceiptDetail }>("/stock-ins", {
      method: "POST",
      body,
      headers: idempotency_key ? { "Idempotency-Key": idempotency_key } : undefined,
    });
    return result.data;
  },
  async listCustomers(params: CustomerListParams = {}) {
    return await request<Paginated<Customer>>(`/customers${buildQuery({ ...params })}`);
  },
  async getCustomer(id) {
    const result = await request<{ data: CustomerDetail }>(`/customers/${id}`);
    return result.data;
  },
  async createCustomer(input: CustomerInput) {
    const result = await request<{ data: CustomerDetail }>("/customers", { method: "POST", body: input });
    return result.data;
  },
  async updateCustomer(id, patch) {
    const result = await request<{ data: CustomerDetail }>(`/customers/${id}`, { method: "PATCH", body: patch });
    return result.data;
  },
  async listVehicles(params: VehicleListParams = {}) {
    return request<Paginated<Vehicle>>(`/vehicles${buildQuery({ ...params })}`);
  },
  async getVehicle(id) {
    const result = await request<{ data: Vehicle }>(`/vehicles/${id}`);
    return result.data;
  },
  async createVehicle(input: VehicleInput) {
    const result = await request<{ data: Vehicle }>("/vehicles", { method: "POST", body: input });
    return result.data;
  },
  async updateVehicle(id, patch) {
    const result = await request<{ data: Vehicle }>(`/vehicles/${id}`, { method: "PATCH", body: patch });
    return result.data;
  },
  async getVehicleHistory(id, params = {}) {
    const result = await request<{ data: VehicleHistory; meta: Paginated<unknown>["meta"] }>(
      `/vehicles/${id}/history${buildQuery({ ...params, include_voided: params.include_voided })}`,
    );
    return {
      data: result.data.transactions,
      meta: result.meta,
      vehicle: result.data.vehicle,
      summary: result.data.summary,
    };
  },
  async listTransactions(params: TransactionListParams = {}) {
    return await request<Paginated<TransactionSummary>>(`/transactions${buildQuery({ ...params })}`);
  },
  async getTransaction(id) {
    const result = await request<{ data: TransactionDetail }>(`/transactions/${id}`);
    return result.data;
  },
  async createTransaction(input) {
    const { idempotency_key, ...body } = input;
    const result = await request<{ data: TransactionDetail }>("/transactions", {
      method: "POST",
      body,
      headers: idempotency_key ? { "Idempotency-Key": idempotency_key } : undefined,
    });
    return result.data;
  },
  async voidTransaction(id, voidReason) {
    const result = await request<{ data: Awaited<ReturnType<MockAdapter["voidTransaction"]>> }>(`/transactions/${id}/void`, {
      method: "POST",
      body: { void_reason: voidReason },
    });
    return result.data;
  },
  async getDashboard(date?: string) {
    const result = await request<{ data: DashboardData }>(`/reports/dashboard${buildQuery({ date })}`);
    return result.data;
  },
  async getSalesReport(from: string, to: string) {
    const result = await request<{ data: SalesReport }>(`/reports/sales${buildQuery({ from, to })}`);
    return result.data;
  },
  async exportSalesReport(
    from: string,
    to: string,
    format: SalesReportExportFormat,
  ): Promise<SalesReportExport> {
    const result = await requestBinary(`/reports/sales/export/${format}${buildQuery({ from, to })}`);
    return {
      blob: result.blob,
      filename: result.filename ?? `laporan-penjualan-${from}_${to}.${format}`,
    };
  },
  async listAuditLogs(params: AuditLogListParams = {}) {
    return request<Paginated<AuditLogItem>>(`/audit-logs${buildQuery({ ...params })}`);
  },
  async getAuditLogOptions() {
    const result = await request<{ data: AuditFilterOptions }>("/audit-logs/options");
    return result.data;
  },
  async getSettings() {
    const result = await request<{ data: Settings }>("/settings");
    return result.data;
  },
  async updateSettings(patch) {
    const result = await request<{ data: Settings }>("/settings", { method: "PATCH", body: patch });
    return result.data;
  },
};

export function clearLiveTokens() {
  setSessionTokens(null);
}

export type { PaymentMethod, Role };
