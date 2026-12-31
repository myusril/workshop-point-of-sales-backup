import type { AuthUser, PermissionAction, PermissionModuleKey, Role } from "@/lib/api/types";
import { hasPermission, permissionsMatrixForUser } from "./permissions";

const OWNER_ONLY_PREFIXES = ["/catalog", "/stock-in", "/suppliers", "/reports", "/users", "/settings", "/roles", "/audit-logs"];

export function isOwnerOnlyPath(pathname: string): boolean {
  if (pathname === "/") return true;
  return OWNER_ONLY_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function canRoleAccessPath(role: Role, pathname: string): boolean {
  if (role === "owner") return true;
  return !isOwnerOnlyPath(pathname);
}

export function roleHomePath(role: Role): string {
  return role === "owner" ? "/" : "/customers";
}

export interface RoutePermissionRule {
  path: string;
  module: PermissionModuleKey;
  action: PermissionAction;
}

export const ROUTE_PERMISSION_RULES: RoutePermissionRule[] = [
  { path: "/", module: "reports", action: "view" },
  { path: "/customers", module: "customers", action: "view" },
  { path: "/catalog", module: "catalog", action: "view" },
  { path: "/suppliers", module: "suppliers", action: "view" },
  { path: "/stock-in/new", module: "stock_in", action: "create" },
  { path: "/stock-in", module: "stock_in", action: "view" },
  { path: "/pos", module: "transactions", action: "create" },
  { path: "/transactions", module: "transactions", action: "view" },
  { path: "/reports", module: "reports", action: "view" },
  { path: "/users", module: "users", action: "view" },
  { path: "/roles", module: "access", action: "view" },
  { path: "/settings", module: "settings", action: "view" },
  { path: "/audit-logs", module: "audit_logs", action: "view" },
];

export type AuthPermissionSubject = Pick<AuthUser, "role" | "role_code" | "permissions">;

export function requiredPermissionForPath(pathname: string): RoutePermissionRule | null {
  if (pathname === "/") return ROUTE_PERMISSION_RULES[0];
  const match = ROUTE_PERMISSION_RULES.filter((rule) => rule.path !== "/").find(
    (rule) => pathname === rule.path || pathname.startsWith(`${rule.path}/`),
  );
  return match ?? null;
}

export function canAccessPath(user: AuthPermissionSubject | null | undefined, pathname: string): boolean {
  if (!user) return false;
  if (pathname === "/login" || pathname.startsWith("/login/")) return true;
  const rule = requiredPermissionForPath(pathname);
  if (!rule) return true;
  return hasPermission(permissionsMatrixForUser(user), rule.module, rule.action);
}

const HOME_CANDIDATES = [
  "/",
  "/customers",
  "/pos",
  "/transactions",
  "/catalog",
  "/stock-in",
  "/suppliers",
  "/reports",
  "/users",
  "/roles",
  "/audit-logs",
  "/settings",
];

export function resolveHomePath(user: AuthPermissionSubject | null | undefined): string {
  if (!user) return "/login";
  const match = HOME_CANDIDATES.find((path) => canAccessPath(user, path));
  return match ?? "/customers";
}
