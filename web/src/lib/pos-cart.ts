import type { CatalogItem, CatalogItemType } from "@/lib/api/types";

export interface PosCartLine {
  catalogItemId: string;
  name: string;
  itemType: CatalogItemType;
  unit: string;
  unitPrice: number;
  quantity: number;
  stockQty: number | null;
}

export function isStockAvailable(item: Pick<CatalogItem, "type" | "stock_qty">): boolean {
  if (item.type !== "part") return true;
  return (item.stock_qty ?? 0) > 0;
}

export function toCartLine(item: CatalogItem): PosCartLine {
  return {
    catalogItemId: item.id,
    name: item.name,
    itemType: item.type,
    unit: item.unit,
    unitPrice: item.sell_price,
    quantity: 1,
    stockQty: item.stock_qty,
  };
}

export function quantityInCart(lines: PosCartLine[], catalogItemId: string): number {
  return lines.find((line) => line.catalogItemId === catalogItemId)?.quantity ?? 0;
}

export function addCartLine(lines: PosCartLine[], item: CatalogItem): PosCartLine[] {
  const existing = lines.find((line) => line.catalogItemId === item.id);
  if (!existing) return [...lines, toCartLine(item)];
  return lines.map((line) =>
    line.catalogItemId === item.id ? { ...line, quantity: line.quantity + 1 } : line,
  );
}

export function setCartQuantity(lines: PosCartLine[], catalogItemId: string, quantity: number): PosCartLine[] {
  return lines.map((line) => {
    if (line.catalogItemId !== catalogItemId) return line;
    const max = line.stockQty !== null ? Math.max(1, line.stockQty) : Number.POSITIVE_INFINITY;
    const next = Math.min(Math.max(1, Math.floor(quantity)), max);
    return { ...line, quantity: next };
  });
}

export function removeCartLine(lines: PosCartLine[], catalogItemId: string): PosCartLine[] {
  return lines.filter((line) => line.catalogItemId !== catalogItemId);
}

export function cartSubtotal(lines: PosCartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
}

export function cartItemCount(lines: PosCartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

export function clampDiscount(value: number, subtotal: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.floor(value), Math.max(0, subtotal));
}
