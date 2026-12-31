import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApi } from "./adapter";
import type { CreateCustomerInput, CreateTransactionInput, CreateVehicleInput, TransactionQuery, UpdateCustomerInput, UpdateVehicleInput, WorkshopSettings } from "./types";

export const queryKeys = {
  dashboard: ["dashboard"] as const,
  catalog: (q: string, type: string) => ["catalog", q, type] as const,
  customers: (q: string) => ["customers", q] as const,
  vehicles: (q: string) => ["vehicles", q] as const,
  vehicleHistory: (id: string) => ["vehicle-history", id] as const,
  transactions: (query: TransactionQuery) => ["transactions", query] as const,
  transaction: (id: string) => ["transaction", id] as const,
  settings: ["settings"] as const,
};

export function useDashboard() {
  return useQuery({ queryKey: queryKeys.dashboard, queryFn: () => getApi().getDashboard() });
}

export function useCatalogItems(q = "", type?: "service" | "part") {
  return useQuery({
    queryKey: queryKeys.catalog(q, type ?? "all"),
    queryFn: () => getApi().getCatalogItems({ q: q || undefined, type }),
  });
}

export function useCustomers(q = "") {
  return useQuery({ queryKey: queryKeys.customers(q), queryFn: () => getApi().getCustomers(q || undefined) });
}

export function useVehicles(q = "") {
  return useQuery({ queryKey: queryKeys.vehicles(q), queryFn: () => getApi().getVehicles(q || undefined) });
}

export const VEHICLE_HISTORY_PAGE_SIZE = 20;
export const TRANSACTIONS_PAGE_SIZE = 20;

export function useVehicleHistory(id: string | undefined) {
  return useInfiniteQuery({
    queryKey: ["vehicle-history", id ?? "", "infinite", VEHICLE_HISTORY_PAGE_SIZE] as const,
    queryFn: ({ pageParam }) =>
      getApi().getVehicleHistory(id as string, { page: pageParam, limit: VEHICLE_HISTORY_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.total_pages ? lastPage.meta.page + 1 : undefined,
    enabled: Boolean(id),
  });
}

export function useTransactions(query: TransactionQuery = {}) {
  return useQuery({ queryKey: queryKeys.transactions(query), queryFn: () => getApi().getTransactions(query) });
}

export function useTransactionsInfinite(query: TransactionQuery = {}) {
  return useInfiniteQuery({
    queryKey: ["transactions", "infinite", query, TRANSACTIONS_PAGE_SIZE] as const,
    queryFn: ({ pageParam }) =>
      getApi().getTransactionsPage({ ...query, page: pageParam, limit: TRANSACTIONS_PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.total_pages ? lastPage.meta.page + 1 : undefined,
  });
}

export function useTransaction(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.transaction(id ?? ""),
    queryFn: () => getApi().getTransaction(id as string),
    enabled: Boolean(id),
  });
}

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings, queryFn: () => getApi().getSettings() });
}

export function useUpdateSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<WorkshopSettings>) => getApi().updateSettings(patch),
    onSuccess: (updated) => {
      client.setQueryData(queryKeys.settings, updated);
      void client.invalidateQueries({ queryKey: ["transaction"] });
      void client.invalidateQueries({ queryKey: ["transactions"] });
    },
  });
}

function useInvalidatePos() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["dashboard"] }),
      client.invalidateQueries({ queryKey: ["catalog"] }),
      client.invalidateQueries({ queryKey: ["transactions"] }),
      client.invalidateQueries({ queryKey: ["transaction"] }),
      client.invalidateQueries({ queryKey: ["vehicle-history"] }),
      client.invalidateQueries({ queryKey: ["vehicles"] }),
      client.invalidateQueries({ queryKey: ["customers"] }),
    ]);
  };
}

export function useCreateTransaction() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: ({ input, idempotencyKey }: { input: CreateTransactionInput; idempotencyKey: string }) =>
      getApi().createTransaction(input, idempotencyKey),
    onSuccess: invalidate,
  });
}

export function useVoidTransaction() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => getApi().voidTransaction(id, reason),
    onSuccess: invalidate,
  });
}

export function useCreateCustomer() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: (input: CreateCustomerInput) => getApi().createCustomer(input),
    onSuccess: invalidate,
  });
}

export function useUpdateCustomer() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCustomerInput }) => getApi().updateCustomer(id, input),
    onSuccess: invalidate,
  });
}

export function useCreateVehicle() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: (input: CreateVehicleInput) => getApi().createVehicle(input),
    onSuccess: invalidate,
  });
}

export function useUpdateVehicle() {
  const invalidate = useInvalidatePos();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateVehicleInput }) => getApi().updateVehicle(id, input),
    onSuccess: invalidate,
  });
}
