"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "./client";
import type {
  AuditLogListParams,
  CatalogListParams,
  CustomerListParams,
  StockInListParams,
  SupplierListParams,
  TransactionListParams,
  UserListParams,
  VehicleListParams,
} from "./types";

export const queryKeys = {
  dashboard: (date?: string) => ["dashboard", date ?? "today"] as const,
  customers: (params: CustomerListParams) => ["customers", params] as const,
  customer: (id: string) => ["customer", id] as const,
  vehicles: (params: VehicleListParams) => ["vehicles", params] as const,
  vehicle: (id: string) => ["vehicle", id] as const,
  vehicleHistory: (id: string, includeVoided: boolean, page: number, limit: number) =>
    ["vehicle-history", id, includeVoided, page, limit] as const,
  catalog: (params: CatalogListParams) => ["catalog", params] as const,
  catalogItem: (id: string | null) => ["catalog", "item", id ?? ""] as const,
  categories: () => ["categories"] as const,
  suppliers: (params: SupplierListParams) => ["suppliers", params] as const,
  stockIns: (params: StockInListParams) => ["stock-ins", params] as const,
  stockIn: (id: string) => ["stock-in", id] as const,
  transactions: (params: TransactionListParams) => ["transactions", params] as const,
  transaction: (id: string) => ["transaction", id] as const,
  report: (from: string, to: string) => ["report", from, to] as const,
  users: (params: UserListParams) => ["users", params] as const,
  roles: () => ["roles"] as const,
  rolePermissions: (id: string) => ["role-permissions", id] as const,
  settings: () => ["settings"] as const,
  auditLogs: (params: AuditLogListParams) => ["audit-logs", params] as const,
  auditLogOptions: () => ["audit-log-options"] as const,
};

export function useDashboard(date?: string) {
  return useQuery({
    queryKey: queryKeys.dashboard(date),
    queryFn: () => api.getDashboard(date),
  });
}

export function useCustomers(params: CustomerListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.customers(params),
    queryFn: () => api.listCustomers(params),
    enabled,
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: queryKeys.customer(id),
    queryFn: () => api.getCustomer(id),
    enabled: Boolean(id),
  });
}

export function useVehicles(params: VehicleListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.vehicles(params),
    queryFn: () => api.listVehicles(params),
    enabled,
  });
}

export function useVehicle(id: string | null) {
  return useQuery({
    queryKey: queryKeys.vehicle(id ?? ""),
    queryFn: () => api.getVehicle(id as string),
    enabled: Boolean(id),
  });
}

export function useVehicleHistory(id: string, includeVoided = true, page = 1, limit = 20) {
  return useQuery({
    queryKey: queryKeys.vehicleHistory(id, includeVoided, page, limit),
    queryFn: () => api.getVehicleHistory(id, { include_voided: includeVoided, page, limit }),
    enabled: Boolean(id),
  });
}

export function useCatalog(params: CatalogListParams) {
  return useQuery({
    queryKey: queryKeys.catalog(params),
    queryFn: () => api.listCatalogItems(params),
  });
}

export function useCatalogItem(id: string | null) {
  return useQuery({
    queryKey: queryKeys.catalogItem(id),
    queryFn: () => api.getCatalogItem(id as string),
    enabled: Boolean(id),
  });
}

export function useInfiniteCatalog(params: Omit<CatalogListParams, "page">, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["catalog", "infinite", params],
    queryFn: ({ pageParam }) => api.listCatalogItems({ ...params, page: pageParam }),
    initialPageParam: 1,
    enabled,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.total_pages ? lastPage.meta.page + 1 : undefined,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: queryKeys.categories(),
    queryFn: () => api.listCategories(),
  });
}

export function useSuppliers(params: SupplierListParams, enabled = true) {
  return useQuery({
    queryKey: queryKeys.suppliers(params),
    queryFn: () => api.listSuppliers(params),
    enabled,
  });
}

export function useStockIns(params: StockInListParams) {
  return useQuery({
    queryKey: queryKeys.stockIns(params),
    queryFn: () => api.listStockIns(params),
  });
}

export function useStockIn(id: string | null) {
  return useQuery({
    queryKey: queryKeys.stockIn(id ?? ""),
    queryFn: () => api.getStockIn(id as string),
    enabled: Boolean(id),
  });
}

export function useTransactions(params: TransactionListParams) {
  return useQuery({
    queryKey: queryKeys.transactions(params),
    queryFn: () => api.listTransactions(params),
  });
}

export function useTransaction(id: string) {
  return useQuery({
    queryKey: queryKeys.transaction(id),
    queryFn: () => api.getTransaction(id),
    enabled: Boolean(id),
  });
}

export function useSalesReport(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.report(from, to),
    queryFn: () => api.getSalesReport(from, to),
    enabled: enabled && Boolean(from) && Boolean(to),
  });
}

export function useUsers(params: UserListParams) {
  return useQuery({
    queryKey: queryKeys.users(params),
    queryFn: () => api.listUsers(params),
  });
}

export function useRoles(enabled = true) {
  return useQuery({
    queryKey: queryKeys.roles(),
    queryFn: () => api.listRoles(),
    enabled,
  });
}

export function useRolePermissions(roleId: string | null, enabled = true) {
  return useQuery({
    queryKey: queryKeys.rolePermissions(roleId ?? ""),
    queryFn: () => api.getRolePermissions(roleId as string),
    enabled: enabled && Boolean(roleId),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings(),
    queryFn: () => api.getSettings(),
  });
}

export function useAuditLogs(params: AuditLogListParams) {
  return useQuery({
    queryKey: queryKeys.auditLogs(params),
    queryFn: () => api.listAuditLogs(params),
  });
}

export function useAuditLogOptions(enabled = true) {
  return useQuery({
    queryKey: queryKeys.auditLogOptions(),
    queryFn: () => api.getAuditLogOptions(),
    enabled,
  });
}
