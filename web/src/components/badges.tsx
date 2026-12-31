import { Badge, type BadgeProps } from "@/components/ui/badge";
import type { CatalogItem, PaymentMethod, TransactionStatus } from "@/lib/api/types";

export function PaymentMethodBadge({ method }: { method: PaymentMethod }) {
  const labels: Record<PaymentMethod, string> = {
    cash: "Tunai",
    qris: "QRIS",
    transfer: "Transfer",
    card: "Kartu",
  };
  return <Badge variant="muted">{labels[method]}</Badge>;
}

export function TransactionStatusBadge({ status }: { status: TransactionStatus }) {
  if (status === "voided") {
    return <Badge variant="danger">Dibatalkan</Badge>;
  }
  return (
    <Badge variant="success" dot>
      Lunas
    </Badge>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  if (active) {
    return (
      <Badge variant="success" dot>
        Aktif
      </Badge>
    );
  }
  return <Badge variant="muted">Nonaktif</Badge>;
}

export function StockBadge({ item }: { item: Pick<CatalogItem, "type" | "stock_qty" | "min_stock"> }) {
  if (item.type === "service" || item.stock_qty === null) {
    return <span className="text-[var(--text-muted)]">—</span>;
  }
  if (item.stock_qty === 0) {
    return <Badge variant="danger">Habis</Badge>;
  }
  if (item.min_stock !== null && item.stock_qty <= item.min_stock) {
    return <Badge variant="warn">Sisa {item.stock_qty}</Badge>;
  }
  return <span className="tabular-nums">{item.stock_qty}</span>;
}

export function ItemTypeBadge({ type }: { type: "service" | "part" }) {
  const variant: BadgeProps["variant"] = type === "service" ? "info" : "muted";
  return <Badge variant={variant}>{type === "service" ? "Jasa" : "Sparepart"}</Badge>;
}

export function RoleBadge({
  role,
  roleName,
  roleCode,
}: {
  role?: "owner" | "kasir";
  roleName?: string | null;
  roleCode?: string | null;
}) {
  const code = roleCode ?? (role === "owner" ? "owner" : "cashier");
  const label = roleName ?? (code === "owner" ? "Owner" : code === "admin" ? "Admin" : "Kasir");
  const variant = code === "owner" || code === "admin" ? "info" : code === "cashier" ? "muted" : "outline";
  return <Badge variant={variant}>{label}</Badge>;
}
