import { ApiError, type AuthSession, type CatalogItem, type ChangePasswordInput, type ChangePasswordResult, type CreateCustomerInput, type CreateTransactionInput, type CreateVehicleInput, type Customer, type DashboardSummary, type PaginationMeta, type PaymentBreakdown, type TransactionDetail, type TransactionListItem, type TransactionQuery, type UpdateCustomerInput, type UpdateVehicleInput, type User, type Vehicle, type VehicleHistory, type WorkshopSettings } from "./types";
import type { ApiAdapter, LoginResult, VoidResult } from "./adapter";
import { PAYMENT_METHODS, todayWib, type PaymentMethod } from "../lib/format";

const DEFAULT_BASE_URL = "http://localhost:3001/api/v1";

interface LiveTokens {
  access_token: string;
  refresh_token: string;
}

let tokens: LiveTokens | null = null;
let sessionListener: ((session: LiveTokens) => void | Promise<void>) | null = null;

export function setLiveSession(session: LiveTokens | null): void {
  tokens = session;
}

export function setLiveSessionListener(listener: ((session: LiveTokens) => void | Promise<void>) | null): void {
  sessionListener = listener;
}

interface ErrorEnvelope {
  error?: { code?: string; message?: string; details?: unknown };
}

function baseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

async function request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (tokens?.access_token) headers.Authorization = `Bearer ${tokens.access_token}`;
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke server. Periksa koneksi jaringan.", "NETWORK_ERROR", 0);
  }
  if (response.status === 401 && retry && tokens?.refresh_token && !path.startsWith("/auth/")) {
    const refreshed = await tryRefresh();
    if (refreshed) return request<T>(path, init, false);
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!response.ok) {
    const envelope = body as ErrorEnvelope | null;
    throw new ApiError(
      envelope?.error?.message ?? `Permintaan gagal (${response.status}).`,
      envelope?.error?.code ?? "INTERNAL_ERROR",
      response.status,
      envelope?.error?.details,
    );
  }
  return body as T;
}

