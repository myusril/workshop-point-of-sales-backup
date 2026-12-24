import type { Role } from "@/lib/api/types";

const OWNER_ONLY_PREFIXES = ["/catalog", "/stock-in", "/suppliers", "/reports", "/users", "/settings"];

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
