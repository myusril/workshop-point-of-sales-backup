import type { TransactionStatus } from "../lib/format";
import type {
  AuthSession,
  CatalogItem,
  ChangePasswordInput,
  ChangePasswordResult,
  CreateCustomerInput,
  CreateTransactionInput,
  CreateVehicleInput,
  Customer,
  DashboardSummary,
  PaginatedResult,
  TransactionDetail,
  TransactionListItem,
  TransactionQuery,
  UpdateCustomerInput,
  UpdateVehicleInput,
  User,
  Vehicle,
  VehicleHistory,
  WorkshopSettings,
} from "./types";

export interface LoginResult {
  session: AuthSession;
  user: User;
}

export interface VoidResult {
  id: string;
  invoice_number: string;
  status: TransactionStatus;
  void_reason: string;
  voided_at: string;
  restocked_items_count: number;
}

export interface ApiAdapter {
  mode: "mock" | "live";
  login: (username: string, password: string, deviceInfo: string) => Promise<LoginResult>;
  me: () => Promise<User>;
  logout: (refreshToken: string) => Promise<void>;
  changePassword: (input: ChangePasswordInput) => Promise<ChangePasswordResult>;
  getDashboard: () => Promise<DashboardSummary>;
  getCatalogItems: (params?: { q?: string; type?: "service" | "part"; low_stock?: boolean }) => Promise<CatalogItem[]>;
  getCustomers: (q?: string) => Promise<Customer[]>;
  createCustomer: (input: CreateCustomerInput) => Promise<Customer>;
  updateCustomer: (id: string, input: UpdateCustomerInput) => Promise<Customer>;
  getVehicles: (q?: string) => Promise<Vehicle[]>;
  getVehicle: (id: string) => Promise<Vehicle>;
  getVehicleHistory: (id: string, params?: { page?: number; limit?: number }) => Promise<VehicleHistory>;
  createVehicle: (input: CreateVehicleInput) => Promise<Vehicle>;
  updateVehicle: (id: string, input: UpdateVehicleInput) => Promise<Vehicle>;
  getTransactions: (query?: TransactionQuery) => Promise<TransactionListItem[]>;
  getTransactionsPage: (
    query?: TransactionQuery & { page?: number; limit?: number },
  ) => Promise<PaginatedResult<TransactionListItem>>;
  getTransaction: (id: string) => Promise<TransactionDetail>;
  createTransaction: (input: CreateTransactionInput, idempotencyKey: string) => Promise<TransactionDetail>;
  voidTransaction: (id: string, reason: string) => Promise<VoidResult>;
  getSettings: () => Promise<WorkshopSettings>;
  updateSettings: (patch: Partial<WorkshopSettings>) => Promise<WorkshopSettings>;
}

export function createAdapter(): ApiAdapter {
  const mode = process.env.EXPO_PUBLIC_API_MODE === "live" ? "live" : "mock";
  if (mode === "live") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createLiveAdapter } = require("./live-adapter") as typeof import("./live-adapter");
    return createLiveAdapter();
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createMockAdapter } = require("./mock-adapter") as typeof import("./mock-adapter");
  return createMockAdapter();
}

let singleton: ApiAdapter | null = null;

export function getApi(): ApiAdapter {
  if (!singleton) singleton = createAdapter();
  return singleton;
}

export function setApiForTests(adapter: ApiAdapter | null): void {
  singleton = adapter;
}