async function tryRefresh(): Promise<boolean> {
  if (!tokens?.refresh_token) return false;
  try {
    const response = await fetch(`${baseUrl()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: tokens.refresh_token }),
    });
    if (!response.ok) return false;
    const json = (await response.json()) as { data?: Partial<AuthSession> };
    if (!json.data?.access_token || !json.data?.refresh_token) return false;
    tokens = { access_token: json.data.access_token, refresh_token: json.data.refresh_token };
    try {
      await sessionListener?.({ ...tokens });
    } catch {
      // sinkronisasi listener gagal tidak boleh menggagalkan retry request
    }
    return true;
  } catch {
    return false;
  }
}

async function fetchAllPages<T>(path: string, params: Record<string, string | undefined> = {}): Promise<T[]> {
  const limit = 100;
  const rows: T[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const search = new URLSearchParams({ limit: String(limit), page: String(page) });
    for (const [key, value] of Object.entries(params)) {
      if (value) search.set(key, value);
    }
    const json = await request<{ data: T[]; meta?: { total_pages?: number; page?: number } }>(`${path}?${search.toString()}`);
    const pageRows = json.data ?? [];
    rows.push(...pageRows);
    const totalPages = json.meta?.total_pages ?? page;
    if (page >= totalPages || pageRows.length < limit) break;
  }
  return rows;
}

export function createLiveAdapter(): ApiAdapter {
  return {
    mode: "live",

    async login(username: string, password: string, deviceInfo: string): Promise<LoginResult> {
      const json = await request<{ data: AuthSession }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password, device_info: deviceInfo }),
      });
      tokens = { access_token: json.data.access_token, refresh_token: json.data.refresh_token };
      return { session: json.data, user: json.data.user };
    },

    async me(): Promise<User> {
      const json = await request<{ data: User }>("/auth/me");
      return json.data;
    },

    async logout(refreshToken: string): Promise<void> {
      const activeRefreshToken = tokens?.refresh_token ?? refreshToken;
      try {
        await request("/auth/logout", { method: "POST", body: JSON.stringify({ refresh_token: activeRefreshToken }) });
      } finally {
        tokens = null;
      }
    },

    async changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
      const json = await request<{ data: ChangePasswordResult }>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          current_password: input.current_password,
          new_password: input.new_password,
          ...(input.confirm_password !== undefined
            ? { confirm_password: input.confirm_password }
            : {}),
        }),
      });
      tokens = null;
      return json.data;
    },

    async getDashboard(): Promise<DashboardSummary> {
      const date = todayWib();
      const [list, lowItems] = await Promise.all([
        fetchAllPages<TransactionListItem>("/transactions", { from: date, to: date }),
        fetchAllPages<CatalogItem>("/catalog-items", { low_stock: "true" }),
      ]);
      const completed = list.filter((t) => t.status === "completed");
      const voided = list.filter((t) => t.status === "voided");
      const breakdown: PaymentBreakdown[] = PAYMENT_METHODS.map((method) => {
        const items = completed.filter((t) => t.payment_method === method);
        return {
          method,
          total_amount: items.reduce((sum, item) => sum + item.total_amount, 0),
          transactions: items.length,
        };
      });
      return {
        date,
        today_revenue: completed.reduce((sum, item) => sum + item.total_amount, 0),
        today_transactions_count: completed.length,
        today_completed_count: completed.length,
        today_voided_count: voided.length,
        low_stock_count: lowItems.length,
        low_stock_items: lowItems.map((item) => ({
          id: item.id,
          name: item.name,
          stock_qty: item.stock_qty ?? 0,
          min_stock: item.min_stock ?? 0,
          unit: item.unit,
        })),
        recent_transactions: list.slice(0, 5).map((item) => ({
          id: item.id,
          invoice_number: item.invoice_number,
          plate_number: item.plate_number,
          customer_name: item.customer_name,
          total_amount: item.total_amount,
          payment_method: item.payment_method as PaymentMethod,
          status: item.status,
          transacted_at: item.transacted_at,
        })),
        payment_breakdown: breakdown,
      };
    },

    async getCatalogItems(params = {}): Promise<CatalogItem[]> {
      return fetchAllPages<CatalogItem>("/catalog-items", {
        q: params.q,
        type: params.type,
        low_stock: params.low_stock ? "true" : undefined,
      });
    },

    async getCustomers(q = ""): Promise<Customer[]> {
      const customers = await fetchAllPages<Customer>("/customers", { q: q || undefined });
      return customers.map((customer) => ({
        ...customer,
        vehicles: customer.vehicles ?? [],
        transaction_count: customer.transaction_count ?? 0,
        total_spent: customer.total_spent ?? 0,
      }));
    },

    async createCustomer(input: CreateCustomerInput): Promise<Customer> {
      const json = await request<{ data: Customer }>("/customers", { method: "POST", body: JSON.stringify(input) });
      return {
        ...json.data,
        vehicles: json.data.vehicles ?? [],
        transaction_count: json.data.transaction_count ?? 0,
        total_spent: json.data.total_spent ?? 0,
      };
    },

    async updateCustomer(id: string, input: UpdateCustomerInput): Promise<Customer> {
      const json = await request<{ data: Customer }>(`/customers/${id}`, { method: "PATCH", body: JSON.stringify(input) });
      return {
        ...json.data,
        vehicles: json.data.vehicles ?? [],
        transaction_count: json.data.transaction_count ?? 0,
        total_spent: json.data.total_spent ?? 0,
      };
    },

    async getVehicles(q = ""): Promise<Vehicle[]> {
      return fetchAllPages<Vehicle>("/vehicles", { q: q || undefined });
    },

    async getVehicle(id: string): Promise<Vehicle> {
      const json = await request<{ data: Vehicle }>(`/vehicles/${id}`);
      return json.data;
    },

    async getVehicleHistory(id: string, params: { page?: number; limit?: number } = {}): Promise<VehicleHistory> {
      const search = new URLSearchParams({
        page: String(params.page ?? 1),
        limit: String(params.limit ?? 20),
      });
      const json = await request<{ data: VehicleHistory; meta?: VehicleHistory["meta"] }>(
        `/vehicles/${id}/history?${search.toString()}`,
      );
      return {
        ...json.data,
        meta: json.meta ?? json.data.meta ?? {
          page: params.page ?? 1,
          limit: params.limit ?? 20,
          total: json.data.transactions.length,
          total_pages: 1,
        },
      };
    },

    async createVehicle(input: CreateVehicleInput): Promise<Vehicle> {
      const json = await request<{ data: Vehicle }>("/vehicles", { method: "POST", body: JSON.stringify(input) });
      return json.data;
    },

    async updateVehicle(id: string, input: UpdateVehicleInput): Promise<Vehicle> {
      const json = await request<{ data: Vehicle }>(`/vehicles/${id}`, { method: "PATCH", body: JSON.stringify(input) });
      return json.data;
    },

    async getTransactions(query: TransactionQuery = {}): Promise<TransactionListItem[]> {
      return fetchAllPages<TransactionListItem>("/transactions", {
        from: query.from,
        to: query.to,
        payment_method: query.payment_method,
        status: query.status,
        q: query.q,
        customer_id: query.customer_id,
        vehicle_id: query.vehicle_id,
      });
    },

    async getTransactionsPage(query: TransactionQuery & { page?: number; limit?: number } = {}) {
      const search = new URLSearchParams({
        page: String(query.page ?? 1),
        limit: String(query.limit ?? 20),
      });
      if (query.from) search.set("from", query.from);
      if (query.to) search.set("to", query.to);
      if (query.payment_method) search.set("payment_method", query.payment_method);
      if (query.status) search.set("status", query.status);
      if (query.q) search.set("q", query.q);
      if (query.customer_id) search.set("customer_id", query.customer_id);
      if (query.vehicle_id) search.set("vehicle_id", query.vehicle_id);
      const json = await request<{ data: TransactionListItem[]; meta?: PaginationMeta }>(
        `/transactions?${search.toString()}`,
      );
      const data = json.data ?? [];
      return {
        data,
        meta: json.meta ?? {
          page: query.page ?? 1,
          limit: query.limit ?? 20,
          total: data.length,
          total_pages: 1,
        },
      };
    },

    async getTransaction(id: string): Promise<TransactionDetail> {
      const json = await request<{ data: TransactionDetail }>(`/transactions/${id}`);
      return json.data;
    },

    async createTransaction(input: CreateTransactionInput, idempotencyKey: string): Promise<TransactionDetail> {
      const json = await request<{ data: TransactionDetail }>("/transactions", {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: JSON.stringify(input),
      });
      return json.data;
    },

    async voidTransaction(id: string, reason: string): Promise<VoidResult> {
      const json = await request<{ data: VoidResult }>(`/transactions/${id}/void`, {
        method: "POST",
        body: JSON.stringify({ void_reason: reason }),
      });
      return json.data;
    },

    async getSettings(): Promise<WorkshopSettings> {
      const json = await request<{ data: WorkshopSettings }>("/settings");
      return json.data;
    },

    async updateSettings(patch: Partial<WorkshopSettings>): Promise<WorkshopSettings> {
      const json = await request<{ data: WorkshopSettings }>("/settings", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      return json.data;
    },
  };
}
